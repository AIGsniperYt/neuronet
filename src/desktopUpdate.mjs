import {
  compareDesktopVersions,
  parseDesktopVersion,
  validateDesktopUpdateManifest
} from "./updateManifest.mjs";

const UPDATE_FEED_URL = "https://aigsniperyt.github.io/neuronet/apt/update/stable.json";
const CHECK_TIMEOUT_MS = 8000;

export async function checkForDesktopUpdate({
  currentVersion,
  feedUrl = UPDATE_FEED_URL,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!parseDesktopVersion(currentVersion)) {
    return { status: "unsupported-current-version" };
  }
  if (typeof fetchImpl !== "function") return { status: "unavailable" };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const response = await fetchImpl(feedUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: controller.signal
    });
    if (!response || !response.ok) return { status: "unavailable" };

    const manifest = await response.json();
    const validation = validateDesktopUpdateManifest(manifest);
    if (!validation.valid || manifest.channel !== "stable") {
      return { status: "invalid-feed" };
    }
    if (compareDesktopVersions(manifest.version, currentVersion) <= 0) {
      return { status: "up-to-date", version: currentVersion };
    }
    return {
      status: "update-available",
      version: manifest.version,
      releaseUrl: manifest.releaseUrl,
      releaseNotes: manifest.releaseNotes || ""
    };
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timeout);
  }
}

export function requestSystemUpdateHandoff(bridge, onUnavailable = () => {}) {
  if (!bridge || typeof bridge.openSystemUpdates !== "function") return false;
  bridge.openSystemUpdates((opened) => {
    if (opened !== true) onUnavailable();
  });
  return true;
}

export function initDesktopUpdateNotice({ toast } = {}) {
  if (!window.__NEURONET_NATIVE_HOST__ || !window.__NEURONET_LINUX_APT__) return;
  const currentVersion = window.__NEURONET_DESKTOP_VERSION__;
  if (!parseDesktopVersion(currentVersion) || typeof toast !== "function") return;

  checkForDesktopUpdate({ currentVersion }).then(result => {
    if (result.status !== "update-available") return;
    toast(`NeuroNet ${result.version} is available. Install it through your system updates.`, {
      sticky: true,
      action: {
        label: "Open system updates",
        onClick: () => {
          const unavailable = () => toast(
            "KDE Discover could not be opened. Open Discover manually and choose Updates to install NeuroNet through APT.",
            {
              action: {
                label: "Release notes",
                onClick: () => window.open(result.releaseUrl, "_blank", "noopener")
              }
            }
          );
          if (!requestSystemUpdateHandoff(window.neuronetNativeAuth, unavailable)) {
            unavailable();
          }
        }
      },
      dismissAction: { label: "Later" }
    });
  });
}
