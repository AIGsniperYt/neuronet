import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseDesktopVersion, validateDesktopUpdateManifest } from "../../src/updateManifest.mjs";

export function createReleaseManifest(tag, publishedAt) {
  if (typeof tag !== "string" || !tag.startsWith("v") || !parseDesktopVersion(tag.slice(1))) {
    throw new TypeError("Release tag must be v-prefixed semantic version.");
  }
  if (typeof publishedAt !== "string" || !Number.isFinite(Date.parse(publishedAt))) {
    throw new TypeError("Release publication time must be a valid date-time.");
  }

  const manifest = {
    schemaVersion: 1,
    channel: "stable",
    version: tag.slice(1),
    publishedAt,
    releaseUrl: `https://github.com/AIGsniperYt/neuronet/releases/tag/${tag}`,
    releaseNotes: `NeuroNet ${tag}`,
    platforms: {
      linux: {
        packageManager: "apt",
        repository: "https://aigsniperyt.github.io/neuronet/apt/",
        distributions: ["ubuntu-24.04", "ubuntu-26.04"],
        architecture: "amd64",
        packageName: "neuronet-desktop"
      }
    }
  };
  const result = validateDesktopUpdateManifest(manifest);
  if (!result.valid) throw new Error(result.errors.join("; "));
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, publishedAt, outputPath] = process.argv.slice(2);
  if (!tag || !publishedAt || !outputPath) {
    throw new Error("Usage: node generateManifest.mjs <v-version> <published-at> <output-path>");
  }
  const manifest = createReleaseManifest(tag, publishedAt);
  writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: "utf8", mode: 0o644 });
}
