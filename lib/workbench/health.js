import fs from 'node:fs';
import path from 'node:path';

export const tailBytes = (p, bytes) => {
  try {
    const st = fs.statSync(p);
    const len = Math.min(bytes, st.size);
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(p, 'r');
    try { fs.readSync(fd, buf, 0, len, st.size - len); } finally { fs.closeSync(fd); }
    return buf.toString('utf8');
  } catch { return ''; }
};
/**
 * 写入门观测（v9.9）：从 logs/scoring.log 末尾取带 blocked 的记录，
 * 汇总今天各原因的条数与最近样例。只读，不写数据目录。
 */
export function readBlockedStats(dataDir, limit = 8) {
  const out = { today: 0, total: 0, byReason: {}, lastAt: 0, recent: [] };
  const tail = tailBytes(path.join(dataDir, 'logs', 'scoring.log'), 600_000);
  if (!tail) return out;
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const start = dayStart.getTime();
  for (const line of tail.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (!Array.isArray(row.blocked) || !row.blocked.length) continue;
    const at = Date.parse(row.at) || 0;
    out.total += row.blocked.length;
    out.lastAt = Math.max(out.lastAt, at);
    for (const r of row.blocked) out.byReason[r] = (out.byReason[r] || 0) + 1;
    if (at >= start) out.today += row.blocked.length;
    out.recent.push({ at, reasons: row.blocked, text: String(row.text || '').slice(0, 60) });
  }
  out.recent = out.recent.slice(-limit).reverse();
  return out;
}
