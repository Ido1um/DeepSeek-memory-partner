import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { trace, tracePrompt, traceEnabled } from '../lib/eval-trace.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-trace-'));
}

test('eval-trace：未设置 DSMP_EVAL_TRACE 时不写文件', () => {
  const prev = process.env.DSMP_EVAL_TRACE;
  delete process.env.DSMP_EVAL_TRACE;
  try {
    assert.equal(traceEnabled(), false);
    tracePrompt('panel', { sid: 's', text: 'x' });
  } finally {
    if (prev === undefined) delete process.env.DSMP_EVAL_TRACE; else process.env.DSMP_EVAL_TRACE = prev;
  }
});

test('eval-trace：只写哈希/长度/标记，不写原文', () => {
  const dir = tmpDir();
  const prev = process.env.DSMP_EVAL_TRACE;
  process.env.DSMP_EVAL_TRACE = dir;
  try {
    tracePrompt('panel', { sid: 's1', key: 'private:1', mode: 'pre-step', text: '【长期记忆（事实卡）】\n· 生日 3 月 5 日', injected: true, msgIds: ['m1'], extra: { text: 'RAW-LEAK', stage: 'inject' } });
    const lines = fs.readFileSync(path.join(dir, 'eval-trace.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(lines.length, 1);
    const rec = lines[0];
    assert.equal(rec.textHash, crypto.createHash('sha256').update('【长期记忆（事实卡）】\n· 生日 3 月 5 日').digest('hex'));
    assert.equal(rec.chars, '【长期记忆（事实卡）】\n· 生日 3 月 5 日'.length);
    assert.deepEqual(rec.markers, ['【长期记忆（事实卡）】']);
    assert.equal(rec.stage, 'inject');
    assert.equal(rec.text, undefined);
    assert.equal(JSON.stringify(rec).includes('3 月 5 日'), false);
  } finally {
    if (prev === undefined) delete process.env.DSMP_EVAL_TRACE; else process.env.DSMP_EVAL_TRACE = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('eval-trace：extra 只接受白名单字段', () => {
  const dir = tmpDir();
  const prev = process.env.DSMP_EVAL_TRACE;
  process.env.DSMP_EVAL_TRACE = dir;
  try {
    trace('qq-bridge', { sid: 's', text: 'RAW', args: 'RAW', extra: 'RAW' });
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'eval-trace.jsonl'), 'utf8').trim());
    assert.equal(rec.args, undefined);
    assert.equal(rec.text, undefined);
  } finally {
    if (prev === undefined) delete process.env.DSMP_EVAL_TRACE; else process.env.DSMP_EVAL_TRACE = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
