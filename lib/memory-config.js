import { mergeSettings } from './settings.js';
import { normalizeReview, effectiveReviewMode } from '../vendor/memory/src/review.mjs';
import { normalizeScoring } from '../vendor/memory/src/scoring-runner.mjs';
import { normalizeSelfMention } from '../vendor/memory/src/self-mention.mjs';

export function extractionMode(options) {
  if (options?.enabled !== true || options.mode === 'off') return 'off';
  return options.mode === 'write' ? 'write' : 'shadow';
}

export function resolveMemoryConfig(settingsMemory = {}, bridgeMemory = {}) {
  const config = mergeSettings(bridgeMemory, settingsMemory);
  const scoring = normalizeScoring(config.scoring);
  const dailyScoring = normalizeScoring({
    ...config.scoring, mode: 'shadow', ...config.dailyScoring
  });
  const review = normalizeReview(config.review);
  const selfMention = normalizeSelfMention(config.selfMention);
  const extractMode = extractionMode(config.extract);
  const entryMode = extractionMode(config.entryExtract);
  const source = (key, field) => {
    const has = (object) => field ? Object.hasOwn(object[key] || {}, field) : Object.hasOwn(object, key);
    return has(settingsMemory) ? 'dsmp' : has(bridgeMemory) ? 'bridge' : 'default';
  };
  const stage = (mode, configuredBy) => ({ mode, source: configuredBy });
  return {
    config: { ...config, scoring, dailyScoring, review, reviewScoring: scoring, selfMention,
      extract: { ...config.extract, enabled: extractMode !== 'off', mode: extractMode },
      entryExtract: { ...config.entryExtract, enabled: entryMode !== 'off', mode: entryMode }
    },
    stages: {
      inbound: stage(scoring.mode, source('scoring', 'mode')),
      settlement: stage(dailyScoring.mode, source('dailyScoring', 'mode')),
      extraction: stage(extractMode, source('extract', 'mode') === 'default' ? source('extract', 'enabled') : source('extract', 'mode')),
      episodeExtraction: stage(entryMode, source('entryExtract', 'mode') === 'default' ? source('entryExtract', 'enabled') : source('entryExtract', 'mode')),
      merge: stage(config.extract?.mergeIntoEntry === true ? extractMode : 'off', source('extract', 'mergeIntoEntry')),
      review: stage(effectiveReviewMode(review, scoring.mode), source('review', 'mode')),
      selfMention: stage(selfMention.mode, source('selfMention', 'mode'))
    }
  };
}
