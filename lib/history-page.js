/**
 * 历史记录分页的唯一实现：面板「向上加载更早」与服务端合并 QQ 日志共用。
 *
 * before 是当前最旧一条的 id：
 * - 找不到（轮转、去重或日志被清理）时返回 staleBefore，客户端据此回到最新页，
 *   不能返回空页让界面误以为已经到最早一条；
 * - 找到时返回它之前的一页，hasMore 表示再往前还有内容。
 */
export function pageBefore(items, before, limit = 40) {
  const size = Math.max(1, Number(limit) || 40);
  const total = items.length;
  if (before) {
    const index = items.findIndex((item) => item && item.id === before);
    if (index < 0) return { total, items: [], hasMore: false, staleBefore: true };
    const start = Math.max(0, index - size);
    return { total, items: items.slice(start, index), hasMore: start > 0 };
  }
  const start = Math.max(0, total - size);
  return { total, items: items.slice(start), hasMore: start > 0 };
}
