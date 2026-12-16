const RESPONSE_TYPES = new Set(["opened", "deferred", "dismissed"]);

function text(value) {
  return value == null ? "" : String(value).trim();
}

export function isValidTaskDateKey(value) {
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text(value));
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

/**
 * Normalise the append-only record of a learner responding to Scheduler Todo
 * suggestions. These are Task events, not Memory or Exam learning outcomes.
 */
export function normalizeTaskSuggestionResponseEvents(events = []) {
  if (events == null) return [];
  if (!Array.isArray(events)) {
    throw new TypeError("Task suggestion response history must be an array.");
  }

  const seen = new Set();
  let previousAt = 0;
  return events.map((event, index) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      throw new TypeError("Task suggestion response event " + index + " is invalid.");
    }
    const id = text(event.id);
    const type = text(event.type);
    const at = Number(event.at);
    const localDate = text(event.localDate);
    const policyVersion = Number(event.policyVersion);
    const suggestedDurationMs = event.suggestedDurationMs == null
      ? null
      : Number(event.suggestedDurationMs);
    const planId = text(event.planId) || null;
    const deferredUntil = text(event.deferredUntil) || null;

    if (!id || seen.has(id)) {
      throw new Error("Task suggestion response events require unique IDs.");
    }
    if (!RESPONSE_TYPES.has(type)) {
      throw new Error("Task suggestion response event type is invalid.");
    }
    if (!Number.isFinite(at) || at <= 0 || at < previousAt) {
      throw new Error("Task suggestion response timestamps must be positive and ordered.");
    }
    if (!isValidTaskDateKey(localDate)) {
      throw new Error("Task suggestion response requires a valid local date.");
    }
    if (!Number.isInteger(policyVersion) || policyVersion < 1) {
      throw new Error("Task suggestion response requires a valid policy version.");
    }
    if (suggestedDurationMs != null &&
        (!Number.isFinite(suggestedDurationMs) || suggestedDurationMs <= 0)) {
      throw new Error("Task suggestion response duration must be positive when supplied.");
    }
    if (type === "deferred") {
      if (!deferredUntil || !isValidTaskDateKey(deferredUntil) || deferredUntil <= localDate) {
        throw new Error("A deferred Todo suggestion must have a later valid date.");
      }
    } else if (deferredUntil != null) {
      throw new Error("Only a deferred Todo suggestion may include a deferred-until date.");
    }

    seen.add(id);
    previousAt = at;
    return {
      id,
      type,
      at,
      localDate,
      planId,
      policyVersion,
      suggestedDurationMs,
      deferredUntil
    };
  });
}

export function appendTaskSuggestionResponseEvent(events, event) {
  const existing = normalizeTaskSuggestionResponseEvents(events);
  return normalizeTaskSuggestionResponseEvents([...existing, event]);
}

/**
 * Opened/dismissed suggestions are suppressed for the rest of that local day.
 * Deferred suggestions are suppressed until their explicit deferred-until day.
 */
export function isTaskSuggestionSuppressedOnDate(task, todayKey) {
  if (!isValidTaskDateKey(todayKey)) {
    throw new Error("A valid local date is required to check Task suggestion responses.");
  }
  const events = normalizeTaskSuggestionResponseEvents(task?.schedulerSuggestionEvents || []);
  const latest = events[events.length - 1];
  if (!latest) return false;
  if (latest.type === "deferred") {
    return todayKey < latest.deferredUntil;
  }
  return ["opened", "dismissed"].includes(latest.type) &&
    latest.localDate === todayKey;
}
