// tests/journal-desktop-client.test.mjs
// Pure tests for browser vs desktop host capability detection and mode resolution.

import {
  JOURNAL_MODES,
  callBridge,
  getNativeFilesystemBridge,
  hasNativeHostMarker,
  resolveJournalMode,
  waitForNativeFilesystemBridge
} from "../src/tools/journalDesktopClient.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};

export async function run() {
  // 1. Plain browser (no host marker, no bridge)
  const browserWin = {};
  check("browser has no native host marker", !hasNativeHostMarker(browserWin));
  check("browser has no filesystem bridge", getNativeFilesystemBridge(browserWin) === null);
  const browserBridge = await waitForNativeFilesystemBridge({ win: browserWin, timeoutMs: 20 });
  check("browser wait returns null immediately", browserBridge === null);
  check("browser resolves to scratchpad mode", resolveJournalMode({ bridge: null }) === JOURNAL_MODES.BROWSER_SCRATCHPAD);

  // 2. Desktop host with missing/unconfigured home folder
  const fakeBridge = {
    getHomeInfo(cb) { cb({ ok: true, exists: false, configured: false }); },
    readFile(path) { return Promise.resolve({ ok: true, path, content: "hi" }); }
  };
  check("desktop without home resolves to onboarding", resolveJournalMode({
    bridge: fakeBridge,
    homeInfo: { ok: true, exists: false }
  }) === JOURNAL_MODES.DESKTOP_ONBOARDING);

  // 3. Desktop host with accessible home folder
  check("desktop with home resolves to filesystem", resolveJournalMode({
    bridge: fakeBridge,
    homeInfo: { ok: true, exists: true }
  }) === JOURNAL_MODES.DESKTOP_FILESYSTEM);

  // 4. Desktop host marker where bridge arrives via ready event
  const listeners = new Map();
  const desktopWin = {
    __NEURONET_NATIVE_HOST__: true,
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name) { listeners.delete(name); }
  };
  const pending = waitForNativeFilesystemBridge({ win: desktopWin, timeoutMs: 200 });
  setTimeout(() => {
    desktopWin.neuronetNativeFilesystem = fakeBridge;
    listeners.get("neuronet-native-filesystem-ready")?.();
  }, 15);
  const resolvedBridge = await pending;
  check("desktop waits and receives bridge via ready event", resolvedBridge === fakeBridge);

  // 5. callBridge supports callback style (Qt WebChannel) and Promise style (mocks)
  const cbRes = await callBridge(fakeBridge, "getHomeInfo");
  check("callBridge handles callback return", cbRes?.ok === true && cbRes.exists === false);
  const pRes = await callBridge(fakeBridge, "readFile", "entries/2027/01/2027-01-01.md");
  check("callBridge handles promise return", pRes?.ok === true && pRes.content === "hi");
  const missingRes = await callBridge(fakeBridge, "nonExistentMethod");
  check("callBridge handles missing method cleanly", missingRes?.ok === false);

  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await run();
  console.log(`\n${res.passed} passed, ${res.failed} failed`);
  process.exit(res.failed ? 1 : 0);
}
