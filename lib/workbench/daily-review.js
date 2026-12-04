import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { listDailyReview, reviewContentVersion } from '../../vendor/memory/src/daily-review.mjs';
import { openIndex, readEvents, writeJson } from '../../vendor/memory/src/longterm.mjs';
import { reviseFact } from '../../vendor/memory/src/revise.mjs';
import { listNightlyWriteback } from '../../vendor/memory/src/nightly-writeback.mjs';

function decisionFile(dir) {
  return path.join(dir, 'state', 'daily-review', 'adjudications.json');
}

function savedDecisions(dir) {
  try {
    const saved = JSON.parse(fs.readFileSync(decisionFile(dir), 'utf8'));
    if (!Array.isArray(saved)) throw new Error('裁决记录格式无效');
    return saved;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function caseKey(entry) {
  const evidence = entry.evidence.map(({ id, quote }) => [id, quote]).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify([entry.factId, entry.contentVersion, entry.proposals.sort(), evidence])).digest('hex');
}

export function dailyReviewView(dir, historical = listDailyReview(dir, { historical: true })) {
  const nightly = listNightlyWriteback(dir);
  const events = readEvents(dir).rows;
  const applied = new Set(events.filter(event => event.nightly?.proposalId).map(event => event.nightly.proposalId));
  const undone = new Set(events.map(event => event.nightlyUndo).filter(Boolean));
  const rows = [
    ...historical.map((row) => ({ ...row, origin: 'history' })),
    ...listDailyReview(dir).map((row) => ({ ...row, origin: 'daily' })),
    ...nightly.filter(row => row.kind === 'rewrite' && !applied.has(row.id)).map(row => ({ ...row, origin: 'writeback' }))
  ];
  const ordered = [...new Map(rows.map((row) => [row.proposalId, row])).values()]
    .sort((a, b) => b.targetDay.localeCompare(a.targetDay));
  const facts = new Map(openIndex(dir).facts().map((fact) => [fact.id, fact]));
  const conflicts = new Map();
  const suggested = new Map();
  const keep = new Set();
  let outdated = 0;
  for (const row of ordered) {
    if (row.verdict === 'keep') { keep.add(row.factId); continue; }
    if (!['conflict', 'refresh'].includes(row.verdict)) continue;
    const fact = facts.get(row.factId);
    if (!fact || fact.status !== 'active' || reviewContentVersion(fact) !== row.contentVersion) {
      outdated += 1;
      continue;
    }
    if (row.verdict === 'refresh') {
      if (!suggested.has(row.factId)) suggested.set(row.factId, row);
      continue;
    }
    if (!conflicts.has(row.factId)) conflicts.set(row.factId, { ...row, evidence: [], occurrences: 0, proposals: [] });
    const entry = conflicts.get(row.factId);
    entry.occurrences += 1;
    entry.proposals.push([row.proposalId, row.evidenceVersion || ''].join(':'));
    const seen = new Set(entry.evidence.map((item) => item.id));
    for (const item of row.evidence || []) {
      if (seen.has(item.id)) continue;
      entry.evidence.push(item);
      seen.add(item.id);
    }
  }
  const decisions = savedDecisions(dir);
  const keptCases = new Set(decisions.filter((row) => row.decision === 'keep').map((row) => row.caseKey));
  const pending = [...conflicts.values()].map((entry) => {
    const key = caseKey(entry);
    const { proposals, ...row } = entry;
    return { ...row, caseKey: key };
  }).filter((row) => !keptCases.has(row.caseKey));
  return {
    conflicts: pending, suggestions: [...suggested.values()].filter((row) => !conflicts.has(row.factId)),
    kept: keep.size, outdated, adjudicated: decisions.length,
    nightly: nightly.filter(row => row.verdict === 'missing' || applied.has(row.id)).slice(0, 100)
      .map(row => ({ ...row, applied: applied.has(row.id), undone: undone.has(row.id) }))
  };
}

function protectedFromUpdate(fact) {
  return fact.private || fact.reviewPinned || fact.manual || fact.task || fact.tier === 'hard'
    || fact.birthday || fact.course || fact.dates?.length || fact.validUntil || fact.dueAt
    || /identity|name|birthday|address|health|relationship|appearance|persona|nickname|姓名|生日|住址|健康|关系|称呼|身份|人格|外貌/i
      .test([fact.slot, fact.class, fact.label, fact.topicName].join(' '));
}

export function applyModelAdjudication(dir, body, now = Date.now()) {
  const reject = (code, error) => ({ ok: false, code, error });
  const safeNote = (value) => typeof value === 'string' && value.trim() && value.length <= 200 && !/[\u0000-\u001f]/u.test(value);
  if (!['keep', 'update'].includes(body.decision) || !/^[a-f0-9]{64}$/.test(body.caseKey || '')
    || !safeNote(body.reason) || !safeNote(body.verification)) return reject('DSMP_ADJUDICATION_INPUT', '缺少有效的裁决、理由或独立核验');
  const records = savedDecisions(dir);
  const duplicate = records.find((row) => row.caseKey === body.caseKey);
  if (duplicate) return { ok: true, decision: duplicate.decision, duplicate: true };

  if (body.decision === 'update') {
    const prior = readEvents(dir).rows.find((ev) => ev.ev === 'revise' && ev.id === body.id
      && ev.adjudication?.caseKey === body.caseKey);
    if (prior) {
      writeJson(decisionFile(dir), [...records, prior.adjudication]);
      return { ok: true, decision: 'update', duplicate: true };
    }
  }
  const pending = dailyReviewView(dir).conflicts.find((row) => row.factId === body.id);
  if (!pending || pending.caseKey !== body.caseKey || pending.contentVersion !== body.expectedVersion) {
    return reject('DSMP_ADJUDICATION_STALE', '冲突证据或事实版本已变化');
  }
  const ids = body.evidenceIds || [];
  if (!Array.isArray(ids) || !ids.length || ids.length > pending.evidence.length || new Set(ids).size !== ids.length
    || !ids.every((id) => pending.evidence.some((row) => row.id === id))) {
    return reject('DSMP_ADJUDICATION_INPUT', '裁决必须绑定该冲突的原话证据');
  }
  const record = { factId: body.id, caseKey: body.caseKey, contentVersion: pending.contentVersion,
    decision: body.decision, source: 'dsh-model', authority: 'owner-delegated', at: now,
    reason: body.reason.trim(), verification: body.verification.trim(), evidenceIds: ids };
  if (body.decision === 'update') {
    const fact = openIndex(dir).facts().find((row) => row.id === body.id);
    const { value, text } = body.patch || {};
    const side = ['self', 'bot'].includes(fact.about) ? 'assistant' : 'owner';
    if (protectedFromUpdate(fact) || !safeNote(value) || typeof text !== 'string' || !text.trim() || text.length > 400
      || /[\u0000-\u001f]/u.test(text) || !text.includes(value) || (value === fact.value && text === fact.text)
      || !pending.evidence.some((row) => ids.includes(row.id) && row.side === side && row.quote.includes(value)
        && (!fact.saidAt || row.at >= fact.saidAt))) {
      return reject('DSMP_ADJUDICATION_INPUT', '更正需要本人原话支持，且必须与现有结构化字段一致');
    }
    const revision = reviseFact(dir, body.id, { value, text, reason: 'DSH 模型裁决 · ' + record.reason },
      { role: 'owner', by: 'owner', now, adjudication: record });
    if (!revision.ok) return reject('DSMP_ADJUDICATION_INPUT', revision.reason || '更正失败');
  }
  writeJson(decisionFile(dir), [...records, record]);
  return { ok: true, decision: record.decision };
}
