// 回归：dsmp_memory_* 工具的回传值必须是「无损 JSON」。
//
// 背景（2026-12-04，DSMP 脱桥接单独使用）：dsmp_memory_write 正常写入返回
//   tool "dsmp_memory_write" returned invalid output: value is not lossless JSON
// 而 dryRun=true 能过——校验与落盘都正常，坏在回传的 fact 带了
// `supportDays: undefined`（longterm.mjs materialize 的产物）。DSH 的
// snapshotJsonValue 要求 JSON.stringify 前后完全一致，一个 undefined 的键就
// 让整次调用判为 invalid output；window 工具的 `nextOffset: undefined` 同理。
//
// 这里按 DSH 的规则断言：普通对象/数组、数字有限且非 -0、没有 undefined /
// function / symbol / Date / 类实例 / 循环引用，且 JSON 往返后 deepEqual。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { configureTools, registerMemoryTools } from '../lib/tools.js';
import { windowRoot } from '../vendor/memory/src/window.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VENDOR = path.join(ROOT, 'vendor', 'memory', 'src');
const SESSION = 'session-lossless-probe';

configureTools({ vendorDir: VENDOR });

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-lossless-'));
}

function setup(overrides = {}) {
  const registered = [];
  const ctx = {
    tools: {
      register(definition) {
        registered.push(definition);
        return () => {};
      }
    }
  };
  const dir = overrides.dir || tmpDir();
  registerMemoryTools({
    ctx,
    dir: () => dir,
    canWrite: overrides.canWrite || (() => true),
    ownerKey: () => 'private:10001',
    attachments: null,
    logger: () => {},
    ...overrides
  });
  return { dir, byName: new Map(registered.map((def) => [def.name, def])) };
}

/** 按 DSH snapshotJsonValue 的规则列出违规点。 */
function losslessViolations(value) {
  const out = [];
  const seen = new Set();
  const walk = (v, p) => {
    if (v === null) return;
    const t = typeof v;
    if (t === 'string' || t === 'boolean') return;
    if (t === 'number') {
      if (!Number.isFinite(v) || Object.is(v, -0)) out.push(`${p} 不是有限 JSON 数字：${String(v)}`);
      return;
    }
    if (t !== 'object') {
      out.push(`${p} 是 ${t}`);
      return;
    }
    if (Array.isArray(v)) {
      if (seen.has(v)) {
        out.push(`${p} 是循环引用`);
        return;
      }
      seen.add(v);
      v.forEach((item, i) => walk(item, `${p}[${i}]`));
      seen.delete(v);
      return;
    }
    if (Object.getPrototypeOf(v) !== Object.prototype) {
      out.push(`${p} 不是普通对象（${Object.prototype.toString.call(v)}）`);
      return;
    }
    if (seen.has(v)) {
      out.push(`${p} 是循环引用`);
      return;
    }
    seen.add(v);
    for (const key of Object.keys(v)) walk(v[key], `${p}.${key}`);
    seen.delete(v);
  };
  walk(value, 'value');
  return out;
}

function assertLossless(label, value) {
  const violations = losslessViolations(value);
  assert.deepEqual(violations, [], `${label} 不是无损 JSON：\n${violations.join('\n')}`);
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value, `${label} JSON 往返后不一致`);
}

test('无损 JSON：write 正式写入（原先报 value is not lossless JSON）', async () => {
  const { dir, byName } = setup();
  const res = await byName.get('dsmp_memory_write').execute({
    value: '无损序列化回归探针',
    text: '探针细节：这条只用来验证回传结果能过 DSH 的无损 JSON 校验。',
    slot: 'note'
  });
  assert.equal(res.ok, true, res.error || '写入应成功');
  assert.equal(res.action, 'created');
  assert.ok(res.fact && res.fact.id, '应回传事实卡');
  assertLossless('dsmp_memory_write 结果', res);

  // 落盘必须真的发生了：事件流里有这条 fact。
  const rows = fs.readFileSync(path.join(dir, 'state', 'longterm.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  assert.ok(rows.some((ev) => ev.ev === 'fact' && ev.id === res.fact.id), '落盘事件缺失');
});

test('无损 JSON：dryRun 仍只回校验结果', async () => {
  const { dir, byName } = setup();
  const res = await byName.get('dsmp_memory_write').execute({ value: 'dry-run 不落盘', dryRun: true });
  assert.equal(res.ok, true);
  assert.equal(res.dryRun, true);
  assertLossless('dryRun 结果', res);
  assert.equal(fs.existsSync(path.join(dir, 'state', 'longterm.jsonl')), false, 'dryRun 不应落盘');
});

test('无损 JSON：edit 回传 before/after', async () => {
  const { byName } = setup();
  const write = await byName.get('dsmp_memory_write').execute({ value: '改前的一条事实', slot: 'pref' });
  assert.equal(write.ok, true);
  const res = await byName.get('dsmp_memory_edit').execute({ id: write.fact.id, value: '改后的一条事实' });
  assert.equal(res.ok, true, res.error || '编辑应成功');
  assert.deepEqual(res.before.value, '改前的一条事实');
  assert.deepEqual(res.after.value, '改后的一条事实');
  assertLossless('dsmp_memory_edit 结果', res);
});

test('无损 JSON：todo list 带任务项', async () => {
  const { byName } = setup();
  const write = await byName.get('dsmp_memory_write').execute({
    value: '明天要交实验报告',
    text: '明天要交实验报告，别忘。'
  });
  assert.equal(write.ok, true);
  const res = await byName.get('dsmp_memory_todo').execute({ action: 'list' });
  assert.equal(res.ok, true);
  assert.ok(res.total >= 1, `应识别出一条待办（实际 ${res.total}）`);
  assertLossless('dsmp_memory_todo 结果', res);
});

test('无损 JSON：window 没有下一页时 nextOffset 不能是 undefined', async () => {
  const { dir, byName } = setup();
  fs.mkdirSync(path.join(windowRoot(dir), SESSION), { recursive: true });
  fs.writeFileSync(path.join(windowRoot(dir), SESSION, 'turns.jsonl'), JSON.stringify({
    turn: 1,
    at: Date.now(),
    userRaw: { text: '主人当时说的话' },
    spoken: [{ text: '她当时发出去的话' }],
    reply: { text: '她当时的想法' }
  }) + '\n', 'utf8');

  const res = await byName.get('dsmp_memory_window').execute({ sessionId: SESSION });
  assert.equal(res.ok, true, res.error || 'window 应成功');
  assert.equal(res.total, 1);
  assert.match(res.text, /主人当时说的话/);
  assertLossless('dsmp_memory_window 结果', res);
});
