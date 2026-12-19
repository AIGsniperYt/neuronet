// Keep Scheduler-launched Memory activity scope deterministic and fail-closed.
export function scopeMemoryQueueToSchedulerItem(cards, {
  sessionId = null,
  targetId = null
} = {}) {
  const supplied = Array.isArray(cards) ? cards : [];
  if (!sessionId) return supplied;
  if (targetId == null || String(targetId).trim() === "") return [];
  const expectedId = String(targetId);
  return supplied.filter((card) =>
    String(card?.record?.id ?? card?.id ?? "") === expectedId
  );
}
