import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { shouldProactiveWake, countFreshUnread } from '../components/DSH-QQ-bridge/src/proactive-wake.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRIDGE = readFileSync(path.join(ROOT, 'components', 'DSH-QQ-bridge', 'src', 'bridge.js'), 'utf8');

const IDLE = 15 * 60 * 1000;

test('什么都没有：不唤醒（旧逻辑靠掷骰子会叫醒她，2.3.9 必须跳过）', () => {
  const verdict = shouldProactiveWake({ unreadCount: 0, pendingThoughts: 0, idleMs: 3 * IDLE, hour: 14 });
  assert.deepEqual(verdict, { wake: false, reason: 'nothing' });
});

test('有未读：唤醒，理由是 unread', () => {
  const verdict = shouldProactiveWake({ unreadCount: 2, pendingThoughts: 0, idleMs: 0, hour: 14 });
  assert.deepEqual(verdict, { wake: true, reason: 'unread' });
});

test('有未读时不受空闲阈值限制（刚来的消息也要兜底叫醒）', () => {
  const verdict = shouldProactiveWake({ unreadCount: 1, pendingThoughts: 0, idleMs: 5_000, idleThresholdMs: IDLE, hour: 14 });
  assert.equal(verdict.wake, true);
  assert.equal(verdict.reason, 'unread');
});

test('有想说且安静够久：唤醒，理由是 pendingThought', () => {
  const verdict = shouldProactiveWake({ unreadCount: 0, pendingThoughts: 1, idleMs: IDLE + 1, idleThresholdMs: IDLE, hour: 14 });
  assert.deepEqual(verdict, { wake: true, reason: 'pendingThought' });
});

test('有想说但刚聊完（未到空闲阈值）：不唤醒', () => {
  const verdict = shouldProactiveWake({ unreadCount: 0, pendingThoughts: 1, idleMs: 60_000, idleThresholdMs: IDLE, hour: 14 });
  assert.deepEqual(verdict, { wake: false, reason: 'nothing' });
});

test('夜间（23–8 点）不主动查岗', () => {
  for (const hour of [23, 0, 3, 7]) {
    const verdict = shouldProactiveWake({ unreadCount: 0, pendingThoughts: 2, idleMs: 10 * IDLE, hour });
    assert.deepEqual(verdict, { wake: false, reason: 'night' }, `hour=${hour}`);
  }
  const day = shouldProactiveWake({ unreadCount: 0, pendingThoughts: 1, idleMs: 10 * IDLE, hour: 8 });
  assert.equal(day.wake, true, '8 点起应恢复');
});

test('会话正忙：不唤醒', () => {
  const verdict = shouldProactiveWake({ unreadCount: 3, pendingThoughts: 1, idleMs: 10 * IDLE, busy: true, hour: 14 });
  assert.deepEqual(verdict, { wake: false, reason: 'busy' });
});

test('bridge 的主动检查已改用硬判据，不再掷骰子', () => {
  assert.match(BRIDGE, /import \{ shouldProactiveWake, countFreshUnread \} from '\.\/proactive-wake\.mjs';/);
  const fn = BRIDGE.slice(BRIDGE.indexOf('function scheduleProactiveCheckV2'));
  const body = fn.slice(0, fn.indexOf('function clearSocialV2Timers'));
  assert.match(body, /shouldProactiveWake\(\{/);
  assert.doesNotMatch(body, /Math\.random\(\)\s*<\s*prob/, '不应再有概率唤醒');
  assert.doesNotMatch(body, /probBase/, '概率变量应已删除');
  assert.match(body, /verdict\.wake/);
});

test('countFreshUnread：水位之前的陈旧未读不算（2026-12-08 18:00 那次误唤醒）', () => {
  const unread = [
    { seq: 180, text: '上午那句' },
    { seq: 184, text: '就这样吧，我先出门了' },
  ];
  assert.equal(countFreshUnread(unread, 185), 0);
});

test('countFreshUnread：水位之后的新消息才算', () => {
  const unread = [{ seq: 184 }, { seq: 186 }, { seq: 187 }];
  assert.equal(countFreshUnread(unread, 185), 2);
});

test('countFreshUnread：忽略自己发的、没有 seq 的条目', () => {
  const unread = [{ seq: 190 }, { seq: 191, isSelf: true }, { text: 'no seq' }, null];
  assert.equal(countFreshUnread(unread, 0), 1);
});

test('bridge 的主动检查改用 countFreshUnread（不再只看 st.unread.length）', () => {
  assert.match(BRIDGE, /countFreshUnread\(st\.unread, st\.lastReadThroughSeq\)/);
  assert.doesNotMatch(BRIDGE, /const unreadCount = Array\.isArray\(st\.unread\)\s*\?\s*st\.unread\.filter\(\(m\) => m && !m\.isSelf\)\.length/);
});
