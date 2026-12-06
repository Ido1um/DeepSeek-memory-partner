// 记忆文件导入与整理（2.3.3）。
//
// 定位：把用户已有的「记忆文件」（DSMP 导出 JSON / txt / md / longterm.jsonl）解析成
// 候选事实，先用规则去重/查冲突，再用模型补同义合并、分类与拆分，最后在面板里
// 预览确认、逐条写入、按批次撤销。全程本地解析；模型只看候选条目，不看整份文件。
//
// 与既有「一键换机」的区别：换机是整目录替换（机器迁移），本模块是向现有记忆库
// 合并导入（不覆盖、可撤销、带来源）。

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import * as lt from '../vendor/memory/src/longterm.mjs';
import * as projection from '../vendor/memory/src/projection.mjs';
import { requestModel } from '../vendor/memory/src/model.mjs';

export const IMPORT_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxEntries: 2000,
  maxValueChars: 200,
  batchSize: 25,
  maxBatches: 80,
  modelTimeoutMs: 60000,
};

export const IMPORT_STATUSES = ['new', 'duplicate', 'conflict', 'skip'];

const MODEL_SYSTEM = [
  '你是记忆整理器。输入是用户从旧记忆文件里解析出的候选条目（JSON），以及现有的长期事实摘要。',
  '任务：把候选条目整理成干净的事实。只允许三条操作：',
  '1) add：新增一条事实（补 about/topic/kind，或把一段话拆成多条）；',
  '2) merge：与现有事实或同批候选重复，合并到目标；',
  '3) skip：寒暄、一次性信息、没有长期价值的内容。',
  '如果同一属性出现不同值，标 conflict，并把 mergeInto 设成摘要里那条冲突事实的 id（h- 开头），不要自己选一个。',
  '绝不补充原文里没有的信息；不改写用户原意；不确定就 skip。',
  '只输出 JSON 数组，不要解释。每项字段：{i, op:"add"|"merge"|"skip"|"conflict", value?, about?, topic?, kind?, mergeInto?, reason}。',
  'about 用简短名词（人/宠物/地点/物件/项目），topic 用属性名（生日/口味/称呼/住址/工作/计划…），kind 取 fact|pref|plan|event|note。',
].join('\n');

// ── 基础工具 ────────────────────────────────────────────────────────────────

function decodeBuffer(buf) {
  let text = buf.toString('utf8');
  if (text.includes('\uFFFD')) {
    try {
      text = new TextDecoder('gbk').decode(buf);
    } catch {
      /* 保持 utf8 结果 */
    }
  }
  return text.replace(/^\uFEFF/, '');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function compact(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 值的去重键：全半角/空白/大小写归一。 */
function dedupeKey(value) {
  return compact(value).toLowerCase().replace(/[。！？!?，,、；;：:\s]/g, '');
}

export function normalizeValue(raw) {
  let value = compact(raw);
  value = value.replace(/^(请)?(记住|记一下|记下|帮我记住)[：:\s，,]*/u, '');
  value = value.replace(/^[「『“"']|[」』”"']$/g, '').trim();
  if (value.length > IMPORT_LIMITS.maxValueChars) value = value.slice(0, IMPORT_LIMITS.maxValueChars);
  return value;
}

function sliceQuote(raw) {
  return compact(raw).slice(0, IMPORT_LIMITS.maxValueChars);
}

// ── 解析 ─────────────────────────────────────────────────────────────────────

function looksJsonl(text) {
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  if (!lines.length) return false;
  return lines.every((line) => {
    if (!line.startsWith('{')) return false;
    try {
      JSON.parse(line);
      return true;
    } catch {
      return false;
    }
  });
}

function paragraphsFromText(text, { markdown }) {
  const out = [];
  const lines = text.split(/\r?\n/);
  let buf = [];
  const flush = () => {
    const para = buf.join(' ').trim();
    if (para) out.push(para);
    buf = [];
  };
  for (const raw of lines) {
    let line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (markdown) {
      if (/^#{1,6}\s+/.test(line)) {
        flush();
        continue;
      }
      line = line.replace(/^>\s?/, '');
      if (/^\|.*\|$/.test(line)) {
        const cells = line.replace(/^\||\|$/g, '').split('|').map((s) => s.trim()).filter(Boolean);
        if (cells.length >= 2 && !cells.every((c) => /^[-: ]*$/.test(c))) {
          flush();
          out.push(`${cells[0]}：${cells.slice(1).join('，')}`);
        }
        continue;
      }
    }
    if (/^([-*+]|\d+[.)])\s+/.test(line)) {
      flush();
      out.push(line.replace(/^([-*+]|\d+[.)])\s+/, ''));
      continue;
    }
    // 记忆文件通常一行一条：上一行以未完标点结尾、或本行缩进/括号开头才算续行，
    // 否则每行独立成条（整段散文仍会被拆成多行，但比把两条事实粘成一条安全）。
    const prev = buf.length ? buf[buf.length - 1] : '';
    const continues = /[，,、；;：:（(]$/.test(prev) || /^[（(]/.test(line) || /^\s/.test(raw);
    if (prev && !continues) flush();
    buf.push(line);
  }
  flush();
  return out;
}

function entryFromObject(obj) {
  if (obj == null) return null;
  if (typeof obj === 'string') {
    const value = normalizeValue(obj);
    return value ? { value, text: value, ref: '', quote: sliceQuote(obj) } : null;
  }
  if (typeof obj !== 'object') return null;
  const raw = obj.value ?? obj.text ?? obj.content ?? obj.memory ?? '';
  const value = normalizeValue(raw);
  if (!value) return null;
  return {
    value,
    text: compact(obj.text || raw).slice(0, 400),
    about: compact(obj.about || obj.subject || ''),
    topic: compact(obj.topic || obj.slot || ''),
    kind: compact(obj.kind || obj.class || 'note'),
    tier: compact(obj.tier || ''),
    at: Number(obj.at || obj.saidAt || 0) || 0,
    ref: '',
    quote: sliceQuote(obj.quote || raw),
    sourceStatus: compact(obj.status || ''),
  };
}

/**
 * 解析记忆文件。
 * @returns {{format:string, entries:Array, skipped:number, warnings:string[]}}
 */
export function parseMemoryFile({ buffer, filename = '' } = {}) {
  if (!buffer || !buffer.length) {
    const err = new Error('文件是空的');
    err.code = 'DSMP_IMPORT_EMPTY';
    throw err;
  }
  if (buffer.length > IMPORT_LIMITS.maxBytes) {
    const err = new Error(`文件超过 ${IMPORT_LIMITS.maxBytes / 1024 / 1024} MB 上限`);
    err.code = 'DSMP_IMPORT_TOO_LARGE';
    throw err;
  }
  const text = decodeBuffer(buffer);
  const ext = path.extname(filename).toLowerCase();
  const trimmed = text.trim();
  const warnings = [];
  let skipped = 0;
  const entries = [];

  // 1) JSON / JSON 导出（.jsonl 留给下一段按行解析）
  if ((trimmed.startsWith('{') || trimmed.startsWith('[')) && ext !== '.jsonl') {
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      const err = new Error('JSON 解析失败，请确认文件完整');
      err.code = 'DSMP_IMPORT_BAD_JSON';
      throw err;
    }
    const list = Array.isArray(obj)
      ? obj
      : [].concat(
          Array.isArray(obj.facts) ? obj.facts : [],
          Array.isArray(obj.memories) ? obj.memories : [],
        );
    if (!list.length) {
      const err = new Error('JSON 里没有 facts/memories 数组');
      err.code = 'DSMP_IMPORT_FORMAT';
      throw err;
    }
    list.forEach((raw, i) => {
      const entry = entryFromObject(raw);
      if (!entry) {
        skipped += 1;
        return;
      }
      if (entry.sourceStatus && !/^(active|ok|valid|)$/i.test(entry.sourceStatus)) {
        skipped += 1;
        return;
      }
      entry.ref = `facts[${i}]`;
      entries.push(entry);
    });
    return { format: 'json-export', entries: entries.slice(0, IMPORT_LIMITS.maxEntries), skipped, warnings };
  }

  // 2) longterm.jsonl
  if (ext === '.jsonl' || looksJsonl(text)) {
    let lineNo = 0;
    for (const raw of text.split(/\r?\n/)) {
      lineNo += 1;
      const line = raw.trim();
      if (!line) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        skipped += 1;
        continue;
      }
      if (row?.ev !== 'fact') {
        skipped += 1;
        continue;
      }
      const entry = entryFromObject(row);
      if (!entry) {
        skipped += 1;
        continue;
      }
      entry.ref = `line:${lineNo}`;
      entries.push(entry);
    }
    return { format: 'jsonl', entries: entries.slice(0, IMPORT_LIMITS.maxEntries), skipped, warnings };
  }

  // 3) markdown / 纯文本
  const markdown = ext === '.md' || ext === '.markdown';
  const paras = paragraphsFromText(text, { markdown });
  paras.forEach((para, i) => {
    const entry = entryFromObject({ text: para });
    if (!entry) {
      skipped += 1;
      return;
    }
    entry.ref = `para:${i + 1}`;
    entries.push(entry);
  });
  if (!entries.length) {
    const err = new Error('没有解析出任何记忆条目，请确认文件内容');
    err.code = 'DSMP_IMPORT_EMPTY';
    throw err;
  }
  return { format: markdown ? 'markdown' : 'text', entries: entries.slice(0, IMPORT_LIMITS.maxEntries), skipped, warnings };
}

// ── 整理 ─────────────────────────────────────────────────────────────────────

function existingIndex(dir, now) {
  let facts = [];
  try {
    facts = lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir), now);
  } catch {
    facts = [];
  }
  const active = facts.filter((f) => !f.status || f.status === 'active');
  const byValue = new Map();
  const bySlot = new Map();
  for (const f of active) {
    const key = dedupeKey(f.value || f.text || '');
    if (key && !byValue.has(key)) byValue.set(key, f);
    if (f.about && f.topic) {
      const slot = `${compact(f.about)}|${compact(f.topic)}`;
      if (!bySlot.has(slot)) bySlot.set(slot, []);
      bySlot.get(slot).push(f);
    }
  }
  return { facts: active, byValue, bySlot };
}

function digestOf(facts) {
  return facts
    .slice()
    .sort((a, b) => (Number(b.lastAt) || 0) - (Number(a.lastAt) || 0))
    .slice(0, 80)
    .map((f) => ({ id: f.id, about: f.about || '', topic: f.topic || '', value: compact(f.value).slice(0, 60) }));
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function parseModelJson(text) {
  let body = String(text || '').trim();
  body = body.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = body.indexOf('[');
  const end = body.lastIndexOf(']');
  if (start < 0 || end <= start) return null;
  try {
    const arr = JSON.parse(body.slice(start, end + 1));
    return Array.isArray(arr) ? arr : null;
  } catch {
    return null;
  }
}

async function organizeWithModel({ items, facts, cfg, stats }) {
  const pending = items.filter((it) => it.status === 'new');
  if (!pending.length) return;
  const digest = digestOf(facts);
  for (const batch of chunk(pending, IMPORT_LIMITS.batchSize)) {
    const input = batch.map((it) => ({
      i: it.i,
      value: it.value,
      ...(it.about ? { about: it.about } : {}),
      ...(it.topic ? { topic: it.topic } : {}),
    }));
    const res = await requestModel({
      system: MODEL_SYSTEM,
      userContent: JSON.stringify({ existing: digest, items: input }),
      json: true,
      temperature: 0,
      timeoutMs: IMPORT_LIMITS.modelTimeoutMs,
      maxChars: 8000,
      caller: 'memory-import',
      ...(cfg?.model ? { model: cfg.model } : {}),
    });
    stats.modelCalls += 1;
    if (!res?.ok) {
      stats.modelError = res?.error || '模型不可用';
      continue;
    }
    const parsed = parseModelJson(res.text);
    if (!parsed) {
      stats.modelError = '模型输出不是合法 JSON';
      continue;
    }
    const byIndex = new Map(batch.map((it) => [it.i, it]));
    for (const row of parsed) {
      const it = byIndex.get(Number(row?.i));
      if (!it) continue;
      const op = String(row?.op || '');
      if (op === 'skip') {
        it.status = 'skip';
        it.reason = compact(row?.reason).slice(0, 80) || '模型判定无需保留';
        continue;
      }
      if (op === 'merge') {
        const target = Number(row?.mergeInto);
        if (Number.isFinite(target) && byIndex.has(target)) {
          it.status = 'duplicate';
          it.targetRef = target;
          it.reason = '同批条目重复，合并后保留';
        } else if (String(row?.mergeInto || '').startsWith('h-')) {
          it.status = 'duplicate';
          it.targetId = String(row.mergeInto);
          it.reason = '与现有事实重复';
        } else {
          it.status = 'skip';
          it.reason = '模型建议合并但没给出目标';
        }
        continue;
      }
      if (op === 'conflict') {
        it.status = 'conflict';
        it.about = compact(row?.about || it.about);
        it.topic = compact(row?.topic || it.topic);
        it.kind = compact(row?.kind || it.kind || 'note');
        if (String(row?.mergeInto || '').startsWith('h-')) it.targetId = String(row.mergeInto);
        it.reason = compact(row?.reason).slice(0, 80) || '与现有事实不一致';
        continue;
      }
      if (op === 'add') {
        const value = normalizeValue(row?.value || it.value);
        if (!value) continue;
        it.value = value;
        it.text = compact(row?.value || it.text || value).slice(0, 400);
        it.about = compact(row?.about || it.about);
        it.topic = compact(row?.topic || it.topic);
        it.kind = compact(row?.kind || it.kind || 'note');
        it.reason = compact(row?.reason).slice(0, 80);
        it.source = 'model';
      }
    }
  }
}

function finalize(items, existing, stats) {
  const seenNew = new Map();
  for (const it of items) {
    if (it.status === 'skip') continue;
    if (it.status === 'conflict') {
      if (!it.targetId && it.about && it.topic) {
        const slot = existing.bySlot.get(`${compact(it.about)}|${compact(it.topic)}`) || [];
        const clash = slot.find((f) => dedupeKey(f.value) !== dedupeKey(it.value));
        if (clash) it.targetId = clash.id;
      }
      if (!it.targetId) {
        it.status = 'skip';
        it.reason = '冲突没有对应目标，已跳过';
      }
      continue;
    }
    if (it.status === 'new') {
      const key = dedupeKey(it.value);
      if (!key) {
        it.status = 'skip';
        it.reason = '空条目';
        continue;
      }
      const dup = existing.byValue.get(key);
      if (dup) {
        it.status = 'duplicate';
        it.targetId = dup.id;
        it.reason = '与现有事实重复';
        continue;
      }
      const seen = seenNew.get(key);
      if (seen) {
        it.status = 'duplicate';
        it.targetRef = seen.i;
        it.reason = '同批条目重复';
        continue;
      }
      seenNew.set(key, it);
      if (it.about && it.topic) {
        const slot = existing.bySlot.get(`${compact(it.about)}|${compact(it.topic)}`) || [];
        const clash = slot.find((f) => dedupeKey(f.value) !== key);
        if (clash) {
          it.status = 'conflict';
          it.targetId = clash.id;
          it.reason = '与现有同属性事实的值不一致';
          continue;
        }
      }
    }
  }
  // 同批 duplicate 指向候选的，保留 targetRef 给前端展示；计数在 recount 里统一。
  stats.total = items.length;
}

function recount(stats, items) {
  const counts = { new: 0, duplicate: 0, conflict: 0, skip: 0 };
  for (const it of items) counts[it.status] = (counts[it.status] || 0) + 1;
  stats.new = counts.new;
  stats.duplicate = counts.duplicate;
  stats.conflict = counts.conflict;
  stats.skip = counts.skip;
}

/**
 * 规则 + 模型整理。
 * @param {{dir:string, entries:Array, cfg?:object, useModel?:boolean, now?:number}} args
 */
export async function organize({ dir, entries, cfg = {}, useModel = true, now = Date.now() }) {
  const existing = existingIndex(dir, now);
  const items = entries.map((entry, i) => ({
    i,
    value: normalizeValue(entry.value),
    text: entry.text || entry.value,
    about: entry.about || '',
    topic: entry.topic || '',
    kind: entry.kind || 'note',
    tier: entry.tier || 'general',
    at: Number(entry.at) || 0,
    ref: entry.ref || '',
    quote: entry.quote || '',
    status: 'new',
    targetId: '',
    targetRef: null,
    choice: '',
    reason: '',
    source: 'rule',
  }));
  for (const it of items) {
    if (!it.value) {
      it.status = 'skip';
      it.reason = '空条目';
      continue;
    }
    const dup = existing.byValue.get(dedupeKey(it.value));
    if (dup) {
      it.status = 'duplicate';
      it.targetId = dup.id;
      it.reason = '与现有事实重复';
    }
  }
  const stats = { total: items.length, new: 0, duplicate: 0, conflict: 0, skip: 0, modelCalls: 0, modelError: '' };
  if (useModel) {
    try {
      await organizeWithModel({ items, facts: existing.facts, cfg, stats });
    } catch (error) {
      stats.modelError = String(error?.message || error);
    }
  }
  finalize(items, existing, stats);
  recount(stats, items);
  return { items, stats };
}

// ── 写入 ─────────────────────────────────────────────────────────────────────

function batchesPath(dir) {
  return path.join(dir, 'state', 'import-batches.json');
}

function readBatches(dir) {
  const raw = lt.readJson(batchesPath(dir), { batches: [] });
  const db = Array.isArray(raw) ? { batches: raw } : raw && Array.isArray(raw.batches) ? raw : { batches: [] };
  // 修复历史重复 id（早期批次 id 直接复用 planId，同一文件重复导入会撞号）。
  const seen = new Set();
  let changed = false;
  for (const b of db.batches) {
    let id = String(b.id || '');
    let n = 2;
    while (seen.has(id)) {
      id = `${b.id}-r${n}`;
      n += 1;
      changed = true;
    }
    if (id !== b.id) b.id = id;
    seen.add(id);
  }
  if (changed) lt.writeJson(batchesPath(dir), db);
  return db;
}

function appendAudit(dir, row) {
  const file = path.join(dir, 'logs', 'memory-import-audit.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`, 'utf8');
}

function backupBeforeImport(dir, batchId) {
  const target = path.join(dir, 'backup', `import-${batchId}`);
  fs.mkdirSync(target, { recursive: true });
  const files = {
    longterm: lt.paths(dir).longterm,
    profile: path.join(dir, 'profile.md'),
    invalidated: lt.paths(dir).invalidated,
    batches: batchesPath(dir),
  };
  for (const [name, file] of Object.entries(files)) {
    try {
      if (fs.existsSync(file)) fs.copyFileSync(file, path.join(target, path.basename(file) || name));
    } catch {
      /* 单个文件备份失败不阻塞导入：longterm 本身的追加写不会破坏旧行 */
    }
  }
  return target;
}

function rebuildCard(dir, cfg) {
  try {
    if (cfg?.profile?.enabled === false) return null;
    return projection.writeProjectedCard(dir, cfg?.profile || {}, cfg?.time || {});
  } catch {
    return null;
  }
}

function importSource(source, item, batchId) {
  return {
    kind: 'import',
    file: source.file || '',
    sha256: source.sha256 || '',
    format: source.format || '',
    ref: item.ref || '',
    batch: batchId,
  };
}

/**
 * 把整理结果写入长期库（事件流，不物理覆盖），重建投影卡，并记批次。
 * @param {{dir:string, items:Array, source?:object, cfg?:object, batchId?:string}} args
 */
export function applyImport({ dir, items = [], source = {}, cfg = {}, batchId = '' } = {}) {
  if (!items.length) {
    const err = new Error('没有可导入的条目');
    err.code = 'DSMP_IMPORT_EMPTY';
    throw err;
  }
  const baseBatch = batchId || `imp-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex')}`;
  // 批次 id 必须每次导入唯一：同一文件重复导入会复用 planId，若直接沿用会覆盖旧批次记录。
  const existing = readBatches(dir);
  const batch = existing.batches.some((b) => b.id === baseBatch)
    ? `${baseBatch}-${Date.now().toString(36)}`
    : baseBatch;
  backupBeforeImport(dir, batch);
  const now = Date.now();
  const facts = lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir), now).filter((f) => !f.status || f.status === 'active');
  const byId = new Map(facts.map((f) => [f.id, f]));
  const ownerKey = String(cfg?.ownerKey || '');
  const ids = [];
  const counts = { new: 0, duplicate: 0, conflict: 0, skip: 0, errors: 0 };
  const written = [];
  const supersedes = [];

  for (const item of items) {
    const value = normalizeValue(item.value);
    if (!value) {
      counts.errors += 1;
      continue;
    }
    const status = String(item.status || 'new');
    if (status === 'skip') {
      counts.skip += 1;
      continue;
    }
    if (status === 'duplicate') {
      const target = byId.get(String(item.targetId || ''));
      if (target) {
        lt.appendEvent({
          ev: 'mention',
          id: target.id,
          at: now,
          key: target.key || ownerKey,
          text: `${value}（导入合并）`,
          quote: sliceQuote(item.quote || value),
          source: importSource(source, item, batch),
        }, dir);
      }
      counts.duplicate += 1;
      continue;
    }
    if (status === 'conflict') {
      const target = byId.get(String(item.targetId || ''));
      if (item.choice === 'overwrite' && target) {
        const previous = String(target.value || '');
        lt.appendEvent({
          ev: 'supersede',
          id: target.id,
          at: now,
          key: target.key || ownerKey,
          field: 'value',
          value,
          quote: sliceQuote(item.quote || value),
          previous,
          source: importSource(source, item, batch),
        }, dir);
        target.value = value;
        counts.conflict += 1;
        supersedes.push({ id: target.id, previous, value });
        written.push({ id: target.id, op: 'supersede' });
      } else if (item.choice === 'merge' && target) {
        lt.appendEvent({
          ev: 'mention',
          id: target.id,
          at: now,
          key: target.key || ownerKey,
          text: `${value}（导入合并）`,
          quote: sliceQuote(item.quote || value),
          source: importSource(source, item, batch),
        }, dir);
        counts.duplicate += 1;
      } else {
        counts.skip += 1;
      }
      continue;
    }
    if (status !== 'new') {
      counts.skip += 1;
      continue;
    }
    const fact = {
      ev: 'fact',
      id: lt.newId('h'),
      key: ownerKey,
      about: compact(item.about),
      pattern: compact(item.pattern || item.about),
      label: compact(item.label || ''),
      value,
      text: compact(item.text || value).slice(0, 400),
      quote: sliceQuote(item.quote || value),
      topic: compact(item.topic),
      class: compact(item.kind || 'note'),
      tier: item.tier === 'hard' ? 'hard' : 'general',
      I: item.tier === 'hard' ? 0.9 : 0.55,
      s: 7,
      hits: 1,
      lastAt: now,
      at: now,
      saidAt: Number(item.at) || now,
      origin: 'import',
      source: importSource(source, item, batch),
    };
    lt.appendEvent(fact, dir);
    ids.push(fact.id);
    counts.new += 1;
    written.push({ id: fact.id, op: 'add' });
  }

  const db = readBatches(dir);
  db.batches.push({
    id: batch,
    at: now,
    file: source.file || '',
    sha256: source.sha256 || '',
    format: source.format || '',
    counts,
    ids,
    supersedes,
    rolledBackAt: 0,
  });
  lt.writeJson(batchesPath(dir), db);
  appendAudit(dir, { t: now, op: 'apply', batch, file: source.file || '', sha256: source.sha256 || '', counts, ids });
  const card = rebuildCard(dir, cfg);
  return { ok: true, batchId: batch, ids, counts, card };
}

/**
 * 撤销一个导入批次：写作废墓碑（不物理删），重建卡。
 * @param {{dir:string, batchId:string, cfg?:object}} args
 */
export function rollbackBatch({ dir, batchId, cfg = {} } = {}) {
  const db = readBatches(dir);
  const batch = db.batches.find((b) => b.id === String(batchId || ''));
  if (!batch) {
    const err = new Error('找不到这个导入批次');
    err.code = 'DSMP_IMPORT_BATCH';
    throw err;
  }
  if (batch.rolledBackAt) return { ok: true, already: true, batchId: batch.id, ids: batch.ids };
  const now = Date.now();
  const sidecar = lt.readInvalidated(dir);
  const facts = lt.materialize(lt.readEvents(dir).rows, sidecar, now);
  const byId = new Map(facts.map((f) => [f.id, f]));
  // 先撤销本批次的覆盖：把被覆盖的值写回去（若之后又被改过，不擅自覆盖）。
  for (const s of batch.supersedes || []) {
    const fact = byId.get(String(s.id || ''));
    if (!fact) continue;
    if (String(fact.value) !== String(s.value)) continue;
    lt.appendEvent({
      ev: 'supersede',
      id: fact.id,
      at: now,
      key: fact.key || '',
      field: 'value',
      value: String(s.previous || ''),
      previous: String(fact.value || ''),
      reason: '撤销导入批次',
      source: { kind: 'import-rollback', batch: batch.id },
    }, dir);
    fact.value = String(s.previous || '');
  }
  for (const id of batch.ids || []) {
    const fact = byId.get(id);
    sidecar[id] = {
      at: now,
      by: 'import',
      reason: '撤销导入批次',
      snapshot: fact ? { value: fact.value || '', text: fact.text || '', about: fact.about || '', pattern: fact.pattern || '', tier: fact.tier || '', sig: fact.sig || '' } : null,
    };
  }
  lt.writeJson(lt.paths(dir).invalidated, sidecar);
  batch.rolledBackAt = now;
  lt.writeJson(batchesPath(dir), db);
  appendAudit(dir, { t: now, op: 'rollback', batch: batch.id, ids: batch.ids });
  const card = rebuildCard(dir, cfg);
  return { ok: true, batchId: batch.id, ids: batch.ids, card };
}

export function listBatches(dir) {
  const db = readBatches(dir);
  return db.batches
    .slice()
    .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
    .map((b) => ({ ...b, ids: undefined, idCount: (b.ids || []).length }));
}

export function importStatus(dir) {
  const db = readBatches(dir);
  const last = db.batches[db.batches.length - 1] || null;
  return {
    batches: db.batches.length,
    last: last ? { id: last.id, at: last.at, counts: last.counts, rolledBackAt: last.rolledBackAt } : null,
    dir,
  };
}

/** 供路由计算指纹（文件名+内容 hash 的稳定 id）。 */
export function planIdFor(buffer, filename = '') {
  return `plan-${sha256(buffer).slice(0, 12)}-${crypto.createHash('sha1').update(String(filename)).digest('hex').slice(0, 6)}`;
}

/** 文件内容 sha256（导入来源与幂等用）。 */
export function sha256Of(buffer) {
  return sha256(buffer);
}
