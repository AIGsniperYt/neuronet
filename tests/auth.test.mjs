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


test("device identifiers are random UUIDs and persist within a browser profile", () => {
  const first = auth.getOrCreateDeviceId();
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(auth.getOrCreateDeviceId(), first);
  assert.equal(values.get("neuronet.device-id.v1"), first);
});


test("native host does not load the embedded Google Identity Services flow", async () => {
  globalThis.window.__NEURONET_NATIVE_HOST__ = true;
  assert.equal(await auth.prepareGoogleAuth(), true);
  delete globalThis.window.__NEURONET_NATIVE_HOST__;
});

test("native Google sign-in is delegated to the narrow Qt bridge", () => {
  let started = false;
  let failureSignal = null;
  globalThis.window.__NEURONET_NATIVE_HOST__ = true;
  globalThis.window.neuronetNativeAuth = {
    startGoogleLogin() { started = true; },
    loginSucceeded: { connect() {} },
    loginFailed: {
      connect(callback) { failureSignal = callback; }
    }
  };

  let reportedError = "";
  assert.equal(auth.startGoogleLogin({
    onError(message) { reportedError = message; }
  }), true);
  assert.equal(started, true);
  failureSignal("Native sign-in is not configured yet.");
  assert.equal(reportedError, "Native sign-in is not configured yet.");

  delete globalThis.window.__NEURONET_NATIVE_HOST__;
  delete globalThis.window.neuronetNativeAuth;
});


test("verified account sessions remain bound to the token that authenticated them", () => {
  const tokenA = "A".repeat(43);
  const tokenB = "B".repeat(43);
  auth.saveAuthToken(tokenA);
  const session = auth.rememberVerifiedAuthSession({ id: "account-a" }, tokenA);

  assert.equal(session.accountId, "account-a");
  assert.equal(session.token, tokenA);
  assert.equal(auth.getVerifiedAuthSession({ id: "account-a" }), session);
  assert.equal(auth.authHeaders({ Accept: "application/json" }, session.token).Authorization, `Bearer ${tokenA}`);

  // Model another tab replacing the shared localStorage token. A request can
  // still be built with A's captured token, but the old session may not proceed.
  values.set(auth.AUTH_TOKEN_KEY, tokenB);
  assert.throws(() => auth.assertAuthSessionCurrent(session), /session changed in another tab/i);
});

test("saving or clearing a token invalidates the previously verified session", () => {
  const tokenA = "A".repeat(43);
  auth.saveAuthToken(tokenA);
  const session = auth.rememberVerifiedAuthSession({ id: "account-a" }, tokenA);

  auth.saveAuthToken("B".repeat(43));
  assert.throws(() => auth.assertAuthSessionCurrent(session), /session changed in another tab/i);

  auth.saveAuthToken(tokenA);
  const nextSession = auth.rememberVerifiedAuthSession({ id: "account-a" }, tokenA);
  auth.clearAuthToken();
  assert.throws(() => auth.assertAuthSessionCurrent(nextSession), /session changed in another tab/i);
});
