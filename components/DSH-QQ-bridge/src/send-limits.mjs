const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const TIERS = ['ownerPrivate', 'private', 'group'];
const MEDIA = ['text', 'image', 'voice'];
const WINDOWS = ['minute', 'hour'];

const quota = (value, fallback, min = 0) => {
  const number = Number(value ?? fallback);
  return Number.isSafeInteger(number) && number >= min ? number : fallback;
};

export function effectiveSendLimits({ send = {}, voice = {} } = {}) {
  const legacy = {
    text: { minute: quota(send?.maxSendPerMinute, 8), hour: quota(send?.maxSendPerHour, 60) },
    image: { minute: quota(send?.maxImagesPerMinute, 1, 1), hour: 0 },
    voice: { minute: quota(voice?.maxPerMinute, 2), hour: quota(voice?.maxPerHour, 10) },
    burst: quota(send?.burstMaxMessages, 8, 1)
  };
  return Object.fromEntries(TIERS.map((tier) => {
    const entry = send?.limits?.[tier];
    const limits = Object.fromEntries(MEDIA.map((media) => [media, Object.fromEntries(WINDOWS.map((window) => [
      window, quota(entry?.[media]?.[window], tier === 'ownerPrivate' ? 0 : legacy[media][window])
    ]))]));
    return [tier, { ...limits, burst: quota(entry?.burst, legacy.burst, 1) }];
  }));
}

function validateFields(value, allowed, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length ||
      Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(`${name} 包含无效的限额字段`);
  }
}

export function patchSendLimits(current, patch) {
  validateFields(patch, TIERS, '发送限额');
  for (const [tier, fields] of Object.entries(patch)) {
    validateFields(fields, [...MEDIA, 'burst'], tier);
    for (const [media, value] of Object.entries(fields)) {
      if (media === 'burst') {
        if (!Number.isSafeInteger(value) || value < 1) throw new Error('单次批量上限必须为正整数');
        current[tier].burst = value;
        continue;
      }
      validateFields(value, WINDOWS, media);
      for (const [window, count] of Object.entries(value)) {
        if (!Number.isSafeInteger(count) || count < 0) throw new Error('发送限额必须为非负整数');
        current[tier][media][window] = count;
      }
    }
  }
  return current;
}

export function sendLimitTier(key, ownerKey) {
  if (key?.startsWith('group:')) return 'group';
  return key && key === ownerKey ? 'ownerPrivate' : 'private';
}

export function unknownDelivery(error) {
  return Object.assign(new Error(`发送结果未知：${error?.message ?? error}`, { cause: error }), {
    code: 'QQ_SEND_UNKNOWN', statusCode: 502
  });
}

// Pending work stays in memory. Only dispatches that may have reached OneBot survive a restart.
export function createSendQuota({ load, save, now = Date.now, onSaveError = () => {} }) {
  const history = new Map(Object.entries(load() ?? {}));
  const pending = new Map();

  function prune(at) {
    for (const [key, bucket] of history) {
      for (const media of MEDIA) {
        if (Array.isArray(bucket[media])) bucket[media] = bucket[media].filter((entry) => at - entry.at < HOUR);
      }
      if (MEDIA.every((media) => !bucket[media]?.length)) history.delete(key);
    }
  }

  function persist() {
    save(Object.fromEntries(history));
  }

  function reserve(key, media, limits, count = 1) {
    const at = now();
    prune(at);
    const bucketKey = `${key}/${media}`;
    const queued = pending.get(bucketKey) ?? 0;
    const entries = history.get(key)?.[media] ?? [];
    const minute = entries.filter((entry) => at - entry.at < MINUTE).length;
    if ((limits.minute > 0 && minute + queued + count > limits.minute) ||
        (limits.hour > 0 && entries.length + queued + count > limits.hour)) {
      const label = { text: '文字、表情或拍一拍', image: '图片', voice: '语音' }[media];
      throw Object.assign(new Error(`${label}发送频率超限，请稍后再试`), { statusCode: 429 });
    }
    pending.set(bucketKey, queued + count);
    let remaining = count;

    function release(units) {
      remaining -= units;
      const left = (pending.get(bucketKey) ?? 0) - units;
      if (left > 0) pending.set(bucketKey, left);
      else pending.delete(bucketKey);
    }

    return {
      finish() { if (remaining) release(remaining); },
      async dispatch(send) {
        if (remaining < 1) throw new Error('发送请求没有预占额度');
        const at = now();
        prune(at);
        const bucket = history.get(key) ?? {};
        history.set(key, bucket);
        const entry = { at };
        (bucket[media] ??= []).push(entry);
        release(1);
        try {
          persist();
        } catch (error) {
          bucket[media].pop();
          throw error;
        }
        try {
          return await send();
        } catch (error) {
          if (error?.code !== 'QQ_SEND_UNKNOWN') {
            const entries = history.get(key)?.[media];
            const index = entries?.indexOf(entry) ?? -1;
            if (index >= 0) {
              entries.splice(index, 1);
              try { persist(); } catch (saveError) {
                entries.splice(index, 0, entry);
                onSaveError(saveError);
              }
            }
          }
          throw error;
        }
      }
    };
  }
  return { reserve };
}
