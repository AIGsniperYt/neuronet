import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.window = {
  localStorage: {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  }
};

const device = await import("../src/device.js");

test("device trust preferences are isolated by account", () => {
  assert.equal(device.getDeviceMode("account-a"), null);
  device.setDeviceMode("account-a", "personal");
  device.setDeviceMode("account-b", "guest");
  assert.equal(device.getDeviceMode("account-a"), "personal");
  assert.equal(device.getDeviceMode("account-b"), "guest");
});

test("invalid trust modes are rejected", () => {
  assert.throws(() => device.setDeviceMode("account-a", "temporary"), /must be personal or guest/i);
});
