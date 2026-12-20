// Pure session-progress accounting. First-pass completion, queue exhaustion
// and an in-flight current card are separate facts; none alone means a session
// has been formally completed.

export function getMemorySessionProgress({
  heapItems = [],
  surpriseCards = [],
  currentCard = null,
  gradedKeys = new Set(),
  getCardQueueKey = () => null
} = {}) {
  const heap = Array.isArray(heapItems) ? heapItems : [];
  const surprises = Array.isArray(surpriseCards) ? surpriseCards : [];
  const pendingKeys = new Set();

  const considerFirstPass = (card) => {
    const key = getCardQueueKey(card);
    if (key && !gradedKeys.has(key)) pendingKeys.add(key);
  };

  heap.forEach((item) => considerFirstPass(item?.card));
  surprises.forEach(considerFirstPass);
  considerFirstPass(currentCard);

  const queuedEntryCount = heap.length + surprises.length;
  const currentCardPending = Boolean(
    currentCard?.review?.required && !currentCard.review.graded
  );

  return {
    firstPassRemainingCount: pendingKeys.size,
    firstPassComplete: pendingKeys.size === 0,
    queuedEntryCount,
    queueExhausted: queuedEntryCount === 0,
    currentCardPending
  };
}
