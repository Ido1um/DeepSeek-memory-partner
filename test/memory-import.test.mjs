// 2.3.3 记忆文件导入：解析、整理（规则）、写入、批次与撤销。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as lt from '../vendor/memory/src/longterm.mjs';
import {
  parseMemoryFile,
  organize,
  applyImport,
  rollbackBatch,
  listBatches,
  importStatus,
  planIdFor,
  sha256Of,
} from '../lib/memory-import.js';

function tmpDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-import-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const CFG = {
  ownerKey: 'private:10001',
  profile: { enabled: true, maxChars: 1200 },
  time: { enabled: false },
};

function valuesOf(dir) {
  return lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir), Date.now())
    .filter((f) => !f.status || f.status === 'active')
    .map((f) => f.value);
}

test('parseMemoryFile：md 列表 + 段落，标题与空行跳过', () => {
  const text = [
    '# 主人的记忆',
    '',
    '- 主人喜欢喝拿铁咖啡',
    '- 主人的生日是 3 月 5 日',
    '',
    '主人养了一只橘猫。',
    '',
    '第二段：主人住在杭州。',
  ].join('\n');
  const parsed = parseMemoryFile({ buffer: Buffer.from(text, 'utf8'), filename: 'memory.md' });
  assert.equal(parsed.format, 'markdown');
  assert.equal(parsed.entries.length, 4);
  assert.ok(parsed.entries.some((e) => e.value.includes('拿铁')));
  assert.ok(parsed.entries.some((e) => e.value.includes('杭州')));
  assert.ok(!parsed.entries.some((e) => e.value.includes('主人的记忆')));
});

test('parseMemoryFile：JSON 导出保留 about/topic/kind/at', () => {
  const payload = {
    version: 1,
    facts: [
      { value: '主人只喝美式', about: 'user', topic: '饮料', kind: 'pref', at: 1767225600000 },
      { text: '主人怕冷', subject: 'user', slot: '体质' },
    ],
    memories: ['主人喜欢下雨天'],
  };
  const parsed = parseMemoryFile({ buffer: Buffer.from(JSON.stringify(payload), 'utf8'), filename: 'export.json' });
  assert.equal(parsed.format, 'json-export');
  assert.equal(parsed.entries.length, 3);
  const first = parsed.entries.find((e) => e.value.includes('美式'));
  assert.equal(first.about, 'user');
  assert.equal(first.topic, '饮料');
  assert.equal(first.kind, 'pref');
  assert.equal(first.at, 1767225600000);
});

test('parseMemoryFile：jsonl 只收 fact 事件，其余计入 skipped', () => {
  const lines = [
    JSON.stringify({ ev: 'fact', id: 'h-1', value: '主人喜欢猫', about: 'user', topic: '宠物' }),
    JSON.stringify({ ev: 'mention', id: 'h-1', text: '又说了一次' }),
    'not json',
  ].join('\n');
  const parsed = parseMemoryFile({ buffer: Buffer.from(lines, 'utf8'), filename: 'longterm.jsonl' });
  assert.equal(parsed.format, 'jsonl');
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.skipped, 2);
});

test('applyImport：写入事实、重建卡、记批次；rollback 作废并重建卡', async (t) => {
  const dir = tmpDir(t);
  const buf = Buffer.from('- 主人喜欢喝拿铁咖啡\n- 主人的生日是 3 月 5 日\n', 'utf8');
  const parsed = parseMemoryFile({ buffer: buf, filename: 'memory.txt' });
  const planned = await organize({ dir, entries: parsed.entries, cfg: CFG, useModel: false });
  assert.equal(planned.stats.new, 2);

  const applied = applyImport({
    dir,
    items: planned.items,
    cfg: CFG,
    batchId: planIdFor(buf, 'memory.txt'),
    source: { file: 'memory.txt', sha256: sha256Of(buf), format: parsed.format },
  });
  assert.equal(applied.counts.new, 2);
  assert.equal(valuesOf(dir).length, 2);
  const profile = fs.readFileSync(path.join(dir, 'profile.md'), 'utf8');
  assert.ok(profile.includes('拿铁'));

  const batches = listBatches(dir);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].counts.new, 2);
  assert.equal(batches[0].rolledBackAt, 0);

  // 再导入同一份文件：全部判重复。
  const again = await organize({ dir, entries: parseMemoryFile({ buffer: buf, filename: 'memory.txt' }).entries, cfg: CFG, useModel: false });
  assert.equal(again.stats.duplicate, 2);

  const rolled = rollbackBatch({ dir, batchId: applied.batchId, cfg: CFG });
  assert.equal(rolled.ok, true);
  assert.equal(valuesOf(dir).length, 0);
  const card = fs.readFileSync(path.join(dir, 'profile.md'), 'utf8');
  assert.ok(!card.includes('拿铁'));
  assert.equal(importStatus(dir).last.rolledBackAt > 0, true);

  const twice = rollbackBatch({ dir, batchId: applied.batchId, cfg: CFG });
  assert.equal(twice.already, true);
});

test('organize：同属性不同值判冲突，重复值判重复', async (t) => {
  const dir = tmpDir(t);
  const first = parseMemoryFile({
    buffer: Buffer.from(JSON.stringify({ facts: [{ value: '主人只喝拿铁', about: 'user', topic: '饮料' }] }), 'utf8'),
    filename: 'a.json',
  });
  const firstPlan = await organize({ dir, entries: first.entries, cfg: CFG, useModel: false });
  const applied = applyImport({
    dir,
    items: firstPlan.items,
    cfg: CFG,
    source: { file: 'a.json', format: 'json-export' },
  });
  assert.equal(applied.counts.new, 1);

  const second = parseMemoryFile({
    buffer: Buffer.from(JSON.stringify({
      facts: [
        { value: '主人只喝美式', about: 'user', topic: '饮料' },
        { value: '主人只喝拿铁', about: 'user', topic: '饮料' },
      ],
    }), 'utf8'),
    filename: 'b.json',
  });
  const planned = await organize({ dir, entries: second.entries, cfg: CFG, useModel: false });
  assert.equal(planned.stats.conflict, 1);
  assert.equal(planned.stats.duplicate, 1);
  const conflict = planned.items.find((it) => it.status === 'conflict');
  assert.ok(conflict.targetId);
});

test('撤销覆盖：恢复被替换的旧值', (t) => {
  const dir = tmpDir(t);
  const first = applyImport({
    dir,
    items: [{ status: 'new', value: '我生日是 3 月 5 日', about: 'user', topic: '生日', kind: 'fact' }],
    cfg: CFG,
    source: { file: 'a.txt', format: 'text' },
  });
  const factId = first.ids[0];
  const applied = applyImport({
    dir,
    items: [{
      status: 'conflict',
      targetId: factId,
      value: '我生日是 3 月 6 日',
      about: 'user',
      topic: '生日',
      kind: 'fact',
      choice: 'overwrite',
    }],
    cfg: CFG,
    source: { file: 'b.txt', format: 'text' },
  });
  assert.equal(applied.counts.conflict, 1);
  const now = Date.now();
  const valueOf = (id) => lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir), now)
    .find((f) => f.id === id)?.value;
  assert.equal(valueOf(factId), '我生日是 3 月 6 日');
  assert.equal(valueOf(factId).includes('3 月 5 日'), false);

  rollbackBatch({ dir, batchId: applied.batchId, cfg: CFG });
  assert.equal(valueOf(factId), '我生日是 3 月 5 日');
  assert.equal(
    lt.readEvents(dir).rows.some((e) => e.ev === 'supersede' && e.source?.kind === 'import-rollback'),
    true,
  );
});

test('批次 id：同一 planId 重复导入不互相覆盖', (t) => {
  const dir = tmpDir(t);
  const a = applyImport({
    dir,
    items: [{ status: 'new', value: '我喜欢喝拿铁', about: 'user', topic: '饮料', kind: 'fact' }],
    cfg: CFG,
    batchId: 'plan-fixed',
    source: { file: 'x.txt', format: 'text' },
  });
  const b = applyImport({
    dir,
    items: [{ status: 'new', value: '我喜欢喝美式', about: 'user', topic: '咖啡', kind: 'fact' }],
    cfg: CFG,
    batchId: 'plan-fixed',
    source: { file: 'y.txt', format: 'text' },
  });
  assert.notEqual(a.batchId, b.batchId);
  assert.equal(listBatches(dir).length, 2);
  rollbackBatch({ dir, batchId: b.batchId, cfg: CFG });
  assert.equal(listBatches(dir).find((x) => x.id === b.batchId).rolledBackAt > 0, true);
  assert.equal(listBatches(dir).find((x) => x.id === a.batchId).rolledBackAt, 0);
});


