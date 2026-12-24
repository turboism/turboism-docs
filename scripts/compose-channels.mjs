import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "..");
const STABLE_DIR = join("content", "docs", "stable");
const BETA_OVERLAY_DIR = join("content", "docs", "beta");
const COMPOSED_ROOT = join("content", "docs", ".channels");
const DELETIONS_FILE = join("content", "docs", "channel-deletions.json");
const CHANNEL_ID = "beta";
const BETA_DOCS_LINK_PREFIX = /\/docs\/beta(?=\/|\?|#|\)|"|'|\s|$)/g;

function walkFiles(rootDir) {
  if (!existsSync(rootDir)) return [];
  const results = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else results.push(fullPath);
    }
  };
  visit(rootDir);
  return results.sort();
}

const FENCE_OPEN_PATTERN = /^(\s*)(`{3,}|~{3,})/;
const TABLE_SEPARATOR_CELL = /^:?-{1,}:?$/;

function splitTableCells(trimmedLine) {
  const inner = trimmedLine.slice(1, -1);
  const cells = [];
  let current = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "\\" && i + 1 < inner.length && inner[i + 1] === "|") {
      current += "\\|";
      i++;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function normalizeTableLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|") || trimmed.length < 2) {
    return line;
  }
  const leadingIndent = line.slice(0, line.length - line.trimStart().length);
  const cells = splitTableCells(trimmed);
  const isSeparatorRow = cells.length > 0 && cells.every((cell) => TABLE_SEPARATOR_CELL.test(cell));
  const normalizedCells = isSeparatorRow
    ? cells.map((cell) => {
        const leadingColon = cell.startsWith(":") ? ":" : "";
        const trailingColon = cell.endsWith(":") ? ":" : "";
        return `${leadingColon}---${trailingColon}`;
      })
    : cells;
  return `${leadingIndent}| ${normalizedCells.join(" | ")} |`;
}

function normalizeMdxForOverlayComparison(content, { stripBetaPrefix = false } = {}) {
  const text = stripBetaPrefix ? content.replace(BETA_DOCS_LINK_PREFIX, "/docs") : content;
  const lines = text.split("\n");
  const normalized = [];
  let inFrontmatter = false;
  let fenceChar = null;
  let fenceLength = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const hasCR = rawLine.endsWith("\r");
    const line = hasCR ? rawLine.slice(0, -1) : rawLine;
    const eol = hasCR ? "\r" : "";

    if (i === 0 && line === "---") {
      inFrontmatter = true;
      normalized.push(rawLine);
      continue;
    }
    if (inFrontmatter) {
      if (line === "---") {
        inFrontmatter = false;
      }
      normalized.push(rawLine);
      continue;
    }

    if (fenceChar !== null) {
      const closeMatch = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      normalized.push(rawLine);
      continue;
    }

    const openMatch = line.match(FENCE_OPEN_PATTERN);
    if (openMatch) {
      fenceChar = openMatch[2][0];
      fenceLength = openMatch[2].length;
      normalized.push(rawLine);
      continue;
    }

    normalized.push(`${normalizeTableLine(line)}${eol}`);
  }

  return normalized.join("\n");
}

/**
 * Returns beta overlay files that duplicate the stable base either byte-for-byte
 * or after normalizing `/docs/beta` link prefixes to `/docs` and Markdown table padding.
 * Identical and link/table-padding-only duplicate pages belong in the base only, so a version bump
 * never has to patch two copies of the same sentence.
 */
export function findOverlayDuplicates(repoRoot = DEFAULT_REPO_ROOT) {
  const baseRoot = join(repoRoot, STABLE_DIR);
  const overlayRoot = join(repoRoot, BETA_OVERLAY_DIR);
  const duplicates = [];

  for (const overlayPath of walkFiles(overlayRoot)) {
    const relPath = relative(overlayRoot, overlayPath);
    const basePath = join(baseRoot, relPath);
    if (!existsSync(basePath) || !statSync(basePath).isFile()) continue;
    const baseBuf = readFileSync(basePath);
    const overlayBuf = readFileSync(overlayPath);
    if (baseBuf.equals(overlayBuf)) {
      duplicates.push(relPath.split("\\").join("/"));
      continue;
    }
    if (overlayPath.endsWith(".mdx")) {
      const normalizedOverlay = normalizeMdxForOverlayComparison(overlayBuf.toString("utf8"), {
        stripBetaPrefix: true,
      });
      const normalizedBase = normalizeMdxForOverlayComparison(baseBuf.toString("utf8"));
      if (normalizedOverlay === normalizedBase) {
        duplicates.push(relPath.split("\\").join("/"));
      }
    }
  }

  return duplicates;
}

/** Reads the paths a channel removes from the stable base. */
export function readChannelDeletions(repoRoot = DEFAULT_REPO_ROOT, channelId = CHANNEL_ID) {
  const deletionsPath = join(repoRoot, DELETIONS_FILE);
  if (!existsSync(deletionsPath)) return [];
  const manifest = JSON.parse(readFileSync(deletionsPath, "utf8"));
  const entries = manifest?.channels?.[channelId] ?? [];
  return entries.map((entry) => String(entry).split("\\").join("/")).sort();
}

/** Verifies every deletion points at a real base page that the overlay does not redefine. */
export function checkChannelDeletions(repoRoot = DEFAULT_REPO_ROOT, channelId = CHANNEL_ID) {
  const baseRoot = join(repoRoot, STABLE_DIR);
  const overlayRoot = join(repoRoot, BETA_OVERLAY_DIR);
  const errors = [];

  for (const relPath of readChannelDeletions(repoRoot, channelId)) {
    if (!existsSync(join(baseRoot, relPath))) {
      errors.push(`Deletion target is missing from ${STABLE_DIR}: ${relPath}`);
    }
    if (existsSync(join(overlayRoot, relPath))) {
      errors.push(`Deletion target is also present in ${BETA_OVERLAY_DIR}: ${relPath}`);
    }
  }

  return errors;
}

/** Materializes the beta channel as the stable base plus the tracked beta overlay. */
export function composeChannelContent(repoRoot = DEFAULT_REPO_ROOT) {
  const baseRoot = join(repoRoot, STABLE_DIR);
  const overlayRoot = join(repoRoot, BETA_OVERLAY_DIR);
  const outputRoot = join(repoRoot, COMPOSED_ROOT, "beta");

  if (!existsSync(baseRoot)) {
    throw new Error(`Missing stable base content: ${STABLE_DIR}`);
  }
  if (!existsSync(overlayRoot)) {
    throw new Error(`Missing beta overlay content: ${BETA_OVERLAY_DIR}`);
  }

  rmSync(outputRoot, { recursive: true, force: true });
  cpSync(baseRoot, outputRoot, { recursive: true });

  const deletions = readChannelDeletions(repoRoot);
  for (const relPath of deletions) {
    rmSync(join(outputRoot, relPath), { force: true });
  }

  const overlayFiles = walkFiles(overlayRoot);
  for (const overlayPath of overlayFiles) {
    cpSync(overlayPath, join(outputRoot, relative(overlayRoot, overlayPath)));
  }

  const composedFiles = walkFiles(outputRoot);
  return {
    baseDir: STABLE_DIR,
    overlayDir: BETA_OVERLAY_DIR,
    outputDir: relative(repoRoot, outputRoot).split("\\").join("/"),
    baseFileCount: walkFiles(baseRoot).length,
    deletedFileCount: deletions.length,
    overlayFileCount: overlayFiles.length,
    composedFileCount: composedFiles.length,
  };
}

export function main(argv = process.argv.slice(2)) {
  const repoRoot = DEFAULT_REPO_ROOT;
  const duplicates = findOverlayDuplicates(repoRoot);
  const deletionErrors = checkChannelDeletions(repoRoot);

  if (deletionErrors.length > 0) {
    const message = ["Invalid channel deletions:", ...deletionErrors.map((e) => `  ${e}`)].join(
      "\n",
    );
    if (argv.includes("--check")) {
      console.error(message);
      return 1;
    }
    throw new Error(message);
  }

  if (duplicates.length > 0) {
    const message = [
      `${duplicates.length} beta overlay file(s) duplicate the stable base (byte-for-byte or differing only by /docs/beta link prefixes and Markdown table padding):`,
      ...duplicates.map((file) => `  content/docs/beta/${file}`),
      "Delete them from content/docs/beta; identical pages belong in content/docs/stable.",
    ].join("\n");
    if (argv.includes("--check")) {
      console.error(message);
      return 1;
    }
    throw new Error(message);
  }

  const result = composeChannelContent(repoRoot);
  console.log(
    `Composed ${result.outputDir}: ${result.baseFileCount} stable - ${result.deletedFileCount} deleted + ${result.overlayFileCount} beta overlay -> ${result.composedFileCount} files.`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
