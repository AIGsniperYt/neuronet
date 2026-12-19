/**
 * Deterministic diminishing-returns ordering for explicit learning coverage.
 *
 * Each candidate is assigned only to groups supplied from confirmed target
 * links or canonical topic metadata. Selecting an item increases the coverage
 * count for every group it explicitly represents. Later discretionary items
 * from already-covered groups receive a diminishing factor, allowing the
 * planner to reach other topics/targets before repeatedly practising one area.
 * Explicitly essential, learner-selected and carried-forward work is protected.
 */

export const LEARNING_COVERAGE_BREADTH_POLICY_VERSION = 1;

function stableText(value) {
  return value == null ? "" : String(value).trim();
}

function finiteNonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative number.");
  }
  return number;
}

function normalizedGroups(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("coverageGroups must be an array.");
  return [...new Set(value.map(stableText).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function compareRows(left, right) {
  return right.adjustedPriorityScore - left.adjustedPriorityScore ||
    right.basePriorityScore - left.basePriorityScore ||
    left.fitRank - right.fitRank ||
    // If shared target priorities tie at zero, preserve coverage breadth as a
    // genuine tie-breaker before falling back to activity-native priority.
    right.coverageBreadthFactor - left.coverageBreadthFactor ||
    right.baselinePriorityScore - left.baselinePriorityScore ||
    (Number(left.candidate.dueAt) || Number.MAX_SAFE_INTEGER) -
      (Number(right.candidate.dueAt) || Number.MAX_SAFE_INTEGER) ||
    right.userSelected - left.userSelected ||
    right.futureObligation - left.futureObligation ||
    right.due - left.due ||
    left.candidateId.localeCompare(right.candidateId);
}

/**
 * Re-order already-prioritised candidates without changing their base scores.
 * The factor is 1/sqrt(1+n), where n is the least-covered explicit group
 * represented by the candidate. This is a ranking adjustment, not a learning
 * score or estimate of mastery.
 */
export function orderLearningCandidatesForCoverageBreadth(entries = []) {
  if (!Array.isArray(entries)) throw new TypeError("Coverage-breadth entries must be an array.");
  const seen = new Set();
  const remaining = entries.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new TypeError("Every coverage-breadth entry must be an object.");
    }
    const candidateId = stableText(entry.candidate?.id ?? entry.candidateId);
    if (!candidateId) throw new TypeError("Every coverage-breadth entry requires a candidate ID.");
    if (seen.has(candidateId)) throw new TypeError("Duplicate coverage-breadth candidate ID: " + candidateId);
    seen.add(candidateId);
    const basePriorityScore = finiteNonNegative(entry.priorityScore, "priorityScore");
    const candidate = entry.candidate || {};
    return {
      ...entry,
      candidateId,
      candidate,
      basePriorityScore,
      baselinePriorityScore: Number.isFinite(Number(entry.baselinePriorityScore))
        ? Number(entry.baselinePriorityScore) : 0,
      fitRank: Number.isFinite(Number(entry.fitRank)) ? Number(entry.fitRank) : Number.MAX_SAFE_INTEGER,
      userSelected: candidate.userSelected === true || candidate.decisionInputs?.learnerSelected === true ? 1 : 0,
      futureObligation: candidate.futureObligation === true ? 1 : 0,
      due: candidate.isDue === true ? 1 : 0,
      coverageGroups: normalizedGroups(entry.coverageGroups),
      protected: candidate.essential === true ||
        candidate.userSelected === true ||
        candidate.decisionInputs?.learnerSelected === true ||
        candidate.futureObligation === true
    };
  });

  const coverageCounts = new Map();
  const ordered = [];
  let rebalancedCandidateCount = 0;
  let protectedCandidateCount = 0;

  while (remaining.length) {
    const ranked = remaining.map((entry) => {
      const priorCoverageCount = entry.coverageGroups.length
        ? Math.min(...entry.coverageGroups.map((group) => coverageCounts.get(group) || 0))
        : 0;
      const factor = entry.protected ? 1 : 1 / Math.sqrt(1 + priorCoverageCount);
      return {
        ...entry,
        priorCoverageCount,
        coverageBreadthFactor: factor,
        adjustedPriorityScore: entry.basePriorityScore * factor
      };
    }).sort(compareRows);

    const selected = ranked[0];
    ordered.push({
      ...selected,
      coverageBreadth: {
        policyVersion: LEARNING_COVERAGE_BREADTH_POLICY_VERSION,
        groups: [...selected.coverageGroups],
        priorCoverageCount: selected.priorCoverageCount,
        factor: selected.coverageBreadthFactor,
        basePriorityScore: selected.basePriorityScore,
        adjustedPriorityScore: selected.adjustedPriorityScore,
        protected: selected.protected
      }
    });
    if (selected.protected) protectedCandidateCount += 1;
    if (selected.coverageBreadthFactor < 1) rebalancedCandidateCount += 1;
    for (const group of selected.coverageGroups) {
      coverageCounts.set(group, (coverageCounts.get(group) || 0) + 1);
    }
    const selectedIndex = remaining.findIndex((entry) => entry.candidateId === selected.candidateId);
    remaining.splice(selectedIndex, 1);
  }

  const groupCoverageCounts = Object.fromEntries(
    [...coverageCounts.entries()].sort(([left], [right]) => left.localeCompare(right))
  );
  return {
    policyVersion: LEARNING_COVERAGE_BREADTH_POLICY_VERSION,
    ordered,
    summary: {
      candidateCount: ordered.length,
      groupCount: coverageCounts.size,
      protectedCandidateCount,
      rebalancedCandidateCount,
      groupCoverageCounts,
      note: "Discretionary repeated work in an already-covered explicit topic/target receives diminishing ranking weight. Essential, learner-selected and carried-forward work is not demoted. This balances coverage opportunities; it does not measure mastery."
    }
  };
}
