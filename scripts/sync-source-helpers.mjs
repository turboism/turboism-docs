import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const DEFAULT_NOT_FOUND_MESSAGE =
  "Turboism source repository not found. Pass its directory or set TURBOISM_SOURCE_ROOT.";
const FRAMEWORK_VERSION_FILE_REL = join("gradle", "common-java.gradle.kts");
const FRAMEWORK_VERSION_PATTERN =
  /rootProject\.extra\["turboismFrameworkVersion"\]\s*=\s*"([^"]+)"/;

/** Parses a `--option=<value>` CLI flag and rejects empty or whitespace-only values. */
export function parseRequiredOptionValue(argument, optionName) {
  const prefix = `${optionName}=`;
  const value = argument.slice(prefix.length).trim();
  if (!value) {
    throw new Error(`${optionName} requires a non-empty value.`);
  }
  return value;
}

/** Validates that a candidate directory is a readable Git worktree/repository. */
export function isUsableGitSourceRoot(resolved) {
  if (!existsSync(join(resolved, ".git"))) {
    return false;
  }
  try {
    execFileSync("git", ["-C", resolved, "rev-parse", "--git-dir"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Rejects symbolic HEAD references (such as `HEAD` or `HEAD~1`) as canonical
 * metadata `sourceRef` values so shallow CI checkouts cannot pollute tracked JSON.
 */
export function assertCanonicalSourceRef(sourceRef, optionLabel = "sourceRef") {
  const trimmed = String(sourceRef ?? "").trim();
  if (!trimmed) {
    throw new Error(`${optionLabel} requires a non-empty canonical release ref.`);
  }
  if (/^HEAD(?:[~^@].*)?$/i.test(trimmed)) {
    throw new Error(
      `${optionLabel} must be a canonical release ref (for example v0.70.16), not "${trimmed}". Pass --git-ref=HEAD to read from a shallow checkout while recording a release ref.`,
    );
  }
  return trimmed;
}

/**
 * Resolves the Turboism source repository root in deterministic priority order:
 * 1. Explicit `sourceArgument` (fails closed without falling back if invalid).
 * 2. `env.TURBOISM_SOURCE_ROOT`.
 * 3. Caller-provided `extraCandidates` (e.g. `.sdk-source`).
 * 4. Upward traversal from `docsRoot` checking `Turboism` then `turboism`.
 */
export function resolveTurboismSourceRoot({
  sourceArgument,
  docsRoot,
  env = process.env,
  extraCandidates = [],
  isValidRoot = (candidate) => existsSync(join(candidate, "gradlew")),
  validateExplicitRoot,
  notFoundMessage = DEFAULT_NOT_FOUND_MESSAGE,
} = {}) {
  if (sourceArgument) {
    const resolved = resolve(sourceArgument);
    if (validateExplicitRoot) {
      validateExplicitRoot(resolved);
      return resolved;
    }
    if (!isValidRoot(resolved)) {
      throw new Error(notFoundMessage);
    }
    return resolved;
  }

  const conventionalCandidates = [];
  if (docsRoot) {
    let current = resolve(docsRoot);
    while (true) {
      conventionalCandidates.push(join(current, "Turboism"), join(current, "turboism"));
      const parent = dirname(current);
      if (parent === current) {
        break;
      }
      current = parent;
    }
  }

  const rawCandidates = [
    env?.TURBOISM_SOURCE_ROOT,
    ...extraCandidates,
    ...conventionalCandidates,
  ].filter(Boolean);

  const seen = new Set();
  for (const candidate of rawCandidates) {
    const resolved = resolve(candidate);
    if (seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    if (isValidRoot(resolved)) {
      return resolved;
    }
  }

  throw new Error(notFoundMessage);
}

/** Reads `turboismFrameworkVersion` from `gradle/common-java.gradle.kts` in the Turboism source tree. */
export function readTurboismFrameworkVersion(sourceRoot) {
  const versionFile = join(sourceRoot, FRAMEWORK_VERSION_FILE_REL);
  if (!existsSync(versionFile)) {
    throw new Error(`Turboism version source is missing: ${versionFile}`);
  }
  const versionSource = readFileSync(versionFile, "utf8");
  const versionMatch = versionSource.match(FRAMEWORK_VERSION_PATTERN);
  if (!versionMatch) {
    throw new Error("Unable to read turboismFrameworkVersion from the source tree.");
  }
  return versionMatch[1];
}

/**
 * Validates `expectedVersion` against `sourceVersion`, permitting prerelease
 * versions (e.g. `0.68.0-beta.1`) whose base semver matches `sourceVersion`.
 */
export function assertExpectedFrameworkVersion(
  expectedVersion,
  sourceVersion,
  { sourceVersionLabel = "source version" } = {},
) {
  if (!expectedVersion) {
    return;
  }
  const expectedBase = expectedVersion.split("-", 1)[0];
  if (expectedVersion !== sourceVersion && expectedBase !== sourceVersion) {
    throw new Error(
      `Expected version ${expectedVersion} does not match ${sourceVersionLabel} ${sourceVersion}.`,
    );
  }
}

/** Reads full (40-char) and short (9-char) Git HEAD commit hashes for `sourceRoot`. */
export function readGitCommit(sourceRoot) {
  const full = execFileSync("git", ["-C", sourceRoot, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const short = execFileSync("git", ["-C", sourceRoot, "rev-parse", "--short=9", "HEAD"], {
    encoding: "utf8",
  }).trim();
  return { short, full };
}

/**
 * Serializes `data` as formatted JSON with a trailing newline, and either checks
 * that `outputPath` matches (`check: true`) or writes it to disk (`check: false`).
 */
export function writeOrCheckJsonArtifact({
  outputPath,
  data,
  check = false,
  artifactLabel = "Artifact",
  syncCommand,
  missingMessage = `${artifactLabel} file is missing: ${outputPath}`,
  staleMessage = syncCommand
    ? `${artifactLabel} is out of date: ${outputPath}. Run '${syncCommand}'.`
    : `${artifactLabel} is out of date: ${outputPath}.`,
  okMessage,
  wroteMessage,
  logger = console,
}) {
  const serialized = `${JSON.stringify(data, null, 2)}\n`;

  if (check) {
    if (!existsSync(outputPath)) {
      throw new Error(missingMessage);
    }
    const existing = readFileSync(outputPath, "utf8");
    if (existing !== serialized) {
      throw new Error(staleMessage);
    }
    if (okMessage) {
      logger.log(okMessage);
    }
    return { status: "ok", outputPath };
  }

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  if (wroteMessage) {
    logger.log(wroteMessage);
  }
  return { status: "written", outputPath };
}
