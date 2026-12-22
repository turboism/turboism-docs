import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BLOCKED_CONTENT_RULES } from "./sync-sdk-api.mjs";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PYTHON_SYNC_USAGE = [
  "Usage: node scripts/sync-python-sdk-api.mjs [source-dir] [options]",
  "",
  "Options:",
  "  --sync                       Sync validated Python SDK HTML docs into public/api/python-sdk/.",
  "  --expected-version=<semver>  Require matching Turboism SDK version (base or prerelease).",
  "  --approved-public-surface    Approve publishing the reviewed Python public API.",
  "  -h, --help                   Show this usage summary.",
].join("\n");

/** Parses CLI flags for Python SDK HTML doc generation and synchronization. */
export function parsePythonSyncArgs(argv) {
  const options = {
    sourceArgument: undefined,
    sync: false,
    approvedPublicSurface: false,
    expectedVersion: undefined,
    help: false,
  };

  for (const argument of argv) {
    if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument === "--sync") {
      options.sync = true;
    } else if (argument === "--approved-public-surface") {
      options.approvedPublicSurface = true;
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

const TEXT_EXTENSIONS = new Set([".css", ".html", ".js", ".json", ".txt"]);

/** Scans generated Python HTML docs against BLOCKED_CONTENT_RULES. */
export function scanPythonDocsForBlockedContent(
  directory,
  rules = BLOCKED_CONTENT_RULES,
) {
  const blockedMatches = [];
  let htmlFileCount = 0;

  const visit = (current) => {
    for (const name of readdirSync(current)) {
      const fullPath = join(current, name);
      if (statSync(fullPath).isDirectory()) {
        visit(fullPath);
        continue;
      }
      const ext = extname(name);
      if (!TEXT_EXTENSIONS.has(ext)) continue;
      if (ext === ".html") htmlFileCount += 1;
      const relativePath = fullPath.slice(directory.length + 1);
      const content = readFileSync(fullPath, "utf8");
      for (const [label, pattern] of rules) {
        if (pattern.test(content)) {
          blockedMatches.push(`${label}: ${relativePath}`);
        }
      }
    }
  };

  visit(directory);
  return { blockedMatches, htmlFileCount };
}

function findPdocCommand() {
  for (const candidate of [process.env.PDOC_BIN, "pdoc"].filter(Boolean)) {
    try {
      execFileSync(candidate, ["--version"], { stdio: "ignore" });
      return { command: candidate, prefixArgs: [] };
    } catch {
      // try next candidate
    }
  }
  for (const pythonBin of [process.env.PYTHON_BIN, "python3", "python"].filter(Boolean)) {
    try {
      execFileSync(pythonBin, ["-m", "pdoc", "--version"], { stdio: "ignore" });
      return { command: pythonBin, prefixArgs: ["-m", "pdoc"] };
    } catch {
      // try next candidate
    }
  }
  throw new Error("pdoc is required to generate Python SDK HTML documentation (install with `pip install pdoc`).");
}

function resolvePythonSdkPackageRoot(sourceRoot, worktreeId) {
  const candidates = [
    join(sourceRoot, "build", "worktree", worktreeId, "python-sdk-dist", "src"),
    join(sourceRoot, "build", "python-sdk-dist", "src"),
  ];
  for (const srcDir of candidates) {
    if (existsSync(join(srcDir, "turboism", "__init__.py"))) {
      return srcDir;
    }
  }
  throw new Error(
    `Generated Python SDK package not found under ${candidates.join(" or ")}.`,
  );
}

async function runCli(argv) {
  const parsed = parsePythonSyncArgs(argv);
  if (parsed.help) {
    console.log(PYTHON_SYNC_USAGE);
    return;
  }

  const { sourceArgument, sync, approvedPublicSurface, expectedVersion } = parsed;

  const conventionalSourceCandidates = [];
  let currentDirectory = docsRoot;
  while (true) {
    conventionalSourceCandidates.push(
      join(currentDirectory, "turboism"),
      resolve(currentDirectory, "..", "turboism"),
      resolve(currentDirectory, "..", "Turboism"),
    );
    const parent = dirname(currentDirectory);
    if (parent === currentDirectory) break;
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
  if (expectedVersion) {
    const expectedBase = expectedVersion.split("-", 1)[0];
    if (expectedVersion !== sourceVersion && expectedBase !== sourceVersion) {
      throw new Error(
        `Expected version ${expectedVersion} does not match source base version ${sourceVersion}.`,
      );
    }
  }
  const displayVersion = expectedVersion ?? sourceVersion;

  if (sync && !approvedPublicSurface) {
    throw new Error(
      "--sync requires --approved-public-surface after reviewing the generated Python public API.",
    );
  }

  const worktreeId = process.env.TURBOISM_WORKTREE_ID ?? "docs-python-sdk-api";
  const environment = {
    ...process.env,
    TURBOISM_WORKTREE_ID: worktreeId,
  };

  execFileSync(
    join(sourceRoot, "gradlew"),
    [":runtime:generatePythonSdkBindings", "--no-daemon", "--console=plain"],
    {
      cwd: sourceRoot,
      env: environment,
      stdio: "inherit",
    },
  );

  const pythonSrcDir = resolvePythonSdkPackageRoot(sourceRoot, worktreeId);
  const pdoc = findPdocCommand();
  const stagingDir = mkdtempSync(join(tmpdir(), "turboism-python-sdk-docs-"));

  try {
    const existingPythonPath = process.env.PYTHONPATH
      ? `${pythonSrcDir}:${process.env.PYTHONPATH}`
      : pythonSrcDir;
    execFileSync(
      pdoc.command,
      [
        ...pdoc.prefixArgs,
        "turboism",
        "-o",
        stagingDir,
        "--no-show-source",
        "--footer-text",
        `Turboism Python SDK ${displayVersion}`,
      ],
      {
        cwd: docsRoot,
        env: {
          ...process.env,
          PYTHONPATH: existingPythonPath,
        },
        stdio: "inherit",
      },
    );

    const generatedIndex = join(stagingDir, "index.html");
    if (!existsSync(generatedIndex)) {
      throw new Error(`Generated Python SDK HTML index is missing: ${generatedIndex}`);
    }

    const { blockedMatches, htmlFileCount } = scanPythonDocsForBlockedContent(stagingDir);
    if (blockedMatches.length > 0) {
      throw new Error(
        `Generated Python SDK docs failed blocked-content checks:\n${blockedMatches
          .map((match) => `- ${match}`)
          .join("\n")}`,
      );
    }

    console.log(`Generated Python SDK HTML docs for ${displayVersion}`);
    console.log(`HTML pages: ${htmlFileCount}`);

    if (!sync) {
      console.log("Generation complete. Pass --sync --approved-public-surface to publish.");
      return;
    }

    const output = join(docsRoot, "public", "api", "python-sdk");
    rmSync(output, { recursive: true, force: true });
    mkdirSync(dirname(output), { recursive: true });
    cpSync(stagingDir, output, { recursive: true });
    console.log(`Python SDK HTML docs synced to ${output}`);
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  await runCli(process.argv.slice(2));
}
