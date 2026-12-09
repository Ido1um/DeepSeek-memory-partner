import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { cleanWindowReply, looksLikeInternalStatus } from '../components/DSH-QQ-bridge/src/window-reply.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRIDGE = readFileSync(path.join(ROOT, 'components', 'DSH-QQ-bridge', 'src', 'bridge.js'), 'utf8');

test('内部状态句识别：没有新消息 / 继续潜水 / 已读', () => {
  assert.equal(looksLikeInternalStatus('没有新消息。'), true);
  assert.equal(looksLikeInternalStatus('没有新消息，继续潜水。'), true);
  assert.equal(looksLikeInternalStatus('已读水位停在 153，继续潜水。'), true);
  assert.equal(looksLikeInternalStatus('继续潜水。'), true);
});

test('真实回复不会被误杀', () => {
  assert.equal(looksLikeInternalStatus('队里定了是三个人，报完就踏实了。'), false);
  assert.equal(looksLikeInternalStatus('路上慢点，晚上课上别熬太晚。'), false);
  // 状态句嵌在长句里不算（超过 60 字按真实内容）
  assert.equal(looksLikeInternalStatus('没有新消息' + '，'.repeat(80) + '但是路上下雨了记得带伞'), false);
});

test('整轮 reply 只有状态句 → 清空', () => {
  assert.equal(cleanWindowReply('没有新消息，继续潜水。'), '');
  assert.equal(cleanWindowReply('没有新消息。\n已读 185。'), '');
  assert.equal(cleanWindowReply(''), '');
});

test('混合文本 → 只去掉状态行，保留真实回复', () => {
  const text = '队里定了是三个人。\n没有新消息，继续潜水。\n报完就踏实了。';
  assert.equal(cleanWindowReply(text), '队里定了是三个人。\n报完就踏实了。');
});

test('bridge 收尾时用 cleanWindowReply 清洗 reply', () => {
  assert.match(BRIDGE, /import \{ cleanWindowReply \} from '\.\/window-reply\.mjs';/);
  assert.match(BRIDGE, /const reply = cleanWindowReply\(rawReply\);/);
  assert.match(BRIDGE, /incomplete: !rawReply\.trim\(\)/);
});
