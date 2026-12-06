// rc2-candidate.test.mjs — 2.3.0-rc.2 整合候选的专项回归。
// 覆盖：记忆三态默认值与迁移、能力矩阵、SnowLuma 外部入口、QQ 八区/白名单 UI 静态接线、
// 桥接白名单拒绝与三态闸、自启动守卫、版本与发布说明。
// 不启动桥接进程、不连网关、不写真实配置。
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('三态默认值按 key 类型：主人私聊 full / 他人私聊 chat / 群 off', async () => {
  const policy = await import('../vendor/memory/src/policy.mjs');
  const p = policy.normalizePolicy({});
  assert.deepEqual(p.defaults, { owner: 'full', private: 'chat', group: 'off' });
  const owner = 'private:12345';
  assert.equal(policy.defaultStateFor(owner, p, owner), 'full');
  assert.equal(policy.defaultStateFor('private:23456', p, owner), 'chat');
  assert.equal(policy.defaultStateFor('group:34567', p, owner), 'off');
  // 配置可覆盖默认值；未知值回落到内置默认。
  const custom = policy.normalizePolicy({ defaults: { owner: 'chat', private: 'off', group: 'chat' } });
  assert.deepEqual(custom.defaults, { owner: 'chat', private: 'off', group: 'chat' });
  assert.equal(policy.normalizePolicy({ defaults: { owner: 'loud' } }).defaults.owner, 'full');
});

test('旧 log 态迁移为 chat，迁移后才是合法态', async () => {
  const policy = await import('../vendor/memory/src/policy.mjs');
  assert.equal(policy.migrateStateName('log'), 'chat');
  assert.equal(policy.migrateStateName(' log '), 'chat');
  assert.equal(policy.isState('log'), true);
  assert.equal(policy.isState('off'), true);
  assert.equal(policy.isState('bogus'), false);
  const r = policy.resolveState('private:1', { config: { keys: { 'private:1': 'log' } }, ownerKey: 'private:1' });
  assert.equal(r.state, 'chat');
  assert.equal(r.reason, 'explicit');
});

test('能力矩阵：off 全关，chat 有记录/注入/轮转但无事实卡，full 全开', async () => {
  const policy = await import('../vendor/memory/src/policy.mjs');
  assert.deepEqual(policy.capabilities('off'), { record: false, inject: false, facts: false, rotate: false });
  assert.deepEqual(policy.capabilities('chat'), { record: true, inject: true, facts: false, rotate: true });
  assert.deepEqual(policy.capabilities('full'), { record: true, inject: true, facts: true, rotate: true });
});

test('SnowLuma 入口读 runtime.json 的 webuiPort，读不到退回 5099', async () => {
  const channel = await import('../lib/qq-channel.js');
  // qq-channel 由宿主在 apply 时注入根目录与网关读取器；这里给隔离夹具。
  channel.configureQQChannel({ dsmpRoot: ROOT, gateway: { gatewayPath: (root) => path.join(root, 'components', 'SnowLuma', 'config.json') } });
  const { snowlumaUrl } = channel;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-rc2-snow-'));
  try {
    const bridgeDir = path.join(base, 'DSH-QQ-bridge');
    fs.mkdirSync(bridgeDir, { recursive: true });
    fs.writeFileSync(path.join(bridgeDir, 'config.json'), JSON.stringify({ consolePort: 3100 }), 'utf8');
    const settings = { bridge: { dir: bridgeDir } };
    assert.equal(snowlumaUrl(settings), 'http://127.0.0.1:5099/');
    const snowDir = path.join(base, 'SnowLuma', 'config');
    fs.mkdirSync(snowDir, { recursive: true });
    fs.writeFileSync(path.join(snowDir, 'runtime.json'), JSON.stringify({ webuiPort: 5123, webuiHost: '127.0.0.1' }), 'utf8');
    assert.equal(snowlumaUrl(settings), 'http://127.0.0.1:5123/');
    // 非法端口不生效，仍用默认值
    fs.writeFileSync(path.join(snowDir, 'runtime.json'), JSON.stringify({ webuiPort: -1 }), 'utf8');
    assert.equal(snowlumaUrl(settings), 'http://127.0.0.1:5099/');
    // 坏 JSON 不抛错
    fs.writeFileSync(path.join(snowDir, 'runtime.json'), '{not json', 'utf8');
    assert.equal(snowlumaUrl(settings), 'http://127.0.0.1:5099/');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('桌面面板保留 QQ 八区、错误边界与「只删一项」语义', () => {
  const src = read('lib/client.js');
  const m = src.match(/const QQ_SECTIONS = \[([\s\S]*?)\n\s*\];/);
  assert.ok(m, 'QQ_SECTIONS missing');
  const ids = [...m[1].matchAll(/\[\s*'([a-z]+)'\s*,/g)].map((x) => x[1]);
  assert.deepEqual(ids, ['overview', 'sessions', 'persona', 'sim', 'slang', 'access', 'usage', 'ops']);
  assert.match(src, /class PanelErrorBoundary extends React\.Component/);
  assert.match(src, /const withoutValue = \(list, value\) => \(list \|\| \[\]\)\.map\(String\)\.filter\(\(x\) => x !== String\(value\)\)/);
  assert.match(src, /\/api\/dsmp\/qq\/console-url/);
  assert.match(src, /overviewWlSave/);
  // 旧缺陷写法（返回对象数组）不得回流
  assert.doesNotMatch(src, /\.filter\(\(x\) => x !== value\)/);
});

test('桥接统一解析白名单并拒绝整次写入，三态闸覆盖四处记忆写入', () => {
  const src = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(src, /function parseQqIdList/);
  assert.match(src, /BAD_WHITELIST/);
  assert.match(src, /function memoryCaps/);
  const calls = [...src.matchAll(/memoryCaps\(key\)/g)].length;
  assert.ok(calls >= 4, `memoryCaps call sites=${calls}`);
  // 旧实现不得再静默过滤
  assert.doesNotMatch(src, /list\.map\(\(x\) => Number\(x\)\)\.filter/);
});

test('自启动守卫：测试模式与显式关闭都不触碰端口/进程', async () => {
  const { ensureQqService } = await import('../lib/services.js');
  const a = await ensureQqService({ test: { enabled: true } });
  assert.equal(a.skipped, true);
  assert.equal(a.ok, false);
  const b = await ensureQqService({ services: { autostart: false } });
  assert.equal(b.skipped, true);
  const src = read('lib/index.js');
  // 宿主 apply 后延迟拉起，且失败不阻断插件加载
  assert.match(src, /ensureQqService/);
  assert.match(src, /setTimeout/);
});

test('版本与发布说明一致，包含回滚步骤', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.version, /^2\.3\./);
  const changelog = read('CHANGELOG.md');
  assert.ok(changelog.includes(`## ${pkg.version}`), `CHANGELOG 缺少 ${pkg.version} 段`);
  const doc = read('docs/DSMP-2.3.2.md');
  assert.match(doc, /^# DSMP 2\.3\.2/m);
  assert.match(doc, /rollback/i);
});
