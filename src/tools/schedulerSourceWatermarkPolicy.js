// Compact, content-redacted fingerprints let Scheduler notice source changes
// that occurred while its view was not mounted, without copying study content.
export const SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION = 1;

export const SCHEDULER_SOURCE_WATERMARK_STORES = Object.freeze([
  "learningSessions",
  "learningEvidence",
  "examQuestionAttempts",
  "examQuestions",
  "learningTargets",
  "learningTargetLinks",
  "learnerProfiles",
  "subjects",
  "decks",
  "heaps",
  "tags",
  "tasks",
  "commitments",
  "cards",
  "nodes",
  "quotes",
  "cues",
  "timerHistory"
]);

const CONTENT_KEYS = new Set([
  "text", "content", "body", "title", "name", "prompt", "front", "back",
  "answer", "answerText", "question", "questionText", "stem",
  "markScheme", "markSchemeText", "notes", "description", "explanation",
  "responseText", "reviewNotes", "markingNotes", "transcript",
  "sourceText", "sourceExcerpt", "html", "markdown", "email", "phone",
  "address", "picture", "avatar", "token", "secret", "password",
  "events", "workIntervals", "history", "auditTrail", "syncMetadata"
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

function projectSession(session) {
  const items = Array.isArray(session?.items) ? session.items : [];
  return {
    id: String(session?.id || ""),
    status: String(session?.status || ""),
    phase: String(session?.phase || ""),
    createdAt: Number(session?.createdAt) || 0,
    updatedAt: Number(session?.updatedAt) || 0,
    startedAt: Number(session?.startedAt) || null,
    completedAt: Number(session?.completedAt) || null,
    currentItemId: session?.currentItemId == null ? null : String(session.currentItemId),
    repairCursor: Number(session?.repairCursor) || 0,
    repairQueue: (Array.isArray(session?.repairQueue) ? session.repairQueue : [])
      .map((id) => String(id || "")).filter(Boolean),
    futureObligations: (Array.isArray(session?.futureObligations) ? session.futureObligations : [])
      .map((item) => ({
        id: String(item?.id || item?.itemId || ""),
        source: String(item?.source || item?.activity || ""),
        status: String(item?.status || "")
      })),
    items: items.map((item) => ({
      id: String(item?.id || ""),
      activity: String(item?.activity || ""),
      firstPassAt: Number(item?.firstPass?.occurredAt) || null,
      firstPassOutcome: item?.firstPass?.outcome == null
        ? null
        : String(item.firstPass.outcome),
      firstPassConfidence: item?.firstPass?.confidence == null
        ? null
        : Number(item.firstPass.confidence),
      firstPassNeedsRepair: item?.firstPass?.needsRepair === true,
      repairAttemptCount: Array.isArray(item?.repairAttempts)
        ? item.repairAttempts.length
        : 0,
      repairResolvedAt: Number(item?.repairResolvedAt) || null
    }))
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
  return {
    id: String(record?.id || ""),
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

function markerFor(store, record) {
  if (store === "learningSessions") return projectSession(record);
  if (store === "learnerProfiles") return projectLearnerProfile(record);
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
  if (Number(previous.policyVersion) !== SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION ||
      Number(current.policyVersion) !== SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION) {
    throw new RangeError("Scheduler source-watermark policy versions are incompatible.");
  }
  if (!Array.isArray(previous.sources) || !Array.isArray(current.sources)) {
    throw new TypeError("Scheduler source-watermark snapshots require source arrays.");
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
