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
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compareReleaseVersions } from "./publish-sdk-api.mjs";
import { BLOCKED_CONTENT_RULES } from "./sync-sdk-api.mjs";
import {
  assertExpectedFrameworkVersion,
  parseRequiredOptionValue,
  readTurboismFrameworkVersion,
  resolveTurboismSourceRoot,
} from "./sync-source-helpers.mjs";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const DEFAULT_MAX_SEARCH_JS_BYTES = Math.floor(1.5 * 1024 * 1024);
export const BASELINE_PRIVATE_PYTHON_MODULES = Object.freeze([
  "turboism._dispatch_table",
  "turboism._runtime",
  "turboism.plugin_cli",
]);
export const MIN_STRICT_PYTHON_ROOT_EXPORTS_VERSION = "0.70.19-beta.2";
export const REQUIRED_ROOT_PYTHON_EXPORTS = Object.freeze([
  "ClosableSdkObject",
  "DeferredAuthoringTransaction",
  "ScriptCancelledError",
  "SdkEnum",
  "SdkEnumValue",
  "SdkException",
  "SdkFuture",
  "SdkInputStream",
  "SdkObject",
  "SdkRecord",
  "SdkWritableStream",
  "SharedArrayView",
  "active_context",
  "authoring_transaction",
  "register_event_subscribers",
  "script_args",
  "subscribe_event",
]);

export const PYTHON_SYNC_USAGE = [
  "Usage: node scripts/sync-python-sdk-api.mjs [source-dir] [options]",
  "",
  "Options:",
  "  --sync                       Sync validated Python SDK HTML docs into public/api/python-sdk/ (or --output).",
  "  --expected-version=<semver>  Require matching Turboism SDK version (base or prerelease).",
  "  --output=<dir>               Override destination directory (default: public/api/python-sdk).",
  "  --metadata-output=<file>     Override metadata output path (default: python-sdk-metadata.json).",
  "  --python-src-dir=<dir>       Use an existing generated Python SDK src directory instead of running Gradle.",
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
    outputDir: undefined,
    metadataOutput: undefined,
    pythonSrcDir: undefined,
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
      options.expectedVersion = parseRequiredOptionValue(argument, "--expected-version");
    } else if (argument.startsWith("--output=")) {
      options.outputDir = parseRequiredOptionValue(argument, "--output");
    } else if (argument.startsWith("--metadata-output=")) {
      options.metadataOutput = parseRequiredOptionValue(argument, "--metadata-output");
    } else if (argument.startsWith("--python-src-dir=")) {
      options.pythonSrcDir = parseRequiredOptionValue(argument, "--python-src-dir");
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

/** Discovers underscore-prefixed private Python submodules to exclude from pdoc output. */
export function discoverPrivatePythonSubmodules(pythonSrcDir, packageName = "turboism") {
  const excluded = new Set(packageName === "turboism" ? BASELINE_PRIVATE_PYTHON_MODULES : []);
  const packageRoot = join(pythonSrcDir, packageName);
  if (!existsSync(packageRoot)) {
    return [...excluded].sort();
  }

  const visit = (currentDir, modulePrefix) => {
    for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
      const name = entry.name;
      if (name === "__pycache__") continue;
      const fullPath = join(currentDir, name);

      if (entry.isDirectory()) {
        const subModule = `${modulePrefix}.${name}`;
        if (name.startsWith("_")) {
          excluded.add(subModule);
          continue;
        }
        visit(fullPath, subModule);
        continue;
      }

      if (!entry.isFile() || !name.endsWith(".py")) continue;
      if (name === "__init__.py" || name === "__main__.py") continue;
      const stem = name.slice(0, -".py".length);
      if (stem.startsWith("_")) {
        excluded.add(`${modulePrefix}.${stem}`);
      }
    }
  };

  visit(packageRoot, packageName);
  return [...excluded].sort();
}

/** Builds pdoc CLI arguments with explicit private-submodule exclusions. */
export function buildPdocArgs({
  prefixArgs = [],
  packageName = "turboism",
  privateModules = BASELINE_PRIVATE_PYTHON_MODULES,
  stagingDir,
  displayVersion,
}) {
  const exclusions = [...new Set(privateModules)].sort().map((mod) => `!${mod}`);
  return [
    ...prefixArgs,
    packageName,
    ...exclusions,
    "-o",
    stagingDir,
    "--no-show-source",
    "--footer-text",
    `Turboism Python SDK ${displayVersion}`,
  ];
}

function isPrivateDottedName(dottedName) {
  if (typeof dottedName !== "string" || dottedName.length === 0) return false;
  if (
    BASELINE_PRIVATE_PYTHON_MODULES.some(
      (mod) => dottedName === mod || dottedName.startsWith(`${mod}.`),
    )
  ) {
    return true;
  }
  return dottedName.split(".").some((segment) => segment.startsWith("_"));
}

function escapeHtmlText(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function decodeHtmlEntities(text) {
  return String(text)
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&");
}

/** Extracts a concise, plain-text first-line summary from a pdoc HTML docstring. */
export function summarizePdocHtmlDoc(html, maxLength = 160) {
  if (typeof html !== "string" || html.trim().length === 0) return "";
  const firstParagraphMatch = html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
  const rawSegment = firstParagraphMatch ? firstParagraphMatch[1] : html;
  const plain = decodeHtmlEntities(rawSegment.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  const firstSentence = plain.split(/(?<=[.!?])\s+/)[0] || plain;
  const trimmed =
    firstSentence.length > maxLength
      ? `${firstSentence.slice(0, maxLength - 3).trimEnd()}...`
      : firstSentence;
  return escapeHtmlText(trimmed);
}

/** Parses raw search documents emitted by pdoc's search.js (prebuilt elasticlunr or raw array). */
export function extractPdocSearchDocuments(searchJsSource) {
  const marker = "const docs = ";
  const startIdx = searchJsSource.indexOf(marker);
  if (startIdx === -1) {
    throw new Error("Unable to locate `const docs = ` payload in pdoc search.js.");
  }
  const valueStart = startIdx + marker.length;
  const endMarker = searchJsSource.indexOf(";\n", valueStart);
  if (endMarker === -1) {
    throw new Error("Unable to locate end of `const docs = ` payload in pdoc search.js.");
  }
  const parsed = JSON.parse(searchJsSource.slice(valueStart, endMarker));
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed === "object" && parsed.documentStore?.docs) {
    return Object.values(parsed.documentStore.docs);
  }
  throw new Error("Unsupported pdoc search.js payload structure.");
}

const KIND_TO_CODE = {
  module: 0,
  class: 1,
  function: 2,
  variable: 3,
};

export const DEFAULT_SEARCH_RESULT_LIMIT = 10;
export const DEFAULT_SEARCH_DEBOUNCE_MS = 80;

/**
 * Renders the lightweight window.pdocSearch runtime around an already pre-sorted JSON payload
 * (`{ m: modules, e: entries }`, where `e` is ordered by `fullname.localeCompare`).
 */
export function renderLightweightPythonSearchScript(payloadJson) {
  return [
    "window.pdocSearch = (function () {",
    `  const data = ${payloadJson};`,
    '  const kinds = ["module", "class", "function", "variable"];',
    "  const kindBonus = [20, 15, 10, 5];",
    `  const defaultLimit = ${DEFAULT_SEARCH_RESULT_LIMIT};`,
    "  let prepared = null;",
    "  function ensurePrepared() {",
    "    if (prepared) return prepared;",
    "    const modules = data.m;",
    "    const entries = data.e;",
    "    prepared = new Array(entries.length);",
    "    for (let i = 0; i < entries.length; i += 1) {",
    "      const entry = entries[i];",
    "      const modulename = modules[entry[0]];",
    "      const qualname = entry[1];",
    '      const fullname = qualname ? modulename + "." + qualname : modulename;',
    "      const kindCode = entry[2];",
    "      const summary = entry[3];",
    "      const dotSource = qualname || modulename;",
    '      const lastDot = dotSource.lastIndexOf(".");',
    "      const leaf = (lastDot === -1 ? dotSource : dotSource.slice(lastDot + 1)) || fullname;",
    "      prepared[i] = {",
    "        modulename,",
    "        qualname,",
    "        fullname,",
    "        fullLen: fullname.length,",
    "        kindCode,",
    '        kind: kinds[kindCode] || "variable",',
    "        summary,",
    "        leafLow: leaf.toLowerCase(),",
    "        qualLow: qualname.toLowerCase(),",
    "        fullLow: fullname.toLowerCase(),",
    "        sumLow: summary.toLowerCase(),",
    "      };",
    "    }",
    "    return prepared;",
    "  }",
    "  function materialize(item, score) {",
    "    return {",
    "      ref: item.fullname,",
    "      score,",
    "      doc: {",
    "        fullname: item.fullname,",
    "        qualname: item.qualname,",
    "        modulename: item.modulename,",
    "        kind: item.kind,",
    '        doc: item.summary ? "<p>" + item.summary + "</p>" : "",',
    '        funcdef: item.kind === "function" ? "def" : "",',
    '        signature: item.kind === "function" ? "()" : "",',
    "      },",
    "    };",
    "  }",
    "  function attachTotalMatches(results, totalMatches) {",
    '    Object.defineProperty(results, "totalMatches", {',
    "      value: totalMatches,",
    "      enumerable: false,",
    "      configurable: true,",
    "    });",
    "    return results;",
    "  }",
    "  return function pdocSearch(term, limitOrOptions) {",
    '    const raw = typeof term === "string" ? term.trim().toLowerCase() : "";',
    "    if (!raw) return attachTotalMatches([], 0);",
    "    const tokens = raw.split(/[\\s.,:/()]+/).filter(Boolean);",
    "    if (tokens.length === 0) return attachTotalMatches([], 0);",
    "    const items = ensurePrepared();",
    '    const rawLimit = typeof limitOrOptions === "object" && limitOrOptions !== null ? limitOrOptions.limit : limitOrOptions;',
    "    const maxResults =",
    "      rawLimit === Infinity",
    "        ? items.length",
    '        : typeof rawLimit === "number" && Number.isFinite(rawLimit)',
    "          ? Math.max(0, Math.floor(rawLimit))",
    "          : defaultLimit;",
    "    const useBoundedBuffer = maxResults <= 64;",
    "    const topItems = useBoundedBuffer ? new Array(maxResults) : null;",
    "    const topScores = useBoundedBuffer ? new Array(maxResults) : null;",
    "    const topLens = useBoundedBuffer ? new Array(maxResults) : null;",
    "    const overflowMatches = useBoundedBuffer ? null : [];",
    "    let topCount = 0;",
    "    let totalMatches = 0;",
    "    const tokenCount = tokens.length;",
    "    for (let i = 0; i < items.length; i += 1) {",
    "      const item = items[i];",
    "      let score = 0;",
    "      let matchedAll = true;",
    "      for (let t = 0; t < tokenCount; t += 1) {",
    "        const token = tokens[t];",
    "        if (item.leafLow === token || item.qualLow === token || item.fullLow === token) {",
    "          score += 1000;",
    "        } else if (item.leafLow.startsWith(token) || item.qualLow.startsWith(token)) {",
    "          score += 400;",
    "        } else if (item.qualLow.includes(token)) {",
    "          score += 200;",
    "        } else if (item.fullLow.includes(token)) {",
    "          score += 100;",
    "        } else if (item.sumLow.includes(token)) {",
    "          score += 25;",
    "        } else {",
    "          matchedAll = false;",
    "          break;",
    "        }",
    "      }",
    "      if (!matchedAll) continue;",
    "      if (item.fullLow === raw || item.qualLow === raw || item.leafLow === raw) score += 500;",
    "      score += kindBonus[item.kindCode] || 0;",
    "      totalMatches += 1;",
    "      if (maxResults === 0) continue;",
    "      const fullLen = item.fullLen;",
    "      if (useBoundedBuffer) {",
    "        if (topCount === maxResults) {",
    "          const worstScore = topScores[maxResults - 1];",
    "          if (score < worstScore || (score === worstScore && fullLen >= topLens[maxResults - 1])) {",
    "            continue;",
    "          }",
    "        }",
    "        let pos = topCount < maxResults ? topCount : maxResults - 1;",
    "        if (topCount < maxResults) topCount += 1;",
    "        while (pos > 0) {",
    "          const prevScore = topScores[pos - 1];",
    "          if (score > prevScore || (score === prevScore && fullLen < topLens[pos - 1])) {",
    "            topItems[pos] = topItems[pos - 1];",
    "            topScores[pos] = prevScore;",
    "            topLens[pos] = topLens[pos - 1];",
    "            pos -= 1;",
    "          } else {",
    "            break;",
    "          }",
    "        }",
    "        topItems[pos] = item;",
    "        topScores[pos] = score;",
    "        topLens[pos] = fullLen;",
    "      } else {",
    "        overflowMatches.push({ item, score, fullLen, index: i });",
    "      }",
    "    }",
    "    if (useBoundedBuffer) {",
    "      const results = new Array(topCount);",
    "      for (let i = 0; i < topCount; i += 1) {",
    "        results[i] = materialize(topItems[i], topScores[i]);",
    "      }",
    "      return attachTotalMatches(results, totalMatches);",
    "    }",
    "    overflowMatches.sort((a, b) => {",
    "      if (b.score !== a.score) return b.score - a.score;",
    "      if (a.fullLen !== b.fullLen) return a.fullLen - b.fullLen;",
    "      return a.index - b.index;",
    "    });",
    "    const count = Math.min(maxResults, overflowMatches.length);",
    "    const results = new Array(count);",
    "    for (let i = 0; i < count; i += 1) {",
    "      results[i] = materialize(overflowMatches[i].item, overflowMatches[i].score);",
    "    }",
    "    return attachTotalMatches(results, totalMatches);",
    "  };",
    "})();",
    "",
  ].join("\n");
}

/**
 * Builds a lightweight client-side window.pdocSearch script replacing pdoc's prebuilt elasticlunr bundle.
 * Drops private modules/symbols, full HTML doc bodies, default_value, and prebuilt inverted trees while
 * keeping full compatibility with pdoc's search UI, keyboard navigation, and ?search= query handling.
 */
export function buildLightweightPythonSearchScript(rawDocs) {
  const publicDocs = [];
  const seenFullnames = new Set();

  for (const doc of rawDocs) {
    if (!doc || typeof doc !== "object") continue;
    const modulename = typeof doc.modulename === "string" ? doc.modulename.trim() : "";
    const qualname = typeof doc.qualname === "string" ? doc.qualname.trim() : "";
    const fullname =
      typeof doc.fullname === "string" && doc.fullname.trim().length > 0
        ? doc.fullname.trim()
        : qualname
          ? `${modulename}.${qualname}`
          : modulename;

    if (!modulename || !fullname) continue;
    if (isPrivateDottedName(modulename) || isPrivateDottedName(fullname)) continue;
    if (qualname && isPrivateDottedName(qualname)) continue;
    if (seenFullnames.has(fullname)) continue;
    seenFullnames.add(fullname);

    const kind = Object.hasOwn(KIND_TO_CODE, doc.kind) ? doc.kind : "variable";
    publicDocs.push({
      modulename,
      qualname,
      fullname,
      kind,
      summary: summarizePdocHtmlDoc(doc.doc),
    });
  }

  publicDocs.sort((a, b) => a.fullname.localeCompare(b.fullname));

  const modules = [...new Set(publicDocs.map((doc) => doc.modulename))].sort();
  const moduleToIndex = new Map(modules.map((mod, index) => [mod, index]));
  const entries = publicDocs.map((doc) => [
    moduleToIndex.get(doc.modulename),
    doc.qualname,
    KIND_TO_CODE[doc.kind],
    doc.summary,
  ]);

  const payload = JSON.stringify({ m: modules, e: entries });
  const script = renderLightweightPythonSearchScript(payload);

  return {
    script,
    modules,
    symbolCount: publicDocs.length,
  };
}

const PDOC_SEARCH_PATCH_MARKER = "const SEARCH_DEBOUNCE_MS =";

const PDOC_INPUT_LISTENER_PATTERN =
  /([ \t]*)const searchBox = document\.querySelector\("\.pdoc input\[type=search\]"\);\r?\n\1searchBox\.addEventListener\("input", function \(\) \{\r?\n\1    let url = new URL\(window\.location\);\r?\n\1    if \(searchBox\.value\.trim\(\)\) \{\r?\n\1        url\.hash = "";\r?\n\1        url\.searchParams\.set\("search", searchBox\.value\);\r?\n\1    \} else \{\r?\n\1        url\.searchParams\.delete\("search"\);\r?\n\1    \}\r?\n\1    history\.replaceState\("", "", url\.toString\(\)\);\r?\n\1    onInput\(\);\r?\n\1\}\);\r?\n\1window\.addEventListener\("popstate", onInput\);/;

const PDOC_ON_INPUT_START_PATTERN =
  /([ \t]*)function onInput\(\) \{\r?\n\1    setContent\(\(\(\) => \{/;

const PDOC_RESULTS_RENDER_PATTERN =
  /([ \t]*)const results = search\(term\);\r?\n\r?\n\1let html;\r?\n\1if \(results\.length === 0\) \{\r?\n\1    html = `No search results for '\$\{escapeHTML\(term\)\}'\.`\r?\n\1\} else \{\r?\n\1    html = `<h4>\$\{results\.length\} search result\$\{results\.length > 1 \? "s" : ""\} for '\$\{escapeHTML\(term\)\}'\.<\/h4>`;\r?\n\1\}/;

const PDOC_KEYDOWN_PATTERN =
  /([ \t]*)searchBox\.addEventListener\("keydown", e => \{\r?\n\1    if \(\["ArrowDown", "ArrowUp", "Enter"\]\.includes\(e\.key\)\) \{\r?\n\1        let focused = currentContent\.querySelector\("\.search-result\.focused"\);\r?\n\1        if \(!focused\) \{\r?\n\1            currentContent\.querySelector\("\.search-result"\)\.classList\.add\("focused"\);\r?\n\1        \} else if \(/;

/**
 * Patches a pdoc-generated HTML page's inline search script to use bounded Top-K results
 * (`results.totalMatches`) and debounced input scheduling with immediate execution on clear,
 * initial `?search=` load, `popstate`, and keyboard navigation flush.
 */
export function patchPythonSdkSearchHtml(html) {
  if (
    typeof html !== "string" ||
    html.includes(PDOC_SEARCH_PATCH_MARKER) ||
    !html.includes('const searchBox = document.querySelector(".pdoc input[type=search]");')
  ) {
    return html;
  }

  let updated = html;
  let matchedAll = true;

  if (PDOC_INPUT_LISTENER_PATTERN.test(updated)) {
    updated = updated.replace(PDOC_INPUT_LISTENER_PATTERN, (_, indent) =>
      [
        `${indent}const searchBox = document.querySelector(".pdoc input[type=search]");`,
        `${indent}const SEARCH_DEBOUNCE_MS = ${DEFAULT_SEARCH_DEBOUNCE_MS};`,
        `${indent}let pendingInputTimer = null;`,
        `${indent}function cancelScheduledInput() {`,
        `${indent}    if (pendingInputTimer !== null) {`,
        `${indent}        clearTimeout(pendingInputTimer);`,
        `${indent}        pendingInputTimer = null;`,
        `${indent}    }`,
        `${indent}}`,
        `${indent}function scheduleInput() {`,
        `${indent}    cancelScheduledInput();`,
        `${indent}    pendingInputTimer = setTimeout(() => {`,
        `${indent}        pendingInputTimer = null;`,
        `${indent}        onInput();`,
        `${indent}    }, SEARCH_DEBOUNCE_MS);`,
        `${indent}}`,
        `${indent}searchBox.addEventListener("input", function () {`,
        `${indent}    let url = new URL(window.location);`,
        `${indent}    const hasTerm = Boolean(searchBox.value.trim());`,
        `${indent}    if (hasTerm) {`,
        `${indent}        url.hash = "";`,
        `${indent}        url.searchParams.set("search", searchBox.value);`,
        `${indent}    } else {`,
        `${indent}        url.searchParams.delete("search");`,
        `${indent}    }`,
        `${indent}    history.replaceState("", "", url.toString());`,
        `${indent}    if (hasTerm) {`,
        `${indent}        scheduleInput();`,
        `${indent}    } else {`,
        `${indent}        cancelScheduledInput();`,
        `${indent}        onInput();`,
        `${indent}    }`,
        `${indent}});`,
        `${indent}window.addEventListener("popstate", function () {`,
        `${indent}    cancelScheduledInput();`,
        `${indent}    onInput();`,
        `${indent}});`,
      ].join("\n"),
    );
  } else {
    matchedAll = false;
  }

  if (PDOC_ON_INPUT_START_PATTERN.test(updated)) {
    updated = updated.replace(PDOC_ON_INPUT_START_PATTERN, (_, indent) =>
      [
        `${indent}function onInput() {`,
        `${indent}    cancelScheduledInput();`,
        `${indent}    setContent((() => {`,
      ].join("\n"),
    );
  } else {
    matchedAll = false;
  }

  if (PDOC_RESULTS_RENDER_PATTERN.test(updated)) {
    updated = updated.replace(PDOC_RESULTS_RENDER_PATTERN, (_, indent) =>
      [
        `${indent}const results = search(term, ${DEFAULT_SEARCH_RESULT_LIMIT});`,
        `${indent}const totalMatches = typeof results.totalMatches === "number" ? results.totalMatches : results.length;`,
        "",
        `${indent}let html;`,
        `${indent}if (totalMatches === 0) {`,
        `${indent}    html = \`No search results for '\${escapeHTML(term)}'.\``,
        `${indent}} else {`,
        `${indent}    html = \`<h4>\${totalMatches} search result\${totalMatches > 1 ? "s" : ""} for '\${escapeHTML(term)}'.</h4>\`;`,
        `${indent}}`,
      ].join("\n"),
    );
  } else {
    matchedAll = false;
  }

  if (PDOC_KEYDOWN_PATTERN.test(updated)) {
    updated = updated.replace(PDOC_KEYDOWN_PATTERN, (_, indent) =>
      [
        `${indent}searchBox.addEventListener("keydown", e => {`,
        `${indent}    if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {`,
        `${indent}        if (pendingInputTimer !== null) {`,
        `${indent}            cancelScheduledInput();`,
        `${indent}            onInput();`,
        `${indent}        }`,
        `${indent}        let focused = currentContent.querySelector(".search-result.focused");`,
        `${indent}        if (!focused) {`,
        `${indent}            const firstResult = currentContent.querySelector(".search-result");`,
        `${indent}            if (firstResult) {`,
        `${indent}                firstResult.classList.add("focused");`,
        `${indent}            }`,
        `${indent}        } else if (`,
      ].join("\n"),
    );
  } else {
    matchedAll = false;
  }

  if (!matchedAll) {
    throw new Error("Unable to patch pdoc inline search script; template structure changed.");
  }

  return updated;
}

/** Recursively patches all pdoc module HTML pages in a directory to use debounced Top-K search. */
export function patchPythonSdkSearchPages(directory) {
  let patchedCount = 0;

  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
      const original = readFileSync(fullPath, "utf8");
      const patched = patchPythonSdkSearchHtml(original);
      if (patched !== original) {
        writeFileSync(fullPath, patched, "utf8");
        patchedCount += 1;
      }
    }
  };

  visit(directory);
  return patchedCount;
}

const PDOC_INLINE_SEARCH_SCRIPT_PATTERN = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const PDOC_SEARCH_SRC_PATTERN = /script\.src\s*=\s*["']((?:\.\.\/)*)search\.js["'];/;
const PDOC_SEARCH_URL_PATTERN =
  /let url = `((?:\.\.\/)*)\$\{doc\.modulename\.replaceAll\("\.", "\/"\)\}\.html`;/;

function isInlinePdocSearchScript(scriptBody) {
  return (
    scriptBody.includes("window.pdocSearch") ||
    scriptBody.includes('document.querySelector(".pdoc input[type=search]")')
  );
}

/**
 * Extracts and parameterizes a pdoc inline search UI `<script>` block into a single shared
 * `pdoc-search-ui.js` asset that resolves `search.js` and result URLs from `data-pdoc-root`.
 * Applies `patchPythonSdkSearchHtml` first when needed and throws on unrecognized templates.
 */
export function externalizePdocSearchScript(html, pdocRootPrefix = "") {
  if (typeof html !== "string") {
    return { html, searchUiScript: null, externalized: false };
  }

  const normalizedPrefix = typeof pdocRootPrefix === "string" ? pdocRootPrefix : "";
  const preparedHtml = patchPythonSdkSearchHtml(html);

  let extractedScript = null;
  let externalized = false;

  const updatedHtml = preparedHtml.replace(PDOC_INLINE_SEARCH_SCRIPT_PATTERN, (fullMatch, body) => {
    if (!isInlinePdocSearchScript(body)) {
      return fullMatch;
    }

    if (!PDOC_SEARCH_SRC_PATTERN.test(body) || !PDOC_SEARCH_URL_PATTERN.test(body)) {
      throw new Error(
        "Unable to externalize pdoc inline search script; expected script.src or result url template changed.",
      );
    }

    const parameterizedBody = body
      .replace(PDOC_SEARCH_SRC_PATTERN, "script.src = `${pdocRoot}search.js`;")
      .replace(
        PDOC_SEARCH_URL_PATTERN,
        'let url = `${pdocRoot}${doc.modulename.replaceAll(".", "/")}.html`;',
      )
      .trim();

    extractedScript = [
      "(function () {",
      '    const pdocSearchScript = document.currentScript || document.querySelector("script[data-turboism-pdoc-search]");',
      '    const pdocRoot = pdocSearchScript?.getAttribute("data-pdoc-root") ?? "";',
      '    if (!document.querySelector("main.pdoc") || !document.querySelector(".pdoc input[type=search]")) {',
      "        return;",
      "    }",
      "",
      parameterizedBody,
      "})();",
      "",
    ].join("\n");

    externalized = true;
    const scriptHref = `${normalizedPrefix}pdoc-search-ui.js`;
    return `<script data-turboism-pdoc-search src="${scriptHref}" data-pdoc-root="${normalizedPrefix}" defer></script>`;
  });

  return {
    html: updatedHtml,
    searchUiScript: extractedScript,
    externalized,
  };
}

/**
 * Recursively externalizes inline pdoc search `<script>` blocks across all module HTML pages
 * in `directory` into a single shared `pdoc-search-ui.js` file at the root of `directory`.
 */
export function externalizePythonSdkSearchPages(directory) {
  let externalizedCount = 0;
  let sharedScript = null;

  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
      const original = readFileSync(fullPath, "utf8");
      if (!/<body\b/i.test(original)) continue;
      const relDir = relative(dirname(fullPath), directory).replaceAll("\\", "/");
      const pdocRootPrefix = relDir ? `${relDir}/` : "";
      const { html, searchUiScript, externalized } = externalizePdocSearchScript(
        original,
        pdocRootPrefix,
      );
      if (externalized) {
        if (sharedScript === null && searchUiScript) {
          sharedScript = searchUiScript;
        }
        if (html !== original) {
          writeFileSync(fullPath, html, "utf8");
          externalizedCount += 1;
        }
      }
    }
  };

  visit(directory);

  if (sharedScript !== null) {
    const targetPath = join(directory, "pdoc-search-ui.js");
    const existing = existsSync(targetPath) ? readFileSync(targetPath, "utf8") : null;
    if (existing !== sharedScript) {
      writeFileSync(targetPath, sharedScript, "utf8");
    }
  }

  return externalizedCount;
}

/** Builds structured metadata for the published Python SDK API reference. */
export function buildPythonSdkMetadata({ version, tag, commitSha, modules, symbolCount }) {
  const sortedModules = [...new Set(modules)].filter((mod) => !isPrivateDottedName(mod)).sort();
  return {
    version,
    tag,
    commitSha,
    moduleCount: sortedModules.length,
    symbolCount,
    modules: sortedModules,
  };
}

const TEXT_EXTENSIONS = new Set([".css", ".html", ".js", ".json", ".txt"]);

/**
 * Scans generated Python HTML docs against BLOCKED_CONTENT_RULES, private-module filename rules
 * (disallowing _*.html or underscore-prefixed segments), and the search.js size budget.
 */
export function scanPythonDocsForBlockedContent(
  directory,
  rules = BLOCKED_CONTENT_RULES,
  { maxSearchJsBytes = DEFAULT_MAX_SEARCH_JS_BYTES } = {},
) {
  const blockedMatches = [];
  let htmlFileCount = 0;
  let searchJsBytes = 0;

  const visit = (current) => {
    for (const name of readdirSync(current)) {
      const fullPath = join(current, name);
      if (statSync(fullPath).isDirectory()) {
        visit(fullPath);
        continue;
      }
      const relativePath = relative(directory, fullPath).replaceAll("\\", "/");
      const ext = extname(name);
      const pathSegments = relativePath.split("/");

      const htmlModuleDottedName =
        ext === ".html" ? relativePath.slice(0, -ext.length).replaceAll("/", ".") : "";
      if (
        ext === ".html" &&
        (basename(name).startsWith("_") ||
          pathSegments.some((segment) => segment.startsWith("_")) ||
          isPrivateDottedName(htmlModuleDottedName))
      ) {
        blockedMatches.push(`private module page: ${relativePath}`);
      }

      if (relativePath === "search.js") {
        searchJsBytes = statSync(fullPath).size;
        if (searchJsBytes > maxSearchJsBytes) {
          blockedMatches.push(
            `search index exceeds size budget (${searchJsBytes} > ${maxSearchJsBytes} bytes): ${relativePath}`,
          );
        }
      }

      if (!TEXT_EXTENSIONS.has(ext)) continue;
      if (ext === ".html") htmlFileCount += 1;
      const content = readFileSync(fullPath, "utf8");
      for (const [label, pattern] of rules) {
        if (pattern.test(content)) {
          blockedMatches.push(`${label}: ${relativePath}`);
        }
      }
    }
  };

  visit(directory);
  return { blockedMatches, htmlFileCount, searchJsBytes };
}

const PDOC_TOP_LEVEL_SECTION_ID = /<section\b[^>]*\bid="([A-Za-z_][A-Za-z0-9_]*)"/g;
const DISALLOWED_ROOT_DOC_PATTERNS = [
  ["Java package reference (dev.turboism.sdk.)", /\bdev\.turboism\.sdk\./],
  ["Java author guide path (sdk/plugin-author-guide.md)", /\bsdk\/plugin-author-guide\.md\b/],
];

/**
 * Returns true when the given Python SDK version requires strict root export
 * and root docstring validation (>= 0.70.19-beta.2, containing Turboism ab342e027).
 * Defaults to strict (fail-closed) when no version is supplied.
 */
export function requiresStrictPythonRootExports(version) {
  if (typeof version !== "string" || version.trim().length === 0) {
    return true;
  }
  return compareReleaseVersions(version.trim(), MIN_STRICT_PYTHON_ROOT_EXPORTS_VERSION) >= 0;
}

/**
 * Validates that generated Python SDK root documentation (turboism.html and search.js)
 * has a valid search index without leaking private module entries, and (for versions
 * >= 0.70.19-beta.2) exposes all required top-level public runtime/base symbols without
 * leaking Java Javadoc paths.
 */
export function validatePythonRootExports(
  directory,
  { requiredExports = REQUIRED_ROOT_PYTHON_EXPORTS, version } = {},
) {
  const enforceStrictRootExports = requiresStrictPythonRootExports(version);
  const errors = [];
  const rootHtmlPath = join(directory, "turboism.html");
  if (!existsSync(rootHtmlPath)) {
    errors.push("Missing root module page: turboism.html");
  } else if (enforceStrictRootExports) {
    const rootHtml = readFileSync(rootHtmlPath, "utf8");
    const renderedSymbols = new Set();
    for (const match of rootHtml.matchAll(PDOC_TOP_LEVEL_SECTION_ID)) {
      renderedSymbols.add(match[1]);
    }
    for (const symbol of requiredExports) {
      if (!renderedSymbols.has(symbol)) {
        errors.push(`Missing top-level export "${symbol}" in turboism.html`);
      }
    }
    for (const [label, pattern] of DISALLOWED_ROOT_DOC_PATTERNS) {
      if (pattern.test(rootHtml)) {
        errors.push(`Disallowed ${label} found in turboism.html`);
      }
    }
  }

  const searchJsPath = join(directory, "search.js");
  if (!existsSync(searchJsPath)) {
    errors.push("Missing Python SDK search index: search.js");
  } else {
    const searchJs = readFileSync(searchJsPath, "utf8");
    const dataMatch = searchJs.match(/const data = (\{[\s\S]*?\});\n/);
    if (!dataMatch) {
      errors.push("Unable to parse lightweight search index payload in search.js");
    } else {
      let parsed;
      try {
        parsed = JSON.parse(dataMatch[1]);
      } catch (error) {
        errors.push(`Invalid lightweight search index JSON in search.js: ${error.message}`);
        parsed = null;
      }
      if (parsed && Array.isArray(parsed.m) && Array.isArray(parsed.e)) {
        const modules = parsed.m;
        const indexedFullnames = new Set();
        for (const mod of modules) {
          if (isPrivateDottedName(mod)) {
            errors.push(`Private module leaked into search.js: ${mod}`);
          }
        }
        for (const entry of parsed.e) {
          if (!Array.isArray(entry)) continue;
          const mod = modules[entry[0]];
          const qualname = typeof entry[1] === "string" ? entry[1] : "";
          const fullname = qualname ? `${mod}.${qualname}` : mod;
          if (typeof fullname === "string") {
            indexedFullnames.add(fullname);
            if (isPrivateDottedName(fullname)) {
              errors.push(`Private symbol leaked into search.js: ${fullname}`);
            }
          }
        }
        if (enforceStrictRootExports) {
          for (const symbol of requiredExports) {
            const expectedFullname = `turboism.${symbol}`;
            if (!indexedFullnames.has(expectedFullname)) {
              errors.push(`Missing top-level search entry "${expectedFullname}" in search.js`);
            }
          }
        }
      } else if (parsed !== null) {
        errors.push("Unexpected lightweight search index payload structure in search.js");
      }
    }
  }

  return errors;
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
  throw new Error(
    "pdoc is required to generate Python SDK HTML documentation (install with `pip install pdoc`).",
  );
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
  throw new Error(`Generated Python SDK package not found under ${candidates.join(" or ")}.`);
}

async function runCli(argv) {
  const parsed = parsePythonSyncArgs(argv);
  if (parsed.help) {
    console.log(PYTHON_SYNC_USAGE);
    return;
  }

  const {
    sourceArgument,
    sync,
    approvedPublicSurface,
    expectedVersion,
    outputDir,
    metadataOutput,
    pythonSrcDir: explicitPythonSrcDir,
  } = parsed;

  const sourceRoot = resolveTurboismSourceRoot({
    sourceArgument,
    docsRoot,
  });

  const sourceVersion = readTurboismFrameworkVersion(sourceRoot);
  assertExpectedFrameworkVersion(expectedVersion, sourceVersion, {
    sourceVersionLabel: "source base version",
  });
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

  let pythonSrcDir;
  if (explicitPythonSrcDir) {
    pythonSrcDir = resolve(explicitPythonSrcDir);
    if (!existsSync(join(pythonSrcDir, "turboism", "__init__.py"))) {
      throw new Error(
        `Explicit --python-src-dir does not contain turboism/__init__.py: ${pythonSrcDir}`,
      );
    }
  } else {
    execFileSync(
      join(sourceRoot, "gradlew"),
      [":runtime:generatePythonSdkBindings", "--no-daemon", "--console=plain"],
      {
        cwd: sourceRoot,
        env: environment,
        stdio: "inherit",
      },
    );
    pythonSrcDir = resolvePythonSdkPackageRoot(sourceRoot, worktreeId);
  }

  const privateModules = discoverPrivatePythonSubmodules(pythonSrcDir, "turboism");
  const pdoc = findPdocCommand();
  const stagingDir = mkdtempSync(join(tmpdir(), "turboism-python-sdk-docs-"));

  try {
    const existingPythonPath = process.env.PYTHONPATH
      ? `${pythonSrcDir}:${process.env.PYTHONPATH}`
      : pythonSrcDir;
    execFileSync(
      pdoc.command,
      buildPdocArgs({
        prefixArgs: pdoc.prefixArgs,
        packageName: "turboism",
        privateModules,
        stagingDir,
        displayVersion,
      }),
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

    const searchJsPath = join(stagingDir, "search.js");
    if (!existsSync(searchJsPath)) {
      throw new Error(`Generated Python SDK search script is missing: ${searchJsPath}`);
    }
    const rawDocs = extractPdocSearchDocuments(readFileSync(searchJsPath, "utf8"));
    const {
      script: lightweightSearchJs,
      modules,
      symbolCount,
    } = buildLightweightPythonSearchScript(rawDocs);
    writeFileSync(searchJsPath, lightweightSearchJs, "utf8");
    const patchedHtmlCount = patchPythonSdkSearchPages(stagingDir);
    const externalizedSearchCount = externalizePythonSdkSearchPages(stagingDir);

    const { blockedMatches, htmlFileCount, searchJsBytes } =
      scanPythonDocsForBlockedContent(stagingDir);
    if (blockedMatches.length > 0) {
      throw new Error(
        `Generated Python SDK docs failed blocked-content checks:\n${blockedMatches
          .map((match) => `- ${match}`)
          .join("\n")}`,
      );
    }

    const rootExportErrors = validatePythonRootExports(stagingDir, {
      version: displayVersion,
    });
    if (rootExportErrors.length > 0) {
      throw new Error(
        `Generated Python SDK docs failed root-export checks:\n${rootExportErrors
          .map((error) => `- ${error}`)
          .join("\n")}`,
      );
    }

    console.log(`Generated Python SDK HTML docs for ${displayVersion}`);
    console.log(`Excluded private modules: ${privateModules.join(", ")}`);
    console.log(`Public modules: ${modules.length}`);
    console.log(`Indexed public symbols: ${symbolCount}`);
    console.log(
      `HTML pages: ${htmlFileCount} (search UI patched: ${patchedHtmlCount}, externalized: ${externalizedSearchCount})`,
    );
    console.log(`search.js size: ${searchJsBytes} bytes`);

    if (!sync) {
      console.log("Generation complete. Pass --sync --approved-public-surface to publish.");
      return;
    }

    const output = outputDir
      ? resolve(docsRoot, outputDir)
      : join(docsRoot, "public", "api", "python-sdk");
    rmSync(output, { recursive: true, force: true });
    mkdirSync(dirname(output), { recursive: true });
    cpSync(stagingDir, output, { recursive: true });

    let commitSha = "";
    try {
      commitSha = execFileSync("git", ["-C", sourceRoot, "rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim();
    } catch {
      commitSha = "";
    }
    const metadata = buildPythonSdkMetadata({
      version: displayVersion,
      tag: `v${displayVersion}`,
      commitSha,
      modules,
      symbolCount,
    });
    const metadataPath = metadataOutput
      ? resolve(docsRoot, metadataOutput)
      : join(docsRoot, "python-sdk-metadata.json");
    writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + "\n");

    console.log(`Python SDK HTML docs synced to ${output}`);
    console.log(`Python SDK metadata written to ${metadataPath}`);
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runCli(process.argv.slice(2));
}
