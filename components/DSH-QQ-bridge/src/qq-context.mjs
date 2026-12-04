
export function newQqContext(sessionId, opened = false) {
  return { sessionId, opened, refreshed: false, sections: {}, pending: {} };
}

export function qqContextMode(context, rotation) {
  if (!context.opened) return 'opening';
  const threshold = Number(rotation?.threshold);
  const used = Number(rotation?.real?.maxRecent);
  const waiting = Object.values(context.pending).some(delivery => delivery.mode === 'refresh');
  if (!context.refreshed && !waiting && threshold > 0 && used >= Math.ceil(threshold * 0.6) && !rotation.due) {
    return 'refresh';
  }
  return 'lean';
}

export function confirmQqContext(context, event) {
  if (event?.type !== 'user/message') return null;
  const rpcId = event.data?.source?.rpcId;
  if (typeof rpcId !== 'string' || !Object.hasOwn(context.pending, rpcId)) return null;
  const delivery = context.pending[rpcId];
  delete context.pending[rpcId];
  context.opened = true;
  if (delivery.mode === 'refresh') context.refreshed = true;
  if (delivery.sections) context.sections = delivery.sections;
  return delivery;
}
