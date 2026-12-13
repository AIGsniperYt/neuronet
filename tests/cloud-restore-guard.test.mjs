import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

globalThis.crypto ||= webcrypto;
globalThis.CustomEvent ||= class CustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};

const values = new Map();
globalThis.window = {
  localStorage: {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  },
  dispatchEvent() {},
  currentUser: { id: "restore-guard-account" }
};

const sync = await import("../src/sync.js?cloud-restore-guard-tests");
const RESTORE_MARKER = "neuronet.pending-cloud-restore.v1";

test("ordinary sync and destructive cloud actions are blocked while restore is pending", async () => {
  values.set(RESTORE_MARKER, "restore-guard-account");
  try {
    await assert.rejects(
      sync.syncNow(window.currentUser),
      /cloud restore.*pending/i
    );
    await assert.rejects(
      sync.forcePushLocalToCloud(window.currentUser),
      /cloud restore.*pending/i
    );
    await assert.rejects(
      sync.undoLastCloudReplacement("checkpoint-test", window.currentUser),
      /cloud restore.*pending/i
    );
  } finally {
    values.delete(RESTORE_MARKER);
  }
});
