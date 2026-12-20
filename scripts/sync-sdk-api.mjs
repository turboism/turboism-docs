import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXACT_FILE_PREFIX = "(?:^|\\/)";
const WILDCARD_PATTERN_TOKEN = /(\.\*|\.\+|\[\^|\||\?|\*|\+|\{|\})/;

export const SYNC_USAGE = [
  "Usage: node scripts/sync-sdk-api.mjs [source-dir] [options]",
  "",
  "Options:",
  "  --sync                       Sync reviewed Javadoc into public/api/sdk/.",
  "  --interactive                Prompt interactively before syncing.",
  "  --expected-version=<semver>  Require exact Turboism SDK version.",
  "  --approved-public-surface    Approve publishing the reviewed public API.",
  "  --approved-preview-surface   Approve publishing files with Preview API text.",
  "  --approved-known-exceptions  Release exact blockers listed in KNOWN_EXCEPTIONS.",
  "  -h, --help                   Show this usage summary.",
].join("\n");

/** Parses CLI flags for SDK Javadoc generation and synchronization. */
export function parseSyncArgs(argv) {
  const options = {
    sourceArgument: undefined,
    sync: false,
    interactive: false,
    approvedPublicSurface: false,
    approvedPreviewSurface: false,
    approvedKnownExceptions: false,
    expectedVersion: undefined,
    help: false,
  };

  for (const argument of argv) {
    if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument === "--sync") {
      options.sync = true;
    } else if (argument === "--interactive") {
      options.interactive = true;
      options.sync = true;
    } else if (argument === "--approved-public-surface") {
      options.approvedPublicSurface = true;
    } else if (argument === "--approved-preview-surface") {
      options.approvedPreviewSurface = true;
    } else if (argument === "--approved-known-exceptions") {
      options.approvedKnownExceptions = true;
    } else if (argument.startsWith("--expected-version=")) {
      const value = argument.slice("--expected-version=".length).trim();
      if (!value) {
        throw new Error("--expected-version requires a non-empty value.");
      }
      options.expectedVersion = value;
    } else if (argument.startsWith("--")) {
      throw new Error(`Unknown option: ${argument}`);
    } else if (options.sourceArgument === undefined) {
      options.sourceArgument = argument;
    } else {
      throw new Error(`Unexpected argument: ${argument}`);
    }
  }

  return options;
}

/** Ensures a known-exception file matcher pins one exact path without wildcards. */
export function isExactFilePattern(pattern) {
  if (!(pattern instanceof RegExp)) return false;
  const source = pattern.source;
  if (!source.endsWith("$")) return false;
  let body = source.slice(0, -1);
  if (body.startsWith(EXACT_FILE_PREFIX)) {
    body = body.slice(EXACT_FILE_PREFIX.length);
  } else if (body.startsWith("^")) {
    body = body.slice(1);
  } else {
    return false;
  }
  const unescaped = body.replaceAll("\\.", ".").replaceAll("\\/", "/");
  if (!unescaped.endsWith(".html") || unescaped.length === 0) return false;
  return !WILDCARD_PATTERN_TOKEN.test(body.replaceAll("\\.", "").replaceAll("\\/", ""));
}

/** Splits blockers into exact reviewed exceptions and hard publication failures. */
export function classifyBlockers(blockers, exceptions = KNOWN_EXCEPTIONS) {
  const heldBackBlockers = [];
  const failingBlockers = [];
  for (const blocker of new Set(blockers)) {
    const [label, ...rest] = blocker.split(": ");
    const subject = rest.join(": ");
    const exception = exceptions.find(
      (candidate) => candidate.label === label && candidate.file.test(subject),
    );
    if (exception) heldBackBlockers.push({ blocker, exception });
    else failingBlockers.push(blocker);
  }
  return { heldBackBlockers, failingBlockers };
}

/** Enforces publication blockers and explicit approval flags before syncing. */
export function validateSyncApprovals({
  sync,
  interactive,
  approvedPublicSurface,
  approvedPreviewSurface,
  approvedKnownExceptions,
  previewFileCount,
  heldBackBlockers,
  failingBlockers,
}) {
  if (failingBlockers.length > 0) {
    throw new Error(
      `Generated SDK Javadoc failed publication checks:\n${failingBlockers
        .map((match) => `- ${match}`)
        .join("\n")}`,
    );
  }
  if (heldBackBlockers.length > 0 && !approvedKnownExceptions) {
    throw new Error(
      `Generated SDK Javadoc contains ${heldBackBlockers.length} reviewed publication exception(s). ` +
        "Review each one against the recorded reason and pass --approved-known-exceptions to sync:\n" +
        heldBackBlockers
          .map(
            ({ blocker, exception }) =>
              `- [${exception.id}] ${blocker}\n  reason: ${exception.reason}`,
          )
          .join("\n"),
    );
  }
  if (sync && !interactive && !approvedPublicSurface) {
    throw new Error(
      "--sync requires --approved-public-surface after reviewing the generated public API.",
    );
  }
  if (sync && !interactive && previewFileCount > 0 && !approvedPreviewSurface) {
    throw new Error(
      "Generated SDK Javadoc contains Preview API language. Review it and pass --approved-preview-surface to sync.",
    );
  }
}

export const BLOCKED_CONTENT_RULES = [
  ["snapshot version", /\b[0-9.]+-SNAPSHOT\b/i],
  ["local workspace path", /(?:^|[\s"'(=])\/workspace\//m],
  ["local home path", /(?:^|[\s"'(=])\/home\//m],
  ["PreviewApi", /\bPreviewApi\b/],
  ["private Cubism reference", /\bcubism-ref\//],
  ["private research material", /\bresearch\//],
  ["private evidence material", /\b(?:host-)?evidence\//],
  ["host runtime logs", /\bruntime\/logs\//],
  ["private SDK review script", /\bsdk_api_tiers_trust\.py\b/],
  [
    "private Cubism availability script",
    /\bgenerate_cubism_editor_api_availability\.py\b/,
  ],
  [
    "internal contract published as API",
    /\bInternal contract helpers\b/i,
  ],
  [
    "type excluded from the stable plugin API",
    /\bNot part of the stable plugin API surface\b/i,
  ],
];

/**
 * Reviewed scope exceptions that may be published only with
 * "--approved-known-exceptions". Each entry names one exact blocker for one exact
 * file so wider patterns never silently absorb future findings.
 */
export const KNOWN_EXCEPTIONS = [
  {
    id: "active-read-projections-not-contractual",
    label: "internal contract published as API",
    file: /(?:^|\/)dev\/turboism\/sdk\/cubism\/ActiveReadProjections\.html$/,
    reason:
      "ActiveReadProjections is compiled as a public SDK class because CubismFacade " +
      "and CubismReadCapabilityService default methods share its helpers. The class " +
      "Javadoc marks it as not part of the stable plugin API surface, so publishing " +
      "its page documents existing bytecode rather than adding a contract. The type " +
      "must stay listed as non-contractual in reference/generated-api and in the " +
      "SDK API guide for as long as it remains public.",
  },
  {
    id: "active-read-projections-not-contractual",
    label: "type excluded from the stable plugin API",
    file: /(?:^|\/)dev\/turboism\/sdk\/cubism\/ActiveReadProjections\.html$/,
    reason: "Same reviewed exception as the internal-contract blocker for this one file.",
  },
];

async function runCli(argv) {
  const parsed = parseSyncArgs(argv);
  if (parsed.help) {
    console.log(SYNC_USAGE);
    return;
  }

  let {
    sourceArgument,
    sync,
    interactive,
    approvedPublicSurface,
    approvedPreviewSurface,
    approvedKnownExceptions,
    expectedVersion,
  } = parsed;

const conventionalSourceCandidates = [];
let currentDirectory = docsRoot;
while (true) {
  conventionalSourceCandidates.push(
    join(currentDirectory, "turboism"),
    resolve(currentDirectory, "..", "turboism"),
  );
  const parent = dirname(currentDirectory);
  if (parent === currentDirectory) {
    break;
  }
  currentDirectory = parent;
}

const sourceCandidates = [
  sourceArgument,
  process.env.TURBOISM_SOURCE_ROOT,
  ...conventionalSourceCandidates,
].filter(Boolean);
const sourceRoot = sourceCandidates
  .map((candidate) => resolve(candidate))
  .find((candidate) => existsSync(join(candidate, "gradlew")));

if (!sourceRoot) {
  throw new Error(
    "Turboism source repository not found. Pass its directory or set TURBOISM_SOURCE_ROOT.",
  );
}

const gradle = join(sourceRoot, "gradlew");
const versionFile = join(sourceRoot, "gradle", "common-java.gradle.kts");
if (!existsSync(versionFile)) {
  throw new Error(`Turboism version source is missing: ${versionFile}`);
}

const versionSource = readFileSync(versionFile, "utf8");
const versionMatch = versionSource.match(
  /rootProject\.extra\["turboismFrameworkVersion"\]\s*=\s*"([^"]+)"/,
);
if (!versionMatch) {
  throw new Error("Unable to read turboismFrameworkVersion from the source tree.");
}

const sourceVersion = versionMatch[1];
if (expectedVersion && expectedVersion !== sourceVersion) {
  throw new Error(
    `Expected version ${expectedVersion} does not match source version ${sourceVersion}.`,
  );
}
expectedVersion ??= sourceVersion;

if (sync && !interactive && !approvedPublicSurface) {
  throw new Error(
    "--sync requires --approved-public-surface after reviewing the generated public API.",
  );
}

const worktreeId = process.env.TURBOISM_WORKTREE_ID ?? "docs-sdk-api";
const environment = {
  ...process.env,
  TURBOISM_WORKTREE_ID: worktreeId,
};

execFileSync(
  gradle,
  [
    ":sdk:javadoc",
    "-PturboismRelease=true",
    "--no-daemon",
    "--console=plain",
  ],
  {
    cwd: sourceRoot,
    env: environment,
    stdio: "inherit",
  },
);

const generated = join(
  sourceRoot,
  "build",
  "worktree",
  worktreeId,
  "sdk",
  "docs",
  "javadoc",
);
const generatedIndex = join(generated, "index.html");

if (!existsSync(generatedIndex)) {
  throw new Error(`Generated SDK Javadoc is missing: ${generated}`);
}

const index = readFileSync(generatedIndex, "utf8");
if (!index.includes("dev.turboism.sdk")) {
  throw new Error("Generated SDK Javadoc index does not contain the SDK package name");
}
if (!index.includes(`sdk ${expectedVersion} API`)) {
  throw new Error(
    `Generated SDK Javadoc does not identify itself as sdk ${expectedVersion} API.`,
  );
}

const textExtensions = new Set([".css", ".html", ".js", ".json", ".txt"]);
const blockedContent = BLOCKED_CONTENT_RULES;
const knownExceptions = KNOWN_EXCEPTIONS;

/**
 * Repairs the one known JDK Javadoc generator defect instead of publishing it.
 * The constant-values contents list links to #dev.turboism while the section
 * heading that owns that grouping carries only a title attribute, so the link
 * has no target. Adding the missing id keeps the published page navigable and is
 * reported on every run; any other broken link still fails.
 */
function repairGeneratedAnchors(directory) {
  const repaired = [];
  const visit = (current) => {
    for (const name of readdirSync(current)) {
      const file = join(current, name);
      if (statSync(file).isDirectory()) {
        visit(file);
        continue;
      }
      if (extname(name) !== ".html") continue;
      const content = readFileSync(file, "utf8");
      const anchors = new Set(
        Array.from(content.matchAll(/\b(?:id|name)="([^"]+)"/g), (match) => match[1]),
      );
      const missing = new Set();
      for (const match of content.matchAll(/\bhref="#([^"]+)"/g)) {
        const fragment = match[1];
        if (!anchors.has(fragment) && !fragment.startsWith("!") && !fragment.startsWith("?")) {
          missing.add(fragment);
        }
      }
      let updated = content;
      for (const fragment of missing) {
        const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const heading = new RegExp(
          `(<h[1-6][^>]*\\btitle="${escaped}"[^>]*)(>)`,
        );
        if (!heading.test(updated)) continue;
        updated = updated.replace(heading, `$1 id="${fragment}"$2`);
        repaired.push(`${file.slice(directory.length + 1)} -> #${fragment}`);
      }
      if (updated !== content) writeFileSync(file, updated, "utf8");
    }
  };
  visit(directory);
  return repaired;
}
const blockedMatches = [];
const previewFiles = new Set();
const htmlFiles = [];

function scanDirectory(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      scanDirectory(path);
      continue;
    }
    if (!textExtensions.has(extname(name))) {
      continue;
    }
    if (extname(name) === ".html") {
      htmlFiles.push(path);
    }
    const relativePath = path.slice(generated.length + 1);
    const content = readFileSync(path, "utf8");
    if (/\bPreview(?:[ -]API)?\b/.test(content)) {
      previewFiles.add(relativePath);
    }
    for (const [label, pattern] of blockedContent) {
      if (pattern.test(content)) {
        blockedMatches.push(`${label}: ${relativePath}`);
      }
    }
  }
}

scanDirectory(generated);

// Repair the generated-anchor defect before the link check so a repaired anchor
// is verified like any other, and report every repair on each run.
const repairedAnchors = repairGeneratedAnchors(generated);
if (repairedAnchors.length > 0) {
  console.log(`Repaired generated anchors: ${repairedAnchors.length}`);
  for (const anchor of repairedAnchors) console.log(`  - ${anchor}`);
}

function decodeHtmlAttribute(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

const targetIds = new Map();
function idsFor(path) {
  if (!targetIds.has(path)) {
    const content = readFileSync(path, "utf8");
    const ids = new Set();
    for (const match of content.matchAll(/\b(?:id|name)="([^"]+)"/g)) {
      ids.add(decodeHtmlAttribute(match[1]));
    }
    targetIds.set(path, ids);
  }
  return targetIds.get(path);
}

const brokenLinks = [];
for (const htmlFile of htmlFiles) {
  const content = readFileSync(htmlFile, "utf8");
  for (const match of content.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const reference = decodeHtmlAttribute(match[1]);
    if (
      /^(?:[a-z]+:)?\/\//i.test(reference) ||
      /^(?:data|javascript|mailto):/i.test(reference)
    ) {
      continue;
    }

    const [referencePath, encodedFragment] = reference.split("#", 2);
    const pathWithoutQuery = referencePath.split("?", 1)[0];
    let target = htmlFile;
    if (pathWithoutQuery) {
      try {
        target = resolve(dirname(htmlFile), decodeURIComponent(pathWithoutQuery));
      } catch {
        brokenLinks.push(
          `${htmlFile.slice(generated.length + 1)} -> ${reference}`,
        );
        continue;
      }
    }
    if (!existsSync(target)) {
      brokenLinks.push(`${htmlFile.slice(generated.length + 1)} -> ${reference}`);
      continue;
    }
    if (encodedFragment !== undefined && encodedFragment !== "") {
      let fragment;
      try {
        fragment = decodeURIComponent(encodedFragment);
      } catch {
        brokenLinks.push(
          `${htmlFile.slice(generated.length + 1)} -> ${reference}`,
        );
        continue;
      }
      if (!idsFor(target).has(fragment)) {
        brokenLinks.push(`${htmlFile.slice(generated.length + 1)} -> ${reference}`);
      }
    }
  }
}

const { heldBackBlockers, failingBlockers } = classifyBlockers(
  [
    ...blockedMatches,
    ...brokenLinks.map((link) => `broken local link: ${link}`),
  ],
  knownExceptions,
);

validateSyncApprovals({
  sync,
  interactive,
  approvedPublicSurface,
  approvedPreviewSurface,
  approvedKnownExceptions,
  previewFileCount: previewFiles.size,
  heldBackBlockers,
  failingBlockers,
});

if (heldBackBlockers.length > 0) {
  console.log(
    `Reviewed publication exceptions accepted: ${heldBackBlockers.length}`,
  );
  for (const { blocker, exception } of heldBackBlockers) {
    console.log(`  - [${exception.id}] ${blocker}`);
  }
}

const packages = readFileSync(join(generated, "element-list"), "utf8")
  .split("\n")
  .map((value) => value.trim())
  .filter(Boolean);
const typeIndex = readFileSync(join(generated, "type-search-index.js"), "utf8");
const typeCount = (typeIndex.match(/\{"p":/g) ?? []).length;

console.log(`Generated SDK Javadoc: ${generated}`);
console.log(`Version: ${expectedVersion}`);
console.log(`Public packages: ${packages.length}`);
console.log(`Searchable public types: ${typeCount}`);
console.log(`Files containing Preview API language: ${previewFiles.size}`);

if (sync && !interactive && previewFiles.size > 0 && !approvedPreviewSurface) {
  throw new Error(
    "Generated SDK Javadoc contains Preview API language. Review it and pass --approved-preview-surface to sync.",
  );
}

if (!sync) {
  console.log(
    "Generation complete. Review the public type surface and version before syncing.",
  );
  process.exit(0);
}

if (interactive) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      "Interactive update requires a terminal. Use --sync --approved-public-surface in automation.",
    );
  }

  console.log("Review the generated Javadoc before approving synchronization.");
  const confirmation =
    previewFiles.size > 0
      ? `publish ${expectedVersion} including Preview APIs`
      : `publish ${expectedVersion}`;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question(`Type \"${confirmation}\" to continue: `);
  prompt.close();
  if (answer.trim() !== confirmation) {
    console.log("SDK Javadoc synchronization canceled.");
    process.exit(1);
  }
  approvedPublicSurface = true;
  approvedPreviewSurface = previewFiles.size > 0;
}

if (!approvedPublicSurface) {
  throw new Error("The generated public surface has not been approved.");
}
if (previewFiles.size > 0 && !approvedPreviewSurface) {
  throw new Error("The generated Preview API surface has not been approved.");
}

const output = join(docsRoot, "public", "api", "sdk");
rmSync(output, { recursive: true, force: true });
mkdirSync(dirname(output), { recursive: true });
cpSync(generated, output, { recursive: true });

const outputIndex = readFileSync(join(output, "index.html"), "utf8");
if (!outputIndex.includes(`sdk ${expectedVersion} API`)) {
  throw new Error("Synced SDK Javadoc failed its version check.");
}

console.log(`SDK Javadoc synced to ${output}`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  await runCli(process.argv.slice(2));
}
