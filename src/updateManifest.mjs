const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const RELEASE_PREFIX = "https://github.com/AIGsniperYt/neuronet/releases/tag/";
const APT_REPOSITORY = "https://aigsniperyt.github.io/neuronet/apt/";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function parseDesktopVersion(value) {
  if (typeof value !== "string") return null;
  const match = VERSION_PATTERN.exec(value);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : []
  };
}

export function compareDesktopVersions(left, right) {
  const a = parseDesktopVersion(left);
  const b = parseDesktopVersion(right);
  if (!a || !b) throw new TypeError("Both versions must be valid semantic versions.");
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  if (!a.prerelease.length || !b.prerelease.length) {
    if (!a.prerelease.length && !b.prerelease.length) return 0;
    return a.prerelease.length ? -1 : 1;
  }
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < length; i += 1) {
    const av = a.prerelease[i];
    const bv = b.prerelease[i];
    if (av === undefined) return -1;
    if (bv === undefined) return 1;
    if (av === bv) continue;
    const an = /^\d+$/.test(av);
    const bn = /^\d+$/.test(bv);
    if (an && bn) return Number(av) < Number(bv) ? -1 : 1;
    if (an !== bn) return an ? -1 : 1;
    return av < bv ? -1 : 1;
  }
  return 0;
}

export function validateDesktopUpdateManifest(value) {
  const errors = [];
  const fail = (message) => errors.push(message);
  if (!isRecord(value)) return { valid: false, errors: ["Manifest must be a JSON object."] };

  const allowed = new Set([
    "schemaVersion", "channel", "version", "publishedAt", "releaseUrl",
    "releaseNotes", "minimumSupportedVersion", "platforms"
  ]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`Unexpected manifest field: ${key}`);
  }
  if (value.schemaVersion !== 1) fail("Unsupported manifest schema version.");
  if (!["stable", "beta"].includes(value.channel)) fail("Invalid update channel.");
  if (!parseDesktopVersion(value.version)) fail("Invalid desktop version.");
  if (typeof value.publishedAt !== "string" || !Number.isFinite(Date.parse(value.publishedAt))) {
    fail("publishedAt must be a valid date-time.");
  }
  if (typeof value.releaseUrl !== "string" || !value.releaseUrl.startsWith(RELEASE_PREFIX)) {
    fail("releaseUrl must point to a NeuroNet GitHub release.");
  }
  if (value.releaseNotes !== undefined && typeof value.releaseNotes !== "string") {
    fail("releaseNotes must be text.");
  }
  if (value.minimumSupportedVersion !== undefined && !parseDesktopVersion(value.minimumSupportedVersion)) {
    fail("minimumSupportedVersion is invalid.");
  }
  if (!isRecord(value.platforms) || Object.keys(value.platforms).length === 0) {
    fail("At least one platform must be declared.");
    return { valid: false, errors };
  }
  for (const platform of Object.keys(value.platforms)) {
    if (!["linux", "windows"].includes(platform)) {
      fail(`Unsupported platform: ${platform}`);
      continue;
    }
    const entry = value.platforms[platform];
    if (!isRecord(entry)) {
      fail(`${platform} platform entry must be an object.`);
      continue;
    }
    if (platform === "linux") {
      const keys = new Set(["packageManager", "repository", "distributions", "architecture", "packageName"]);
      for (const key of Object.keys(entry)) if (!keys.has(key)) fail(`Unexpected Linux field: ${key}`);
      if (entry.packageManager !== "apt") fail("Linux updates must use APT.");
      if (entry.repository !== APT_REPOSITORY) fail("Linux repository is not the trusted NeuroNet APT repository.");
      if (entry.architecture !== "amd64") fail("Unsupported Linux architecture.");
      if (entry.packageName !== undefined && entry.packageName !== "neuronet-desktop") fail("Unexpected Linux package name.");
      if (!Array.isArray(entry.distributions) || entry.distributions.length === 0 ||
          entry.distributions.some(item => !["ubuntu-24.04", "ubuntu-26.04"].includes(item)) ||
          new Set(entry.distributions).size !== entry.distributions.length) {
        fail("Linux distributions must be unique supported Ubuntu releases.");
      }
    } else {
      const keys = new Set(["installer", "sha256", "architecture", "signatureRequired"]);
      for (const key of Object.keys(entry)) if (!keys.has(key)) fail(`Unexpected Windows field: ${key}`);
      let installer;
      try { installer = new URL(entry.installer); } catch { installer = null; }
      if (!installer || installer.protocol !== "https:" || installer.hostname !== "github.com" || installer.username || installer.password ||
          !installer.pathname.startsWith("/AIGsniperYt/neuronet/releases/download/")) {
        fail("Windows installer must be a NeuroNet GitHub release asset over HTTPS.");
      }
      if (typeof entry.sha256 !== "string" || !SHA256_PATTERN.test(entry.sha256)) fail("Windows installer SHA-256 is invalid.");
      if (entry.architecture !== "x64") fail("Unsupported Windows architecture.");
      if (entry.signatureRequired !== true) fail("Windows installer Authenticode verification is mandatory.");
    }
  }
  return { valid: errors.length === 0, errors };
}
