import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { configureTools, registerMemoryTools } from '../lib/tools.js';
import { layeredRecall } from '../vendor/memory/src/retrieval.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SID = 'session-abcdef12-3456-7890';
const DAY = '2026-11-09';

configureTools({ vendorDir: path.join(ROOT, 'vendor', 'memory', 'src') });

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-expand-'));
}

function writeJsonl(file, rows) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
}

function seedTurns(dir) {
  writeJsonl(path.join(dir, 'window', SID, 'turns.jsonl'), [
    {
      turn: 42,
      at: '2026-11-09T20:00:00+08:00',
      key: 'private:10001',
      userRaw: { text: '主人原话：周末去看展吗' },
      spoken: [{ text: '她说：去呀，我早就想看了' }],
      reply: { text: '想法：别又临时改时间' }
    },
    {
      turn: 43,
      at: '2026-11-09T20:03:00+08:00',
      key: 'private:10001',
      userRaw: { text: '主人原话：那就周六下午' },
      spoken: [{ text: '她说：好，记下了' }]
    }
  ]);
}

function seedEpisode(dir) {
  writeJsonl(path.join(dir, 'episodes', '2026-11.jsonl'), [
    {
      id: `ep-${DAY}-abcdef12-42`,
      day: DAY,
      sessionId: SID,
      turnFrom: 42,
      turnTo: 43,
      atFrom: '2026-11-09T20:00:00+08:00',
      atTo: '2026-11-09T20:03:00+08:00',
      title: '周末看展',
      scene: '聊到周六下午去看展，她把时间记下了',
      topics: ['t-life'],
      summarized: true
    }
  ]);
}

function setup(dir) {
  const registered = [];
  const ctx = { tools: { register: (definition) => { registered.push(definition); return () => {}; } } };
  registerMemoryTools({
    ctx,
    dir: () => dir,
    canWrite: () => false,
    ownerKey: () => 'private:10001',
    attachments: null,
    logger: () => {}
  });
  return registered.find((definition) => definition.name === 'dsmp_memory_window');
}

test('window 工具：8 位会话前缀也能展开', async () => {
  const dir = tmpDir();
  seedTurns(dir);
  const tool = setup(dir);
  const out = await tool.execute({ sessionId: 'abcdef12', turnFrom: 42, turnTo: 43 });
  const text = out.text;
  assert.match(text, /第 42 轮/);
  assert.match(text, /主人原话：周末去看展吗/);
  assert.match(text, /她说：去呀/);
});

test('window 工具：episodeId 自动带上轮次范围', async () => {
  const dir = tmpDir();
  seedTurns(dir);
  seedEpisode(dir);
  const tool = setup(dir);
  const out = await tool.execute({ episodeId: '#ep-abcdef12-42' });
  const text = out.text;
  assert.match(text, /周末看展/);
  assert.match(text, /第 42–43 轮/);
  assert.match(text, /主人原话：那就周六下午/);
});

test('检索注入：情境段行尾带可按 episodeId 展开的短号', () => {
  const dir = tmpDir();
  seedEpisode(dir);
  // 固定时钟：这个用例种子写死 2026-11-09，若用 Date.now() 会在一个月后
  // 滑出 recentDays（7）与 monthDays（30）窗口，变成随运行日期失败的定时炸弹。
  const result = layeredRecall(dir, {
    query: '看展 周六',
    sessionId: SID,
    key: 'private:10001',
    now: Date.parse('2026-11-10T00:00:00+08:00'),
    cfg: { enabled: true }
  });
  const joined = result.lines.join('\n');
  assert.match(joined, /#ep-abcdef12-42/);
});
