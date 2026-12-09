/**
 * 窗口账本 reply 清洗（2.3.9 补丁）。
 *
 * 背景：reserved2 模式下她的整轮回话都走 qq_* 工具，assistant 可见文本只剩两种——
 *   · 真正的叙述/感受（偶尔有）；
 *   · 内部状态回执，例如「没有新消息。」「没有新消息，继续潜水。」
 * 回复检查（replyCheck）和「未设置唤醒条件提醒」也会在同一个 turn 里再落一句这类回执，
 * 于是窗口账本 turn.reply 被它污染：面板上看起来像"她的感受"变成了状态句。
 *
 * 这里只做一件事：把纯状态行的 reply 清空，别的不动。
 */

/** 内部状态回执的句式（整行匹配；都是她自己说的状态确认，不面向主人）。 */
const INTERNAL_STATUS_PATTERNS = [
  /^没有新消息/,
  /^暂无新消息/,
  /^新消息没有/,
  /^已读/,
  /^已经读过/,
  /^继续潜水/,
  /^继续保持潜水/,
  /^保持潜水/,
  /^已进入潜水/,
  /^进入潜水/,
  /^已安排唤醒/,
  /^唤醒条件已/,
  /^水位/,
  /^等待.*唤醒/,
];

/** 状态行一般很短；超过这个长度的句子按真实内容处理，避免误删。 */
const INTERNAL_STATUS_MAX_CHARS = 60;

/** 单行是否像内部状态回执。 */
export function looksLikeInternalStatus(line) {
  const text = String(line ?? '').trim();
  if (!text) return false;
  if (text.length > INTERNAL_STATUS_MAX_CHARS) return false;
  return INTERNAL_STATUS_PATTERNS.some((re) => re.test(text));
}

/**
 * 清洗整轮 reply：丢掉纯状态行，保留其余文本。
 * 全部都是状态行时返回空串（调用方据此判定"这轮没有真正的回复文本"）。
 *
 * @param {string} text
 * @returns {string}
 */
export function cleanWindowReply(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const kept = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !looksLikeInternalStatus(line));
  return kept.join('\n').trim();
}
