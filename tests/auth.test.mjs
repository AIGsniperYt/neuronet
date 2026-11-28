import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const originalWindow = globalThis.window;
const values = new Map();
globalThis.window = {
  localStorage: {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  }
};

const source = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const auth = await import(moduleUrl);
const token = "A".repeat(43);

test("auth token is stored and attached as a bearer header", () => {
  assert.equal(auth.getAuthToken(), "");
  auth.saveAuthToken(token);
  assert.equal(auth.getAuthToken(), token);
  assert.deepEqual(auth.authHeaders({ "Content-Type": "application/json" }), {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  });
});

test("auth headers do not invent a bearer token when signed out", () => {
  auth.clearAuthToken();
  const headers = { Accept: "application/json" };
  assert.deepEqual(auth.authHeaders(headers), headers);
  assert.equal(auth.getAuthToken(), "");
});

test("invalid tokens are rejected before storage", () => {
  assert.throws(() => auth.saveAuthToken("not-a-token"), /invalid account token/i);
  assert.equal(auth.getAuthToken(), "");
});

test("storage failures are reported rather than silently losing a login", () => {
  globalThis.window.localStorage.setItem = () => { throw new Error("storage disabled"); };
  assert.throws(() => auth.saveAuthToken(token), /could not save the sign-in session/i);
  globalThis.window.localStorage.setItem = (key, value) => values.set(key, String(value));
});

test.after(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});
