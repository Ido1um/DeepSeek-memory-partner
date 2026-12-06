// 2.3.3 S1/S2 回归：作废后卡面即时重建、属性纠正默认写入 supersede。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryEngine } from '../vendor/memory/src/engine.mjs';
import { createNullHost } from '../vendor/memory/src/host.mjs';
import { clearConfigCache } from '../vendor/memory/src/config.mjs';
import * as store from '../vendor/memory/src/store.mjs';
import * as lt from '../vendor/memory/src/longterm.mjs';

const KEY = 'private:10001';
const T0 = Date.parse('2026-03-02T10:00:00+08:00');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-s1s2-'));
  const dir = path.join(root, 'data');
  const cfgFile = path.join(root, 'config.json');
  fs.writeFileSync(cfgFile, JSON.stringify({
    ownerQQ: '10001',
    memory: {
      enabled: true,
      dir,
      windowDays: 7,
      dailyAt: '23:00',
      summary: { enabled: false },
      profile: { enabled: true, maxChars: 1500 },
      scoring: { mode: 'write' },
      extract: { enabled: false },
      entryExtract: { enabled: false },
      episode: { build: false, summarize: false },
      review: { enabled: false },
    },
  }), 'utf8');
  process.env.QQ_MEMORY_DIR = dir;
  process.env.QQ_MEMORY_CONFIG = cfgFile;
  clearConfigCache();
  store.clearConfigCache();
  const host = createNullHost({ ownerKey: KEY });
  const engine = createMemoryEngine({ host });
  t.after(() => {
    delete process.env.QQ_MEMORY_DIR;
    delete process.env.QQ_MEMORY_CONFIG;
    clearConfigCache();
    store.clearConfigCache();
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, dir, engine };
}

test('S2：同一属性第二次说不同值，默认写 supersede，卡面更新', async (t) => {
  const { engine } = setup(t);
  store.noteSession(KEY, 'session-a', T0);
  engine.onInbound(KEY, '我生日是 3 月 5 日', { ts: T0 });
  await engine.runDailyMaintenance(T0 + 13 * 3600_000, { force: true });
  const first = engine.composePrompt(KEY, 'session-a', '在吗');
  assert.match(first.text, /3 月 5 日/);

  engine.onInbound(KEY, '我生日是 3 月 6 日', { ts: T0 + 1000 });
  await engine.runDailyMaintenance(T0 + 14 * 3600_000, { force: true });
  const second = engine.composePrompt(KEY, 'session-b', '在吗');
  assert.match(second.text, /3 月 6 日/);
  assert.ok(!second.text.includes('3 月 5 日'));
});

test('S1：面板写了作废账本后，下一次 compose 前卡面即时重建、旧值不再注入', async (t) => {
  const { dir, engine } = setup(t);
  store.noteSession(KEY, 'session-a', T0);
  engine.onInbound(KEY, '我生日是 3 月 5 日', { ts: T0 });
  await engine.runDailyMaintenance(T0 + 13 * 3600_000, { force: true });
  const before = engine.composePrompt(KEY, 'session-a', '在吗');
  assert.match(before.text, /3 月 5 日/);

  // 模拟面板进程的 invalidateFact：只写 sidecar（不碰卡）。
  const rows = lt.readEvents(dir).rows.filter((row) => row.ev === 'fact');
  assert.ok(rows.length >= 1);
  const sidecar = Object.fromEntries(rows.map((row) => [row.id, { at: Date.now(), by: 'panel', reason: '测试作废' }]));
  const sidecarFile = path.join(dir, 'state', 'facts-invalidated.json');
  fs.mkdirSync(path.dirname(sidecarFile), { recursive: true });
  fs.writeFileSync(sidecarFile, JSON.stringify(sidecar), 'utf8');
  // 保证账本 mtime 晚于卡面，命中 cross-process 兜底。
  const later = new Date(Date.now() + 2000);
  fs.utimesSync(sidecarFile, later, later);

  const after = engine.composePrompt(KEY, 'session-b', '在吗');
  assert.ok(!after.text.includes('3 月 5 日'));
});
