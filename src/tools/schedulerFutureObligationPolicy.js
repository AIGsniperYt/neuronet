// Reconstruct unresolved obligations from prior learning sessions. This policy
// receives explicit evidence and catalogues so it can be tested independently
// from Scheduler UI state while preserving provenance and duration explanations.

function scopeContainsQuestion(question, scope) {
  if (!question || question.status === "archived") return false;
  const context = question.context || {};
  if (context.subjectId !== scope.subjectId) return false;
  if (scope.topicIds?.length) {
    const questionTopics = new Set([
      ...(context.topicIds || []),
      ...(Array.isArray(question.parts) ? question.parts.flatMap((part) => part.topicIds || []) : [])
    ].map(String));
    if (![...questionTopics].some((id) => scope.topicIds.includes(id))) return false;
  }
  if (scope.specificationRefs?.length &&
      !(context.specificationRefs || []).some((ref) => scope.specificationRefs.includes(ref))) return false;
  if (scope.paperId && String(context.paperId || "") !== String(scope.paperId)) return false;
  return true;
}

function hasSuccessfulEvidenceAfter(obligation, activity, targetId, questionAttempts, memoryEvidence) {
  const createdAt = Math.max(0, Number(obligation.createdAt) || 0);
  if (activity === "exam-question") {
    return questionAttempts.some((attempt) => {
      if (String(attempt.target?.id || "") !== String(targetId) ||
          Number(attempt.occurredAt || 0) <= createdAt) return false;
      const outcome = attempt.outcome || {};
      const awarded = Number(outcome.awardedMarks);
      const available = Number(outcome.availableMarks);
      const explicitRatio = Number(outcome.scoreRatio);
      const ratio = Number.isFinite(explicitRatio)
        ? explicitRatio
        : Number.isFinite(awarded) && Number.isFinite(available) && available > 0
          ? awarded / available
          : null;
      const confidence = Number(outcome.confidence ?? attempt.confidence);
      return ratio !== null && ratio >= 1 && ratio <= 1 &&
        Number.isFinite(confidence) && confidence >= 0.7;
    });
  }
  return memoryEvidence.some((attempt) =>
    String(attempt.target?.id || "") === String(targetId) &&
    Number(attempt.occurredAt || 0) > createdAt &&
    attempt.outcome?.grade === "easy"
  );
}

export function collectUnresolvedSchedulerFutureObligations({
  subject,
  activityMode = "mixed",
  examScope = {},
  sessions = [],
  questionAttempts = [],
  memoryEvidence = [],
  questions = [],
  cards = [],
  nodes = [],
  etaHistory = [],
  estimateMemoryActivityDurations = () => ({}),
  estimateCardsMs = () => null
} = {}) {
  if (!subject?.id || !subject?.key) {
    throw new Error("A subject with stable ID and key is required to resolve Scheduler obligations.");
  }
  const includeMemory = activityMode !== "exam-only";
  const includeExam = activityMode !== "memory-only";
  const obligationsById = new Map();
  const satisfiedObligationKeys = new Set();
  let satisfiedCount = 0;
  let outOfScopeCount = 0;
  const countSatisfiedObligation = (itemId) => {
    const key = "item:" + itemId;
    if (satisfiedObligationKeys.has(key)) return;
    satisfiedObligationKeys.add(key);
    satisfiedCount += 1;
  };

  for (const session of sessions) {
    for (const obligation of session.futureObligations || []) {
      const itemId = String(obligation.itemId || "");
      if (!itemId) continue;
      const separator = itemId.indexOf(":");
      if (separator < 1) continue;
      const prefix = itemId.slice(0, separator);
      const targetId = itemId.slice(separator + 1);
      const activity = prefix === "exam-question" ? "exam-question" :
        prefix === "memory" ? (obligation.activity || "memory") : null;
      if (!activity) continue;

      if (hasSuccessfulEvidenceAfter(obligation, activity, targetId, questionAttempts, memoryEvidence)) {
        countSatisfiedObligation(itemId);
        continue;
      }

      const sourceSubjectId = session.context?.subjectId || "";
      if (sourceSubjectId && sourceSubjectId !== subject.id) {
        outOfScopeCount += 1;
        continue;
      }

      if (activity === "exam-question") {
        if (!includeExam) continue;
        const question = questions.find((record) => record.id === targetId);
        if (!scopeContainsQuestion(question, examScope)) {
          outOfScopeCount += 1;
          continue;
        }
      } else {
        if (!includeMemory) continue;
        const card = cards.find((record) => record.id === targetId);
        const node = nodes.find((record) => record.id === targetId && record.type === "analysis");
        const memoryRecord = card || node;
        if (!memoryRecord) {
          outOfScopeCount += 1;
          continue;
        }
        if (card && String(card.deck || "") !== subject.key) {
          outOfScopeCount += 1;
          continue;
        }
        if (node && node.subjectId !== subject.id && String(node.subject || "") !== subject.key) {
          outOfScopeCount += 1;
          continue;
        }
      }

      const existing = obligationsById.get(itemId);
      const source = {
        itemId,
        activity,
        targetId,
        reason: String(obligation.reason || "Unresolved work from an earlier learning session."),
        createdAt: Number(obligation.createdAt) || 0,
        sourceSessionId: session.id
      };
      if (!existing) {
        obligationsById.set(itemId, {
          ...source,
          sourceSessionIds: [session.id]
        });
      } else {
        existing.sourceSessionIds = [...new Set([...existing.sourceSessionIds, session.id])];
        if (source.createdAt > existing.createdAt) {
          existing.createdAt = source.createdAt;
          existing.reason = source.reason;
        }
      }
    }
  }

  const memoryDurationEstimates = includeMemory
    ? estimateMemoryActivityDurations(memoryEvidence)
    : {};
  const memoryCandidates = [];
  const examQuestionIds = [];
  const unresolved = [...obligationsById.values()];

  for (const obligation of unresolved) {
    if (obligation.activity === "exam-question") {
      examQuestionIds.push(obligation.targetId);
      continue;
    }
    const card = cards.find((record) => record.id === obligation.targetId);
    const estimatedDurationMs = card
      ? estimateCardsMs({ cards: 1, records: etaHistory || [] })
      : memoryDurationEstimates[obligation.targetId] ?? null;
    const durationSource = card
      ? ((etaHistory || []).some((entry) =>
          Number(entry?.actualMs) > 0 && Number(entry?.graded ?? entry?.cards ?? 0) > 0
        ) ? "observed-session-pace" : "default-card-prior")
      : estimatedDurationMs == null ? "unavailable" : "repeated-exact-item-history";
    memoryCandidates.push({
      id: obligation.targetId,
      kind: card ? "flashcard" : "analysis",
      activity: "memory",
      priorityScore: 0,
      estimatedDurationMs,
      futureObligation: true,
      futureObligationSources: [...obligation.sourceSessionIds],
      reasons: [{
        code: "future-obligation",
        label: "Unresolved work carried forward from an earlier learning session",
        contribution: 0,
        rawContribution: 0
      }],
      decisionInputs: {
        model: "future-obligation-requeue",
        policyVersion: 1,
        targetId: obligation.targetId,
        sourceSessionIds: [...obligation.sourceSessionIds],
        originalReason: obligation.reason,
        originalCreatedAt: obligation.createdAt,
        planningScope: {
          subjectId: subject.id,
          subjectKey: subject.key
        },
        durationEstimate: {
          estimatedMs: estimatedDurationMs,
          source: durationSource
        }
      },
      selectionReason: "Future obligation: " + obligation.reason
    });
  }

  return {
    memoryCandidates,
    examQuestionIds,
    unresolved,
    satisfiedCount,
    outOfScopeCount
  };
}
