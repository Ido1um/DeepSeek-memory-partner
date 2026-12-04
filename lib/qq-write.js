// qq-write.js - guarded write operations for the QQ channel tab.
//
// Every op maps to one bridge endpoint and is validated here before the call:
//  - mode / role / role-mode / security / whitelist / socialV2 / test-send / restart
//  - test-send and restart need an explicit confirmText (the panel sends it only
//    after a second click)
//  - every accepted attempt is appended to <DSH_HOME>/dsmp/logs/qq-audit.jsonl
//
// The module never imports qq-proxy directly (dev hot-reload uses data: URLs);
// the caller passes `request` and `auditFile`.
import fs from 'node:fs';
import path from 'node:path';

const MAX = { list: 200, role: 64, mode: 32, message: 500, patchBytes: 8192 };

function bad(code, error) {
  return { ok: false, code, error };
}

// 白名单号码解析：接受数字、数字字符串、全角数字，以及用逗号/顿号/分号/空白分隔的多值。
// 任何一条无法识别 -> { error }，调用方必须拒绝整次写入并保留原名单。
// 绝不静默丢弃：旧实现 `Number(v)` 过滤会把「全角数字 / 带逗号 / 带中文」的输入整列吃成 []，
// 于是用户点「保存」后 QQ 白名单被清空、界面却显示成功（2026-11-22 事故）。
function parseIdList(value) {
  if (value === undefined) return { ids: undefined };
  const toAscii = (s) => String(s).replace(/[\uFF10-\uFF19]/g, (c) => String(c.charCodeAt(0) - 0xFF10));
  const items = Array.isArray(value) ? value : [value];
  const ids = [];
  const bad = [];
  for (const item of items) {
    if (item === undefined || item === null) continue;
    const raw = toAscii(item).replace(/[\u3000\s]+/g, ' ').trim();
    if (!raw) continue;
    for (const part of raw.split(/[,，、;；\s]+/).filter(Boolean)) {
      if (!/^\d{1,12}$/.test(part)) { bad.push(String(item).trim() || '(空)'); continue; }
      const n = Number(part);
      if (!Number.isSafeInteger(n) || n <= 0) { bad.push(String(item).trim() || '(空)'); continue; }
      if (!ids.includes(n)) ids.push(n);
      if (ids.length >= MAX.list) break;
    }
  }
  if (bad.length) {
    return { error: `无法识别的号码：${[...new Set(bad)].slice(0, 5).join('、')}（只接受数字 QQ 号/群号，多个可用逗号分隔）` };
  }
  return { ids };
}

function audit(auditFile, row) {
  if (!auditFile) return;
  try {
    fs.mkdirSync(path.dirname(auditFile), { recursive: true });
    fs.appendFileSync(auditFile, `${JSON.stringify(row)}\n`, 'utf8');
  } catch { /* audit must never break the action */ }
}

function summarize(body) {
  const out = { op: body.op };
  for (const k of ['mode', 'role', 'kind', 'id', 'confirmText']) {
    if (body[k] !== undefined) out[k] = String(body[k]).slice(0, 120);
  }
  if (body.message !== undefined) out.messageChars = String(body.message).length;
  if (body.allow) out.private = (body.allow.private || []).length;
  if (body.groups) out.groups = (body.groups || []).length;
  return out;
}

function validateWhitelist(body) {
  const allow = body.allow && typeof body.allow === 'object' ? body.allow : {};
  const deny = body.deny && typeof body.deny === 'object' ? body.deny : {};
  const ownerQQ = body.ownerQQ === undefined || body.ownerQQ === null || body.ownerQQ === ''
    ? undefined
    : Number(body.ownerQQ);
  if (ownerQQ !== undefined && (!Number.isFinite(ownerQQ) || ownerQQ <= 0)) {
    return bad('BAD_OWNER', 'ownerQQ 必须是正整数');
  }
  const errors = [];
  const pick = (value, label) => {
    const r = parseIdList(value);
    if (r.error) { errors.push(`${label}：${r.error}`); return undefined; }
    return r.ids;
  };
  const allowPrivate = pick(allow.private, '私聊白名单');
  const allowGroups = pick(allow.groups, '群白名单');
  const denyPrivate = pick(deny.private, '私聊拒绝名单');
  const denyGroups = pick(deny.groups, '群拒绝名单');
  if (errors.length) return bad('BAD_WHITELIST', errors.join('；'));
  const payload = { allow: {}, deny: {} };
  if (allowPrivate !== undefined) payload.allow.private = allowPrivate;
  if (allowGroups !== undefined) payload.allow.groups = allowGroups;
  if (denyPrivate !== undefined) payload.deny.private = denyPrivate;
  if (denyGroups !== undefined) payload.deny.groups = denyGroups;
  if (!Object.keys(payload.allow).length && !Object.keys(payload.deny).length && ownerQQ === undefined) {
    return bad('EMPTY_WHITELIST', '没有可写入的白名单字段');
  }
  return {
    ok: true,
    payload: {
      ...payload,
      ...(ownerQQ === undefined ? {} : { ownerQQ })
    }
  };
}

function validateSocialV2(body) {
  const patch = body.patch;
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return bad('BAD_PATCH', 'patch 必须是对象');
  }
  const raw = JSON.stringify(patch);
  if (raw.length > MAX.patchBytes) return bad('PATCH_TOO_BIG', `patch 超过 ${MAX.patchBytes} 字节`);
  const out = {};
  if (typeof patch.enabled === 'boolean') out.enabled = patch.enabled;
  if (patch.tools && typeof patch.tools === 'object' && !Array.isArray(patch.tools)) {
    const tools = {};
    for (const [k, v] of Object.entries(patch.tools)) {
      if (typeof v === 'boolean') tools[k] = v;
    }
    if (Object.keys(tools).length) out.tools = tools;
  }
  for (const group of ['wake', 'send', 'wait']) {
    if (patch[group] && typeof patch[group] === 'object' && !Array.isArray(patch[group])) {
      out[group] = patch[group];
    }
  }
  if (!Object.keys(out).length) return bad('EMPTY_PATCH', 'patch 里没有可应用的字段');
  return { ok: true, payload: out };
}

/**
 * Apply one QQ channel write.
 *
 * @param {{settings:object, body:object, request:Function, auditFile:string}} args
 */
export async function apply({ settings, body, request, auditFile }) {
  if (!request) return bad('NO_REQUEST', '缺少桥接请求器');
  const op = String(body?.op || '');
  const at = new Date().toISOString();

  const done = (result, payload) => {
    audit(auditFile, { at, op, ok: result.ok !== false, code: result.code || '', ...summarize(body), payload });
    return { ...result, op, audit: !!auditFile };
  };

  if (op === 'mode') {
    const mode = String(body.mode || '').trim();
    if (!mode || mode.length > MAX.mode) return done(bad('BAD_MODE', 'mode 不能为空且不超过 32 字'), {});
    const payload = { mode };
    if (body.closedAgentPreset !== undefined) payload.closedAgentPreset = String(body.closedAgentPreset || '').slice(0, MAX.role);
    const r = await request(settings, '/api/mode', { method: 'POST', body: payload });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, payload);
  }

  if (op === 'role') {
    const role = body.role === null ? null : String(body.role || '').trim();
    if (role !== null && (!role || role.length > MAX.role)) return done(bad('BAD_ROLE', '角色名不能为空且不超过 64 字'), {});
    const r = await request(settings, '/api/role', { method: 'POST', body: { role } });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, { role });
  }

  if (op === 'role-mode') {
    const mode = String(body.mode || '');
    if (!['silent', 'active'].includes(mode)) return done(bad('BAD_ROLE_MODE', 'role-mode 只能是 silent 或 active'), {});
    const r = await request(settings, '/api/role-mode', { method: 'POST', body: { mode } });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, { mode });
  }

  if (op === 'security') {
    const payload = {};
    if (typeof body.interceptNotify === 'boolean') payload.interceptNotify = body.interceptNotify;
    if (body.rehardenStateDir === true) payload.rehardenStateDir = true;
    if (!Object.keys(payload).length) return done(bad('BAD_SECURITY', '没有可应用的安全字段'), {});
    const r = await request(settings, '/api/security', { method: 'POST', body: payload });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, payload);
  }

  if (op === 'whitelist') {
    const v = validateWhitelist(body);
    if (!v.ok) return done(v, {});
    const r = await request(settings, '/api/whitelist', { method: 'POST', body: v.payload });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, v.payload);
  }

  if (op === 'socialV2') {
    const v = validateSocialV2(body);
    if (!v.ok) return done(v, {});
    const r = await request(settings, '/api/socialV2/config', { method: 'POST', body: v.payload });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, v.payload);
  }

  if (op === 'test-send') {
    const kind = body.kind === 'private' ? 'private' : 'group';
    const id = Number(body.id);
    const message = String(body.message || '').trim();
    if (!Number.isFinite(id) || id <= 0) return done(bad('BAD_TARGET', '目标 id 无效'), {});
    if (!message) return done(bad('BAD_MESSAGE', '消息不能为空'), {});
    if (message.length > MAX.message) return done(bad('MESSAGE_TOO_LONG', '消息超过 500 字'), {});
    if (String(body.confirmText || '') !== '确认发送') {
      return done(bad('CONFIRM_REQUIRED', '测试发送需要二次确认（confirmText=确认发送）'), {});
    }
    const r = await request(settings, '/api/test-send', { method: 'POST', body: { kind, id, message } });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, { kind, id });
  }

  if (op === 'restart') {
    if (String(body.confirmText || '') !== '确认重启') {
      return done(bad('CONFIRM_REQUIRED', '重启桥接需要二次确认（confirmText=确认重启）'), {});
    }
    const r = await request(settings, '/api/restart', { method: 'POST', body: {} });
    return done(r.ok ? { ok: true, data: r.data } : { ok: false, code: r.code, error: r.error }, {});
  }

  return done(bad('UNKNOWN_OP', `未知写操作：${op || '(空)'}`), {});
}

export const QQ_WRITE_OPS = ['mode', 'role', 'role-mode', 'security', 'whitelist', 'socialV2', 'test-send', 'restart'];
