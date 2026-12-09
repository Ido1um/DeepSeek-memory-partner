/**
 * 主动机会检查（2.3.9）：从"掷骰子"改成硬判据。
 *
 * 旧逻辑：定时器到点后按概率（默认 0.4，配置 0.3）随机唤醒她，让她判断要不要主动说话。
 * 结果是：明明没有新消息、也没有想说的话，她也会被叫醒，查一遍未读发现什么都没有，
 * 回一句"没有新消息"继续睡——面板上就多出一轮空对话（生产实测每 30–90 分钟一次）。
 *
 * 新判据：只有真的"有事可说"才唤醒——
 *   · 有未读消息（normal 唤醒没覆盖到的情况，兜底用）；
 *   · 或者有未到期的"想说但还没说"（pendingThought）且距上次来信超过 idleThresholdMs；
 * 夜间（23:00–08:00）不主动查岗，正在会话中（busy）也不打扰。
 */

/** 默认夜间静默开始/结束小时（含开始、不含结束）。 */
export const PROACTIVE_NIGHT_START_HOUR = 23;
export const PROACTIVE_NIGHT_END_HOUR = 8;

/**
 * 数"真正还没处理"的未读：seq 必须大于已读水位（lastReadThroughSeq）。
 *
 * 背景（2026-12-08 生产实测）：18:00 的主动检查仅凭 `st.unread.length > 0` 就唤醒了，
 * 但那几条其实是十点前已经回过、只是水位后来被回滚/重放过的陈旧消息。用已读水位
 * 过滤后，只有水位之后到达的消息才算未读，避免旧消息把人叫醒。
 *
 * @param {Array<{seq?: number, isSelf?: boolean}>} unread
 * @param {number} lastReadThroughSeq
 * @returns {number}
 */
export function countFreshUnread(unread, lastReadThroughSeq = 0) {
  if (!Array.isArray(unread)) return 0;
  const watermark = Number.isFinite(Number(lastReadThroughSeq)) ? Number(lastReadThroughSeq) : 0;
  let count = 0;
  for (const m of unread) {
    if (!m || m.isSelf) continue;
    const seq = Number(m.seq);
    if (!Number.isFinite(seq)) continue;
    if (seq > watermark) count += 1;
  }
  return count;
}

/**
 * 判断这一轮主动机会检查是否应该唤醒。
 * 纯函数，便于单测；调用方负责真正发唤醒。
 *
 * @param {object} input
 * @param {number} [input.unreadCount]     当前未读条数
 * @param {number} [input.pendingThoughts] 未过期的 pendingThought 条数
 * @param {number} [input.idleMs]          距最后一次来信的毫秒数
 * @param {number} [input.idleThresholdMs] 触发 pendingThought 路径所需的最小空闲时长
 * @param {boolean}[input.busy]            会话是否正忙
 * @param {number} [input.hour]            当前小时（0–23），默认取本机时间
 * @returns {{wake: boolean, reason: 'busy'|'night'|'unread'|'pendingThought'|'nothing'}}
 */
export function shouldProactiveWake({
  unreadCount = 0,
  pendingThoughts = 0,
  idleMs = 0,
  idleThresholdMs = 15 * 60 * 1000,
  busy = false,
  hour = new Date().getHours(),
} = {}) {
  if (busy) return { wake: false, reason: 'busy' };
  const h = Number(hour);
  const night = Number.isFinite(h) && (h >= PROACTIVE_NIGHT_START_HOUR || h < PROACTIVE_NIGHT_END_HOUR);
  if (night) return { wake: false, reason: 'night' };
  if (Number(unreadCount) > 0) return { wake: true, reason: 'unread' };
  if (Number(pendingThoughts) > 0 && Number(idleMs) >= Number(idleThresholdMs)) {
    return { wake: true, reason: 'pendingThought' };
  }
  return { wake: false, reason: 'nothing' };
}
