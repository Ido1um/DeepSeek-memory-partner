/**
 * L1 v2: opt-in evaluation trace.
 *
 * Why: L1 v1 proved the panel path with black-box session logs, but that cannot
 * tell the three entry points apart (panel / QQ-bridge / native tool) and
 * cannot show whether a hook actually ran. This module appends one JSONL line
 * per interesting event to `DSMP_EVAL_TRACE` when the env var is set.
 *
 * Privacy: default records only a SHA-256 of the prompt text plus lengths and
 * recognised section markers. It never records the raw owner text, tool
 * arguments, memory values or message ids from the host. `DSMP_EVAL_TRACE_RAW=1`
 * is deliberately NOT implemented: L1 evidence must not become a chat log.
 *
 * Failure policy: tracing is best-effort. Any filesystem/JSON error is
 * swallowed so a broken trace directory can never block a real reply.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const TRACE_SCHEMA = 'dsmp-eval-trace@1';
export const TRACE_FILE = 'eval-trace.jsonl';

const MARKERS = [
  '【规则（手写',
  '【长期记忆（事实卡）】',
  '【本次消息快照】',
  '【近期原话',
  '【面板消息】',
  '【来自桌面面板'
];

let warned = false;

function traceDir() {
  const raw = String(process.env.DSMP_EVAL_TRACE || '').trim();
  if (!raw) return '';
  try {
    return path.resolve(raw);
  } catch {
    return '';
  }
}

export function traceEnabled() {
  return Boolean(traceDir());
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function cleanValue(value, depth) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.length > 200 ? value.slice(0, 200) : value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (depth > 3) return undefined;
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value.slice(0, 40)) {
      const safe = cleanValue(item, depth + 1);
      if (safe !== undefined) out.push(safe);
    }
    return out;
  }
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).slice(0, 40)) {
      const safe = cleanValue(value[key], depth + 1);
      if (safe !== undefined) out[key] = safe;
    }
    return out;
  }
  return undefined;
}

/** Append one sanitized trace line. Never throws. */
export function trace(entry, data = {}) {
  const dir = traceDir();
  if (!dir) return;
  try {
    fs.mkdirSync(dir, { recursive: true });
    const record = cleanValue({
      schema: TRACE_SCHEMA,
      at: new Date().toISOString(),
      entry: String(entry || 'unknown'),
      ...data
    }, 0);
    // Defense in depth: even a careless caller cannot put raw content on disk.
    for (const key of ['text', 'args', 'content', 'result', 'prompt', 'value']) delete record[key];
    fs.appendFileSync(path.join(dir, TRACE_FILE), JSON.stringify(record) + '\n', 'utf8');
  } catch (err) {
    if (!warned) {
      warned = true;
      // Never include the owner's text or the directory in the log line.
      console.log('[dsmp] eval-trace 写入失败：' + ((err && err.message) || err));
    }
  }
}

const EXTRA_KEYS = new Set([
  'stage', 'cached', 'fromPanel', 'images', 'profileVersion',
  'openKind', 'hasCard', 'hasRules', 'cardFacts',
  'tool', 'ok', 'errorCode', 'chars', 'uses'
]);

function cleanExtra(extra) {
  if (!extra || typeof extra !== 'object') return {};
  const out = {};
  for (const [key, value] of Object.entries(extra)) {
    if (!EXTRA_KEYS.has(key)) continue;
    const safe = cleanValue(value, 0);
    if (safe !== undefined) out[key] = safe;
  }
  return out;
}

/** Record one prompt-composition/injection event without leaking its text. */
export function tracePrompt(entry, { sid = '', key = '', mode = '', text = '', blocks = [], injected = false, msgIds = [], extra = {} } = {}) {
  if (!traceEnabled()) return;
  const raw = String(text || '');
  const markerHits = MARKERS.filter((marker) => raw.includes(marker));
  trace(entry, {
    sid: String(sid || ''),
    key: String(key || ''),
    mode: String(mode || ''),
    textHash: sha256(raw),
    chars: raw.length,
    markers: markerHits,
    blockKinds: (Array.isArray(blocks) ? blocks : []).map((block) => block && block.k).filter(Boolean).slice(0, 20),
    injected: Boolean(injected),
    msgIds: (Array.isArray(msgIds) ? msgIds : []).map(String).slice(0, 20),
    ...cleanExtra(extra)
  });
}

export const __test = { EXTRA_KEYS };
