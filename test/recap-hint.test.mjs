// 2.3.9 收尾复盘：把每轮收尾那段「这一轮发生了什么」的正文要回来。
//
// 背景（2026-12-08）：主人要的"每轮感受"其实是窗口账本 reply（面板「当时的想法」），
// 不是独立的感受字段。她 12-06 起把它压成「没有新消息。」，于是 2.3.8 的 [[feel]]、
// 2.3.9 的工具 feel 参数都是绕路。这里锁：信封/工具描述提示她写复盘、feel 参数已撤、
// 正文里的 [[feel]] 仍会被剥掉。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECAP_HINT, finishTurn, readTurns, stripFeelBlocks } from '../vendor/memory/src/window.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-recap-'));

test('RECAP_HINT 要求收尾写两三句复盘、注明不发给主人', () => {
  assert.match(RECAP_HINT, /收尾/);
  assert.match(RECAP_HINT, /两三句/);
  assert.match(RECAP_HINT, /不会发到 QQ/);
  assert.doesNotMatch(RECAP_HINT, /feel 参数/);
});

test('唤醒信封 full 与 lean 两路都注入 RECAP_HINT', () => {
  const src = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(src, /participationLine \+ memoryWindow\.RECAP_HINT/);
  assert.match(src, /preSleepLine \+ memoryWindow\.RECAP_HINT \+ timeSenseLine/);
  assert.doesNotMatch(src, /FEEL_HINT/);
});

test('lean 信封也带「禁用上下文折叠」守卫（否则 bili nudge 会顶掉收尾）', () => {
  const src = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(src, /\? TOOLBOX_LINE \+ tokenLine \+ statusLine \+ wakeLine \+ participationLine \+ memoryWindow\.RECAP_HINT/);
  assert.match(src, /TOOLBOX_LINE = '【工具边界】本会话禁用上下文折叠/);
});

test('工具层：收尾工具描述带复盘提示，feel 参数与 recordToolFeel 已撤', () => {
  const src = read('components/DSH-QQ-bridge/src/mcp-snowluma-safe.js');
  assert.match(src, /收尾前，先在正文里用两三句写这一轮的复盘/);
  assert.doesNotMatch(src, /feel: z\.string\(\)/);
  assert.doesNotMatch(src, /feelRecorded/);
  assert.doesNotMatch(read('components/DSH-QQ-bridge/src/bridge.js'), /recordToolFeel/);
});

test('正文里的 [[feel]] 仍会剥掉，但复盘正文保留为 reply', () => {
  const text = stripFeelBlocks('他今天折腾到很晚，我陪他到最后。\n[[feel]]有点心疼[[/feel]]');
  assert.match(text, /我陪他到最后/);
  assert.doesNotMatch(text, /\[\[feel\]\]/);
  assert.doesNotMatch(text, /心疼/);
});

test('finishTurn 把复盘正文存成 reply（不上 QQ 的那段）', () => {
  const dir = tmpDir();
  const sid = 'session-recap-1';
  finishTurn({
    dir,
    key: 'private:10002',
    sessionId: sid,
    reply: '他今天只修好一个小 bug，我先让他够用就先这么用。',
    startedAt: Date.now() - 1000
  });
  const rows = readTurns(dir, sid, 10);
  assert.equal(rows.length, 1);
  assert.match(rows[0].reply.text, /只修好一个小 bug/);
});
