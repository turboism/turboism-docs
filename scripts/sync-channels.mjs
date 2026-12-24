import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "..");
const MANIFEST_FILE = "docs-channels.json";
const DEFAULT_API_BASE = "https://api.turboism.dev";
const DEFAULT_TIMEOUT_MS = 10_000;
const CHANNEL_IDS = ["stable", "beta"];
const CHANNEL_TITLES = { stable: "Stable", beta: "Beta" };
const CUBISM_RANGE_SEPARATOR = "\u2013";
const RELEASE_PATH = (channel) => `/v1/releases/${channel}.json`;
const SERIES_SPLIT = "-";

/** Returns the MAJOR.MINOR.PATCH series of a release version, without prerelease tags. */
export function releaseSeries(version) {
  return String(version ?? "").split(SERIES_SPLIT)[0];
}

/** Compares two release versions by numeric segments, ignoring prerelease tags. */
export function compareReleaseVersions(left, right) {
  const a = releaseSeries(left).split(".").map(Number);
  const b = releaseSeries(right).split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0);
    if (delta !== 0) return delta > 0 ? 1 : -1;
  }
  return 0;
}

/** Renders the supported Cubism Editor window advertised by a release payload. */
export function cubismRangeFrom(release) {
  const versions = release?.compatibility?.cubismEditor?.versions;
  if (!Array.isArray(versions) || versions.length === 0) return null;
  const sorted = [...versions].sort((left, right) =>
    compareReleaseVersions(String(left), String(right)),
  );
  return { min: String(sorted[0]), max: String(sorted[sorted.length - 1]) };
}

/**
 * Derives the channel block for one release payload.
 * Only version-derived fields are replaced; editorial fields stay as authored.
 */
export function deriveChannelBlock(channelId, currentBlock, release) {
  const version = release?.version;
  if (typeof version !== "string" || version.length === 0) {
    throw new Error(`Release payload for channel "${channelId}" has no version`);
  }
  const next = { ...currentBlock };
  next.version = version;
  next.label = `${CHANNEL_TITLES[channelId]} ${version}`;
  next.sdkVersion = version;
  const range = cubismRangeFrom(release);
  if (range) {
    next.cubismRange = `${range.min}${CUBISM_RANGE_SEPARATOR}${range.max}`;
    next.cubismMaxVersion = range.max;
  }
  return next;
}

/**
 * Applies live release metadata to the manifest.
 * `disallowedVersionPrefixes` keeps every authored entry and gains the current Beta
 * series, so a Stable page can never start citing a build it does not ship.
 */
export function deriveChannelManifest(manifest, releases) {
  const next = structuredClone(manifest);
  const changes = [];
  const previousBetaVersion = next.channels?.beta?.version ?? "";

  for (const channelId of CHANNEL_IDS) {
    const release = releases[channelId];
    if (!release) {
      throw new Error(`Missing release payload for channel "${channelId}"`);
    }
    const currentBlock = next.channels?.[channelId];
    if (!currentBlock) {
      throw new Error(`Manifest has no channels.${channelId} block`);
    }
    const derived = deriveChannelBlock(channelId, currentBlock, release);
    for (const [key, value] of Object.entries(derived)) {
      if (currentBlock[key] !== value) {
        changes.push(`channels.${channelId}.${key}: ${currentBlock[key]} -> ${value}`);
      }
    }
    next.channels[channelId] = derived;
  }

  const stableVersion = next.channels.stable.version;
  const stableSeries = releaseSeries(stableVersion);
  const betaVersion = next.channels.beta.version;
  const betaSeries = releaseSeries(betaVersion);
  const authored = next.channels.stable.disallowedVersionPrefixes ?? [];
  if (compareReleaseVersions(betaVersion, stableVersion) > 0 && !authored.includes(betaSeries)) {
    const prefixes = [...new Set([...authored, betaSeries])].sort((left, right) =>
      compareReleaseVersions(left, right),
    );
    next.channels.stable.disallowedVersionPrefixes = prefixes;
    changes.push(
      `channels.stable.disallowedVersionPrefixes: +${betaSeries} (${prefixes.join(", ")})`,
    );
  }

  const authoredBeta = next.channels.beta.disallowedVersionPrefixes ?? [];
  const supersededBetaCandidates = new Set(authoredBeta);
  const previousBetaSeries = releaseSeries(previousBetaVersion);
  if (previousBetaSeries && compareReleaseVersions(betaSeries, previousBetaSeries) > 0) {
    supersededBetaCandidates.add(previousBetaSeries);
  }
  for (const prefix of next.channels.stable.disallowedVersionPrefixes ?? []) {
    if (
      compareReleaseVersions(prefix, stableSeries) > 0 &&
      compareReleaseVersions(betaSeries, prefix) > 0
    ) {
      supersededBetaCandidates.add(prefix);
    }
  }
  const nextBetaPrefixes = [...supersededBetaCandidates]
    .filter(
      (prefix) =>
        prefix !== betaSeries &&
        compareReleaseVersions(prefix, stableSeries) > 0 &&
        compareReleaseVersions(betaSeries, prefix) > 0,
    )
    .sort((left, right) => compareReleaseVersions(left, right));

  if (JSON.stringify(nextBetaPrefixes) !== JSON.stringify(authoredBeta)) {
    const added = nextBetaPrefixes.filter((prefix) => !authoredBeta.includes(prefix));
    next.channels.beta.disallowedVersionPrefixes = nextBetaPrefixes;
    const summary = added.length > 0 ? `+${added.join(", +")}` : "updated";
    changes.push(
      `channels.beta.disallowedVersionPrefixes: ${summary} (${nextBetaPrefixes.join(", ")})`,
    );
  }

  return { manifest: next, changes };
}

/** Fetches the published Stable and Beta channel metadata. */
export async function fetchChannelReleases({
  apiBase = DEFAULT_API_BASE,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = fetch,
} = {}) {
  const releases = {};
  for (const channelId of CHANNEL_IDS) {
    const url = `${apiBase.replace(/\/+$/, "")}${RELEASE_PATH(channelId)}`;
    const response = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`GET ${url} failed with ${response.status}`);
    }
    const payload = await response.json();
    if (payload?.status !== "ready" || !payload?.release?.version) {
      throw new Error(`GET ${url} is not publishable (status=${payload?.status ?? "unknown"})`);
    }
    releases[channelId] = payload.release;
  }
  return releases;
}

function serialize(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export async function main(argv = process.argv.slice(2)) {
  const check = argv.includes("--check");
  const apiBase =
    argv.find((arg) => arg.startsWith("--api-base="))?.slice("--api-base=".length) ??
    DEFAULT_API_BASE;
  const manifestPath = join(DEFAULT_REPO_ROOT, MANIFEST_FILE);
  const current = readFileSync(manifestPath, "utf8");

  let releases;
  try {
    releases = await fetchChannelReleases({ apiBase });
  } catch (error) {
    if (check) {
      console.log(`SKIP: channel metadata unavailable (${error.message})`);
      return 0;
    }
    throw error;
  }

  const { manifest, changes } = deriveChannelManifest(JSON.parse(current), releases);
  const serialized = serialize(manifest);

  if (changes.length === 0 && serialized === current) {
    console.log("OK: docs-channels.json already matches the published channels.");
    return 0;
  }

  if (check) {
    console.error("docs-channels.json is out of date with the published channels:");
    for (const change of changes) console.error(`  ${change}`);
    console.error("Run 'node scripts/sync-channels.mjs' to refresh it.");
    return 1;
  }

  writeFileSync(manifestPath, serialized, "utf8");
  for (const change of changes) console.log(`updated ${change}`);
  console.log(`Wrote ${manifestPath}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
