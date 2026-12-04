import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { appendEvent, materialize, readEvents } from '../vendor/memory/src/longterm.mjs';
import { reviewContentVersion } from '../vendor/memory/src/daily-review.mjs';
import { listNightlyWriteback, runNightlyWriteback, undoNightlyWriteback } from '../vendor/memory/src/nightly-writeback.mjs';

const key = 'private:12345';
const ms = stamp => Date.parse(`2026-11-23T${stamp}+08:00`);
const iso = time => new Date(time).toISOString();
const now = ms('23:00:30');

function dirOf(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-night-qualification-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function save(dir, file, rows) {
  const dest = path.join(dir, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
}

function raw(day, id, text, at) {
  return {
    role: 'user', key, messageId: id, ts: iso(at), text,
    review: { saidAt: at, arrivedAt: iso(at), sent: true, eligible: true, text }
  };
}

function gapModel(value, narrowsFactId) {
  return async ({ caller, userContent }) => {
    const rows = JSON.parse(userContent);
    if (caller === 'daily-review-gap') {
      return { ok: true, text: JSON.stringify(rows.map(row => {
        const text = typeof value === 'function' ? value(row) : value;
        return {
          id: row.id, verdict: 'missing', topicId: 't-life', slot: 'note',
          value: text, quote: text, ...(narrowsFactId ? { narrowsFactId } : {})
        };
      })) };
    }
    if (caller === 'daily-review-gap-verify') {
      return { ok: true, text: JSON.stringify(rows.map(row => ({
        id: row.id, verified: true, ...(narrowsFactId ? { narrowsFactId } : {})
      }))) };
    }
    return { ok: true, text: '[]' };
  };
}

test('a dates-bearing scope clarification can be narrowed without losing its date anchor', async t => {
  const dir = dirOf(t);
  const prior = '整理文件不用彩色标签';
  const narrower = '整理文件只在索引页不用彩色标签，其他页可以用';
  appendEvent({
    ev: 'fact', id: 'f-target', sig: 'f-target', key, at: ms('00:00:00') - 7 * 86400000,
    about: 'user', status: 'active', tier: 'general', I: 0.6, hits: 4,
    lastAt: ms('00:00:00') - 7 * 86400000,
    value: prior, text: prior, quote: prior, topicId: 't-life', slot: 'note', author: 'self',
    dates: [{ date: '2026-11-23', kind: 'event', who: 'owner', phrase: '过 5 天' }]
  }, dir);
  appendEvent({
    ev: 'fact', id: 'f-other', sig: 'f-other', key, at: ms('00:00:00') - 5 * 86400000,
    about: 'user', status: 'active', tier: 'general', I: 0.5, hits: 0,
    value: '打印校样习惯用灰色封面',
    text: '打印校样习惯用灰色封面',
    topicId: 't-life', slot: 'note', author: 'self',
    dates: [{ date: '2026-11-18', kind: 'fact', who: 'owner' }]
  }, dir);
  save(dir, 'raw/hot/2026-11-23/private_12345.jsonl', [raw('2026-11-23', 'clarify', narrower, ms('21:30:00'))]);

  const result = await runNightlyWriteback({
    dir, key, now, mode: 'write', budgetMs: 60000, callModel: gapModel(narrower, 'f-target')
  });
  assert.equal(result.failed, 0);
  const events = readEvents(dir).rows;
  const applied = events.filter(row => row.nightly);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].id, 'f-target');
  assert.equal(applied[0].ev, 'revise');
  assert.equal(applied[0].value, narrower);
  assert.equal(applied[0].nightly.evidenceDay, '2026-11-23');
  assert.equal(applied[0].nightly.kind, 'gap');
  const current = materialize(events, [], now).find(row => row.id === 'f-target');
  assert.equal(current.value, narrower);
  assert.deepEqual(current.dates, [{ date: '2026-11-23', kind: 'event', who: 'owner', phrase: '过 5 天' }]);
  assert.equal(current.I, 0.6);
});

test('dates exemption does not weaken manual or other explicit locks', async t => {
  const dir = dirOf(t);
  const prior = '整理文件不用彩色标签';
  const narrower = '整理文件只在索引页不用彩色标签，其他页可以用';
  appendEvent({
    ev: 'fact', id: 'f-manual', sig: 'f-manual', key, at: ms('00:00:00') - 7 * 86400000,
    about: 'user', status: 'active', tier: 'general', I: 0.6, hits: 1,
    value: prior, text: prior, quote: prior, topicId: 't-life', slot: 'note', author: 'self',
    manual: true, dates: [{ date: '2026-11-23', kind: 'event' }]
  }, dir);
  save(dir, 'raw/hot/2026-11-23/private_12345.jsonl', [raw('2026-11-23', 'clarify-manual', narrower, ms('21:30:00'))]);
  await runNightlyWriteback({ dir, key, now, mode: 'write', budgetMs: 60000, callModel: gapModel(narrower, 'f-manual') });
  assert.equal(readEvents(dir).rows.filter(row => row.nightly).length, 0);
  const row = listNightlyWriteback(dir).find(item => item.verdict === 'conflict');
  assert.equal(row.reason, 'gap-qualification-target');
});

for (const [label, dates, allowed] of [
  ['past anchor', [{ date: '2026-11-22', kind: 'event' }], true],
  ['future anchor during catch-up', [{ date: '2026-11-24', kind: 'event' }], false],
  ['birthday anchor', [{ date: '2026-11-20', kind: 'birthday', yearly: true }], false],
  ['invalid anchor', [{ date: '2026-02-30', kind: 'event' }], false],
]) {
  test(`scope clarification protects date semantics: ${label}`, async t => {
    const dir = dirOf(t);
    const prior = '整理文件不用彩色标签';
    const clarified = '整理文件只在索引页不用彩色标签，其他页可以用';
    appendEvent({
      ev: 'fact', id: 'scope-target', key, author: 'self', about: 'user',
      value: prior, text: prior, topicId: 't-life', slot: 'note', tier: 'general',
      at: ms('00:00:00') - 7 * 86400000, dates,
    }, dir);
    save(dir, 'raw/hot/2026-11-23/private_12345.jsonl', [
      raw('2026-11-23', 'clarify', clarified, ms('21:30:00')),
    ]);
    const catchUp = Date.parse('2026-11-25T23:00:30+08:00');
    await runNightlyWriteback({
      dir, key, now: catchUp, mode: 'write', callModel: gapModel(clarified, 'scope-target'),
    });
    const result = listNightlyWriteback(dir)[0];
    assert.equal(result.verdict, allowed ? 'missing' : 'conflict');
    const events = readEvents(dir).rows;
    assert.equal(events.filter(row => row.nightly).length, allowed ? 1 : 0);
    const fact = materialize(events, [], catchUp).find(row => row.id === 'scope-target');
    assert.equal(fact.value, allowed ? clarified : prior);
    assert.deepEqual(fact.dates, dates);
  });
}

test('gap quota is counted per evidence night across a multi-night catch-up', async t => {
  const dir = dirOf(t);
  const values = [
    ['2026-11-21', '我喜欢在纸本上列读书清单'],
    ['2026-11-22', '我喜欢在日落前整理工具箱'],
    ['2026-11-23', '我喜欢把充电线放在背包侧袋']
  ];
  for (const [day, value] of values) {
    save(dir, `raw/hot/${day}/private_12345.jsonl`, [raw(day, day, value, ms('21:30:00') - (23 - Number(day.slice(8))) * 86400000)]);
  }
  const result = await runNightlyWriteback({
    dir, key, now, mode: 'write', budgetMs: 60000, gapLimit: 2, callModel: gapModel(row => row.text)
  });
  assert.equal(result.failed, 0);
  const applied = readEvents(dir).rows.filter(row => row.nightly);
  assert.equal(applied.length, 3);
  assert.deepEqual(applied.map(row => row.nightly.evidenceDay).sort(),
    ['2026-11-21', '2026-11-22', '2026-11-23']);
  assert.deepEqual(applied.map(row => row.value).sort(), values.map(row => row[1]).sort());
  // A single night still respects its own limit.
  assert.equal(new Set(applied.map(row => row.nightly.evidenceDay)).size, 3);
});

test('gap undo refunds its evidence night, including legacy day-only events', async t => {
  const dir = dirOf(t);
  const olderNight = '2026-11-22';
  const currentNight = '2026-11-23';
  const previous = '我习惯用小碟盛果酱';
  appendEvent({
    ev: 'fact', id: 'legacy-gap', key, author: 'self', about: 'user',
    value: previous, text: previous, topicId: 't-life', slot: 'note', tier: 'general',
    at: ms('10:00:00'), nightly: { proposalId: 'legacy-proposal', day: olderNight, kind: 'gap' },
  }, dir);
  const oldestWaiting = '我喜欢在纸本上列读书清单';
  const currentFirst = '我喜欢在日落前整理工具箱';
  const currentWaiting = '我习惯把充电线放在背包侧袋';
  save(dir, `raw/hot/${olderNight}/private_12345.jsonl`, [
    raw(olderNight, 'old-waiting', oldestWaiting, ms('21:20:00') - 86400000),
  ]);
  save(dir, `raw/hot/${currentNight}/private_12345.jsonl`, [
    raw(currentNight, 'new-first', currentFirst, ms('20:35:00')),
    raw(currentNight, 'new-waiting', currentWaiting, ms('21:20:00')),
  ]);
  const options = { dir, key, now, mode: 'write', gapLimit: 1, callModel: gapModel(row => row.text) };
  const applied = () => readEvents(dir).rows.filter(row => row.nightly);
  await runNightlyWriteback(options);
  assert.deepEqual(applied().map(row => row.value), [previous, currentFirst]);
  assert.deepEqual(undoNightlyWriteback(dir, 'legacy-proposal', now + 1), { ok: true });
  assert.deepEqual(undoNightlyWriteback(dir, 'legacy-proposal', now + 2), { ok: true, duplicate: true });
  await runNightlyWriteback({ ...options, now: now + 3 });
  await runNightlyWriteback({ ...options, now: now + 4 });
  assert.deepEqual(applied().map(row => row.value), [previous, currentFirst, oldestWaiting]);
  assert.equal(applied().at(-1).nightly.evidenceDay, olderNight);
  assert.equal(readEvents(dir).rows.filter(row => row.nightlyUndo === 'legacy-proposal').length, 1);

  const currentProposal = applied()[1].nightly.proposalId;
  assert.deepEqual(undoNightlyWriteback(dir, currentProposal, now + 5), { ok: true });
  await runNightlyWriteback({ ...options, now: now + 6 });
  assert.deepEqual(applied().map(row => row.value), [previous, currentFirst, oldestWaiting, currentWaiting]);
  assert.equal(applied().at(-1).nightly.evidenceDay, currentNight);
});

test('rewrite undo restores the prior revision, returns quota once, and keeps dated rewrites locked', async t => {
  const dir = dirOf(t);
  const day = '2026-11-23';
  const old = ms('12:00:00') - 7 * 86400000;
  const priorRewrite = old + 86400000;
  const originals = [
    { id: 'first', value: '读书偏好纸本', lastRewriteAt: priorRewrite },
    { id: 'dated', value: '收纳使用透明盒', dates: [{ date: '2026-11-22', kind: 'fact' }] },
    { id: 'waiting', value: '出门携带折叠伞' },
  ];
  for (const fact of originals) {
    appendEvent({
      ev: 'fact', key, author: 'self', about: 'user', text: fact.value, topicId: 't-life',
      slot: 'note', at: old, ...fact,
    }, dir);
  }
  const facts = () => materialize(readEvents(dir).rows, [], now + 10);
  const current = facts();
  const rows = originals.map(({ id }) => current.find(fact => fact.id === id)).map(fact => ({
    id: `rewrite-${fact.id}`, kind: 'rewrite', targetDay: day, factId: fact.id, verdict: 'refresh',
    contentVersion: reviewContentVersion(fact), before: { text: fact.text },
    after: { text: `${fact.text}，按日常习惯整理` },
  }));
  const batch = path.join(dir, 'state', 'nightly-writeback', 'batches', `${day}.json`);
  fs.mkdirSync(path.dirname(batch), { recursive: true });
  fs.writeFileSync(batch, JSON.stringify({ targetDay: day, jobs: {}, rows }));
  save(dir, `raw/hot/${day}/private_12345.jsonl`, [
    raw(day, 'rewrite-evidence', '今天整理了桌面', ms('21:35:00')),
  ]);
  const options = { dir, key, now, mode: 'write', rewriteLimit: 1,
    callModel: async ({ userContent }) => ({ ok: true, text: JSON.stringify(
      JSON.parse(userContent).map(row => ({ id: row.id, verdict: 'ignore' }))
    ) }) };
  const applied = () => readEvents(dir).rows.filter(row => row.nightly);
  await runNightlyWriteback(options);
  assert.deepEqual(applied().map(row => row.id), ['first']);
  assert.equal(applied()[0].nightly.priorRewriteAt, priorRewrite);
  assert.deepEqual(undoNightlyWriteback(dir, 'rewrite-first', now + 1), { ok: true });
  assert.equal(facts().find(fact => fact.id === 'first').lastRewriteAt, priorRewrite);
  assert.equal(facts().find(fact => fact.id === 'first').text, originals[0].value);
  await runNightlyWriteback({ ...options, now: now + 2 });
  assert.deepEqual(applied().map(row => row.id), ['first', 'waiting']);
  assert.equal(facts().find(fact => fact.id === 'dated').text, originals[1].value);
});
