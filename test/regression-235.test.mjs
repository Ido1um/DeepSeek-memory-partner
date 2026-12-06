// 2.3.5 记忆引擎回归：S1 / F05 / F10 / F15 / S3（自包含，不碰真实数据目录）。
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
import * as win from '../vendor/memory/src/window.mjs';
import * as inv from '../vendor/memory/src/invalidate.mjs';
import { classify } from '../vendor/memory/src/scoring-runner.mjs';

const KEY = 'private:10001';
const T0 = Date.parse('2026-03-02T10:00:00+08:00');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-235-'));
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
  const engine = createMemoryEngine({ host: createNullHost({ ownerKey: KEY }) });
  t.after(() => {
    delete process.env.QQ_MEMORY_DIR;
    delete process.env.QQ_MEMORY_CONFIG;
    clearConfigCache();
    store.clearConfigCache();
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, dir, engine };
}

function activeFacts(dir) {
  return lt.openIndex(dir).facts().filter((f) => f.status === 'active');
}

test('S1：作废/恢复后下一次 compose 立即用新卡，不依赖 sidecar/card 的 mtime', async (t) => {
  const { dir, engine } = setup(t);
  store.noteSession(KEY, 'session-a', T0);
  engine.onInbound(KEY, '我喜欢喝拿铁', { ts: T0 });
  await engine.runDailyMaintenance(T0 + 13 * 3600_000, { force: true });
  const before = engine.composePrompt(KEY, 'session-a', '我平时喝什么');
  assert.match(before.text, /拿铁/);

  const fact = activeFacts(dir).find((f) => String(f.value || '').includes('拿铁'));
  assert.ok(fact, '先要有一条拿铁事实');
  const out = inv.invalidateFact({ id: fact.id, reason: '回归测试作废', by: 'test', now: T0 + 24 * 3600_000 });
  assert.equal(out.ok, true);

  // 故意把作废账本的 mtime 改到很久以前：旧实现「严格等 mtime」会漏刷，这里必须仍然生效。
  const sidecar = path.join(dir, 'state', 'facts-invalidated.json');
  const ancient = new Date('2000-01-01T00:00:00Z');
  fs.utimesSync(sidecar, ancient, ancient);

  const afterInvalid = engine.composePrompt(KEY, 'session-b', '我平时喝什么');
  assert.ok(!afterInvalid.text.includes('拿铁'), '作废后下一次 compose 不得再注入旧值');

  const back = inv.reinstateFact({ id: fact.id, reason: '回归测试恢复', by: 'test', now: T0 + 25 * 3600_000 });
  assert.equal(back.ok, true);
  const afterReinstate = engine.composePrompt(KEY, 'session-c', '我平时喝什么');
  assert.match(afterReinstate.text, /拿铁/, '恢复后下一次 compose 要重新注入');
});

test('F05：supersede 纠正后下一次 compose 立即用新值（不等日终）', async (t) => {
  const { dir, engine } = setup(t);
  store.noteSession(KEY, 'session-a', T0);
  engine.onInbound(KEY, '我生日是 3 月 5 日', { ts: T0 });
  await engine.runDailyMaintenance(T0 + 13 * 3600_000, { force: true });
  const first = engine.composePrompt(KEY, 'session-a', '在吗');
  assert.match(first.text, /3 月 5 日/);

  // 属性纠正：不加日终，紧接着 compose 必须立刻看到新值。
  engine.onInbound(KEY, '我生日是 3 月 6 日', { ts: T0 + 14 * 3600_000 });
  const superseded = lt.readEvents(dir).rows.filter((row) => row.ev === 'supersede');
  assert.ok(superseded.length >= 1, '属性纠正应写 supersede 事件');

  const second = engine.composePrompt(KEY, 'session-b', '在吗');
  assert.match(second.text, /3 月 6 日/, 'supersede 后下一次 compose 必须立即是新值');
  assert.ok(!second.text.includes('3 月 5 日'), '旧值不得继续注入');
  assert.equal(activeFacts(dir).length, 1, '纠正后仍应只有一条生日事实');
});

test('F10：同一 itemId 重放完全幂等（不新增 mention、不加 hits、不重复事件）', async (t) => {
  const { dir, engine } = setup(t);
  store.noteSession(KEY, 'session-a', T0);
  const r1 = engine.onInbound(KEY, '我喜欢喝拿铁', { ts: T0, itemId: 'f10-1' });
  assert.equal(r1.added.length, 1);

  const hitsOf = () => {
    const f = activeFacts(dir).find((x) => String(x.value || '').includes('拿铁'));
    return f ? f.hits : 0;
  };
  const eventsOf = (ev) => lt.readEvents(dir).rows.filter((row) => row.ev === ev);

  assert.equal(hitsOf(), 1);
  const r2 = engine.onInbound(KEY, '我喜欢喝拿铁', { ts: T0, itemId: 'f10-1' });
  assert.equal(r2.added.length, 0, '重放不得新增事实');
  assert.equal(r2.mentioned.length, 0, '重放不得新增 mention');
  assert.equal(hitsOf(), 1, '重放不得加 hits');
  assert.equal(eventsOf('mention').length, 0, '重放不得写 mention 事件');

  // 再放一次（同 itemId、稍晚时间）也必须幂等。
  const r3 = engine.onInbound(KEY, '我喜欢喝拿铁', { ts: T0 + 1000, itemId: 'f10-1' });
  assert.equal(r3.mentioned.length, 0);
  assert.equal(hitsOf(), 1);
  assert.equal(eventsOf('mention').length, 0);

  // 新 messageId 才记 mention / hits。
  const r4 = engine.onInbound(KEY, '我喜欢喝拿铁', { ts: T0 + 2000, itemId: 'f10-2' });
  assert.equal(r4.mentioned.length, 1);
  assert.equal(hitsOf(), 2);
  assert.equal(eventsOf('mention').length, 1);
  assert.equal(eventsOf('fact').length, 1);
});

test('F15：同一 turnId 的 finishTurn 重放只落一行；新 turnId 正常追加', async (t) => {
  const { dir } = setup(t);
  const sid = 'session-bench-f15';
  const turn = (turnId, at) => {
    win.beginTurn({ source: 'panel', turnId, key: KEY, sessionId: sid, userRaw: '看这张图', msgIds: ['f15-img'], mediaRefs: [{ kind: 'image', sha1: 'c'.repeat(40), mime: 'image/png' }], at });
    return win.finishTurn({ dir, key: KEY, sessionId: sid, reply: '好' });
  };

  const first = turn('f15-t1', T0);
  assert.equal(win.readTurns(dir, sid).length, 1);
  const replay = turn('f15-t1', T0 + 60_000);
  assert.equal(replay.skipped, 'duplicate-turn');
  assert.equal(win.readTurns(dir, sid).length, 1, '同 turnId 重放不得追加第二行');
  assert.equal(win.readTurns(dir, sid)[0].turnId, 'f15-t1');

  const next = turn('f15-t2', T0 + 120_000);
  assert.ok(next.turn > first.turn);
  assert.equal(win.readTurns(dir, sid).length, 2);
});

test('S3：相对日期/待办窗口用传入 ts，不用进程 Date.now', async (t) => {
  const { dir, engine } = setup(t);
  // 2026-03-02 说「4 月 10 日」，必须按 2026 年算（旧实现按进程时 2026-12-05 会算成 2027-04-10）。
  const said = Date.parse('2026-03-02T10:02:00+08:00');
  const r = classify('4 月 10 日要交数学报告', undefined, { now: said });
  const cand = r.candidates.find((x) => x.due);
  assert.ok(cand, '应识别成待办');
  assert.equal(cand.due, '2026-04-10');

  store.noteSession(KEY, 'session-a', said);
  engine.onInbound(KEY, '4 月 10 日要交数学报告', { ts: said, itemId: 's3-1' });
  const fact = lt.readEvents(dir).rows
    .filter((row) => row.ev === 'fact')
    .find((row) => String(row.due || '') !== '');
  assert.ok(fact, '入站应落一条带 due 的待办事实');
  assert.equal(fact.due, '2026-04-10');
});
