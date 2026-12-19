import {
  normalizeSystemMessage,
  SYSTEM_MESSAGE_DEFAULT_TTL_MS,
  SYSTEM_MESSAGE_DEFAULT_COOLDOWN_MS,
  selectVisibleSystemMessages,
  shouldSuppressSystemMessage,
  systemMessageStorageKey
} from "../src/systemMessages.js";

let passed = 0;
let failed = 0;
const check = (name, condition) => {
  if (condition) {
    passed += 1;
    console.log("ok   " + name);
  } else {
    failed += 1;
    console.log("FAIL " + name);
  }
};

function message(id, priority = 2, createdAt = 1) {
  return { id, source: "test-" + id, body: "A useful test message.", priority, createdAt };
}

export async function run() {
  const normalized = normalizeSystemMessage({
    id: "  scheduler-first-topic  ",
    source: "scheduler",
    title: "  Start with a topic  ",
    body: "  Add a topic before expecting topic recommendations.  ",
    priority: 8,
    ttlMs: 1,
    reason: "This workspace has subjects but no active Topics."
  }, 1234);
  check("message content is trimmed and priority is bounded", normalized?.id === "scheduler-first-topic" && normalized.title === "Start with a topic" && normalized.priority === 5);
  check("expiry duration is bounded to a readable minimum", normalized?.ttlMs === 5_000);
  const defaulted = normalizeSystemMessage({
    id: "scheduler-default-lifetime",
    source: "scheduler",
    body: "Uses the shared expiry and cooldown defaults."
  }, 1234);
  check("default guidance lifetime is the shared 28-second default",
    defaulted?.ttlMs === SYSTEM_MESSAGE_DEFAULT_TTL_MS && defaulted.ttlMs === 28_000);
  check("default guidance cooldown is the shared 24-hour default",
    defaulted?.cooldownMs === SYSTEM_MESSAGE_DEFAULT_COOLDOWN_MS
      && defaulted.cooldownMs === 24 * 60 * 60 * 1000);
  check("malformed messages without an ID or body are rejected", !normalizeSystemMessage({ id: "missing-body" }) && !normalizeSystemMessage({ body: "missing id" }));
  check("HTML-like text remains plain message text", normalizeSystemMessage({ id: "literal", body: "<img src=x>" })?.body === "<img src=x>");
  check("workspace preferences are scoped and safely encoded", systemMessageStorageKey("neuronet-account/a") !== systemMessageStorageKey("neuronet") && systemMessageStorageKey("account/a").includes("account%2Fa"));

  const full = [message("a", 1, 1), message("b", 2, 2), message("c", 2, 3), message("d", 3, 4)];
  const low = selectVisibleSystemMessages(full, message("low", 1, 5), 4);
  check("full stack suppresses a message that cannot displace an existing priority", !low.accepted && low.reason === "capacity" && low.messages.length === 4);

  const high = selectVisibleSystemMessages(full, message("high", 5, 5), 4);
  check("higher-priority message replaces the oldest lowest-priority item", high.accepted && high.evictedId === "a" && high.messages.map((item) => item.id).join(",") === "b,c,d,high");
  check("newest accepted message is placed at the bottom of the stack", high.messages.at(-1)?.id === "high");

  const prefs = {
    enabled: true,
    quietUntil: 0,
    dismissedIds: ["dismissed"],
    lastShownAt: { cooling: 9_500 },
    recent: [{ source: "scheduler", at: 9_900 }, { source: "scheduler", at: 9_950 }]
  };
  check("disabled guidance is suppressed", shouldSuppressSystemMessage({ message: message("x"), preferences: { enabled: false }, now: 10_000 }) === "disabled");
  check("quiet periods suppress incoming guidance", shouldSuppressSystemMessage({ message: message("x"), preferences: { enabled: true, quietUntil: 12_000 }, now: 10_000 }) === "quiet");
  check("dismissed messages stay dismissed for the workspace", shouldSuppressSystemMessage({ message: message("dismissed"), preferences: prefs, now: 10_000 }) === "dismissed");
  check("message cooldown prevents repeated display", shouldSuppressSystemMessage({ message: { ...message("cooling"), cooldownMs: 2_000 }, preferences: prefs, now: 10_000 }) === "cooldown");
  check("an already-visible stable ID can refresh despite cooldown and source limits", shouldSuppressSystemMessage({ message: { ...message("cooling"), cooldownMs: 2_000 }, preferences: prefs, now: 10_000, maxPerSourcePerHour: 2, existingVisible: true }) === "");
  check("source frequency limits suppress repeated triggers", shouldSuppressSystemMessage({ message: { ...message("source-repeat"), source: "scheduler" }, preferences: prefs, now: 10_000, maxPerSourcePerHour: 2 }) === "source-limit");
  check("invalid message input fails closed", shouldSuppressSystemMessage({ message: null, preferences: {}, now: 10_000 }) === "invalid");

  return { passed, failed };
}
