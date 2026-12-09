// 2.3.10：撤掉独立 feel 通道的残留锁。
//
// 背景：2.3.8 的 [[feel]]、2.3.9 的工具 feel 参数最终都被证明是绕路——
// 主人要的「每轮感受」是窗口账本 reply（收尾复盘正文，面板「当时的想法」）。
// 2.3.10 删掉独立通道后，这里锁住：账本里不再有 feels 字段、不再写 state/feels.jsonl、
// 界面与检索不再出现「当时的感受」、正文里的旧式 [[feel]] 仍会被剥掉。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECAP_HINT, finishTurn, readTurns, stripFeelBlocks } from '../vendor/memory/src/window.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-nofeel-'));

test('窗口账本不再有 feels 字段、不再生成 state/feels.jsonl', () => {
  const dir = tmpDir();
  const sid = 'session-nofeel-1';
  finishTurn({
    dir,
    key: 'private:10002',
    sessionId: sid,
    reply: '他今天只修好一个小 bug。',
    startedAt: Date.now() - 1000
  });
  const rows = readTurns(dir, sid, 10);
  assert.equal(rows.length, 1);
  assert.equal('feels' in rows[0], false, '行里不应再有 feels');
  assert.equal(fs.existsSync(path.join(dir, 'state', 'feels.jsonl')), false, '不应再写 feels.jsonl');
});

test('收尾时正文里的旧式 [[feel]] 仍会被剥掉', () => {
  const dir = tmpDir();
  const sid = 'session-nofeel-2';
  finishTurn({
    dir,
    key: 'private:10002',
    sessionId: sid,
    reply: '他今天折腾到很晚。\n[[feel]]有点心疼[[/feel]]',
    startedAt: Date.now() - 1000
  });
  const row = readTurns(dir, sid, 10)[0];
  assert.match(row.reply.text, /折腾到很晚/);
  assert.doesNotMatch(row.reply.text, /心疼|\[\[feel\]\]/);
  assert.equal('feels' in row, false);
});

test('window.mjs 不再导出 feel 专用 API', () => {
  const src = read('vendor/memory/src/window.mjs');
  assert.doesNotMatch(src, /export const FEEL_RE/);
  assert.doesNotMatch(src, /export function stripFeels/);
  assert.doesNotMatch(src, /export function extractFeels/);
  assert.doesNotMatch(src, /export function recordFeels/);
  assert.doesNotMatch(src, /export const FEEL_HINT/);
  assert.match(src, /export function stripFeelBlocks/);
  assert.match(src, /export const RECAP_HINT/);
});

test('RECAP_HINT 是收尾复盘文案，不再提「什么感觉」', () => {
  assert.match(RECAP_HINT, /收尾/);
  assert.match(RECAP_HINT, /两三句/);
  assert.doesNotMatch(RECAP_HINT, /什么感觉/);
  assert.doesNotMatch(RECAP_HINT, /feel 参数/);
});

test('桥接不再有 feel 工具参数与落账逻辑', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.doesNotMatch(bridge, /recordToolFeel/);
  assert.doesNotMatch(bridge, /feelRecorded/);
  assert.doesNotMatch(bridge, /感受已落账/);
  assert.doesNotMatch(bridge, /FEEL_HINT/);
  assert.match(bridge, /stripFeelBlocks/);
  assert.equal(fs.existsSync(path.join(ROOT, 'components/DSH-QQ-bridge/src/feel-hidden.mjs')), false);
});

test('MCP 收尾工具不再有 feel 参数', () => {
  const src = read('components/DSH-QQ-bridge/src/mcp-snowluma-safe.js');
  assert.doesNotMatch(src, /feel: z\.string/);
  assert.doesNotMatch(src, /feelRecorded/);
});

test('面板与窗口工具不再显示「当时的感受」', () => {
  assert.doesNotMatch(read('lib/client.js'), /当时的感受/);
  assert.doesNotMatch(read('lib/tools.js'), /当时的感受/);
  assert.doesNotMatch(read('lib/workbench/state.js'), /feels/);
  assert.doesNotMatch(read('workbench/public/index.html'), /感受/);
  assert.doesNotMatch(read('vendor/memory/src/episode.mjs'), /feelings/);
});

test('stripFeelBlocks 只剥标记，不动正常正文', () => {
  assert.equal(stripFeelBlocks('正常一句话'), '正常一句话');
  assert.equal(stripFeelBlocks('前\n[[feel]]x[[/feel]]\n后'), '前\n\n后'.replace('\n\n', '\n\n').trim());
});
