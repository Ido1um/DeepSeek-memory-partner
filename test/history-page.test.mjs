import assert from 'node:assert/strict';
import test from 'node:test';
import { pageBefore } from '../lib/history-page.js';

const rows = Array.from({ length: 120 }, (_, i) => ({ id: `m${i}` }));

test('pageBefore: 首屏取最新一页并标记还有更早', () => {
  const page = pageBefore(rows, '', 40);
  assert.equal(page.total, 120);
  assert.deepEqual(page.items.map((r) => r.id), rows.slice(80).map((r) => r.id));
  assert.equal(page.hasMore, true);
  assert.equal(page.staleBefore, undefined);
});

test('pageBefore: 用最旧一条作为游标继续往前取', () => {
  const page = pageBefore(rows, 'm80', 40);
  assert.deepEqual(page.items.map((r) => r.id), rows.slice(40, 80).map((r) => r.id));
  assert.equal(page.hasMore, true);
});

test('pageBefore: 到最早一页后 hasMore=false', () => {
  const page = pageBefore(rows, 'm40', 40);
  assert.deepEqual(page.items.map((r) => r.id), rows.slice(0, 40).map((r) => r.id));
  assert.equal(page.hasMore, false);
});

test('pageBefore: 游标失效时明确返回 staleBefore，而不是空页', () => {
  const page = pageBefore(rows, 'gone', 40);
  assert.equal(page.staleBefore, true);
  assert.equal(page.hasMore, false);
  assert.deepEqual(page.items, []);
});

test('pageBefore: 少于一页时全部返回', () => {
  const page = pageBefore(rows.slice(0, 5), '', 40);
  assert.equal(page.items.length, 5);
  assert.equal(page.hasMore, false);
});
