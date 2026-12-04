import assert from 'node:assert/strict';
import test from 'node:test';
import { createSendQuota, effectiveSendLimits, patchSendLimits, unknownDelivery } from '../components/DSH-QQ-bridge/src/send-limits.mjs';

test('legacy settings seed both non-owner tiers, with independent patches and validation', () => {
  const limits = effectiveSendLimits({ send: { maxSendPerMinute: 0, maxImagesPerMinute: 3, burstMaxMessages: 4 } });
  assert.deepEqual(limits.ownerPrivate, { text: { minute: 0, hour: 0 }, image: { minute: 0, hour: 0 }, voice: { minute: 0, hour: 0 }, burst: 4 });
  assert.equal(limits.private.text.minute, 0);
  assert.equal(limits.group.image.minute, 3);
  patchSendLimits(limits, { group: { voice: { hour: 22 }, burst: 2 } });
  assert.deepEqual(limits.group.voice, { minute: 2, hour: 22 });
  assert.equal(limits.private.voice.hour, 10);
  for (const invalid of [null, {}, { group: { burst: 0 } }, { group: { text: { minute: 1.5 } } }, { group: { text: { hour: '1' } } }]) {
    assert.throws(() => patchSendLimits(effectiveSendLimits(), invalid));
  }
});

test('pending work holds quota, dispatched items survive restart, definitive failures release their own slots', async () => {
  let stored = {};
  let clock = 100_000;
  const bootstrap = () => createSendQuota({ load: () => structuredClone(stored), save: (data) => { stored = structuredClone(data); }, now: () => clock });
  let quota = bootstrap();
  const limits = { minute: 2, hour: 3 };
  const key = 'group:456';
  const reserve = (media, count) => quota.reserve(key, media, limits, count);
  const batch = reserve('text', 2);
  clock += 61_000;
  assert.throws(() => reserve('text'), { statusCode: 429 });
  quota.reserve('group:457', 'text', limits).finish();
  reserve('image').finish();
  const accepted = batch.dispatch(async () => 'message-id');
  await assert.rejects(batch.dispatch(async () => { throw new Error('rejected'); }), /rejected/);
  assert.equal(await accepted, 'message-id');
  batch.finish();
  const unknown = reserve('text');
  await assert.rejects(unknown.dispatch(async () => { throw unknownDelivery('lost response'); }), { code: 'QQ_SEND_UNKNOWN' });
  for (const media of ['image', 'voice']) await reserve(media).dispatch(async () => {});
  quota = bootstrap();
  assert.throws(() => reserve('text'), { statusCode: 429 });
  for (const media of ['image', 'voice']) assert.throws(() => reserve(media, 2), { statusCode: 429 });
  clock += 60_000;
  assert.throws(() => reserve('text', 2), { statusCode: 429 });
  reserve('text').finish();
  clock += 3_600_000;
  reserve('text', 2).finish();
});
