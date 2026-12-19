const STORAGE_PREFIX = "neuronet:system-messages:v1:";
export const SYSTEM_MESSAGE_MAX_VISIBLE = 4;
export const SYSTEM_MESSAGE_DEFAULT_TTL_MS = 28_000;
export const SYSTEM_MESSAGE_DEFAULT_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function cleanText(value, maxLength) {
  return String(value ?? "").trim().slice(0, maxLength);
}

export function systemMessageStorageKey(scope = "neuronet") {
  return STORAGE_PREFIX + encodeURIComponent(String(scope || "neuronet"));
}

export function normalizeSystemMessage(input, now = Date.now()) {
  if (!input || typeof input !== "object") return null;
  const id = cleanText(input.id, 120);
  const body = cleanText(input.body, 520);
  if (!id || !body) return null;

  const action = input.action && typeof input.action === "object"
    && cleanText(input.action.label, 48)
    && typeof input.action.onClick === "function"
    ? { label: cleanText(input.action.label, 48), onClick: input.action.onClick }
    : null;

  return {
    id,
    source: cleanText(input.source || "general", 80) || "general",
    sourceLabel: cleanText(input.sourceLabel || input.source || "NeuroNet", 48) || "NeuroNet",
    title: cleanText(input.title, 100),
    body,
    reason: cleanText(input.reason, 320),
    priority: clampNumber(input.priority, 1, 5, 2),
    kind: ["guidance", "insight", "transition"].includes(input.kind) ? input.kind : "guidance",
    ttlMs: clampNumber(input.ttlMs, 5_000, 120_000, SYSTEM_MESSAGE_DEFAULT_TTL_MS),
    cooldownMs: clampNumber(input.cooldownMs, 0, 7 * 24 * HOUR_MS, SYSTEM_MESSAGE_DEFAULT_COOLDOWN_MS),
    action,
    createdAt: Number.isFinite(Number(input.createdAt)) ? Number(input.createdAt) : now
  };
}

/**
 * Keeps visible messages in arrival order. The newest accepted message is
 * appended, so a normal column layout leaves it nearest the bottom-right
 * anchor. A full stack only yields to a strictly higher-priority message.
 */
export function selectVisibleSystemMessages(existing, incoming, maxVisible = SYSTEM_MESSAGE_MAX_VISIBLE) {
  if (!incoming || !incoming.id) {
    return { accepted: false, messages: Array.isArray(existing) ? [...existing] : [], reason: "invalid" };
  }

  const limit = clampNumber(maxVisible, 1, SYSTEM_MESSAGE_MAX_VISIBLE, SYSTEM_MESSAGE_MAX_VISIBLE);
  const current = (Array.isArray(existing) ? existing : []).filter(
    (message) => message && message.id !== incoming.id
  );

  if (current.length < limit) {
    return { accepted: true, messages: [...current, incoming], evictedId: null, reason: "" };
  }

  const lowest = current.reduce((candidate, message) => {
    if (!candidate) return message;
    if (Number(message.priority || 0) < Number(candidate.priority || 0)) return message;
    if (Number(message.priority || 0) === Number(candidate.priority || 0)
        && Number(message.createdAt || 0) < Number(candidate.createdAt || 0)) return message;
    return candidate;
  }, null);

  if (!lowest || Number(incoming.priority || 0) <= Number(lowest.priority || 0)) {
    return { accepted: false, messages: current, evictedId: null, reason: "capacity" };
  }

  return {
    accepted: true,
    messages: [...current.filter((message) => message.id !== lowest.id), incoming],
    evictedId: lowest.id,
    reason: ""
  };
}

export function shouldSuppressSystemMessage({
  message,
  preferences = {},
  now = Date.now(),
  recent = preferences.recent,
  maxPerHour = 6,
  maxPerSourcePerHour = 2,
  existingVisible = false
} = {}) {
  if (!message?.id || !message?.body) return "invalid";
  if (preferences.enabled === false) return "disabled";
  if (Number(preferences.quietUntil || 0) > now) return "quiet";

  const dismissed = Array.isArray(preferences.dismissedIds) ? preferences.dismissedIds : [];
  if (dismissed.includes(message.id)) return "dismissed";

  // Updating a message that is already visible is not a new trigger:
  // refresh its copy/action/expiry without consuming another cooldown slot.
  if (existingVisible) return "";

  const lastShown = Number(preferences.lastShownAt?.[message.id] || 0);
  if (lastShown && now - lastShown < Number(message.cooldownMs || 0)) return "cooldown";

  const windowEvents = (Array.isArray(recent) ? recent : []).filter(
    (event) => event && Number(event.at) > now - HOUR_MS
  );
  if (windowEvents.length >= clampNumber(maxPerHour, 1, 24, 6)) return "hourly-limit";

  const sourceCount = windowEvents.filter((event) => event.source === message.source).length;
  if (sourceCount >= clampNumber(maxPerSourcePerHour, 1, 12, 2)) return "source-limit";

  return "";
}

function emptyPreferences() {
  return {
    enabled: true,
    quietUntil: 0,
    dismissedIds: [],
    lastShownAt: {},
    recent: []
  };
}

function normalizePreferences(value) {
  const source = value && typeof value === "object" ? value : {};
  const lastShownAt = source.lastShownAt && typeof source.lastShownAt === "object"
    ? Object.fromEntries(
      Object.entries(source.lastShownAt)
        .filter(([key, at]) => key && Number.isFinite(Number(at)))
        .slice(-80)
    )
    : {};

  return {
    enabled: source.enabled !== false,
    quietUntil: Number.isFinite(Number(source.quietUntil)) ? Number(source.quietUntil) : 0,
    dismissedIds: Array.isArray(source.dismissedIds)
      ? [...new Set(source.dismissedIds.map((id) => cleanText(id, 120)).filter(Boolean))].slice(-80)
      : [],
    lastShownAt,
    recent: Array.isArray(source.recent)
      ? source.recent
        .filter((event) => event && cleanText(event.source, 80) && Number.isFinite(Number(event.at)))
        .map((event) => ({ source: cleanText(event.source, 80), at: Number(event.at) }))
        .slice(-40)
      : []
  };
}

function readPreferences(storage, key) {
  try {
    if (!storage?.getItem) return emptyPreferences();
    return normalizePreferences(JSON.parse(storage.getItem(key) || "null"));
  } catch {
    return emptyPreferences();
  }
}

function writePreferences(storage, key, preferences) {
  try {
    storage?.setItem?.(key, JSON.stringify(preferences));
  } catch (error) {
    console.warn("[SYSTEM MESSAGES] Preferences could not be saved:", error);
  }
}

function makeButton(documentRef, className, label, onClick, ariaLabel = "") {
  const button = documentRef.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  button.addEventListener("click", onClick);
  return button;
}

/**
 * A bounded in-app guidance surface. Triggers supply meaning and actions;
 * this controller owns priority, expiry, frequency limits, persistence and
 * accessible presentation. It deliberately does not reuse ordinary toasts.
 */
export function createSystemMessages({
  root = globalThis.document?.getElementById?.("nnSystemMessageRoot"),
  getScope = () => "neuronet",
  storage = (() => {
    try { return globalThis.localStorage; } catch { return null; }
  })(),
  now = () => Date.now(),
  maxVisible = SYSTEM_MESSAGE_MAX_VISIBLE,
  maxPerHour = 6,
  maxPerSourcePerHour = 2,
  pauseDurationMs = HOUR_MS
} = {}) {
  const documentRef = root?.ownerDocument || globalThis.document;
  const limit = clampNumber(maxVisible, 1, SYSTEM_MESSAGE_MAX_VISIBLE, SYSTEM_MESSAGE_MAX_VISIBLE);
  const pauseMs = clampNumber(pauseDurationMs, 60_000, 24 * HOUR_MS, HOUR_MS);
  let scope = "";
  let storageKey = "";
  let preferences = emptyPreferences();
  let visible = [];
  let pauseTimer = null;
  let destroyed = false;

  function getCurrentScope() {
    try { return String(getScope?.() || "neuronet"); } catch { return "neuronet"; }
  }

  function clearTimer(entry) {
    if (entry?.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
  }

  function clearVisible() {
    for (const entry of visible) clearTimer(entry);
    visible = [];
  }

  function clearPauseTimer() {
    if (pauseTimer !== null) clearTimeout(pauseTimer);
    pauseTimer = null;
  }

  function schedulePauseExpiry() {
    clearPauseTimer();
    const remaining = Number(preferences.quietUntil || 0) - now();
    if (remaining <= 0) {
      render();
      return;
    }
    pauseTimer = setTimeout(() => {
      pauseTimer = null;
      if (destroyed) return;
      syncScope();
      if (Number(preferences.quietUntil || 0) > now()) {
        schedulePauseExpiry();
        return;
      }
      render();
    }, remaining);
  }

  function syncScope() {
    const nextScope = getCurrentScope();
    if (nextScope === scope) return false;
    clearPauseTimer();
    clearVisible();
    scope = nextScope;
    storageKey = systemMessageStorageKey(scope);
    preferences = readPreferences(storage, storageKey);
    render();
    return true;
  }

  function persist() {
    writePreferences(storage, storageKey, preferences);
  }

  function removeVisible(id, { remember = false } = {}) {
    const entry = visible.find((item) => item.message.id === id);
    if (!entry) return false;
    clearTimer(entry);
    visible = visible.filter((item) => item !== entry);
    if (remember) {
      preferences.dismissedIds = [...preferences.dismissedIds.filter((item) => item !== id), id].slice(-80);
      persist();
    }
    render();
    return true;
  }

  function setEnabled(enabled) {
    syncScope();
    preferences.enabled = Boolean(enabled);
    if (!preferences.enabled) clearVisible();
    persist();
    render();
  }

  function pauseFor(durationMs = pauseMs) {
    syncScope();
    preferences.quietUntil = now() + clampNumber(durationMs, 60_000, 24 * HOUR_MS, pauseMs);
    clearVisible();
    persist();
    schedulePauseExpiry();
    render();
  }

  function resume() {
    syncScope();
    preferences.quietUntil = 0;
    clearPauseTimer();
    persist();
    render();
  }

  function makeStatus(message, actionLabel, action) {
    const status = documentRef.createElement("div");
    status.className = "nn-system-message-status";
    status.setAttribute("role", "status");
    const copy = documentRef.createElement("span");
    copy.textContent = message;
    status.appendChild(copy);
    status.appendChild(makeButton(documentRef, "nn-system-message-status-action", actionLabel, action));
    return status;
  }

  function makeCard(entry) {
    const message = entry.message;
    const card = documentRef.createElement("article");
    card.className = "nn-system-message";
    card.dataset.systemMessageId = message.id;
    card.dataset.kind = message.kind;
    card.setAttribute("role", "status");
    card.setAttribute("aria-live", "polite");
    card.setAttribute("aria-atomic", "false");

    const header = documentRef.createElement("div");
    header.className = "nn-system-message-header";
    const brand = documentRef.createElement("span");
    brand.className = "nn-system-message-source";
    brand.textContent = message.sourceLabel;
    header.appendChild(brand);
    header.appendChild(makeButton(
      documentRef,
      "nn-system-message-dismiss",
      "×",
      () => removeVisible(message.id, { remember: true }),
      "Dismiss guidance"
    ));
    card.appendChild(header);

    if (message.title) {
      const title = documentRef.createElement("h3");
      title.className = "nn-system-message-title";
      title.textContent = message.title;
      card.appendChild(title);
    }

    const body = documentRef.createElement("p");
    body.className = "nn-system-message-body";
    body.textContent = message.body;
    card.appendChild(body);

    if (message.reason) {
      const details = documentRef.createElement("details");
      details.className = "nn-system-message-reason";
      const summary = documentRef.createElement("summary");
      summary.textContent = "Why am I seeing this?";
      const reason = documentRef.createElement("p");
      reason.textContent = message.reason;
      details.append(summary, reason);
      card.appendChild(details);
    }

    if (message.action) {
      const action = makeButton(
        documentRef,
        "nn-system-message-action",
        message.action.label,
        () => {
          removeVisible(message.id, { remember: true });
          try {
            const result = message.action.onClick();
            if (result && typeof result.catch === "function") {
              result.catch((error) => console.warn("[SYSTEM MESSAGES] Action failed:", error));
            }
          } catch (error) {
            console.warn("[SYSTEM MESSAGES] Action failed:", error);
          }
        }
      );
      card.appendChild(action);
    }

    const settings = documentRef.createElement("details");
    settings.className = "nn-system-message-settings";
    const settingsSummary = documentRef.createElement("summary");
    settingsSummary.textContent = "Message settings";
    settings.appendChild(settingsSummary);
    settings.appendChild(makeButton(
      documentRef,
      "nn-system-message-setting",
      "Pause for 1 hour",
      () => pauseFor(HOUR_MS)
    ));
    settings.appendChild(makeButton(
      documentRef,
      "nn-system-message-setting",
      "Turn off guidance",
      () => setEnabled(false)
    ));
    card.appendChild(settings);

    return card;
  }

  function render() {
    if (!root || !documentRef || destroyed) return;
    root.replaceChildren();
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "NeuroNet guidance");
    root.setAttribute("aria-live", "polite");
    root.setAttribute("aria-relevant", "additions removals");

    if (preferences.enabled === false) {
      root.appendChild(makeStatus(
        "System guidance is off.",
        "Turn on",
        () => setEnabled(true)
      ));
      return;
    }

    if (Number(preferences.quietUntil || 0) > now()) {
      root.appendChild(makeStatus(
        "System guidance is paused.",
        "Resume now",
        resume
      ));
      return;
    }

    for (const entry of visible) root.appendChild(makeCard(entry));
  }

  function scheduleExpiry(entry) {
    clearTimer(entry);
    entry.expiresAt = now() + entry.message.ttlMs;
    entry.timer = setTimeout(() => {
      removeVisible(entry.message.id, { remember: false });
    }, entry.message.ttlMs);
  }

  function publish(input) {
    if (destroyed || !root || !documentRef) return { shown: false, reason: "unavailable" };
    syncScope();
    const message = normalizeSystemMessage(input, now());
    if (!message) return { shown: false, reason: "invalid" };

    const existingVisible = visible.some((entry) => entry.message.id === message.id);
    const suppression = shouldSuppressSystemMessage({
      message,
      preferences,
      now: now(),
      maxPerHour,
      maxPerSourcePerHour,
      existingVisible
    });
    if (suppression) return { shown: false, reason: suppression };

    const selection = selectVisibleSystemMessages(
      visible.map((entry) => entry.message),
      message,
      limit
    );
    if (!selection.accepted) return { shown: false, reason: selection.reason };

    const nextEntries = [];
    for (const selected of selection.messages) {
      const existingEntry = visible.find((entry) => entry.message.id === selected.id);
      if (selected.id === message.id) {
        // Re-publishing a stable message ID updates its copy, action and
        // expiry rather than silently retaining the stale visible instance.
        if (existingEntry) clearTimer(existingEntry);
        nextEntries.push({ message: selected, timer: null, expiresAt: 0 });
      } else if (existingEntry) {
        nextEntries.push(existingEntry);
      } else {
        nextEntries.push({ message: selected, timer: null, expiresAt: 0 });
      }
    }
    for (const entry of visible) {
      if (!nextEntries.includes(entry)) clearTimer(entry);
    }
    visible = nextEntries;

    if (!existingVisible) {
      const timestamp = now();
      preferences.lastShownAt[message.id] = timestamp;
      preferences.recent = [
        ...preferences.recent.filter((event) => event.at > timestamp - HOUR_MS),
        { source: message.source, at: timestamp }
      ].slice(-40);
      preferences.lastShownAt = Object.fromEntries(
        Object.entries(preferences.lastShownAt)
          .filter(([, at]) => Number(at) > timestamp - 7 * 24 * HOUR_MS)
          .slice(-80)
      );
      persist();
    }

    const inserted = visible.find((entry) => entry.message.id === message.id);
    if (inserted) scheduleExpiry(inserted);
    render();
    return { shown: true, updated: existingVisible, evictedId: selection.evictedId || null };
  }

  function clear() {
    syncScope();
    clearVisible();
    render();
  }

  function getState() {
    syncScope();
    return {
      scope,
      enabled: preferences.enabled !== false,
      quietUntil: Number(preferences.quietUntil || 0),
      visible: visible.map((entry) => ({
        id: entry.message.id,
        source: entry.message.source,
        title: entry.message.title,
        body: entry.message.body,
        priority: entry.message.priority
      }))
    };
  }

  function destroy() {
    destroyed = true;
    clearPauseTimer();
    clearVisible();
    root?.replaceChildren?.();
  }

  syncScope();
  return {
    publish,
    dismiss: (id) => removeVisible(String(id), { remember: true }),
    clear,
    pauseFor,
    resume,
    setEnabled,
    syncScope,
    getState,
    destroy
  };
}
