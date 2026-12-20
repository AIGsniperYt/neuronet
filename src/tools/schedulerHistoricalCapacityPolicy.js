// Pure projection of observed Memory and Exam Question activity into local-day
// capacity samples. Kept outside the Scheduler UI so the evidence rules can be
// tested independently from DOM state and plan orchestration.

export function collectSchedulerHistoricalDailySamples({
  memoryEvidence = [],
  questionAttempts = [],
  windowDays = 30,
  now = Date.now()
} = {}) {
  const currentTime = Number(now);
  if (!Number.isFinite(currentTime)) {
    throw new Error("Scheduler historical-sample time must be a finite timestamp.");
  }
  const cutoff = currentTime - Math.max(1, Number(windowDays) || 30) * 86400000;
  const byDate = new Map();

  const add = (occurredAt, answeringMs, reviewMs, sessionId, activity) => {
    const timestamp = Number(occurredAt);
    // A session ID is required to establish that the duration belongs to a
    // genuine learning activity rather than incidental elapsed time.
    if (!sessionId) return;
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > currentTime + 60000) return;
    const validDuration = (value) => {
      const duration = Number(value);
      return Number.isFinite(duration) && duration >= 500 && duration <= 4 * 60 * 60 * 1000
        ? duration
        : 0;
    };
    const answer = validDuration(answeringMs);
    const review = validDuration(reviewMs);
    if (answer + review <= 0) return;

    const date = new Date(timestamp);
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
    const sample = byDate.get(key) || {
      date: key,
      productiveStudyMs: 0,
      elapsedLearningActivityMs: 0,
      answeringMs: 0,
      reviewMs: 0,
      memoryAnsweringMs: 0,
      memoryReviewMs: 0,
      examAnsweringMs: 0,
      examReviewMs: 0,
      evidenceCount: 0
    };
    // Capacity is anchored to observed answer-phase duration only. Marking
    // and review dwell remain activity evidence, not equivalent focus capacity.
    sample.productiveStudyMs += answer;
    sample.elapsedLearningActivityMs += answer + review;
    sample.answeringMs += answer;
    sample.reviewMs += review;
    if (activity === "memory") {
      sample.memoryAnsweringMs += answer;
      sample.memoryReviewMs += review;
    } else {
      sample.examAnsweringMs += answer;
      sample.examReviewMs += review;
    }
    sample.evidenceCount += 1;
    byDate.set(key, sample);
  };

  for (const evidence of memoryEvidence) {
    const responseMs = Number(
      evidence.outcome?.responseTimeMs ??
      evidence.outcome?.observedResponseTimeMs ??
      evidence.outcome?.responseTimeMsUsedForSrs
    );
    const reviewMs = Number(evidence.outcome?.answerReviewDwellMs ?? 0);
    add(evidence.occurredAt, responseMs, reviewMs, evidence.sessionId, "memory");
  }

  for (const attempt of questionAttempts) {
    add(
      attempt.occurredAt,
      attempt.timing?.answeringTimeMs,
      attempt.timing?.markingDwellMs,
      attempt.sessionId,
      "exam"
    );
  }

  return [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, sample]) => sample);
}
