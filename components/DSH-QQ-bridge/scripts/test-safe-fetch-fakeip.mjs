// safe-fetch 的 fake-ip 复核回归（不访问网络，全部注入桩）。
//
// 背景（2026-11-24 真实故障）：本机开 Clash TUN + fake-ip 后，系统 DNS 把所有域名解析成
// 198.18.0.x，safe-fetch 的 SSRF 守卫把整段判成内网，于是 QQ 图片/表情、MCP web_fetch
// 全部报「域名解析到内网/本机地址，已阻止」。修复方式：fake-ip 段不直接判内网，而是用
// DoH 独立复核；复核结果必须全部为公网才放行，复核失败/为空/含内网地址仍然拒绝。
//
// 断言重点：
//   1. 普通公网解析行为不变，且不触发 DoH；
//   2. fake-ip + DoH 公网 → 放行，真实地址在前、fake-ip 垫底；
//   3. fake-ip + DoH 失败/为空/内网 → 一律拒绝（fail-closed）；
//   4. 真内网解析（192.168.x）不因 DoH 而放行，且不白跑 DoH；
//   5. 字面 fake-ip 地址仍按内网拒绝（没有域名可复核）。
import assert from 'node:assert/strict';
import {
  clearDohCache,
  isFakeIpAddress,
  resolveSafeAddresses,
  resolveViaDoH,
} from '../src/safe-fetch.js';

let failures = 0;
async function test(name, run) {
  try {
    await run();
    console.log('PASS', name);
  } catch (error) {
    failures += 1;
    console.error('FAIL', name, '—', error?.stack ?? error);
  }
}

function lookupOf(...addresses) {
  const calls = { count: 0 };
  const fn = async () => {
    calls.count += 1;
    return addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  };
  fn.calls = calls;
  return fn;
}

function dohOf(values, { error = null, calls = { count: 0 } } = {}) {
  const fn = async (hostname, options) => {
    calls.count += 1;
    calls.hostname = hostname;
    calls.options = options;
    if (error) throw error;
    return values.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  };
  fn.calls = calls;
  return fn;
}

await test('isFakeIpAddress 只认 198.18.0.0/15 的 IPv4', () => {
  assert.equal(isFakeIpAddress('198.18.0.1'), true);
  assert.equal(isFakeIpAddress('198.18.0.104'), true);
  assert.equal(isFakeIpAddress('198.19.255.254'), true);
  assert.equal(isFakeIpAddress('198.20.0.1'), false);
  assert.equal(isFakeIpAddress('198.17.255.255'), false);
  assert.equal(isFakeIpAddress('8.8.8.8'), false);
  assert.equal(isFakeIpAddress('192.168.1.1'), false);
  assert.equal(isFakeIpAddress('::1'), false);
  assert.equal(isFakeIpAddress('2001:db8::1'), false);
  assert.equal(isFakeIpAddress(''), false);
  assert.equal(isFakeIpAddress(null), false);
});

await test('普通公网解析不变，且不触发 DoH', async () => {
  const lookup = lookupOf('36.155.10.1');
  const doh = dohOf(['9.9.9.9']);
  const got = await resolveSafeAddresses('multimedia.nt.qq.com.cn', { lookup, dohResolve: doh });
  assert.deepEqual(got, ['36.155.10.1']);
  assert.equal(lookup.calls.count, 1);
  assert.equal(doh.calls.count, 0);
});

await test('fake-ip + DoH 公网 → 放行，真实地址在前、fake-ip 垫底', async () => {
  const lookup = lookupOf('198.18.0.104');
  const doh = dohOf(['36.155.10.1', '36.155.10.2']);
  const got = await resolveSafeAddresses('multimedia.nt.qq.com.cn', { lookup, dohResolve: doh });
  assert.deepEqual(got, ['36.155.10.1', '36.155.10.2', '198.18.0.104']);
  assert.equal(doh.calls.count, 1);
  assert.equal(doh.calls.hostname, 'multimedia.nt.qq.com.cn');
});

await test('fake-ip + DoH 也返回 IPv6 公网地址时两族都保留（IPv4 优先）', async () => {
  const lookup = lookupOf('198.18.0.105');
  const doh = dohOf(['2408:8000::1', '36.155.10.9']);
  const got = await resolveSafeAddresses('gxh.vip.qq.com', { lookup, dohResolve: doh, allowIpv6: true });
  assert.deepEqual(got, ['36.155.10.9', '2408:8000::1', '198.18.0.105']);
});

await test('本机没有 IPv6 出口时跳过 DoH 复核出的 IPv6 地址', async () => {
  const lookup = lookupOf('198.18.0.105');
  const doh = dohOf(['2408:8000::1', '36.155.10.9']);
  const got = await resolveSafeAddresses('gxh.vip.qq.com', { lookup, dohResolve: doh, allowIpv6: false });
  assert.deepEqual(got, ['36.155.10.9', '198.18.0.105']);
});

await test('DoH 只有 IPv6 且本机无 IPv6 出口时，只剩 fake-ip 兜底', async () => {
  const lookup = lookupOf('198.18.0.104');
  const doh = dohOf(['2408:8000::1']);
  const got = await resolveSafeAddresses('v6only.example', { lookup, dohResolve: doh, allowIpv6: false });
  assert.deepEqual(got, ['198.18.0.104']);
});

await test('普通公网解析：IPv4 全部排在 IPv6 前（不交替）', async () => {
  const lookup = lookupOf('2408:8000::1', '36.155.10.1', '2408:8000::2', '36.155.10.2');
  const got = await resolveSafeAddresses('mixed.example', { lookup, allowIpv6: true });
  assert.deepEqual(got, ['36.155.10.1', '36.155.10.2', '2408:8000::1', '2408:8000::2']);
});

await test('普通公网解析只有 IPv6 且本机无 IPv6 出口 → 明确报错，不去连 v6', async () => {
  const lookup = lookupOf('2408:8000::1');
  await assert.rejects(
    () => resolveSafeAddresses('v6only.example', { lookup, allowIpv6: false }),
    /只有 IPv6 地址/,
  );
});

await test('DoH 的 A 查询失败、只拿到 AAAA 时换下一个端点重问 A', async () => {
  clearDohCache();
  const calls = [];
  const query = async (endpoint, hostname, type) => {
    calls.push(`${endpoint}#${type}`);
    if (endpoint.includes('first.example')) {
      if (type === 1) throw new Error('DoH 超时(4000ms)：first.example');
      return ['2409:8c20:818:111::1'];
    }
    return type === 1 ? ['36.155.10.7'] : [];
  };
  const got = await resolveViaDoH('probe.example', {
    endpoints: ['https://first.example/resolve', 'https://second.example/resolve'],
    dohQuery: query,
  });
  assert.deepEqual(got.map((item) => item.address), ['36.155.10.7']);
  assert.ok(calls.includes('https://second.example/resolve#1'), '应当向第二个 DoH 重问 A');
});

await test('所有 DoH 都只有 AAAA 时，IPv6 结果作为兜底返回', async () => {
  clearDohCache();
  const query = async (endpoint, hostname, type) => (type === 1 ? [] : ['2409:8c20:818:111::2']);
  const got = await resolveViaDoH('v6only.example', {
    endpoints: ['https://first.example/resolve', 'https://second.example/resolve'],
    dohQuery: query,
  });
  assert.deepEqual(got, [{ address: '2409:8c20:818:111::2', family: 6 }]);
});

await test('fake-ip + DoH 失败 → 仍然拒绝，且错误可辨识', async () => {
  const lookup = lookupOf('198.18.0.104');
  const doh = dohOf([], { error: new Error('DoH 超时(4000ms)：dns.alidns.com') });
  await assert.rejects(
    () => resolveSafeAddresses('multimedia.nt.qq.com.cn', { lookup, dohResolve: doh }),
    (error) => {
      assert.match(error.message, /^域名解析到内网\/本机地址，已阻止/);
      assert.match(error.message, /fake-ip 复核失败/);
      assert.match(error.message, /DoH 超时/);
      return true;
    },
  );
});

await test('fake-ip + DoH 返回空 → 拒绝', async () => {
  const lookup = lookupOf('198.18.0.104');
  const doh = dohOf([]);
  await assert.rejects(
    () => resolveSafeAddresses('evil.example', { lookup, dohResolve: doh }),
    /fake-ip 复核无公网结果/,
  );
});

await test('fake-ip + DoH 返回内网地址 → 拒绝（防 DoH 污染）', async () => {
  const lookup = lookupOf('198.18.0.104');
  const doh = dohOf(['192.168.1.10']);
  await assert.rejects(
    () => resolveSafeAddresses('evil.example', { lookup, dohResolve: doh }),
    /DoH 复核到内网地址/,
  );
});

await test('真内网解析（192.168.x）直接拒绝，不白跑 DoH', async () => {
  const lookup = lookupOf('192.168.1.10');
  const doh = dohOf(['36.155.10.1']);
  await assert.rejects(
    () => resolveSafeAddresses('router.local.example', { lookup, dohResolve: doh }),
    /域名解析到内网\/本机地址，已阻止$/,
  );
  assert.equal(doh.calls.count, 0);
});

await test('公网与内网混在一起（DNS rebinding 形态）仍然拒绝', async () => {
  const lookup = lookupOf('36.155.10.1', '127.0.0.1');
  const doh = dohOf(['36.155.10.1']);
  await assert.rejects(
    () => resolveSafeAddresses('rebind.example', { lookup, dohResolve: doh }),
    /已阻止/,
  );
});

await test('字面 fake-ip 地址仍按内网拒绝', async () => {
  const doh = dohOf(['36.155.10.1']);
  await assert.rejects(
    () => resolveSafeAddresses('198.18.0.104', { dohResolve: doh }),
    /禁止访问内网\/本机地址/,
  );
  assert.equal(doh.calls.count, 0);
});

await test('localhost / .local 依旧拒绝', async () => {
  await assert.rejects(() => resolveSafeAddresses('localhost', { lookup: lookupOf('198.18.0.1') }), /禁止访问内网/);
  await assert.rejects(() => resolveSafeAddresses('foo.local', { lookup: lookupOf('198.18.0.1') }), /禁止访问内网/);
});

await test('resolveViaDoH 拒绝非 https 的 DoH 端点（不会退回明文 DNS）', async () => {
  clearDohCache();
  await assert.rejects(
    () => resolveViaDoH('example.com', { endpoints: ['http://dns.alidns.com/resolve'], timeoutMs: 300 }),
    /DoH 复核失败/,
  );
});

await test('resolveViaDoH 拒绝内网主机名，不发请求', async () => {
  clearDohCache();
  await assert.rejects(
    () => resolveViaDoH('localhost', { endpoints: ['https://dns.alidns.com/resolve'], timeoutMs: 300 }),
    /禁止访问内网\/本机地址/,
  );
});

if (failures) {
  console.error(`\n${failures} 个用例失败`);
  process.exit(1);
}
console.log('\n全部通过');
