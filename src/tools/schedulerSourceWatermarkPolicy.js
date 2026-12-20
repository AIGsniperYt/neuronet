import { normalizeEssentialOverride } from "./tasksModel.js";

// Compact, content-redacted fingerprints let Scheduler notice source changes
// that occurred while its view was not mounted, without copying study content.
export const SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION = 6;

export const SCHEDULER_SOURCE_WATERMARK_STORES = Object.freeze([
  "learningSessions",
  "learningEvidence",
  "examQuestionAttempts",
  "examQuestions",
  "topics",
  "topicRevisionEvents",
  "assessments",
  "learnerProfiles",
  "memoryEtaHistory",
  "subjects",
  "decks",
  "heaps",
  "tags",
  "tasks",
  "commitments",
  "cards",
  "nodes",
  "quotes",
  "cues"
]);

const CONTENT_KEYS = new Set([
  // Mutation timestamps alone do not change Scheduler decisions. The dedicated
  // source projections below retain timestamps only where recency is a real input.
  "updatedAt",
  "text", "content", "body", "title", "name", "prompt", "front", "back",
  "answer", "answerText", "question", "questionText", "stem",
  "markScheme", "markSchemeText", "notes", "description", "explanation",
  "responseText", "reviewNotes", "markingNotes", "transcript",
  "sourceText", "sourceExcerpt", "html", "markdown", "email", "phone",
  "address", "picture", "avatar", "token", "secret", "password",
  "events", "event", "note", "workIntervals", "history", "auditTrail", "syncMetadata"
]);

function sanitizeMetadata(value, key = "", depth = 0) {
  if (CONTENT_KEYS.has(key) || depth > 7 || value === undefined ||
      typeof value === "function" || typeof value === "symbol") return undefined;
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return Number.isFinite(value) || typeof value !== "number" ? value : null;
  }
  if (typeof value === "string") {
    return value.length <= 512 ? value : { omittedLongValue: true, length: value.length };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 2000)
      .map((item) => sanitizeMetadata(item, "", depth + 1))
      .filter((item) => item !== undefined);
  }
  if (typeof value === "object") {
    const result = {};
    for (const childKey of Object.keys(value).sort()) {
      const projected = sanitizeMetadata(value[childKey], childKey, depth + 1);
      if (projected !== undefined) result[childKey] = projected;
    }
    return result;
  }
  return undefined;
}

function safePolicyCode(value) {
  const code = String(value ?? "").trim();
  return /^[a-z0-9][a-z0-9._:-]{0,95}$/i.test(code) ? code : null;
}

function projectSession(session) {
  const items = Array.isArray(session?.items) ? session.items : [];
  const obligations = Array.isArray(session?.futureObligations) ? session.futureObligations : [];
  return {
    id: String(session?.id || ""),
    status: String(session?.status || ""),
    phase: String(session?.phase || ""),
    createdAt: Number(session?.createdAt) || 0,
    startedAt: Number(session?.startedAt) || null,
    completedAt: Number(session?.completedAt) || null,
    currentItemId: session?.currentItemId == null ? null : String(session.currentItemId),
    repairCursor: Number(session?.repairCursor) || 0,
    repairQueue: (Array.isArray(session?.repairQueue) ? session.repairQueue : [])
      .map((id) => String(id || "")).filter(Boolean),
    futureObligations: obligations.map((item) => ({
      itemId: String(item?.itemId || item?.id || ""),
      activity: String(item?.activity || item?.source || ""),
      reasonCode: safePolicyCode(item?.reason),
    })).sort((left, right) =>
      left.itemId.localeCompare(right.itemId) ||
      left.obligationId.localeCompare(right.obligationId) ||
      String(left.reasonCode || "").localeCompare(String(right.reasonCode || ""))
    ),
    items: items.map((item) => {
      const attempts = item?.repairAttempts;
      const repairAttemptCount = Number.isSafeInteger(attempts) && attempts >= 0
        ? attempts
        : Array.isArray(attempts) ? attempts.length : 0;
      return {
        id: String(item?.id || ""),
        activity: String(item?.activity || ""),
        firstPassAt: Number(item?.firstPass?.occurredAt) || null,
        firstPassOutcome: item?.firstPass?.outcome == null
          ? null
          : String(item.firstPass.outcome),
        firstPassConfidence: item?.firstPass?.confidence == null
          ? null
          : Number(item.firstPass.confidence),
        firstPassUncertainty: item?.firstPass?.uncertainty == null
          ? null
          : Number(item.firstPass.uncertainty),
        firstPassNeedsRepair: item?.firstPass?.needsRepair === true,
        repairStatus: String(item?.repairStatus || ""),
        repairReasonCodes: (Array.isArray(item?.repairReasons) ? item.repairReasons : [])
          .map(safePolicyCode).filter(Boolean).sort(),
        repairAttemptCount,
        repairResolvedAt: Number(item?.repairResolvedAt) || null
      };
    })
  };
}

function projectTask(record) {
  const checklist = Array.isArray(record?.checklist) ? record.checklist : [];
  const done = record?.done === true;
  return {
    id: String(record?.id || ""),
    done,
    subjectId: String(record?.subjectId || ""),
    subject: String(record?.subject || ""),
    // Completed tasks still contribute confirmed effort samples to other open
    // tasks, but their old deadline and importance no longer affect selection.
    ...(done ? {} : {
      createdAt: Number(record?.createdAt) || 0,
      dueDate: String(record?.dueDate || ""),
      importance: normalizeTaskImportanceForWatermark(record?.importance),
      essentialOverride: normalizeEssentialOverride(record?.essentialOverride)
    }),
    checklist: checklist.map((item) => ({
      id: String(item?.id || ""),
      done: item?.done === true,
      effortGroupKey: String(item?.effortGroupKey || ""),
      workIntervals: (Array.isArray(item?.workIntervals) ? item.workIntervals : [])
        .map((interval) => ({
          status: String(interval?.status || ""),
          confirmedDurationMs: Number(interval?.confirmedDurationMs) || null
        }))
    })).sort((left, right) => left.id.localeCompare(right.id)),
    suggestionResponses: done ? [] :
      (Array.isArray(record?.schedulerSuggestionEvents) ? record.schedulerSuggestionEvents : [])
        .map((event) => ({
          type: safePolicyCode(event?.type),
          localDate: String(event?.localDate || ""),
          at: Number(event?.at) || 0,
          deferredUntil: String(event?.deferredUntil || ""),
          completedChildIds: (Array.isArray(event?.completedChildIds) ? event.completedChildIds : [])
            .map((id) => String(id || "")).filter(Boolean).sort()
        }))
  };
}

function normalizeTaskImportanceForWatermark(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
  }
  if (typeof value !== "string" || !/^[1-5]$/.test(value.trim())) return null;
  return Number(value.trim());
}

function projectCommitment(record) {
  const recurrence = record?.recurrence || {};
  const completions = record?.completions && typeof record.completions === "object"
    ? record.completions
    : {};
  const occurrenceStates = Object.keys(completions).sort().map((dateKey) => {
    const entry = completions[dateKey] || {};
    return {
      dateKey,
      state: entry.skipped === true ? "skipped" :
        Number(entry.completedAt) > 0 ? "done" : "due"
    };
  });
  return {
    id: String(record?.id || ""),
    archived: Boolean(record?.archivedAt),
    subjectId: String(record?.subjectId || ""),
    subject: String(record?.subject || ""),
    recurrence: {
      frequency: String(recurrence.frequency || ""),
      weekdays: [...new Set((Array.isArray(recurrence.weekdays) ? recurrence.weekdays : [])
        .map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b),
      startDate: String(recurrence.startDate || ""),
      endDate: String(recurrence.endDate || "")
    },
    occurrenceStates
  };
}

function fnv1a64(text) {
  const bytes = new TextEncoder().encode(text);
  const mask = (1n << 64n) - 1n;
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

function projectLearnerProfile(record) {
  const availability = record?.schedulerAvailability || {};
  const memoryProfile = record?.profile && typeof record.profile === "object"
    ? record.profile
    : {};
  const phaseThresholds = memoryProfile.phaseThresholds &&
      typeof memoryProfile.phaseThresholds === "object"
    ? memoryProfile.phaseThresholds
    : null;
  const finiteProfileNumber = (value) =>
    value == null || value === "" || !Number.isFinite(Number(value))
      ? null
      : Number(value);
  return {
    id: String(record?.id || ""),
    // These are the only learner-profile settings read by the Scheduler's
    // current Memory candidate phase/priority calculation.
    memoryPlanning: {
      expectedTrialsToMastery: finiteProfileNumber(memoryProfile.expectedTrialsToMastery),
      phaseThresholds: phaseThresholds ? {
        warmingReviews: finiteProfileNumber(phaseThresholds.warmingReviews),
        stabilisingReviews: finiteProfileNumber(phaseThresholds.stabilisingReviews),
        stableUncertainty: finiteProfileNumber(phaseThresholds.stableUncertainty),
        masteredStability: finiteProfileNumber(phaseThresholds.masteredStability),
        masteredEasyStreak: finiteProfileNumber(phaseThresholds.masteredEasyStreak)
      } : null
    },
    schedulerAvailability: {
      timeZone: String(availability.timeZone || ""),
      policyVersion: availability.policyVersion ?? null,
      weeklyWindows: (Array.isArray(availability.weeklyWindows) ? availability.weeklyWindows : [])
        .map((window) => ({
          id: String(window?.id || ""),
          weekday: Number(window?.weekday),
          startTime: String(window?.startTime || ""),
          endTime: String(window?.endTime || ""),
          confirmed: window?.confirmed === true,
          disambiguation: window?.disambiguation ?? null
        }))
        .sort((left, right) => left.id.localeCompare(right.id)),
      fixedEvents: (Array.isArray(availability.fixedEvents) ? availability.fixedEvents : [])
        .map((event) => ({
          id: String(event?.id || ""),
          dateKey: String(event?.dateKey || ""),
          startTime: String(event?.startTime || ""),
          endTime: String(event?.endTime || ""),
          timeZone: String(event?.timeZone || ""),
          confirmed: event?.confirmed === true,
          source: String(event?.source || ""),
          disambiguation: event?.disambiguation ?? null
        }))
        .sort((left, right) => left.id.localeCompare(right.id))
    }
  };
}

function projectMemoryEtaRecord(record) {
  const actualMs = Number(record?.actualMs);
  const graded = Number(record?.graded);
  const seen = graded > 0 ? graded : Number(record?.cards);
  const rawPerCardMs = actualMs > 0 && seen > 0 ? actualMs / seen : null;
  const perCardMs = Number.isFinite(rawPerCardMs) && rawPerCardMs > 0
    ? Math.min(120000, Math.max(1500, rawPerCardMs))
    : null;
  return {
    perCardMs,
    // Match the candidate policy's observed-pace label check exactly.
    hasObservedPace: actualMs > 0 &&
      Number(record?.graded ?? record?.cards ?? 0) > 0
  };
}

function projectTopic(topic) {
  return {
    id: String(topic?.id || ""),
    subjectId: String(topic?.subjectId || ""),
    titleFingerprint: fnv1a64(String(topic?.title || "")),
    priority: Number(topic?.priority) || 0,
    weakness: topic?.weakness === true,
    status: String(topic?.status || ""),
    order: Number(topic?.order) || 0
  };
}

function markerFor(store, record) {
  if (store === "learningSessions") return projectSession(record);
  if (store === "topics") return projectTopic(record);
  if (store === "memoryEtaHistory") return projectMemoryEtaRecord(record);
  if (store === "learnerProfiles") return projectLearnerProfile(record);
  if (store === "tasks") return projectTask(record);
  if (store === "commitments") return projectCommitment(record);
  return sanitizeMetadata(record);
}

/**
 * Capture one compact count/fingerprint per source store.
 * The digest is computed from scheduling/evidence metadata only; content fields
 * such as prompts, answers, question text and personal notes are not persisted.
 */
export function createSchedulerSourceWatermarks({
  subjectId,
  capturedAt = Date.now(),
  sources = {}
} = {}) {
  const subject = String(subjectId || "").trim();
  if (!subject) throw new TypeError("Source-watermark subject ID is required.");
  const timestamp = Number(capturedAt);
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new TypeError("Source-watermark capture time must be finite and non-negative.");
  }
  if (!sources || typeof sources !== "object" || Array.isArray(sources)) {
    throw new TypeError("Source-watermark records must be supplied as an object.");
  }

  const watermarks = SCHEDULER_SOURCE_WATERMARK_STORES.map((store) => {
    const records = sources[store] == null ? [] : sources[store];
    if (!Array.isArray(records)) {
      throw new TypeError("Source-watermark records for " + store + " must be an array.");
    }
    const projected = records.map((record) => markerFor(store, record))
      .sort((left, right) =>
        String(left?.id || "").localeCompare(String(right?.id || ""))
      );
    return {
      store,
      recordCount: projected.length,
      fingerprint: fnv1a64(JSON.stringify(projected))
    };
  });

  return {
    policyVersion: SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION,
    subjectId: subject,
    capturedAt: timestamp,
    sources: watermarks
  };
}

/** Compare two snapshots and return only changed source categories. */
export function compareSchedulerSourceWatermarks(previous, current) {
  if (!previous || !current || typeof previous !== "object" || typeof current !== "object") {
    throw new TypeError("Two Scheduler source-watermark snapshots are required.");
  }
  if (String(previous.subjectId || "") !== String(current.subjectId || "")) {
    throw new RangeError("Scheduler source watermarks must belong to the same subject.");
  }
  if (!Array.isArray(previous.sources) || !Array.isArray(current.sources)) {
    throw new TypeError("Scheduler source-watermark snapshots require source arrays.");
  }
  const currentVersion = Number(current.policyVersion);
  const previousVersion = Number(previous.policyVersion);
  if (currentVersion !== SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION) {
    throw new RangeError("The current Scheduler source-watermark policy version is unsupported.");
  }
  if (Number.isFinite(previousVersion) && previousVersion > currentVersion) {
    throw new RangeError("The saved plan uses a newer Scheduler source-watermark policy; update NeuroNet before rebuilding it.");
  }
  if (!Number.isFinite(previousVersion) || previousVersion < currentVersion) {
    // A changed fingerprint contract makes an older snapshot incomparable.
    // Request one rebuild rather than leaving the saved plan permanently
    // uncheckable. A future-version snapshot fails closed above to avoid
    // silently downgrading a plan created by newer code.
    return [{
      store: "schedulerPolicy",
      previousRecordCount: 1,
      currentRecordCount: 1
    }];
  }

  const previousByStore = new Map(previous.sources.map((row) => [String(row?.store || ""), row]));
  const currentByStore = new Map(current.sources.map((row) => [String(row?.store || ""), row]));
  const stores = [...new Set([...previousByStore.keys(), ...currentByStore.keys()])]
    .filter(Boolean)
    .sort();

  return stores.filter((store) => {
    const before = previousByStore.get(store);
    const after = currentByStore.get(store);
    return !before || !after ||
      Number(before.recordCount) !== Number(after.recordCount) ||
      String(before.fingerprint || "") !== String(after.fingerprint || "");
  }).map((store) => ({
    store,
    previousRecordCount: Number(previousByStore.get(store)?.recordCount) || 0,
    currentRecordCount: Number(currentByStore.get(store)?.recordCount) || 0
  }));
}
