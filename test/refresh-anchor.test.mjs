// 2.3.9：压力刷新（refresh，60% 阈值）只重铺规则 + 最新事实卡 + 待办 + 检索，
// 不再把「最近一天原话」前置进 prompt。最近一天原话只保留在轮转交接/补记路径。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { qqContextMode, newQqContext } from '../components/DSH-QQ-bridge/src/qq-context.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRIDGE = fs.readFileSync(path.join(ROOT, 'components/DSH-QQ-bridge/src/bridge.js'), 'utf8');
const pressure = (used, threshold = 700000, due = false) => ({ threshold, real: { maxRecent: used }, due });

function composeBody() {
  const start = BRIDGE.indexOf('function composePromptWithMemory(');
  assert.ok(start > 0, 'bridge.js 里应有 composePromptWithMemory');
  const end = BRIDGE.indexOf('\n  async function dispatchQqContext(', start);
  assert.ok(end > start, 'composePromptWithMemory 之后应有 dispatchQqContext');
  return BRIDGE.slice(start, end);
}

test('refresh 仍是 60% 阈值触发（阈值不变量）', () => {
  const ctx = newQqContext('s', true);
  assert.equal(qqContextMode(ctx, pressure(419999)), 'lean');
  assert.equal(qqContextMode(ctx, pressure(420000)), 'refresh');
  assert.equal(qqContextMode(ctx, pressure(420000, 700000, true)), 'lean', '已到轮转点优先轮转，不再刷新');
});

test('压力刷新不再前置最近一天原话', () => {
  const body = composeBody();
  assert.doesNotMatch(body, /qq-recent/, 'refresh 不应再注入 qq-recent 块');
  assert.doesNotMatch(body, /formatRecentSlice/, 'refresh 不应再调用 formatRecentSlice');
  assert.doesNotMatch(body, /composed\.blocks\.unshift/, 'refresh 不应再往头部塞块');
});

test('最近一天原话仍服务于轮转交接/补记路径', () => {
  const hits = BRIDGE.match(/formatRecentSlice\(/g) || [];
  assert.equal(hits.length, 1, '只剩补记/交接那一处调用');
  assert.match(BRIDGE, /最近一天的原话（补记）/, '补记路径保留');
  const win = fs.readFileSync(path.join(ROOT, 'vendor/memory/src/window.mjs'), 'utf8');
  assert.match(win, /export function formatRecentSlice/, '内核仍导出该函数给轮转交接用');
});

test('refresh 语义注释留在代码里，避免以后被加回来', () => {
  assert.match(composeBody(), /压力刷新（mode=refresh/, '刷新点语义要有注释说明');
});
