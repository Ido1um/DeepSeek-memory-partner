// 只读 HTTP(S) 安全抓取工具：供 qq-bridge / MCP 共用。
// 设计目标与 mcp-web-search-safe 一致：
// - 仅 http/https
// - 禁止 localhost / .local / 私有 IP / 环回 / 链路本地 / CGNAT 等内网地址
// - 域名先 DNS 解析并检查全部解析结果，避免 DNS rebinding
// - fake-ip（TUN 代理的虚拟 DNS 段 198.18.0.0/15）不等于内网：用 DoH 独立复核，
//   只有复核结果全部是公网地址才放行；复核失败或复核到内网地址一律拒绝（fail-closed）
// - 手动跟随重定向，每一跳重新校验
// - 响应体限量读取，每次请求有包含响应体的总时限
import dns from 'node:dns';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { StringDecoder } from 'node:string_decoder';

const dnsLookup = dns.promises.lookup;

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`操作超时(${ms}ms)：${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function ipv4FromLast32(lower) {
  const parts = String(lower || '').split(':');
  if (parts.length < 2) return null;
  const last = parts[parts.length - 1];
  const secondLast = parts[parts.length - 2];
  if (/^\d+\.\d+\.\d+\.\d+$/.test(last)) return last;
  if (/^[0-9a-f]{1,4}$/.test(secondLast) && /^[0-9a-f]{1,4}$/.test(last)) {
    const num = (parseInt(secondLast, 16) << 16) + parseInt(last, 16);
    return `${(num >>> 24) & 255}.${(num >>> 16) & 255}.${(num >>> 8) & 255}.${num & 255}`;
  }
  return null;
}

function parseEmbeddedIpv4(h) {
  const lower = String(h || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower.includes(':')) return null;
  const dotted = lower.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return dotted[1];
  const m = lower.match(/^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (m) {
    const num = (parseInt(m[1], 16) << 16) + parseInt(m[2], 16);
    return `${(num >>> 24) & 255}.${(num >>> 16) & 255}.${(num >>> 8) & 255}.${num & 255}`;
  }
  // 兼容 ::ffff:0:7f00:1、::ffff:0:c0a8:101、::c0a8:101 等非规范 IPv4-mapped/compatible 写法。
  if (lower.startsWith('::ffff:') || lower.startsWith('::')) {
    const embedded = ipv4FromLast32(lower);
    if (embedded) return embedded;
  }
  // NAT64 前缀（64:ff9b::/96 与 64:ff9b:1::/48）内嵌 IPv4，例如 64:ff9b::c0a8:101 -> 192.168.1.1
  if (lower.startsWith('64:ff9b')) {
    const embedded = ipv4FromLast32(lower);
    if (embedded) return embedded;
  }
  const nat64 = lower.match(/^64:ff9b:(?:::)?(?:([0-9a-f]{1,4}):([0-9a-f]{1,4})|(\d+\.\d+\.\d+\.\d+))$/i);
  if (nat64) {
    if (nat64[3]) return nat64[3];
    const num = (parseInt(nat64[1], 16) << 16) + parseInt(nat64[2], 16);
    return `${(num >>> 24) & 255}.${(num >>> 16) & 255}.${(num >>> 8) & 255}.${num & 255}`;
  }
  return null;
}

export function isPrivateIp(ip) {
  let h = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '');
  const family = net.isIP(h);
  // DNS 返回值也必须是有效 IP；不能把非法地址当成公网地址。
  if (!family || h.includes('%')) return true;
  if (family === 6) h = new URL(`http://[${h}]/`).hostname.slice(1, -1);

  if (net.isIP(h) === 4) {
    const parts = h.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] === 198 && parts[1] >= 18 && parts[1] <= 19) return true;
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 0) return true;
    if (parts[0] >= 224) return true;
    return false;
  }

  if (net.isIP(h) === 6) {
    if (h === '::' || h === '::1') return true;
    if (h.startsWith('fc') || h.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(h)) return true;
    if (h.startsWith('fec') || h.startsWith('fed') || h.startsWith('fee') || h.startsWith('fef')) return true;
    // 本地 NAT64 前缀的 IPv4 位布局不等同 /96；整个本地前缀均不可供公网抓取。
    if (h.startsWith('64:ff9b:1:')) return true;
    const embedded = parseEmbeddedIpv4(h);
    if (embedded) return isPrivateIp(embedded);
    if (h.startsWith('2001:db8')) return true;
    if (h.startsWith('2001:2:') || h.startsWith('2001:10:') || h.startsWith('2001:20:')) return true;
    const sixth4 = h.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4}):/i);
    if (sixth4) {
      const num = (parseInt(sixth4[1], 16) << 16) + parseInt(sixth4[2], 16);
      const ipv4 = `${(num >>> 24) & 255}.${(num >>> 16) & 255}.${(num >>> 8) & 255}.${num & 255}`;
      if (isPrivateIp(ipv4)) return true;
    }
    if (h.startsWith('ff')) return true;
    return false;
  }

  return true;
}

// ---------------------------------------------------------------------------
// fake-ip（TUN 代理的虚拟 DNS）识别与 DoH 复核
//
// Clash/Mihomo 一类客户端的 TUN 模式常开 fake-ip：把**所有**域名都解析成
// 198.18.0.0/15 里的假地址，连接时再由 TUN 映射回真实站点。对抓取器来说这看起来
// 和「域名解析到内网」一模一样，于是所有需要回源 URL 的抓取（QQ 图/表情/文件、
// web_fetch）都会被 SSRF 守卫误拒 —— 本机 2026-11-24 的真实故障即此。
//
// 处理原则（安全优先，fail-closed）：
//   1. 只有「解析结果里有 fake-ip 段地址」时才怀疑是本机代理，否则行为完全不变；
//   2. 用 DoH（独立于系统 DNS 的解析器）复核该域名真正解析到哪些地址；
//   3. 复核结果必须全部是公网地址才放行，且实际连接优先使用这些真实地址；
//   4. 复核失败、复核为空、复核到任何内网地址 → 仍然拒绝。
// 真正的内网域名（指向 192.168.x / 10.x 的域名）在公网 DoH 上没有 A/AAAA 记录，
// 因此依旧拦住；DoH 被污染返回内网地址时也会被第 3 步挡住。
// ---------------------------------------------------------------------------

/** RFC 2544 基准测试网段 198.18.0.0/15，被 Clash/Mihomo 的 fake-ip 默认复用。 */
export function isFakeIpAddress(ip) {
  const h = String(ip || '').trim();
  if (net.isIP(h) !== 4) return false;
  const parts = h.split('.').map(Number);
  return parts[0] === 198 && parts[1] >= 18 && parts[1] <= 19;
}

const DOH_CACHE_TTL_MS = 5 * 60 * 1000;
const DOH_CACHE_MAX = 300;
const DOH_TIMEOUT_MS = 4000;

// ---------------------------------------------------------------------------
// IPv6 可用性
//
// 有 AAAA 记录不等于能连：本机常常只有 fe80 链路本地 IPv6、完全没有公网 IPv6 出口，
// 连公网 IPv6 会立即 ENETUNREACH。此时若把 IPv6 地址排进尝试队列，会白耗尝试次数，
// 最后一条错误还会盖住真正的 IPv4 失败 —— 2026-12-01 的 QQ 图片收取失败就是这样：
// DoH 的 A 查询 4 秒超时、只拿到 AAAA，随后 4 次尝试全部落在本机无法路由的 IPv6 上。
//
// 处理：启动后按网卡检测是否存在全局 IPv6；没有就跳过 IPv6。运行中遇到无路由类
// 错误也把 IPv6 标记为不可用 10 分钟（网络变化后会自动恢复探测）。
// ---------------------------------------------------------------------------
const IPV6_COOLDOWN_MS = 10 * 60 * 1000;
let ipv6UnusableUntil = 0;

function isIpv6Family(family) {
  return Number(family) === 6 || String(family).toUpperCase() === 'IPV6';
}

function machineHasGlobalIpv6() {
  try {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const item of list || []) {
        if (!item || item.internal) continue;
        if (!isIpv6Family(item.family)) continue;
        const address = String(item.address || '').toLowerCase();
        if (!address || address === '::1') continue;
        // 链路本地（fe80::/10）、唯一本地（fc00::/7）都不能直接访问公网。
        if (address.startsWith('fe80:') || address.startsWith('fc') || address.startsWith('fd')) continue;
        return true;
      }
    }
  } catch {
    // 检测失败按「可能有」处理，交给运行期的失败降级。
  }
  return false;
}

function ipv6Usable() {
  // SAFE_FETCH_IPV6=on/off 可强制开关（离线测试、或本机 IPv6 经代理可用但探测不到时）。
  const mode = String(process.env.SAFE_FETCH_IPV6 || '').trim().toLowerCase();
  if (mode === 'on' || mode === 'always') return true;
  if (mode === 'off' || mode === 'never') return false;
  if (Date.now() < ipv6UnusableUntil) return false;
  return machineHasGlobalIpv6();
}

function noteIpv6Failure(error) {
  const code = String(error?.code || '').toUpperCase();
  if (!['ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'EAFNOSUPPORT', 'EADDRNOTAVAIL'].includes(code)) return;
  if (ipv6UnusableUntil > Date.now()) return;
  ipv6UnusableUntil = Date.now() + IPV6_COOLDOWN_MS;
  console.warn(`[safe-fetch] IPv6 连接失败（${code}），${IPV6_COOLDOWN_MS / 60000} 分钟内跳过 IPv6 地址`);
}

const dohCache = new Map();

function defaultDohEndpoints() {
  const custom = String(process.env.SAFE_FETCH_DOH || '').split(',').map((item) => item.trim()).filter(Boolean);
  if (custom.length) return custom;
  // AliDNS 的 JSON 接口在国内网络可用；Cloudflare 仅作兜底（它的 JSON 接口同形）。
  return ['https://dns.alidns.com/resolve', 'https://cloudflare-dns.com/dns-query'];
}

function normalizeHostname(hostname) {
  return String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

/** 发一次 DoH JSON 查询，返回该 type 的记录值（未校验）。 */
function dohQuery(endpoint, hostname, type, timeoutMs) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(endpoint);
    } catch {
      reject(new Error('DoH 地址无效'));
      return;
    }
    if (url.protocol !== 'https:') {
      reject(new Error('DoH 必须是 https'));
      return;
    }
    url.searchParams.set('name', hostname);
    url.searchParams.set('type', String(type));
    const req = https.request({
      hostname: url.hostname.replace(/^\[|\]$/g, ''),
      port: url.port || 443,
      path: url.pathname + url.search,
      method: 'GET',
      headers: { accept: 'application/dns-json', 'user-agent': 'dsh-safe-fetch/1.0' },
      servername: url.hostname.replace(/^\[|\]$/g, ''),
      timeout: timeoutMs,
    }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024) {
          res.destroy();
          reject(new Error('DoH 响应过大'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`DoH HTTP ${res.statusCode}`));
          return;
        }
        let json;
        try {
          json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          reject(new Error('DoH 响应不是 JSON'));
          return;
        }
        const answers = Array.isArray(json?.Answer) ? json.Answer : [];
        resolve(answers
          .filter((item) => Number(item?.type) === Number(type))
          .map((item) => String(item?.data ?? '').trim())
          .filter(Boolean));
      });
    });
    req.on('timeout', () => req.destroy(new Error(`DoH 超时(${timeoutMs}ms)：${url.hostname}`)));
    req.on('error', reject);
    req.end();
  });
}

/**
 * 用 DoH 复核域名的真实解析结果（去重 + 校验公网）。
 * 返回 `[{address, family}]`；结果为空、含内网地址、或所有 DoH 都失败时抛错。
 */
export async function resolveViaDoH(hostname, options = {}) {
  const h = normalizeHostname(hostname);
  if (!h) throw new Error('主机名为空');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) {
    throw new Error('禁止访问内网/本机地址');
  }
  const cached = dohCache.get(h);
  if (cached && cached.expiresAt > Date.now()) return cached.addresses;

  const endpoints = Array.isArray(options.endpoints) && options.endpoints.length ? options.endpoints : defaultDohEndpoints();
  const timeoutMs = Number.isSafeInteger(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DOH_TIMEOUT_MS;
  const query = typeof options.dohQuery === 'function' ? options.dohQuery : dohQuery;
  let lastError = null;
  let v6OnlyFallback = null;
  for (const endpoint of endpoints) {
    try {
      const [v4, v6] = await Promise.allSettled([
        query(endpoint, h, 1, timeoutMs),
        query(endpoint, h, 28, timeoutMs),
      ]);
      const values = [];
      for (const settled of [v4, v6]) {
        if (settled.status === 'fulfilled') values.push(...settled.value);
        else if (!lastError) lastError = settled.reason;
      }
      const addresses = [];
      const seen = new Set();
      for (const value of values) {
        const ip = String(value || '').trim();
        const family = net.isIP(ip);
        if (!family) continue;
        if (isPrivateIp(ip)) throw new Error(`DoH 复核到内网地址：${h} → ${ip}`);
        if (seen.has(ip)) continue;
        seen.add(ip);
        addresses.push({ address: ip, family });
      }
      if (!addresses.length) throw new Error(`DoH 没有返回地址：${h}`);
      const hasV4 = addresses.some((item) => item.family === 4);
      const hasV6 = addresses.some((item) => item.family === 6);
      // 只有 AAAA、没有 A：多半是这个 DoH 的 A 查询超时/抖动，而不是域名只有 IPv6。
      // 2026-12-01 的 QQ 取图故障就是这样：A 查询 4 秒超时、AAAA 正常，结果被钉在本机
      // 根本无法路由的 IPv6 上。先换下一个 DoH 再问一次 A；所有 DoH 都只有 AAAA 时，
      // 才把 IPv6 结果作为兜底（真正的 v6-only 域名仍可用，是否尝试由上层决定）。
      if (!hasV4 && hasV6) {
        if (!v6OnlyFallback) v6OnlyFallback = addresses;
        throw new Error(`DoH 只有 IPv6 结果（A 查询失败或为空）：${h}`);
      }
      if (dohCache.size >= DOH_CACHE_MAX) dohCache.delete(dohCache.keys().next().value);
      dohCache.set(h, { addresses, expiresAt: Date.now() + DOH_CACHE_TTL_MS });
      return addresses;
    } catch (error) {
      // 复核到内网是硬失败，不应再换一个 DoH 去「求一个公网答案」。
      if (/DoH 复核到内网地址/.test(String(error?.message || ''))) throw error;
      lastError = error;
    }
  }
  if (v6OnlyFallback) {
    if (dohCache.size >= DOH_CACHE_MAX) dohCache.delete(dohCache.keys().next().value);
    dohCache.set(h, { addresses: v6OnlyFallback, expiresAt: Date.now() + DOH_CACHE_TTL_MS });
    return v6OnlyFallback;
  }
  throw new Error(`DoH 复核失败：${h}（${lastError?.message ?? '没有可用 DoH'}）`);
}

/** 清空 DoH 缓存（测试用）。 */
export function clearDohCache() {
  dohCache.clear();
}

/**
 * 把校验过的地址排成「尝试顺序」。
 *
 * 为什么不能只取第一个：DNS 返回顺序是**轮转/不确定**的，而本机常常只有 IPv4 出口。
 * QQ 的表情 CDN（gxh.vip.qq.com / p.qpic.cn / multimedia.nt.qq.com.cn）和
 * raw.githubusercontent.com 都同时有 AAAA/A 记录 —— 抢到第一个 AAAA 的那次请求会一路
 * 连到 20 秒超时，其余请求正常，于是表现为「**部分**表情包/图片/网页时好时坏」。
 * 这里全部 IPv4 排在前面，再排 IPv6：不交替排布，避免「前几个 v4 恰好都失败」时把
 * 尝试预算浪费在必然 ENETUNREACH 的 v6 上，也避免 v6 的错误盖住真正的 v4 失败。
 * @param {{address: string, family: number}[]} addresses
 * @returns {string[]} 地址字符串（已按尝试顺序排列）
 */
function orderAddresses(addresses) {
  const v4 = addresses.filter((item) => Number(item?.family) === 4).map((item) => item.address);
  const v6 = addresses.filter((item) => Number(item?.family) === 6).map((item) => item.address);
  return [...v4, ...v6];
}

/**
 * 解析主机名并校验**全部**解析结果，返回可尝试的地址列表（IPv4 优先）。
 *
 * 系统 DNS 返回 fake-ip 段（198.18.0.0/15）时，改用 DoH 复核域名真实解析结果：
 * 只有复核结果全部为公网地址才放行，否则仍然拒绝。复核出的真实地址排在前面，
 * fake-ip 地址留在最后兜底（TUN 下两种都能连，真实地址更通用）。
 * 本机没有可用 IPv6 出口时（或最近一次 IPv6 尝试报无路由），IPv6 地址会被跳过。
 *
 * options（测试注入用，生产不传）：{ lookup, dohResolve, dohTimeoutMs, allowIpv6 }
 */
export async function resolveSafeAddresses(hostname, options = {}) {
  const h = normalizeHostname(hostname);
  if (!h) throw new Error('主机名为空');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) {
    throw new Error('禁止访问内网/本机地址');
  }
  if (net.isIP(h)) {
    // 字面 IP 不做 DoH 复核：没有域名可供独立验证，fake-ip 段一律按内网拒绝。
    if (isPrivateIp(h)) throw new Error('禁止访问内网/本机地址');
    return [h];
  }
  const lookup = typeof options.lookup === 'function' ? options.lookup : dnsLookup;
  const allowIpv6 = typeof options.allowIpv6 === 'boolean' ? options.allowIpv6 : ipv6Usable();
  let addresses;
  try {
    addresses = await withTimeout(lookup(h, { all: true, verbatim: true }), 5000, `DNS 解析 ${h}`);
  } catch (error) {
    throw new Error(`域名解析失败：${error?.message ?? error}`);
  }
  if (!addresses.length) throw new Error('域名没有解析结果');

  const fake = [];
  const publicAddresses = [];
  for (const item of addresses) {
    const ip = String(item?.address ?? '');
    if (isFakeIpAddress(ip)) {
      fake.push(item);
      continue;
    }
    if (isPrivateIp(ip)) {
      throw new Error('域名解析到内网/本机地址，已阻止');
    }
    publicAddresses.push(item);
  }

  if (!fake.length) {
    const ordered = orderAddresses(publicAddresses);
    const usable = allowIpv6 ? ordered : ordered.filter((ip) => net.isIP(ip) !== 6);
    if (usable.length) return usable;
    if (ordered.length) throw new Error('域名只有 IPv6 地址，但本机没有可用 IPv6 出口');
    return [addresses[0].address];
  }

  // 系统 DNS 只给出 fake-ip：需要 DoH 独立复核，证明这个域名确实指向公网。
  const dohResolve = typeof options.dohResolve === 'function' ? options.dohResolve : resolveViaDoH;
  let verified;
  try {
    verified = await dohResolve(h, { timeoutMs: options.dohTimeoutMs });
  } catch (error) {
    throw new Error(`域名解析到内网/本机地址，已阻止（fake-ip 复核失败：${error?.message ?? error}）`);
  }
  const real = [];
  for (const item of Array.isArray(verified) ? verified : []) {
    const ip = String(typeof item === 'string' ? item : item?.address ?? '').trim();
    const family = net.isIP(ip);
    if (!family) continue;
    // 防御性二次校验：注入或第三方 DoH 返回内网地址时依旧拒绝。
    if (isPrivateIp(ip)) throw new Error('域名解析到内网/本机地址，已阻止（DoH 复核到内网地址）');
    real.push({ address: ip, family });
  }
  if (!real.length) throw new Error('域名解析到内网/本机地址，已阻止（fake-ip 复核无公网结果）');
  // DoH 会给出全量地址（QQ CDN 常有 16 个 IPv4 + 9 个 IPv6）。这里把 IPv4 全部排在前面：
  // 本机常只有 IPv4 出口，而坏掉的 IPv6 每次要等满单次尝试预算，混排会白耗总预算。
  const v4 = real.filter((item) => item.family === 4).map((item) => item.address);
  const v6 = allowIpv6 ? real.filter((item) => item.family === 6).map((item) => item.address) : [];
  const candidates = [...v4, ...v6, ...fake.map((item) => item.address)];
  return candidates.length ? candidates : [addresses[0].address];
}

export async function resolveSafeHost(hostname) {
  const [first] = await resolveSafeAddresses(hostname);
  return first;
}

export async function validateFetchUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? '').trim());
  } catch {
    throw new Error('URL 无效');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('仅允许 http/https');
  if (url.username || url.password) throw new Error('URL 不能包含凭据');
  const addresses = await resolveSafeAddresses(url.hostname);
  return { url, ip: addresses[0], addresses };
}

const REQUEST_TIMEOUT_MS = 20000;
// 多地址时的单次尝试预算：够一次 TCP+TLS+首字节，又不至于让「第一个地址是坏的 IPv6」
// 把整个 20 秒总预算耗光。
const ATTEMPT_TIMEOUT_MS = 8000;
const MAX_ADDRESS_ATTEMPTS = 4;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function validateLimit(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${name} 必须为正整数`);
}

/**
 * 用**一个**已校验的地址发起一次尝试，保留原始 Host/SNI（禁止重新解析 DNS）。
 * 返回 `{ok:true,result}` 或 `{ok:false,error,retryable}`；retryable 只标记网络层失败
 * （连接失败/超时/正文中断），大小与图片签名等策略性拒绝不重试。
 */
function attemptOnce(url, address, limit, binary, budgetMs) {
  return new Promise((resolve) => {
    let settled = false;
    let req;
    let response;
    const settle = (outcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };
    const fail = (error, retryable) => settle({ ok: false, error, retryable: retryable === true });
    const done = (result) => settle({ ok: true, result });
    const timer = setTimeout(() => {
      const error = new Error(`请求超时：${url.hostname}`);
      fail(error, true);
      req?.destroy(error);
      response?.destroy();
    }, budgetMs);
    const mod = url.protocol === 'https:' ? https : http;
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    try {
      req = mod.request({
        hostname: address,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'GET',
        headers: {
          host: url.host,
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
          accept: binary ? 'image/*,*/*;q=0.8' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'zh-CN,zh;q=0.9',
        },
        servername: url.protocol === 'https:' && !net.isIP(hostname) ? hostname : undefined,
        rejectUnauthorized: url.protocol === 'https:',
        timeout: budgetMs,
      }, (res) => {
        response = res;
        res.on('error', (error) => fail(error, true));
        res.on('aborted', () => fail(new Error('响应体读取中断'), true));
        res.on('close', () => {
          if (!res.complete) fail(new Error('响应体读取中断'), true);
        });
        if (settled) { res.destroy(); return; }
        const statusCode = res.statusCode || 0;
        if (REDIRECT_STATUSES.has(statusCode)) {
          done({ statusCode, redirect: String(res.headers.location || '') });
          // 不下载重定向正文：攻击者可以发送无限正文消耗连接和带宽。
          res.destroy();
          return;
        }
        const chunks = [];
        const decoder = binary ? null : new StringDecoder('utf8');
        let size = 0;
        const appendText = (text) => {
          const points = Array.from(text);
          const remaining = limit - size;
          chunks.push(points.slice(0, remaining).join(''));
          size += Math.min(points.length, remaining);
          if (size >= limit) {
            done({ statusCode, body: chunks.join(''), truncated: true });
            res.destroy();
          }
        };
        res.on('data', (chunk) => {
          if (settled) return;
          if (!binary) { appendText(decoder.write(chunk)); return; }
          size += chunk.length;
          if (size > limit) {
            fail(new Error(`图片超过大小限制（${limit} 字节）`), false);
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (settled) return;
          if (binary) done({ statusCode, buffer: Buffer.concat(chunks) });
          else {
            appendText(decoder.end());
            done({ statusCode, body: chunks.join(''), truncated: false });
          }
        });
      });
      req.on('timeout', () => {
        const error = new Error(`请求超时：${url.hostname}`);
        fail(error, true);
        req.destroy(error);
        response?.destroy();
      });
      req.on('error', (error) => fail(error, true));
      req.end();
    } catch (error) {
      fail(error, true);
      req?.destroy();
    }
  });
}

/**
 * 依次尝试已校验的地址（IPv4 优先，见 orderAddresses）。
 *
 * 单地址时沿用原来的「整个 20 秒总预算」，多地址时才启用单次尝试预算与失败切换：
 * 这样「只有一个地址、对方慢慢滴流」仍然会等满总时限（由总 deadline 兜底），
 * 而「第一个地址是坏的 IPv6」不会再白等 20 秒。
 * 所有地址都失败时抛最后一个错误（保留原始错误文案，便于日志排查）。
 */
async function requestOnce(url, addresses, limit, binary = false) {
  const list = (Array.isArray(addresses) ? addresses : [addresses]).filter(Boolean);
  if (!list.length) throw new Error(`没有可用地址：${url.hostname}`);
  const deadline = Date.now() + REQUEST_TIMEOUT_MS;
  let lastError = null;
  const failures = [];
  const attempts = Math.min(list.length, MAX_ADDRESS_ATTEMPTS);
  for (let i = 0; i < attempts; i += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 250) break;
    const budget = list.length === 1
      ? REQUEST_TIMEOUT_MS
      : Math.min(ATTEMPT_TIMEOUT_MS, remaining);
    const attemptAddress = list[i];
    const family = net.isIP(attemptAddress);
    const outcome = await attemptOnce(url, attemptAddress, limit, binary, budget);
    if (outcome.ok) return outcome.result;
    lastError = outcome.error;
    failures.push({ family, error: outcome.error });
    // 连公网 IPv6 报无路由：本机没有 IPv6 出口，接下来 10 分钟不再把它排进尝试队列。
    if (family === 6) noteIpv6Failure(outcome.error);
    if (!outcome.retryable) throw outcome.error;
    if (i < attempts - 1) {
      // 换地址重试：只换连接目标，Host/SNI/路径全部不变（同一个站点）。
      continue;
    }
  }
  if (lastError && attempts > 1) {
    // 错误聚合：有 IPv4 尝试时以**第一条 IPv4 失败**为主错误。否则「最后一条 IPv6
    // ENETUNREACH」会把真正的 IPv4 失败盖住，日志里看不出到底哪个族连通不了。
    const v4Failures = failures.filter((item) => item.family === 4 && item.error);
    const v6Count = failures.filter((item) => item.family === 6).length;
    const primary = v4Failures[0]?.error ?? lastError;
    primary.message = `${primary.message}（已尝试 ${attempts} 个地址：IPv4 ${v4Failures.length}，IPv6 ${v6Count}）`;
    throw primary;
  }
  throw lastError ?? new Error(`请求失败：${url.hostname}`);
}

export async function safeFetch(urlString, maxChars = 50000) {
  validateLimit(maxChars, 'maxChars');
  const MAX_REDIRECTS = 5;
  let { url, addresses } = await validateFetchUrl(urlString);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const result = await requestOnce(url, addresses, maxChars);
    if ([301, 302, 303, 307, 308].includes(result.statusCode)) {
      if (!result.redirect) throw new Error(`重定向缺少 Location: ${result.statusCode}`);
      const next = new URL(result.redirect, url).toString();
      ({ url, addresses } = await validateFetchUrl(next));
      continue;
    }
    const body = result.body || '';
    return {
      url: url.toString(),
      statusCode: result.statusCode,
      truncated: result.truncated,
      body,
    };
  }
  throw new Error('重定向次数过多，已停止');
}

/** 仅接受 DSH 支持的四种图片格式：PNG/JPEG/GIF/WebP。 */
export function looksLikeImageBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a') return true;
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return true;
  return false;
}

/** 抓取图片字节并返回 Buffer（带 SSRF 防护，且校验确实为图片）。 */
export async function safeFetchBuffer(urlString, maxBytes = 8 * 1024 * 1024) {
  validateLimit(maxBytes, 'maxBytes');
  const MAX_REDIRECTS = 5;
  let { url, addresses } = await validateFetchUrl(urlString);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const result = await requestOnce(url, addresses, maxBytes, true);
    if ([301, 302, 303, 307, 308].includes(result.statusCode)) {
      if (!result.redirect) throw new Error(`重定向缺少 Location: ${result.statusCode}`);
      const next = new URL(result.redirect, url).toString();
      ({ url, addresses } = await validateFetchUrl(next));
      continue;
    }
    if (result.statusCode < 200 || result.statusCode >= 300) {
      throw new Error(`图片抓取失败：HTTP ${result.statusCode}`);
    }
    if (!looksLikeImageBuffer(result.buffer)) {
      throw new Error(`抓取内容不是有效图片（PNG/JPEG/GIF/WebP）`);
    }
    return { url: url.toString(), statusCode: result.statusCode, buffer: result.buffer };
  }
  throw new Error('重定向次数过多，已停止');
}
