// App-shell system message channel.
// Owned by the shell (not a tool): messages live above the active tool and
// survive tool changes. Reserved for meaningful system insights/adaptations.

const DEFAULT_TTL_MS = 9000;
const MAX_MESSAGES = 3;

let rootEl = null;
const records = new Map(); // id -> record
const order = []; // newest last

function getRoot() {
  if (rootEl && rootEl.isConnected) return rootEl;
  rootEl = document.getElementById("nnSystemMessages");
  return rootEl;
}

function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function makeId() {
  return `sysmsg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function removeOrder(id) {
  const idx = order.indexOf(id);
  if (idx >= 0) order.splice(idx, 1);
}

function scheduleExpiry(record) {
  if (record.timer) {
    clearTimeout(record.timer);
    record.timer = null;
  }
  const ttl = Number(record.ttlMs);
  if (!Number.isFinite(ttl) || ttl <= 0) return;
  record.timer = setTimeout(() => {
    dismissSystemMessage(record.id);
  }, ttl);
}

function createRecordElement(record) {
  const el = document.createElement("div");
  el.className = `nn-system-message${record.tone === "error" ? " is-error" : ""}`;
  el.dataset.systemMessageId = record.id;
  if (record.dedupeKey) el.dataset.systemMessageDedupe = record.dedupeKey;
  el.setAttribute("role", record.tone === "error" ? "alert" : "status");
  el.setAttribute("aria-live", record.tone === "error" ? "assertive" : "polite");

  const icon = document.createElement("div");
  icon.className = "nn-system-message-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = record.tone === "error" ? "!" : "◆";

  const body = document.createElement("div");
  body.className = "nn-system-message-body";

  const kicker = document.createElement("span");
  kicker.className = "nn-system-message-kicker";
  kicker.textContent = record.tone === "error" ? "System notice" : "Neuronet";

  const text = document.createElement("div");
  text.className = "nn-system-message-text";
  text.textContent = record.text;

  body.appendChild(kicker);
  body.appendChild(text);

  const actions = document.createElement("div");
  actions.className = "nn-system-message-actions";

  if (record.action && typeof record.action.onClick === "function" && normalizeText(record.action.label)) {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "nn-system-message-btn primary";
    actionBtn.textContent = normalizeText(record.action.label);
    actionBtn.addEventListener("click", (event) => {
      event.preventDefault();
      const cb = record.action?.onClick;
      dismissSystemMessage(record.id);
      if (typeof cb === "function") cb();
    });
    actions.appendChild(actionBtn);
  }

  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "nn-system-message-btn";
  dismissBtn.textContent = "Dismiss";
  dismissBtn.setAttribute("aria-label", "Dismiss system message");
  dismissBtn.addEventListener("click", (event) => {
    event.preventDefault();
    dismissSystemMessage(record.id);
  });
  actions.appendChild(dismissBtn);

  el.appendChild(icon);
  el.appendChild(body);
  el.appendChild(actions);
  return el;
}

function cssEscape(value) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(String(value));
  return String(value).replace(/[^a-zA-Z0-9_\-]/g, "\\$&");
}

function renderRecord(record) {
  const root = getRoot();
  if (!root) return null;
  const existing = root.querySelector(`[data-system-message-id="${cssEscape(record.id)}"]`);
  const next = createRecordElement(record);
  if (existing) {
    existing.replaceWith(next);
  } else {
    root.appendChild(next);
  }
  record.el = next;
  return next;
}

function enforceLimit() {
  while (order.length > MAX_MESSAGES) {
    const oldest = order.shift();
    if (oldest) dismissSystemMessage(oldest, { immediate: true });
  }
}

export function initSystemMessages({ root } = {}) {
  if (root instanceof HTMLElement) rootEl = root;
  else rootEl = getRoot();
  return systemMessages;
}

export function dismissSystemMessage(idOrKey, { immediate = false } = {}) {
  const needle = String(idOrKey || "");
  if (!needle) return false;
  let record = records.get(needle);
  if (!record) {
    for (const item of records.values()) {
      if (item.dedupeKey === needle) { record = item; break; }
    }
  }
  if (!record) return false;
  if (record.timer) {
    clearTimeout(record.timer);
    record.timer = null;
  }
  records.delete(record.id);
  removeOrder(record.id);
  const el = record.el;
  if (el && el.isConnected) {
    if (immediate) {
      el.remove();
    } else {
      el.classList.add("hide");
      setTimeout(() => { if (el.isConnected) el.remove(); }, 220);
    }
  }
  return true;
}

export function clearSystemMessages() {
  for (const id of Array.from(records.keys())) dismissSystemMessage(id, { immediate: true });
}

export function pushSystemMessage({
  id = "",
  key = "",
  dedupeKey = "",
  text = "",
  tone = "info",
  ttlMs = DEFAULT_TTL_MS,
  sticky = false,
  action = undefined
} = {}) {
  const root = getRoot();
  const normalizedText = normalizeText(text);
  if (!root || !normalizedText) return null;

  const resolvedDedupe = normalizeText(dedupeKey || key);
  if (resolvedDedupe) {
    for (const existing of records.values()) {
      if (existing.dedupeKey === resolvedDedupe) {
        existing.text = normalizedText;
        existing.tone = tone === "error" ? "error" : "info";
        if (action !== undefined) existing.action = action && typeof action === "object" ? action : null;
        existing.ttlMs = sticky ? 0 : (Number.isFinite(Number(ttlMs)) ? Number(ttlMs) : DEFAULT_TTL_MS);
        renderRecord(existing);
        scheduleExpiry(existing);
        return { id: existing.id, dismiss: () => dismissSystemMessage(existing.id), update: (next) => pushSystemMessage({ ...next, dedupeKey: resolvedDedupe }) };
      }
    }
  }

  const record = {
    id: normalizeText(id) || makeId(),
    dedupeKey: resolvedDedupe,
    text: normalizedText,
    tone: tone === "error" ? "error" : "info",
    ttlMs: sticky ? 0 : (Number.isFinite(Number(ttlMs)) ? Number(ttlMs) : DEFAULT_TTL_MS),
    action: action && typeof action === "object" ? action : null,
    el: null,
    timer: null
  };

  // If an explicit id already exists, replace it.
  if (records.has(record.id)) dismissSystemMessage(record.id, { immediate: true });

  records.set(record.id, record);
  order.push(record.id);
  renderRecord(record);
  scheduleExpiry(record);
  enforceLimit();

  return {
    id: record.id,
    dismiss: () => dismissSystemMessage(record.id),
    update: (next = {}) => pushSystemMessage({ ...next, id: record.id, dedupeKey: record.dedupeKey || next.dedupeKey || next.key || "" })
  };
}

export const systemMessages = {
  init: initSystemMessages,
  push: pushSystemMessage,
  dismiss: dismissSystemMessage,
  clear: clearSystemMessages
};

const api = systemMessages;

export default systemMessages;
