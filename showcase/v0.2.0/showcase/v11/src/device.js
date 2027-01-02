const MODES_KEY = "neuronet.device-modes.v1";

function readModes() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(MODES_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function getDeviceMode(accountId) {
  const id = String(accountId || "");
  if (!id) return null;
  const mode = readModes()[id];
  return mode === "personal" || mode === "guest" ? mode : null;
}

export function setDeviceMode(accountId, mode) {
  const id = String(accountId || "");
  if (!id) throw new Error("An account ID is required to save a device preference.");
  if (mode !== "personal" && mode !== "guest") {
    throw new Error("Device mode must be personal or guest.");
  }
  const modes = readModes();
  modes[id] = mode;
  try {
    window.localStorage.setItem(MODES_KEY, JSON.stringify(modes));
  } catch {
    throw new Error("This browser could not save the device preference.");
  }
  return mode;
}

export function clearDeviceMode(accountId) {
  const id = String(accountId || "");
  const modes = readModes();
  delete modes[id];
  try { window.localStorage.setItem(MODES_KEY, JSON.stringify(modes)); } catch {}
}
