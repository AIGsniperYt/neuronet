/**
 * Conservative essential-work classification for the daily workload floor.
 *
 * Priority is not a mastery score. This policy consumes only explicit
 * learner/source signals: carried-forward obligations, explicit essential
 * overrides, high importance paired with an urgent confirmed deadline, or a
 * high-importance Memory review that is already due. A due date alone never
 * promotes an item.
 */

export const ESSENTIAL_WORK_POLICY_VERSION = 2;
export const HIGH_IMPORTANCE_MINIMUM = 4;

function localDateKey(date, timeZone = null) {
  if (timeZone) {
    let parts;
    try {
      parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(date);
    } catch {
      throw new TypeError("timeZone must be a valid IANA time zone.");
    }
    const values = Object.fromEntries(
      parts.filter((part) => part.type !== "literal")
        .map((part) => [part.type, part.value])
    );
    return values.year + "-" + values.month + "-" + values.day;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

export function parseDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const timestamp = Date.parse(match[0] + "T00:00:00.000Z");
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === match[0] ? match[0] : null;
}

function dateState(value, now, timeZone = null) {
  if (value == null || value === "") return "unknown";
  let key = null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    key = parseDateOnly(value);
  } else {
    const numeric = typeof value === "number"
      ? value
      : (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())
        ? Number(value)
        : NaN);
    const timestamp = Number.isFinite(numeric) && numeric >= 0
      ? numeric
      : Date.parse(String(value));
    if (Number.isFinite(timestamp) && timestamp >= 0) {
      key = localDateKey(new Date(timestamp), timeZone);
    }
  }
  if (!key) return "unknown";
  const today = localDateKey(new Date(now), timeZone);
  return key < today ? "overdue" : key === today ? "today" : "upcoming";
}

function hasConfirmedAssessmentDateEvidence(evidence) {
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) return false;
  if (evidence.confirmed !== true) return false;
  if (!["official", "learner-confirmed"].includes(evidence.sourceType)) return false;
  return typeof evidence.sourceId === "string" && evidence.sourceId.trim().length > 0;
}

function readDeadline(candidate, now, timeZone = null) {
  const assessmentDate = candidate?.assessmentDate;
  if (assessmentDate != null && assessmentDate !== "" &&
      hasConfirmedAssessmentDateEvidence(candidate?.assessmentDateEvidence)) {
    // Assessment dates are calendar dates, not timestamps. Reject ambiguous
    // values rather than silently shifting them across local timezones.
    const key = typeof assessmentDate === "string" ? parseDateOnly(assessmentDate) : null;
    return {
      state: key ? dateState(key, now, timeZone) : "unknown",
      value: key,
      source: "assessmentDate",
      evidence: candidate.assessmentDateEvidence
    };
  }

  // These fields are supplied by existing canonical task/deadline adapters.
  // Assessment dates deliberately do not fall through to this generic path.
  for (const field of ["deadlineAt", "deadlineDate"]) {
    const value = candidate?.[field];
    if (value == null || value === "") continue;
    return { state: dateState(value, now, timeZone), value, source: field };
  }
  return { state: "unknown", value: null, source: null };
}

function readImportance(candidate) {
  const value = candidate?.importance;
  if (value == null || value === "") {
    return { state: "unknown", value: null };
  }
  if (typeof value === "number" || (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim()))) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 1 || number > 5) {
      return { state: "unknown", value: null };
    }
    return {
      state: number >= HIGH_IMPORTANCE_MINIMUM ? "high" : "not-high",
      value: number
    };
  }
  const normalized = String(value).trim().toLowerCase();
  if (["critical", "high"].includes(normalized)) return { state: "high", value: normalized };
  if (["low", "normal", "medium"].includes(normalized)) return { state: "not-high", value: normalized };
  return { state: "unknown", value: null };
}

function readMemoryReviewDue(candidate, now, timeZone = null) {
  if (candidate?.activity !== "memory") {
    return { state: "not-applicable", value: null };
  }
  const value = candidate.reviewDueAt ?? candidate.dueAt ?? null;
  if (value == null || value === "") return { state: "unknown", value: null };

  // Memory uses a zero/null nextReview value for genuinely new items as well
  // as for old data paths. It is only evidence of an overdue review when a
  // previous review is independently established.
  const snapshot = candidate.decisionInputs?.memoryStateSnapshot || {};
  const rawReviewCount = candidate.reviewCount ?? snapshot.reviewCount;
  const reviewCount = rawReviewCount == null || rawReviewCount === ""
    ? null
    : Number(rawReviewCount);
  if (Number(value) === 0) {
    if (reviewCount === 0) return { state: "not-yet-reviewed", value };
    if (Number.isFinite(reviewCount) && reviewCount > 0) return { state: "overdue", value };
    const lastReview = candidate.lastReviewAt ?? snapshot.lastReview ?? null;
    if (lastReview != null && lastReview !== "" && Number(lastReview) > 0) {
      return { state: "overdue", value };
    }
    return { state: "unknown", value };
  }

  const state = dateState(value, now);
  return { state, value };
}

function readLearnerOverride(candidate) {
  const value = candidate?.essentialOverride;
  if (value == null || value === "") return null;
  if (value === true || value === "essential") return "essential";
  if (value === false || value === "discretionary") return "discretionary";
  throw new TypeError(
    "essentialOverride must be true, false, 'essential' or 'discretionary'."
  );
}

export function classifyEssentialWorkCandidate(candidate, { now = Date.now(), timeZone = null } = {}) {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new TypeError("An essential-work candidate must be an object.");
  }
  const id = String(candidate.id || "").trim();
  if (!id) throw new TypeError("Every essential-work candidate requires a stable ID.");
  const timestamp = Number(now);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    throw new TypeError("now must be a positive timestamp.");
  }

  const importance = readImportance(candidate);
  const deadline = readDeadline(candidate, timestamp, timeZone);
  const reviewDue = readMemoryReviewDue(candidate, timestamp, timeZone);
  const learnerOverride = readLearnerOverride(candidate);
  const carryForward = candidate.futureObligation === true;
  const sourceMarkedEssential = candidate.essential === true;
  const urgentDeadline = ["today", "overdue"].includes(deadline.state);
  const urgentMemoryReview = ["today", "overdue"].includes(reviewDue.state);

  let essential = false;
  let source = "none";
  const reasons = [];
  const reasonCodes = [];

  // An unresolved session obligation cannot silently disappear because a
  // later caller supplied a contradictory discretionary override.
  if (carryForward) {
    essential = true;
    source = "carried-forward-obligation";
    reasonCodes.push("unfinished-work");
    reasons.push("Unfinished work carried forward from an earlier learning session remains essential.");
    if (learnerOverride === "discretionary") {
      reasons.push("The discretionary override does not erase a persisted unfinished-work obligation.");
    }
  } else if (learnerOverride === "essential") {
    essential = true;
    source = "learner-override";
    reasonCodes.push("learner-promoted");
    reasons.push("The learner explicitly promoted this item into the essential floor.");
  } else if (learnerOverride === "discretionary") {
    source = "learner-override";
    reasonCodes.push("learner-kept-discretionary");
    reasons.push("The learner explicitly kept this item outside the essential floor.");
  } else if (sourceMarkedEssential) {
    essential = true;
    source = "explicit-source-label";
    reasonCodes.push("explicit-essential");
    reasons.push("The source explicitly marked this item as essential.");
  } else if (importance.state === "high" && urgentDeadline) {
    essential = true;
    source = "high-importance-urgent-deadline";
    reasonCodes.push("high-importance", "urgent-deadline");
    reasons.push("High importance is paired with a confirmed deadline that is due today or overdue.");
  } else if (importance.state === "high" && urgentMemoryReview) {
    essential = true;
    source = "high-importance-due-memory-review";
    reasonCodes.push("high-importance", "due-memory-review");
    reasons.push("This Memory item has learner-assigned high importance and its scheduled review is due.");
  } else {
    source = "no-confirmed-essential-signal";
    reasonCodes.push("not-promoted");
    if (importance.state === "unknown") {
      reasons.push("Importance is unknown; no importance level is inferred.");
    } else if (importance.state === "not-high") {
      reasons.push("The recorded importance is below the existing high-importance band.");
    }
    if (deadline.state === "unknown") {
      reasons.push("No confirmed assessment/deadline date is available; the date remains unknown.");
    } else if (deadline.state === "upcoming") {
      reasons.push("The confirmed deadline is upcoming, not due today or overdue.");
    }
    if (reviewDue.state === "today" || reviewDue.state === "overdue") {
      reasons.push("A due Memory review alone does not make an item essential.");
    } else if (reviewDue.state === "not-yet-reviewed") {
      reasons.push("This Memory item has no completed review history; its zero-valued date is a new-item state, not an overdue obligation.");
    }
    if (!reasons.length) {
      reasons.push("No confirmed signal currently qualifies this item for the essential floor.");
    }
  }

  return {
    policyVersion: ESSENTIAL_WORK_POLICY_VERSION,
    candidateId: id,
    classification: essential ? "essential" : "discretionary",
    essential,
    source,
    reasonCodes,
    reasons,
    importanceState: importance.state,
    importanceValue: importance.value,
    deadlineState: deadline.state,
    deadlineSource: deadline.source,
    deadlineValue: deadline.value == null ? null : String(deadline.value),
    deadlineEvidence: deadline.evidence || null,
    memoryReviewDueState: reviewDue.state,
    learnerOverride
  };
}

export function classifyEssentialWorkCandidates(candidates = [], { now = Date.now(), timeZone = null } = {}) {
  if (!Array.isArray(candidates)) {
    throw new TypeError("Essential-work candidates must be an array.");
  }
  const seen = new Set();
  const decisions = [];
  const classifiedCandidates = candidates.map((candidate) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new TypeError("Every essential-work candidate must be an object.");
    }
    const id = String(candidate.id || "").trim();
    if (!id) throw new TypeError("Every essential-work candidate requires a stable ID.");
    if (seen.has(id)) throw new TypeError("Duplicate essential-work candidate ID: " + id + ".");
    seen.add(id);

    const decision = classifyEssentialWorkCandidate(candidate, { now, timeZone });
    decisions.push(decision);
    const previousInputs = candidate.decisionInputs &&
      typeof candidate.decisionInputs === "object" && !Array.isArray(candidate.decisionInputs)
      ? candidate.decisionInputs
      : {};
    return {
      ...candidate,
      essential: decision.essential,
      decisionInputs: {
        ...previousInputs,
        essentialWorkClassification: decision
      }
    };
  });

  const counts = {
    total: decisions.length,
    essential: decisions.filter((item) => item.essential).length,
    discretionary: decisions.filter((item) => !item.essential).length,
    carriedForward: decisions.filter((item) => item.source === "carried-forward-obligation").length,
    learnerPromoted: decisions.filter((item) => item.source === "learner-override" && item.essential).length,
    learnerKeptDiscretionary: decisions.filter((item) => item.source === "learner-override" && !item.essential).length,
    urgentDeadlineAndImportance: decisions.filter((item) => item.source === "high-importance-urgent-deadline").length,
    overdueMemoryAndImportance: decisions.filter((item) => item.source === "high-importance-due-memory-review").length,
    unknownImportance: decisions.filter((item) => item.importanceState === "unknown").length,
    unknownDeadline: decisions.filter((item) => item.deadlineState === "unknown").length
  };

  return {
    candidates: classifiedCandidates,
    policy: {
      policyVersion: ESSENTIAL_WORK_POLICY_VERSION,
      method: "explicit-signals-and-rule-combinations",
      highImportanceMinimum: HIGH_IMPORTANCE_MINIMUM,
      deadlineUrgencyStates: ["today", "overdue"],
      notes: [
        "A normal due item is not essential solely because its review date has arrived.",
        "A high-importance label must be paired with a due/overdue confirmed deadline, or (for Memory only) a due/overdue SRS review.",
        "Carried-forward unfinished work remains essential; missing importance or deadline data remains unknown.",
        "The learner can explicitly promote or keep discretionary a non-carry-forward item through essentialOverride."
      ],
      counts,
      decisions
    }
  };
}
