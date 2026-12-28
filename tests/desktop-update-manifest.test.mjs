import test from "node:test";
import assert from "node:assert/strict";
import { compareDesktopVersions, parseDesktopVersion, validateDesktopUpdateManifest } from "../src/updateManifest.mjs";
import { createReleaseManifest } from "../desktop/update/generateManifest.mjs";
import { checkForDesktopUpdate, requestSystemUpdateHandoff } from "../src/desktopUpdate.mjs";
import { readFileSync } from "node:fs";
const stable = JSON.parse(readFileSync(new URL("../desktop/update/stable.json", import.meta.url), "utf8"));

test("the checked-in stable feed satisfies the desktop update contract", () => {
  assert.deepEqual(validateDesktopUpdateManifest(stable), { valid: true, errors: [] });
});

test("semantic versions compare numerically rather than lexically", () => {
  assert.equal(compareDesktopVersions("0.10.0", "0.9.9"), 1);
  assert.equal(compareDesktopVersions("1.2.0", "1.2.0"), 0);
  assert.equal(compareDesktopVersions("1.2.0", "1.2.1"), -1);
});

test("stable releases sort after prereleases", () => {
  assert.equal(compareDesktopVersions("1.0.0", "1.0.0-rc.2"), 1);
  assert.equal(compareDesktopVersions("1.0.0-rc.10", "1.0.0-rc.2"), 1);
  assert.equal(compareDesktopVersions("1.0.0-alpha", "1.0.0-beta"), -1);
});

test("malformed versions are rejected", () => {
  assert.equal(parseDesktopVersion("v1.2.3"), null);
  assert.equal(parseDesktopVersion("01.2.3"), null);
  assert.throws(() => compareDesktopVersions("1.2", "1.2.3"), TypeError);
});

test("untrusted download hosts and unsigned Windows installers are rejected", () => {
  const manifest = structuredClone(stable);
  manifest.platforms.windows = {
    installer: "https://attacker.example/NeuroNet-Setup.exe",
    sha256: "a".repeat(64),
    architecture: "x64",
    signatureRequired: false
  };
  const result = validateDesktopUpdateManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("GitHub release asset")));
  assert.ok(result.errors.some(error => error.includes("Authenticode")));
});

test("unknown manifest fields and unsupported Linux distributions are rejected", () => {
  const manifest = structuredClone(stable);
  manifest.extraCommand = "run arbitrary command";
  manifest.platforms.linux.distributions = ["debian-12"];
  const result = validateDesktopUpdateManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("Unexpected manifest field")));
  assert.ok(result.errors.some(error => error.includes("supported Ubuntu")));
});

test("release feed generation advertises only the validated Linux packages", () => {
  const manifest = createReleaseManifest("v0.2.0", "2026-12-28T21:00:00Z");
  assert.equal(manifest.version, "0.2.0");
  assert.deepEqual(manifest.platforms.linux.distributions, ["ubuntu-24.04", "ubuntu-26.04"]);
  assert.equal(manifest.platforms.windows, undefined);
  assert.deepEqual(validateDesktopUpdateManifest(manifest), { valid: true, errors: [] });
});

test("release feed generation rejects malformed tags and timestamps", () => {
  assert.throws(() => createReleaseManifest("v10", "2026-12-28T21:00:00Z"), TypeError);
  assert.throws(() => createReleaseManifest("v0.2.0", "not-a-date"), TypeError);
});

test("desktop update check reports current releases without prompting", async () => {
  const result = await checkForDesktopUpdate({
    currentVersion: "0.1.3",
    fetchImpl: async () => ({ ok: true, json: async () => stable })
  });
  assert.deepEqual(result, { status: "up-to-date", version: "0.1.3" });
});

test("desktop update check returns a validated newer release", async () => {
  const newer = createReleaseManifest("v0.2.0", "2026-12-28T21:00:00Z");
  const result = await checkForDesktopUpdate({
    currentVersion: "0.1.3",
    fetchImpl: async () => ({ ok: true, json: async () => newer })
  });
  assert.equal(result.status, "update-available");
  assert.equal(result.version, "0.2.0");
  assert.equal(result.releaseUrl, newer.releaseUrl);
});

test("desktop update check fails closed on invalid feeds and offline errors", async () => {
  const invalid = { ...stable, releaseUrl: "https://attacker.example/update" };
  const rejected = await checkForDesktopUpdate({
    currentVersion: "0.1.3",
    fetchImpl: async () => ({ ok: true, json: async () => invalid })
  });
  const offline = await checkForDesktopUpdate({
    currentVersion: "0.1.3",
    fetchImpl: async () => { throw new Error("offline"); }
  });
  assert.deepEqual(rejected, { status: "invalid-feed" });
  assert.deepEqual(offline, { status: "unavailable" });
});

test("Linux update handoff delegates to KDE Discover without running a package command", () => {
  let callback;
  const bridge = {
    openSystemUpdates(done) { callback = done; }
  };
  let unavailable = 0;
  assert.equal(requestSystemUpdateHandoff(bridge, () => { unavailable += 1; }), true);
  assert.equal(unavailable, 0);
  callback(true);
  assert.equal(unavailable, 0);
  callback(false);
  assert.equal(unavailable, 1);
});

test("Linux update handoff reports an unavailable native bridge", () => {
  let unavailable = 0;
  assert.equal(requestSystemUpdateHandoff(null, () => { unavailable += 1; }), false);
  assert.equal(unavailable, 0);
});
