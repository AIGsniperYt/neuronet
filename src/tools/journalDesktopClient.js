// Capability detection and promise wrapper for the Qt desktop filesystem bridge.
// Browser builds never expose window.neuronetNativeFilesystem, so they cleanly
// fall back to single-note scratchpad mode without showing desktop-only controls.

export const JOURNAL_MODES = {
  DESKTOP_FILESYSTEM: "desktop-filesystem",
  DESKTOP_ONBOARDING: "desktop-onboarding",
  BROWSER_SCRATCHPAD: "browser-scratchpad"
};

export function hasNativeHostMarker(win = typeof window !== "undefined" ? window : null) {
  return !!(win && win.__NEURONET_NATIVE_HOST__ === true);
}

export function getNativeFilesystemBridge(win = typeof window !== "undefined" ? window : null) {
  if (!win) return null;
  const bridge = win.neuronetNativeFilesystem;
  return bridge && typeof bridge.getHomeInfo === "function" ? bridge : null;
}

/**
 * Wait briefly for Qt WebChannel to attach window.neuronetNativeFilesystem when
 * running inside the desktop host. Returns null immediately in normal browsers.
 */
export async function waitForNativeFilesystemBridge({
  win = typeof window !== "undefined" ? window : null,
  timeoutMs = 1500
} = {}) {
  const existing = getNativeFilesystemBridge(win);
  if (existing) return existing;
  if (!hasNativeHostMarker(win)) return null;

  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      win.removeEventListener?.("neuronet-native-filesystem-ready", onReady);
      resolve(value);
    };
    const onReady = () => finish(getNativeFilesystemBridge(win));
    win.addEventListener?.("neuronet-native-filesystem-ready", onReady, { once: true });
    timer = setTimeout(() => finish(getNativeFilesystemBridge(win)), timeoutMs);
  });
}

/**
 * Call a Q_INVOKABLE method on the Qt WebChannel bridge cleanly whether it uses
 * Qt's trailing callback convention or returns a Promise (e.g., in tests/mocks).
 */
export function callBridge(bridge, method, ...args) {
  if (!bridge || typeof bridge[method] !== "function") {
    return Promise.resolve({ ok: false, error: `Bridge method unavailable: ${method}` });
  }
  return new Promise((resolve, reject) => {
    try {
      let calledCallback = false;
      const maybePromise = bridge[method](...args, (result) => {
        calledCallback = true;
        resolve(result);
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(
          (val) => { if (!calledCallback) resolve(val); },
          (err) => { if (!calledCallback) reject(err); }
        );
      } else if (maybePromise !== undefined && !calledCallback) {
        resolve(maybePromise);
      }
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Decide which Journal mode is permitted in the current environment.
 */
export function resolveJournalMode({ bridge, homeInfo } = {}) {
  if (!bridge) return JOURNAL_MODES.BROWSER_SCRATCHPAD;
  if (homeInfo && homeInfo.ok && homeInfo.exists) {
    return JOURNAL_MODES.DESKTOP_FILESYSTEM;
  }
  return JOURNAL_MODES.DESKTOP_ONBOARDING;
}
