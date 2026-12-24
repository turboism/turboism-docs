import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const targetFile = join(root, "build", "sdk-publication-target.json");
const pythonTargetFile = join(root, "build", "python-sdk-publication-target.json");

const STABLE_TAG_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const PRERELEASE_TAG_PATTERN =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*$/;
const NIGHTLY_TAG_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-0\.nightly\.\d+$/;
const PYTHON_APPROVAL_SCOPES = new Set([
  "pinned-prerelease-or-stable",
  "latest-prerelease-or-stable",
]);
const RELEASES_PER_PAGE = 100;
const MAX_RELEASE_PAGES = 10;
export const GITHUB_API_MAX_BUFFER = 16 * 1024 * 1024;
export const PYTHON_RELEASES_JQ_FILTER = "[.[] | {tag_name, draft, prerelease}]";

function parseSemver(version) {
  if (typeof version !== "string") {
    throw new Error(`Invalid semantic version: ${String(version)}`);
  }
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(
      version,
    );
  if (!match) {
    throw new Error(`Invalid semantic version: ${version}`);
  }
  const core = [BigInt(match[1]), BigInt(match[2]), BigInt(match[3])];
  const prerelease = match[4] ? match[4].split(".") : [];
  for (const id of prerelease) {
    if (/^0\d+$/.test(id)) {
      throw new Error(`Invalid numeric prerelease identifier with leading zero: ${version}`);
    }
  }
  return { core, prerelease };
}

/** Compares two SemVer 2.0.0 version strings (without leading 'v'). */
export function compareReleaseVersions(leftVersion, rightVersion) {
  const left = parseSemver(leftVersion);
  const right = parseSemver(rightVersion);
  for (let index = 0; index < 3; index++) {
    if (left.core[index] !== right.core[index]) {
      return left.core[index] > right.core[index] ? 1 : -1;
    }
  }
  if (left.prerelease.length === 0 && right.prerelease.length === 0) return 0;
  if (left.prerelease.length === 0) return 1;
  if (right.prerelease.length === 0) return -1;
  const maxLen = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < maxLen; index++) {
    if (index >= left.prerelease.length) return -1;
    if (index >= right.prerelease.length) return 1;
    const a = left.prerelease[index];
    const b = right.prerelease[index];
    if (a === b) continue;
    const aNum = /^\d+$/.test(a);
    const bNum = /^\d+$/.test(b);
    if (aNum && bNum) {
      return BigInt(a) > BigInt(b) ? 1 : -1;
    }
    if (aNum !== bNum) {
      return aNum ? -1 : 1;
    }
    return a > b ? 1 : -1;
  }
  return 0;
}

function validatePythonPolicy(policy) {
  const pythonPolicy = policy?.python;
  if (
    !pythonPolicy ||
    pythonPolicy.repository !== "turboism/Turboism" ||
    !["beta", "stable"].includes(pythonPolicy.channel) ||
    !PYTHON_APPROVAL_SCOPES.has(pythonPolicy.approvalScope)
  ) {
    throw new Error("Python SDK publication requires an explicit Turboism python channel policy.");
  }
  if (pythonPolicy.approvedPublicSurface !== true) {
    throw new Error("Python SDK publication requires explicit approvedPublicSurface approval.");
  }
  return pythonPolicy;
}

function isEligiblePythonRelease(pythonPolicy, release) {
  if (!release || release.draft !== false) return false;
  const tag = release.tag_name ?? "";
  const isStableRelease = release.prerelease === false && STABLE_TAG_PATTERN.test(tag);
  if (isStableRelease) return true;
  if (pythonPolicy.channel !== "beta" || release.prerelease !== true) return false;
  if (!PRERELEASE_TAG_PATTERN.test(tag) || NIGHTLY_TAG_PATTERN.test(tag)) return false;
  if (pythonPolicy.approvalScope === "latest-prerelease-or-stable") {
    return true;
  }
  return (
    typeof pythonPolicy.pinnedTag === "string" &&
    PRERELEASE_TAG_PATTERN.test(pythonPolicy.pinnedTag) &&
    tag === pythonPolicy.pinnedTag
  );
}

/**
 * Selects the highest semantic-version published release eligible under the Python SDK policy.
 * Excludes drafts, nightly tags, and malformed tags.
 */
/**
 * Collects every page from the GitHub Releases API so eligibility never misses
 * a stable or beta release beyond the first page.
 */
export function collectPublishedReleases(
  fetchPage,
  { perPage = RELEASES_PER_PAGE, maxPages = MAX_RELEASE_PAGES } = {},
) {
  if (!Number.isInteger(perPage) || perPage < 1 || !Number.isInteger(maxPages) || maxPages < 1) {
    throw new Error("Release pagination limits must be positive integers.");
  }
  const releases = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const items = fetchPage(page);
    if (!Array.isArray(items)) {
      throw new Error("Expected a GitHub releases page array.");
    }
    releases.push(...items);
    if (items.length < perPage) return releases;
  }
  throw new Error(`GitHub releases pagination exceeded ${maxPages} pages.`);
}

export function selectLatestPythonRelease(policy, releases) {
  const pythonPolicy = validatePythonPolicy(policy);
  if (!Array.isArray(releases)) {
    throw new Error(
      "Expected an array of GitHub releases when resolving the latest Python SDK release.",
    );
  }
  let best = null;
  for (const candidate of releases) {
    if (!isEligiblePythonRelease(pythonPolicy, candidate)) continue;
    if (
      best === null ||
      compareReleaseVersions(candidate.tag_name.slice(1), best.tag_name.slice(1)) > 0
    ) {
      best = candidate;
    }
  }
  if (best === null) {
    throw new Error("No eligible published release found for the Python SDK documentation policy.");
  }
  return best;
}

/** Standing approval covers published Stable releases, never a moving branch. */
export function publicationTarget(policy, release, sourceRevision) {
  if (
    policy.repository !== "turboism/Turboism" ||
    policy.channel !== "stable" ||
    policy.approvalScope !== "published-stable-releases"
  ) {
    throw new Error("SDK publication must use the Turboism stable release feed.");
  }
  if (
    release.draft !== false ||
    release.prerelease !== false ||
    !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(release.tag_name)
  ) {
    throw new Error("SDK documentation requires a published stable release.");
  }
  if (!/^[a-f0-9]{40}$/.test(sourceRevision)) {
    throw new Error("The release tag must resolve to a full source commit SHA.");
  }
  const version = release.tag_name.slice(1);
  for (const key of [
    "approvedPublicSurface",
    "approvedPreviewSurface",
    "approvedKnownExceptions",
  ]) {
    if (policy[key] !== true) throw new Error(`SDK publication requires explicit ${key} approval.`);
  }
  return { repository: policy.repository, tag: release.tag_name, version, sourceRevision };
}

/** Only a completed production deployment advances the observed release. */
export function needsPublication(target, published) {
  if (published === null) return true;
  if (
    published.repository !== target.repository ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(published.version) ||
    published.tag !== `v${published.version}` ||
    !/^[a-f0-9]{40}$/.test(published.sourceRevision)
  ) {
    throw new Error("Invalid production SDK publication identity.");
  }
  const current = published.version.split(".").map(BigInt);
  const wanted = target.version.split(".").map(BigInt);
  for (let index = 0; index < 3; index++) {
    if (wanted[index] > current[index]) return true;
    if (wanted[index] < current[index])
      throw new Error("Refusing to downgrade the published stable SDK reference.");
  }
  if (target.sourceRevision !== published.sourceRevision) {
    throw new Error("Published Stable tag moved to a different source commit.");
  }
  return false;
}

/** Validates that local public/api/sdk/publication.json matches the resolved target. */
export function validateLocalPublication(target, localPublished) {
  if (!localPublished || typeof localPublished !== "object") {
    throw new Error("Missing or invalid local public/api/sdk/publication.json.");
  }
  if (
    localPublished.repository !== target.repository ||
    localPublished.tag !== target.tag ||
    localPublished.version !== target.version ||
    localPublished.sourceRevision !== target.sourceRevision
  ) {
    throw new Error(
      `Local public/api/sdk/publication.json (${localPublished.tag ?? "unknown"}@${localPublished.sourceRevision ?? "unknown"}) does not match resolved target (${target.tag}@${target.sourceRevision}).`,
    );
  }
}

/** Returns the commit SHA of the newest deployment whose latest status is "success". */
export function latestSuccessfulDeploymentSha(deployments, getStatuses) {
  if (!Array.isArray(deployments)) {
    throw new Error("Expected deployments list from GitHub Deployments API.");
  }
  for (const deployment of deployments) {
    if (
      !deployment ||
      typeof deployment.id !== "number" ||
      !/^[a-f0-9]{40}$/.test(deployment.sha ?? "")
    ) {
      continue;
    }
    const statuses = getStatuses(deployment.id);
    if (Array.isArray(statuses) && statuses[0]?.state === "success") {
      return deployment.sha;
    }
  }
  return null;
}

/** Determines whether the current main commit SHA has not yet reached a successful production deployment. */
export function needsMainDeployment(currentSha, latestSuccessSha) {
  if (!/^[a-f0-9]{40}$/.test(currentSha ?? "")) {
    throw new Error("Current main commit must be a full 40-character SHA.");
  }
  return latestSuccessSha !== currentSha;
}

/**
 * Evaluates whether a scheduled deploy should run because either a new Stable SDK
 * is available or the current main commit is not the latest successful production deployment.
 */
export function shouldTriggerScheduledDeploy({ target, published, currentSha, latestSuccessSha }) {
  const sdkChanged = needsPublication(target, published);
  const mainUndeployed = currentSha ? needsMainDeployment(currentSha, latestSuccessSha) : false;
  return {
    changed: sdkChanged || mainUndeployed,
    sdkChanged,
    mainUndeployed,
  };
}

/**
 * Validates Python SDK publication target against an explicit Python channel policy.
 * Allows a published Stable release or an eligible Beta prerelease (either pinned or latest),
 * keeping this approval separate from the Stable-only Java Javadoc gate.
 */
export function pythonPublicationTarget(policy, release, sourceRevision) {
  const pythonPolicy = validatePythonPolicy(policy);
  if (release.draft !== false) {
    throw new Error("Python SDK documentation requires a non-draft published release.");
  }
  const tag = release.tag_name ?? "";
  const isStableRelease = release.prerelease === false && STABLE_TAG_PATTERN.test(tag);
  if (!isEligiblePythonRelease(pythonPolicy, release)) {
    const detail =
      pythonPolicy.approvalScope === "latest-prerelease-or-stable"
        ? "Python SDK documentation requires a published stable release or non-nightly beta prerelease."
        : "Python SDK documentation requires a published stable release or the explicitly pinned beta prerelease.";
    throw new Error(detail);
  }
  if (!/^[a-f0-9]{40}$/.test(sourceRevision)) {
    throw new Error("The release tag must resolve to a full source commit SHA.");
  }
  const version = tag.slice(1);
  return {
    repository: pythonPolicy.repository,
    channel: isStableRelease ? "stable" : "beta",
    tag,
    version,
    sourceRevision,
  };
}

/** Determines whether the Python SDK publication target advances the published output. */
export function needsPythonPublication(target, published) {
  if (published === null) return true;
  if (
    published.repository !== target.repository ||
    typeof published.tag !== "string" ||
    typeof published.version !== "string" ||
    published.tag !== `v${published.version}` ||
    !/^[a-f0-9]{40}$/.test(published.sourceRevision)
  ) {
    throw new Error("Invalid production Python SDK publication identity.");
  }
  const ordering = compareReleaseVersions(target.version, published.version);
  if (ordering < 0) {
    throw new Error("Refusing to downgrade the published Python SDK reference.");
  }
  if (ordering === 0) {
    if (target.sourceRevision !== published.sourceRevision) {
      throw new Error("Published Python SDK tag moved to a different source commit.");
    }
    return false;
  }
  return true;
}

export function github(endpoint, { jq, exec = execFileSync } = {}) {
  const args = ["api", endpoint];
  if (jq) {
    args.push("--jq", jq);
  }
  return JSON.parse(exec("gh", args, { encoding: "utf8", maxBuffer: GITHUB_API_MAX_BUFFER }));
}

export function fetchPublishedReleasesPage(
  page,
  { perPage = RELEASES_PER_PAGE, exec = execFileSync } = {},
) {
  return github(`repos/turboism/Turboism/releases?per_page=${perPage}&page=${page}`, {
    jq: PYTHON_RELEASES_JQ_FILTER,
    exec,
  });
}

function resolveTarget() {
  const policy = JSON.parse(readFileSync(join(root, "sdk-publication.json"), "utf8"));
  const release = github("repos/turboism/Turboism/releases/latest");
  if (!/^v\d+\.\d+\.\d+$/.test(release.tag_name ?? "")) {
    throw new Error("Unexpected stable release tag.");
  }
  // Resolve the tag itself: target_commitish may be a branch or an annotated tag.
  const commit = github(`repos/turboism/Turboism/commits/${encodeURIComponent(release.tag_name)}`);
  const target = publicationTarget(policy, release, commit.sha);
  mkdirSync(dirname(targetFile), { recursive: true });
  writeFileSync(targetFile, JSON.stringify(target, null, 2) + "\n");
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `source_sha=${target.sourceRevision}\nversion=${target.version}\n`,
    );
  }
  console.log(JSON.stringify(target));
  return target;
}

async function publishedTarget() {
  const response = await fetch("https://turboism.dev/sdk/publication.json", {
    headers: { Accept: "application/json", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cannot read production SDK identity: HTTP ${response.status}`);
  return response.json();
}

function currentMainSha() {
  const fromEnv = process.env.GITHUB_SHA?.trim();
  if (fromEnv && /^[a-f0-9]{40}$/.test(fromEnv)) return fromEnv;
  return execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
}

function productionLatestSuccessSha(repository) {
  const deployments = github(`repos/${repository}/deployments?environment=production&per_page=20`);
  return latestSuccessfulDeploymentSha(deployments, (deploymentId) =>
    github(`repos/${repository}/deployments/${deploymentId}/statuses?per_page=1`),
  );
}

async function checkRelease() {
  const target = resolveTarget();
  const published = await publishedTarget();
  const currentSha = currentMainSha();
  const repository = process.env.GITHUB_REPOSITORY?.trim() || "turboism/turboism-docs";
  const latestSuccessSha = productionLatestSuccessSha(repository);
  const { changed, sdkChanged, mainUndeployed } = shouldTriggerScheduledDeploy({
    target,
    published,
    currentSha,
    latestSuccessSha,
  });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
  if (sdkChanged && mainUndeployed) {
    console.log(
      `New Stable SDK (${target.tag}) and undeployed main commit (${currentSha.slice(0, 7)}); triggering deploy.`,
    );
  } else if (sdkChanged) {
    console.log(`New Stable SDK: ${target.tag}`);
  } else if (mainUndeployed) {
    console.log(
      `Main commit ${currentSha.slice(0, 7)} is not the latest successful production deployment (${latestSuccessSha ? latestSuccessSha.slice(0, 7) : "none"}); triggering deploy.`,
    );
  } else {
    console.log(
      `SDK ${target.tag} and main commit ${currentSha.slice(0, 7)} are already deployed; skipping.`,
    );
  }
}

function validateLocalTarget() {
  const target = JSON.parse(readFileSync(targetFile, "utf8"));
  const localPath = join(root, "public", "api", "sdk", "publication.json");
  let localPublished;
  try {
    localPublished = JSON.parse(readFileSync(localPath, "utf8"));
  } catch {
    throw new Error(`Missing or unreadable local SDK publication identity: ${localPath}`);
  }
  validateLocalPublication(target, localPublished);
  return target;
}

async function validatePublication() {
  const target = validateLocalTarget();
  needsPublication(target, await publishedTarget());
}

function syncTarget(sourceArgument) {
  if (!sourceArgument) throw new Error("Pass the exact checked-out Turboism source directory.");
  const source = resolve(sourceArgument);
  const target = JSON.parse(readFileSync(targetFile, "utf8"));
  const policy = JSON.parse(readFileSync(join(root, "sdk-publication.json"), "utf8"));
  publicationTarget(
    policy,
    { tag_name: target.tag, draft: false, prerelease: false },
    target.sourceRevision,
  );
  const actual = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  if (actual !== target.sourceRevision)
    throw new Error("SDK source checkout does not match the approved release.");
  const dirty = execFileSync("git", ["-C", source, "status", "--porcelain"], {
    encoding: "utf8",
  }).trim();
  if (dirty) throw new Error("SDK documentation must be generated from a clean source checkout.");
  execFileSync(
    process.execPath,
    [
      join(root, "scripts", "sync-sdk-api.mjs"),
      source,
      "--sync",
      `--expected-version=${target.version}`,
      "--approved-public-surface",
      "--approved-preview-surface",
      "--approved-known-exceptions",
    ],
    { cwd: root, stdio: "inherit" },
  );
  writeFileSync(
    join(root, "public", "api", "sdk", "publication.json"),
    JSON.stringify(target, null, 2) + "\n",
  );
}

function resolvePythonTarget() {
  const policy = JSON.parse(readFileSync(join(root, "sdk-publication.json"), "utf8"));
  const pythonPolicy = validatePythonPolicy(policy);
  let release;
  if (pythonPolicy.approvalScope === "latest-prerelease-or-stable") {
    const releases = collectPublishedReleases((page) => fetchPublishedReleasesPage(page));
    release = selectLatestPythonRelease(policy, releases);
  } else {
    const endpoint =
      pythonPolicy.channel === "beta" && pythonPolicy.pinnedTag
        ? `repos/turboism/Turboism/releases/tags/${encodeURIComponent(pythonPolicy.pinnedTag)}`
        : "repos/turboism/Turboism/releases/latest";
    release = github(endpoint);
  }
  const commit = github(`repos/turboism/Turboism/commits/${encodeURIComponent(release.tag_name)}`);
  const target = pythonPublicationTarget(policy, release, commit.sha);
  mkdirSync(dirname(pythonTargetFile), { recursive: true });
  writeFileSync(pythonTargetFile, JSON.stringify(target, null, 2) + "\n");
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `python_source_sha=${target.sourceRevision}\npython_version=${target.version}\npython_tag=${target.tag}\n`,
    );
  }
  console.log(JSON.stringify(target));
  return target;
}

async function publishedPythonTarget() {
  const localPath = join(root, "public", "api", "python-sdk", "publication.json");
  try {
    return JSON.parse(readFileSync(localPath, "utf8"));
  } catch {
    return null;
  }
}

async function checkPythonRelease() {
  const target = resolvePythonTarget();
  const changed = needsPythonPublication(target, await publishedPythonTarget());
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `python_changed=${changed}\n`);
  console.log(
    changed
      ? `New Python SDK target: ${target.tag}`
      : `Python SDK ${target.tag} is already synced; skipping.`,
  );
}

function syncPythonTarget(sourceArgument) {
  if (!sourceArgument) throw new Error("Pass the exact checked-out Turboism source directory.");
  const source = resolve(sourceArgument);
  const target = JSON.parse(readFileSync(pythonTargetFile, "utf8"));
  const policy = JSON.parse(readFileSync(join(root, "sdk-publication.json"), "utf8"));
  const isPrerelease = PRERELEASE_TAG_PATTERN.test(target.tag);
  pythonPublicationTarget(
    policy,
    { tag_name: target.tag, draft: false, prerelease: isPrerelease },
    target.sourceRevision,
  );
  const actual = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  if (actual !== target.sourceRevision) {
    throw new Error("Python SDK source checkout does not match the approved release.");
  }
  const dirty = execFileSync("git", ["-C", source, "status", "--porcelain"], {
    encoding: "utf8",
  }).trim();
  if (dirty)
    throw new Error("Python SDK documentation must be generated from a clean source checkout.");
  execFileSync(
    process.execPath,
    [
      join(root, "scripts", "sync-python-sdk-api.mjs"),
      source,
      "--sync",
      `--expected-version=${target.version}`,
      "--approved-public-surface",
    ],
    { cwd: root, stdio: "inherit" },
  );
  writeFileSync(
    join(root, "public", "api", "python-sdk", "publication.json"),
    JSON.stringify(target, null, 2) + "\n",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [command, source, ...extra] = process.argv.slice(2);
  if (command === "resolve" && !source) resolveTarget();
  else if (command === "check" && !source) await checkRelease();
  else if (command === "validate" && !source) await validatePublication();
  else if (command === "validate-local" && !source) validateLocalTarget();
  else if (command === "sync" && source && extra.length === 0) syncTarget(source);
  else if (command === "resolve-python" && !source) resolvePythonTarget();
  else if (command === "check-python" && !source) await checkPythonRelease();
  else if (command === "sync-python" && source && extra.length === 0) syncPythonTarget(source);
  else {
    throw new Error(
      "Usage: node scripts/publish-sdk-api.mjs resolve | check | validate | validate-local | sync <source-directory> | resolve-python | check-python | sync-python <source-directory>",
    );
  }
}
