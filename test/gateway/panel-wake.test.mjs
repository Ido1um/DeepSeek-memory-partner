import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PANEL_BATCH_MS_DEFAULT,
  panelSnapshotOf,
  panelWakePrompt
} from '../../lib/panel-wake.js';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

const NOW = new Date('2026-12-05T07:30:05+08:00');

test('面板快照与 QQ 快照同构，未读恒为 0', () => {
  const snapshot = panelSnapshotOf(
    [{ text: '在？', imageCount: 0 }, { text: '看图', imageCount: 2, at: '07:29' }],
    NOW.getTime()
  );
  assert.equal(snapshot.messages.length, 2);
  assert.deepEqual(snapshot.messages[0], {
    sender: '面板',
    userId: 'panel',
    text: '在？',
    isOwner: true,
    ownerLabel: '面板',
    isSelf: false,
    at: '07:30',
    ago: '刚刚'
  });
  assert.equal(snapshot.messages[1].at, '07:29');
  assert.equal(snapshot.unreadCount, 0);
  assert.equal(snapshot.includedUnreadCount, 2);
  assert.equal(snapshot.partial, false);
  assert.equal(snapshot.readThroughSeq, 0);
  assert.equal(snapshot.images, 2);
});

test('面板信封段落顺序与 QQ 对齐，且带令牌/状态/唤醒/回应方式/快照', () => {
  const prompt = panelWakePrompt({
    key: 'private:10001',
    items: [{ text: '第一条' }, { text: '第二条' }],
    token: 'tok',
    roleLine: '【当前角色】助手',
    displayName: '助手',
    lastAiReplyAt: NOW.getTime() - 125000,
    now: NOW
  });
  const order = ['【当前角色】', '【会话令牌】', '【反AI味】', '【此刻状态】', '【当前唤醒】', '【本轮时间】', '【唤醒】', '【回应方式】', '【面板消息】', '【本次消息快照】'];
  let cursor = -1;
  for (const section of order) {
    const at = prompt.indexOf(section);
    assert.ok(at > cursor, `${section} 顺序不对`);
    cursor = at;
  }
  assert.match(prompt, /【会话令牌】tok/);
  assert.match(prompt, /未读 0 条/);
  assert.match(prompt, /面板直发/);
  assert.match(prompt, /你上次发言 2 分钟前/);
  assert.match(prompt, /【唤醒】private:10001（助手）（面板直发）/);
  assert.match(prompt, /不要调用 qq_send_message \/ qq_reply/);
  assert.match(prompt, /【面板消息】\n\n第一条\n第二条/);
  const json = prompt.slice(prompt.indexOf('【本次消息快照】') + '【本次消息快照】'.length).trim().split('\n')[0];
  const snapshot = JSON.parse(json);
  assert.equal(snapshot.messages.length, 2);
  assert.equal(snapshot.unreadCount, 0);
});

test('无令牌时省略令牌段；固定时钟下输出稳定', () => {
  const args = { key: 'private:10001', items: [{ text: 'hi' }], now: NOW };
  const first = panelWakePrompt(args);
  const second = panelWakePrompt(args);
  assert.equal(first, second);
  assert.ok(!first.includes('【会话令牌】'));
  assert.ok(!first.includes('你上次发言'));
  assert.match(first, /【本轮时间】07:30:05/);
});

test('批量窗口默认 8 秒', () => {
  assert.equal(PANEL_BATCH_MS_DEFAULT, 8000);
});

test('rc.2 连续消息保留「X 秒后」间隔标注，并要求只回复一条', () => {
  const t = NOW.getTime();
  const prompt = panelWakePrompt({
    key: 'private:10001',
    items: [
      { text: '第一条', at: t - 12000 },
      { text: '第二条', at: t - 9000 },
      { text: '第三条', at: t - 500 }
    ],
    now: NOW,
    batchWindowMs: 8000
  });
  assert.match(prompt, /【面板消息】\n\n第一条\n（3 秒后，又发来：）\n第二条\n（9 秒后，又发来：）\n第三条/);
  assert.match(prompt, /【合并说明】这是同一轮里连续发来的 3 条消息（窗口约 8 秒），请把它们当成一次输入，只写一条回复。/);
  assert.match(prompt, /合并成一条回复，不要逐条回复/);
});

test('rc.2 批量窗口从第一条起算，后续消息不重置计时器', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  // 只有窗口里还没有计时器时才起 timer；有新消息进来不会先 clear 再重开。
  assert.match(bridge, /if \(!st\.timer\) \{\s*st\.timer = setTimeout\(\(\) => \{ flushPanelBatch\(key\)/);
  assert.match(bridge, /窗口从\*\*第一条\*\*消息起算/);
  const wake = read('lib/panel-wake.js');
  assert.match(wake, /【合并说明】/);
  assert.match(wake, /秒后，又发来/);
});

test('bridge 接入纯模块：导入、8 秒批量、活动渠道标记', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(bridge, /from '\.\.\/\.\.\/\.\.\/lib\/panel-wake\.js'/);
  assert.match(bridge, /PANEL_BATCH_MS = Math\.max\(1000, Number\(cfg\.socialV2\?\.panel\?\.batchWindowMs\) \|\| 8000\)/);
  assert.match(bridge, /setTimeout\(\(\) => \{ flushPanelBatch\(key\)/);
  assert.match(bridge, /function setActiveChannel/);
  assert.match(bridge, /function isPanelTurn/);
});

test('panel-message 只收主人私聊、支持合并与立即 flush', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(bridge, /url\.pathname === '\/api\/socialV2\/panel-message'/);
  assert.match(bridge, /只支持主人私聊/);
  assert.match(bridge, /MEDIA_DIRECT_ONLY/);
  assert.match(bridge, /queuePanelMessage\(key, item\)/);
  assert.match(bridge, /flushPanelBatch\(key\)/);
  assert.match(bridge, /batchMs: PANEL_BATCH_MS/);
});

test('面板轮屏蔽 QQ 工具，图片改投 outbox，语音首版拒绝', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(bridge, /const panelTurn = isPanelTurn\(key\)/);
  assert.match(bridge, /PANEL_TURN_QQ_TOOL/);
  assert.match(bridge, /pushPanelOutboxMedia\(key, 'image'/);
  assert.match(bridge, /PANEL_VOICE_LATER/);
  assert.match(bridge, /panel-outbox-media/);
});

test('finishWindowTurn 记录真实用时并清活动渠道', () => {
  const bridge = read('components/DSH-QQ-bridge/src/bridge.js');
  assert.match(bridge, /windowTurnStartedAt\.set\(String\(sessionId\), Date\.now\(\)\)/);
  assert.match(bridge, /const startedAt = windowTurnStartedAt\.get\(String\(sessionId\)\)/);
  assert.match(bridge, /elapsedMs: startedAt \? Math\.max\(0, Date\.now\(\) - startedAt\) : 0/);
  assert.match(bridge, /setActiveChannel\(key, ''\)/);
});

test('插件侧：outbox 轮询/ack 路由 + 客户端合并 + via 默认 bridge', () => {
  const index = read('lib/index.js');
  assert.match(index, /path: '\/api\/dsmp\/panel\/outbox'/);
  assert.match(index, /path: '\/api\/dsmp\/panel\/outbox\/ack'/);
  assert.match(index, /panelOutboxAck\(ids\)/);
  const client = read('lib/client.js');
  assert.match(client, /loadPanelOutbox/);
  assert.match(client, /mergeOutbox/);
  assert.match(client, /loadPanelOutbox\(\)\.catch/);
  const settings = read('lib/settings.js');
  assert.match(settings, /via: 'bridge'/);
});

test('rc.5 面板轮只读一套历史：不再叠加快照，避免提问/回答各出现两次', () => {
  const client = read('lib/client.js');
  // live 会话的历史（scope=qq）本来就包含面板轮；再合并 chat/messages 快照会让
  // 同一条提问和同一条回答各渲染两遍。
  assert.doesNotMatch(client, /loadPanelTurnMessages/);
  assert.doesNotMatch(client, /panelTurns/);
  assert.match(client, /historyMoreRef\.current = Boolean\(payload\.hasMore\)/);
  assert.match(client, /text: item\.displayText \|\| ''/);
  // 面板轮按 QQ 式多步流程跑，而不是「答一句就收」。
  const wake = read('lib/panel-wake.js');
  assert.match(wake, /这一轮和 QQ 轮一样完整跑/);
  assert.match(wake, /可以连续多步，不要为了收尾跳过步骤/);
  assert.match(wake, /【回应方式】/);
  // rc.4：信封保留来源标记，读侧才能把整段 prompt 还原成主人原话。
  assert.match(wake, /【来自桌面面板 · 不发 QQ】/);
});

test('rc.4 面板文本提取：信封只显示主人原话，不显示快照 JSON', async () => {
  const { panelPromptText } = await import('../../vendor/memory/src/panel-prompt.mjs');
  const legacy = ['【当前对话】', '【来自桌面面板 · 不发 QQ】', '图片仅在桌面面板分享。', '【面板消息】', '老格式'].join('\n');
  assert.equal(panelPromptText(legacy), '老格式');
  const envelope = [
    '【当前角色】助手',
    '【来自桌面面板 · 不发 QQ】',
    '【会话令牌】tok',
    '【回应方式】这一轮和 QQ 轮一样完整跑。',
    '【面板消息】',
    '在吗，刚才我又修复了一些面板上的问题',
    '【附带图片】无',
    '【本次消息快照】',
    '{"messages":[]}',
    '以上消息已提供，无需重复查询。'
  ].join('\n');
  assert.equal(panelPromptText(envelope), '在吗，刚才我又修复了一些面板上的问题');
  // 2.3.4 之前写下的行没有来源标记，退化成按裸【面板消息】行切分（要求带
  // 唤醒信封标记，避免把普通文本里的【面板消息】误当包装）。
  const bare = ['【当前时间】14:27', '【会话令牌】tok', '【面板消息】', '旧行也要还原', '【本次消息快照】', '{}'].join('\n');
  assert.equal(panelPromptText(bare), '旧行也要还原');
  assert.equal(panelPromptText('example text\n【面板消息】\nmessage suffix'), null);
  assert.equal(panelPromptText('普通文本【面板消息】但不在包装里'), null);
});
