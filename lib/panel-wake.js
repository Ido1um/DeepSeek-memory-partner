// 2.3.4：面板直发的唤醒信封。
//
// 面板消息由 QQ bridge 渲染成与 QQ 唤醒同构的 prompt（bridge 内联太晚才发现
// 它只能被整进程加载），把纯渲染部分抽到这里，便于单测与后续复用——
// 2.4 的 lib/core/panel-prompt.js 是同一思路的隔离实现。
//
// 这里只负责「拼字符串」：时间、令牌、角色行、上次发言都由调用方传入，
// 不读系统时钟、不碰网络与磁盘。

export const PANEL_BATCH_MS_DEFAULT = 8000;
export const PANEL_BATCH_MAX_DEFAULT = 20;
// 2.3.4-rc.2：批次里两条消息间隔超过这个值，就不再把它们当成「连续输入」；
// 但也允许把它们放进同一轮（用户明确要 8 秒窗口合并），只是标注间隔。
export const PANEL_GROUP_MAX_GAP_MS_DEFAULT = 8000;
export const PANEL_WAKE_VERSION = 2;

const CLOCK_RE = /^\d{2}:\d{2}$/;

function hhmm(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 面板线的快照：结构与 QQ 的【本次消息快照】一致，但未读恒为 0。 */
export function panelSnapshotOf(items, nowMs = Date.now()) {
  const list = Array.isArray(items) ? items.filter((it) => it && String(it.text || '').trim()) : [];
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const at = hhmm(now);
  const messages = list.map((it) => ({
    sender: '面板',
    userId: 'panel',
    text: String(it.text || ''),
    isOwner: true,
    ownerLabel: '面板',
    isSelf: false,
    at: CLOCK_RE.test(String(it.at || '')) ? it.at : at,
    ago: '刚刚'
  }));
  const images = list.reduce((n, it) => n + (Number(it.imageCount) || 0), 0);
  const snapshot = {
    messages,
    recent: [],
    now: at,
    unreadCount: 0,
    includedUnreadCount: messages.length,
    readThroughSeq: 0,
    partial: false
  };
  if (images > 0) snapshot.images = images;
  return snapshot;
}

/** 面板轮的唤醒 prompt：段落顺序对齐 buildWakePromptV2，语义换成面板。 */
export function panelWakePrompt({
  key,
  items,
  token = '',
  roleLine = '',
  displayName = '',
  lastAiReplyAt = 0,
  now = new Date(),
  batchWindowMs = PANEL_BATCH_MS_DEFAULT
} = {}) {
  const st = { agentToken: String(token || '') };
  const role = String(roleLine || '');
  const who = String(displayName || '').trim();
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();
  const last = Number(lastAiReplyAt) || 0;
  const lastAiMin = last > 0 ? Math.max(0, Math.round((nowMs - last) / 60000)) : null;
  const statusBits = ['面板直发', 'QQ 未读不参与本轮', '未读 0 条'];
  if (lastAiMin != null) statusBits.push(`你上次发言 ${lastAiMin} 分钟前`);

  const list = Array.isArray(items) ? items : [];
  // 2.3.4-rc.2：同一窗口里的连续消息合并成一段，但保留「X 秒后」的间隔标注，
  // 让模型看得出这是一次连发；条数 >1 时单独给一条「合并成一条回复」的说明。
  const textLines = [];
  let prevAt = 0;
  for (const it of list) {
    const text = String(it.text || '');
    if (!text) continue;
    const at = Number(it.at) || 0;
    if (textLines.length > 0 && prevAt && at) {
      const gap = Math.max(0, at - prevAt);
      if (gap >= 1000) textLines.push(`（${Math.round(gap / 1000)} 秒后，又发来：）\n${text}`);
      else textLines.push(text);
    } else {
      textLines.push(text);
    }
    if (at) prevAt = at;
  }
  const merged = textLines.join('\n');
  const count = textLines.length;
  const images = list.reduce((n, it) => n + (Number(it.imageCount) || 0), 0);
  const imageNote = images
    ? `【附带图片】${images} 张，已作为图片附件提供；不要调用 qq_send_image 去看图。\n\n`
    : '';

  const lines = [];
  if (role) lines.push(role.trimEnd());
  // 2.3.4-rc.4：保留面板来源标记，读侧（panelPromptText / panelOrigin）靠它
  // 把整段唤醒信封还原成主人真正说的那句话；没有它，面板会把快照 JSON 当成
  // 用户消息显示出来。
  lines.push('【来自桌面面板 · 不发 QQ】');
  if (st.agentToken) lines.push(`【会话令牌】${st.agentToken}（调用 qq_memory_* 等工具时带上；这是本机回环令牌，不要写进任何对外内容）`);
  lines.push('【反AI味】你不是客服：不用有求必应，可以装傻、已读乱回、拒绝推荐。');
  lines.push(`【此刻状态】${statusBits.join('；')}`);
  lines.push('【当前唤醒】面板直发（主人从 DSH 桌面面板发来）；不需要 qq_mark_read / qq_set_wake_config');
  lines.push(`【本轮时间】${nowDate.toLocaleTimeString('zh-CN', { hour12: false })}`);
  lines.push(`【唤醒】${key || ''}${who ? `（${who}）` : ''}（面板直发）`);
  lines.push('【回应方式】这一轮和 QQ 轮一样完整跑：该查记忆就查（qq_memory_*）、该看当前状态就看，需要发图/语音就用 qq_send_image / qq_send_voice / qq_tts（本轮自动投到面板，不会发 QQ），可以连续多步，不要为了收尾跳过步骤。准备好后，把要对主人说的话直接写成文字输出到当前会话，面板会自动显示；本轮如果有多条消息，合并成一条回复，不要逐条回复。不要调用 qq_send_message / qq_reply / qq_send_poke / qq_send_sticker 等把消息发到 QQ 的工具；也不要调用 qq_wait_for_messages（面板轮没有 QQ 新消息可等，调了只会空耗这一轮）。');
  lines.push('【面板消息】');
  lines.push(merged || (images ? '（只发了图片，没有文字）' : ''));
  if (count > 1) {
    lines.push(`【合并说明】这是同一轮里连续发来的 ${count} 条消息（窗口约 ${Math.round(Number(batchWindowMs) / 1000)} 秒），请把它们当成一次输入，只写一条回复。`);
  }
  if (imageNote) lines.push(imageNote.trimEnd());
  lines.push('【本次消息快照】');
  lines.push(JSON.stringify(panelSnapshotOf(list, nowMs)));
  lines.push('以上消息已提供，无需重复查询。');
  return lines.join('\n\n');
}
