import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import {
  KNOWN_EXCEPTIONS,
  SYNC_USAGE,
  buildSdkMetadata,
  classifyBlockers,
  isExactFilePattern,
  parseSyncArgs,
  validateSyncApprovals,
} from "../scripts/sync-sdk-api.mjs";
import {
  DEFAULT_MAX_SEARCH_JS_BYTES,
  DEFAULT_SEARCH_DEBOUNCE_MS,
  DEFAULT_SEARCH_RESULT_LIMIT,
  PYTHON_SYNC_USAGE,
  REQUIRED_ROOT_PYTHON_EXPORTS,
  buildLightweightPythonSearchScript,
  buildPdocArgs,
  buildPythonSdkMetadata,
  discoverPrivatePythonSubmodules,
  externalizePdocSearchScript,
  externalizePythonSdkSearchPages,
  extractPdocSearchDocuments,
  parsePythonSyncArgs,
  patchPythonSdkSearchHtml,
  patchPythonSdkSearchPages,
  requiresStrictPythonRootExports,
  scanPythonDocsForBlockedContent,
  validatePythonRootExports,
} from "../scripts/sync-python-sdk-api.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SYNC_SCRIPT = path.join(REPO_ROOT, "scripts", "sync-sdk-api.mjs");

test("parseSyncArgs handles valid flags, prerelease versions, and help", () => {
  const parsed = parseSyncArgs([
    "../turboism",
    "--sync",
    "--expected-version=0.68.0-beta.1",
    "--approved-public-surface",
    "--approved-preview-surface",
    "--approved-known-exceptions",
  ]);
  assert.equal(parsed.sourceArgument, "../turboism");
  assert.equal(parsed.sync, true);
  assert.equal(parsed.expectedVersion, "0.68.0-beta.1");
  assert.equal(parsed.approvedPublicSurface, true);
  assert.equal(parsed.approvedPreviewSurface, true);
  assert.equal(parsed.approvedKnownExceptions, true);
  assert.equal(parsed.help, false);

  assert.equal(parseSyncArgs(["--help"]).help, true);
  assert.equal(parseSyncArgs(["-h"]).help, true);
});

test("parseSyncArgs rejects unknown flags, empty version, and duplicate positional args", () => {
  assert.throws(() => parseSyncArgs(["--unknown"]), /Unknown option/);
  assert.throws(() => parseSyncArgs(["--expected-version="]), /non-empty value/);
  assert.throws(() => parseSyncArgs(["--output="]), /non-empty value/);
  assert.throws(() => parseSyncArgs(["--metadata-output="]), /non-empty value/);
  assert.throws(() => parseSyncArgs(["../a", "../b"]), /Unexpected argument/);
});

test("parseSyncArgs supports Beta output path, metadata path, and noindex flag", () => {
  const parsed = parseSyncArgs([
    "../turboism",
    "--sync",
    "--expected-version=0.70.18-beta.1",
    "--output=public/api/sdk-beta",
    "--metadata-output=sdk-beta-metadata.json",
    "--noindex",
  ]);
  assert.equal(parsed.outputDir, "public/api/sdk-beta");
  assert.equal(parsed.metadataOutput, "sdk-beta-metadata.json");
  assert.equal(parsed.noindex, true);
});

test("CLI --help prints usage without requiring a Turboism checkout", () => {
  const result = spawnSync(process.execPath, [SYNC_SCRIPT, "--help"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), SYNC_USAGE);
});

test("isExactFilePattern accepts exact HTML paths and rejects widened patterns", () => {
  for (const entry of KNOWN_EXCEPTIONS) {
    assert.equal(isExactFilePattern(entry.file), true);
  }
  assert.equal(isExactFilePattern(/^dev\/turboism\/sdk\/ExactType\.html$/), true);

  const widened = [
    /(?:^|\/)dev\/turboism\/sdk\/cubism\/.*\.html$/,
    /(?:^|\/)dev\/turboism\/sdk\/cubism\/[^/]+\.html$/,
    /(?:^|\/)dev\/turboism\/sdk\/cubism\/(A|B)\.html$/,
    /dev\/turboism\/sdk\/cubism\/ActiveReadProjections\.html/,
    /(?:^|\/)dev\/turboism\/sdk\/cubism\/ActiveReadProjections\.html\?$/,
  ];
  for (const pattern of widened) {
    assert.equal(isExactFilePattern(pattern), false);
  }
});

const SAMPLE_EXCEPTIONS = [
  {
    id: "sample-known-exception",
    label: "internal contract published as API",
    file: /(?:^|\/)dev\/turboism\/sdk\/cubism\/SampleExceptionType\.html$/,
    reason: "Synthetic fixture exception for testing blocker classification.",
  },
];

test("KNOWN_EXCEPTIONS contains no obsolete ActiveReadProjections entries", () => {
  assert.equal(
    KNOWN_EXCEPTIONS.some((entry) => /ActiveReadProjections/.test(entry.file.source)),
    false,
  );
});

test("classifyBlockers isolates exact known exceptions and fails all other blockers", () => {
  const { heldBackBlockers, failingBlockers } = classifyBlockers(
    [
      "internal contract published as API: dev/turboism/sdk/cubism/SampleExceptionType.html",
      "internal contract published as API: dev/turboism/sdk/cubism/OtherType.html",
      "PreviewApi: dev/turboism/sdk/cubism/SampleExceptionType.html",
      "broken local link: index.html -> missing.html",
    ],
    SAMPLE_EXCEPTIONS,
  );
  assert.equal(heldBackBlockers.length, 1);
  assert.equal(heldBackBlockers[0].exception.id, "sample-known-exception");
  assert.equal(failingBlockers.length, 3);
});

test("validateSyncApprovals enforces all three explicit approval gates and blocks hard failures", () => {
  const exactHeldBack = classifyBlockers(
    ["internal contract published as API: dev/turboism/sdk/cubism/SampleExceptionType.html"],
    SAMPLE_EXCEPTIONS,
  ).heldBackBlockers;

  assert.throws(
    () =>
      validateSyncApprovals({
        sync: true,
        interactive: false,
        approvedPublicSurface: true,
        approvedPreviewSurface: true,
        approvedKnownExceptions: true,
        previewFileCount: 0,
        heldBackBlockers: [],
        failingBlockers: ["snapshot version: index.html"],
      }),
    /failed publication checks/,
  );

  assert.throws(
    () =>
      validateSyncApprovals({
        sync: true,
        interactive: false,
        approvedPublicSurface: true,
        approvedPreviewSurface: true,
        approvedKnownExceptions: false,
        previewFileCount: 0,
        heldBackBlockers: exactHeldBack,
        failingBlockers: [],
      }),
    /--approved-known-exceptions/,
  );

  assert.throws(
    () =>
      validateSyncApprovals({
        sync: true,
        interactive: false,
        approvedPublicSurface: false,
        approvedPreviewSurface: true,
        approvedKnownExceptions: true,
        previewFileCount: 0,
        heldBackBlockers: [],
        failingBlockers: [],
      }),
    /--approved-public-surface/,
  );

  assert.throws(
    () =>
      validateSyncApprovals({
        sync: true,
        interactive: false,
        approvedPublicSurface: true,
        approvedPreviewSurface: false,
        approvedKnownExceptions: true,
        previewFileCount: 2,
        heldBackBlockers: [],
        failingBlockers: [],
      }),
    /--approved-preview-surface/,
  );

  assert.doesNotThrow(() =>
    validateSyncApprovals({
      sync: true,
      interactive: false,
      approvedPublicSurface: true,
      approvedPreviewSurface: true,
      approvedKnownExceptions: true,
      previewFileCount: 2,
      heldBackBlockers: exactHeldBack,
      failingBlockers: [],
    }),
  );
});

test("buildSdkMetadata returns sorted packages and accurate counts", () => {
  const meta = buildSdkMetadata({
    version: "0.70.16",
    tag: "v0.70.16",
    commitSha: "4125271d55697b08de4c23dd714da771626c4c77",
    packages: ["dev.turboism.sdk.ui", "dev.turboism.sdk.action"],
    typeCount: 1183,
  });
  assert.deepEqual(meta, {
    version: "0.70.16",
    tag: "v0.70.16",
    commitSha: "4125271d55697b08de4c23dd714da771626c4c77",
    packageCount: 2,
    typeCount: 1183,
    packages: ["dev.turboism.sdk.action", "dev.turboism.sdk.ui"],
  });
});

test("parsePythonSyncArgs handles output, metadata-output, python-src-dir, and help", () => {
  const parsed = parsePythonSyncArgs([
    "../Turboism",
    "--sync",
    "--expected-version=0.70.19-beta.1",
    "--output=public/api/python-sdk",
    "--metadata-output=python-sdk-metadata.json",
    "--python-src-dir=/tmp/py-src",
    "--approved-public-surface",
  ]);
  assert.equal(parsed.sourceArgument, "../Turboism");
  assert.equal(parsed.sync, true);
  assert.equal(parsed.expectedVersion, "0.70.19-beta.1");
  assert.equal(parsed.outputDir, "public/api/python-sdk");
  assert.equal(parsed.metadataOutput, "python-sdk-metadata.json");
  assert.equal(parsed.pythonSrcDir, "/tmp/py-src");
  assert.equal(parsed.approvedPublicSurface, true);
  assert.equal(parsePythonSyncArgs(["--help"]).help, true);

  assert.throws(() => parsePythonSyncArgs(["--output="]), /non-empty value/);
  assert.throws(() => parsePythonSyncArgs(["--metadata-output="]), /non-empty value/);
  assert.throws(() => parsePythonSyncArgs(["--python-src-dir="]), /non-empty value/);
  assert.throws(() => parsePythonSyncArgs(["--unknown"]), /Unknown option/);

  const helpResult = spawnSync(
    process.execPath,
    [path.join(REPO_ROOT, "scripts", "sync-python-sdk-api.mjs"), "--help"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  );
  assert.equal(helpResult.status, 0);
  assert.equal(helpResult.stdout.trim(), PYTHON_SYNC_USAGE);
});

test("discoverPrivatePythonSubmodules and buildPdocArgs exclude underscore-prefixed internal modules", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-mods-"));
  try {
    mkdirSync(path.join(fixture, "turboism", "cubism", "_internal"), { recursive: true });
    mkdirSync(path.join(fixture, "turboism", "__pycache__"), { recursive: true });
    writeFileSync(path.join(fixture, "turboism", "__init__.py"), "");
    writeFileSync(path.join(fixture, "turboism", "_dispatch_table.py"), "");
    writeFileSync(path.join(fixture, "turboism", "_runtime.py"), "");
    writeFileSync(path.join(fixture, "turboism", "cubism", "__init__.py"), "");
    writeFileSync(path.join(fixture, "turboism", "cubism", "_ipc_helper.py"), "");
    writeFileSync(path.join(fixture, "turboism", "cubism", "model.py"), "");
    writeFileSync(path.join(fixture, "turboism", "__pycache__", "_cached.py"), "");

    const excluded = discoverPrivatePythonSubmodules(fixture, "turboism");
    assert.deepEqual(excluded, [
      "turboism._dispatch_table",
      "turboism._runtime",
      "turboism.cubism._internal",
      "turboism.cubism._ipc_helper",
      "turboism.plugin_cli",
    ]);

    const pdocArgs = buildPdocArgs({
      prefixArgs: ["-m", "pdoc"],
      packageName: "turboism",
      privateModules: excluded,
      stagingDir: "/tmp/out",
      displayVersion: "0.70.19-beta.1",
    });
    assert.ok(pdocArgs.includes("!turboism._dispatch_table"));
    assert.ok(pdocArgs.includes("!turboism._runtime"));
    assert.ok(pdocArgs.includes("!turboism.cubism._internal"));
    assert.ok(pdocArgs.includes("!turboism.cubism._ipc_helper"));
    assert.ok(pdocArgs.includes("!turboism.plugin_cli"));
    assert.ok(pdocArgs.includes("--no-show-source"));
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("scanPythonDocsForBlockedContent blocks private _*.html pages, plugin_cli.html, and oversized search.js", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-scan-"));
  try {
    mkdirSync(path.join(fixture, "turboism"), { recursive: true });
    writeFileSync(path.join(fixture, "index.html"), "<html><body>ok</body></html>");
    writeFileSync(path.join(fixture, "turboism.html"), "<html><body>ok</body></html>");
    writeFileSync(path.join(fixture, "turboism", "_dispatch_table.html"), "<html></html>");
    writeFileSync(path.join(fixture, "turboism", "_runtime.html"), "<html></html>");
    writeFileSync(path.join(fixture, "turboism", "plugin_cli.html"), "<html></html>");
    writeFileSync(path.join(fixture, "search.js"), "x".repeat(2048));

    const overBudget = scanPythonDocsForBlockedContent(fixture, [], { maxSearchJsBytes: 1024 });
    assert.ok(
      overBudget.blockedMatches.some((match) =>
        match.includes("private module page: turboism/_dispatch_table.html"),
      ),
    );
    assert.ok(
      overBudget.blockedMatches.some((match) =>
        match.includes("private module page: turboism/_runtime.html"),
      ),
    );
    assert.ok(
      overBudget.blockedMatches.some((match) =>
        match.includes("private module page: turboism/plugin_cli.html"),
      ),
    );
    assert.ok(
      overBudget.blockedMatches.some((match) => match.includes("search index exceeds size budget")),
    );

    rmSync(path.join(fixture, "turboism", "_dispatch_table.html"));
    rmSync(path.join(fixture, "turboism", "_runtime.html"));
    rmSync(path.join(fixture, "turboism", "plugin_cli.html"));
    writeFileSync(path.join(fixture, "search.js"), "x".repeat(512));

    const clean = scanPythonDocsForBlockedContent(fixture, [], { maxSearchJsBytes: 1024 });
    assert.deepEqual(clean.blockedMatches, []);
    assert.equal(clean.htmlFileCount, 2);
    assert.equal(clean.searchJsBytes, 512);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("buildLightweightPythonSearchScript excludes private symbols and provides working window.pdocSearch", () => {
  const rawSearchJs = [
    "window.pdocSearch = (function(){",
    "const docs = " +
      JSON.stringify({
        documentStore: {
          docs: {
            "turboism.cubism.model.CubismModel": {
              fullname: "turboism.cubism.model.CubismModel",
              modulename: "turboism.cubism.model",
              qualname: "CubismModel",
              kind: "class",
              doc: "<p>Unified Cubism model API. Detailed second sentence omitted.</p><p>More text.</p>",
              bases: "turboism._runtime.SdkObject",
            },
            "turboism.cubism.model.CubismModel.__init__": {
              fullname: "turboism.cubism.model.CubismModel.__init__",
              modulename: "turboism.cubism.model",
              qualname: "CubismModel.__init__",
              kind: "function",
              doc: "<p>Internal init.</p>",
            },
            "turboism.plugin.PluginContext.logger": {
              fullname: "turboism.plugin.PluginContext.logger",
              modulename: "turboism.plugin",
              qualname: "PluginContext.logger",
              kind: "function",
              doc: "<p>Returns the plugin logger &amp; diagnostics handle.</p>",
            },
            "turboism._runtime.BridgeConnection": {
              fullname: "turboism._runtime.BridgeConnection",
              modulename: "turboism._runtime",
              qualname: "BridgeConnection",
              kind: "class",
              doc: "<p>Internal IPC bridge.</p>",
            },
            "turboism.plugin_cli.main": {
              fullname: "turboism.plugin_cli.main",
              modulename: "turboism.plugin_cli",
              qualname: "main",
              kind: "function",
              doc: "<p>CLI entrypoint.</p>",
            },
          },
        },
        _isPrebuiltIndex: true,
      }) +
      ";",
    "// mirrored",
    "})();",
  ].join("\n");

  const extracted = extractPdocSearchDocuments(rawSearchJs);
  assert.equal(extracted.length, 5);

  const { script, modules, symbolCount } = buildLightweightPythonSearchScript(extracted);
  assert.deepEqual(modules, ["turboism.cubism.model", "turboism.plugin"]);
  assert.equal(symbolCount, 2);
  assert.doesNotMatch(script, /_runtime/);
  assert.doesNotMatch(script, /__init__/);
  assert.doesNotMatch(script, /plugin_cli/);

  const sandbox = { window: {} };
  vm.runInNewContext(script, sandbox);
  assert.equal(typeof sandbox.window.pdocSearch, "function");

  const modelHits = sandbox.window.pdocSearch("CubismModel");
  assert.equal(modelHits.length, 1);
  assert.equal(modelHits[0].doc.fullname, "turboism.cubism.model.CubismModel");
  assert.equal(modelHits[0].doc.modulename, "turboism.cubism.model");
  assert.equal(modelHits[0].doc.qualname, "CubismModel");
  assert.equal(modelHits[0].doc.kind, "class");
  assert.equal(modelHits[0].doc.doc, "<p>Unified Cubism model API.</p>");

  const fnHits = sandbox.window.pdocSearch("logger");
  assert.equal(fnHits.length, 1);
  assert.equal(fnHits[0].doc.funcdef, "def");
  assert.equal(fnHits[0].doc.signature, "()");

  assert.deepEqual(Array.from(sandbox.window.pdocSearch("_runtime")), []);
  assert.deepEqual(Array.from(sandbox.window.pdocSearch("BridgeConnection")), []);
  assert.deepEqual(Array.from(sandbox.window.pdocSearch("plugin_cli")), []);
});

test("buildPythonSdkMetadata returns sorted public modules and committed python-sdk artifacts satisfy guards", () => {
  const meta = buildPythonSdkMetadata({
    version: "0.70.19-beta.1",
    tag: "v0.70.19-beta.1",
    commitSha: "2b475824707265681f384c9e9502f0c43e5097f5",
    modules: [
      "turboism.ui",
      "turboism._runtime",
      "turboism.plugin_cli",
      "turboism.action",
      "turboism.action",
    ],
    symbolCount: 42,
  });
  assert.deepEqual(meta, {
    version: "0.70.19-beta.1",
    tag: "v0.70.19-beta.1",
    commitSha: "2b475824707265681f384c9e9502f0c43e5097f5",
    moduleCount: 2,
    symbolCount: 42,
    modules: ["turboism.action", "turboism.ui"],
  });

  const pythonSdkDir = path.join(REPO_ROOT, "public", "api", "python-sdk");
  const scan = scanPythonDocsForBlockedContent(pythonSdkDir);
  assert.deepEqual(scan.blockedMatches, []);
  assert.ok(scan.searchJsBytes > 0 && scan.searchJsBytes <= DEFAULT_MAX_SEARCH_JS_BYTES);
  assert.equal(existsSync(path.join(pythonSdkDir, "turboism", "_dispatch_table.html")), false);
  assert.equal(existsSync(path.join(pythonSdkDir, "turboism", "_runtime.html")), false);

  const committedMetaPath = path.join(REPO_ROOT, "python-sdk-metadata.json");
  assert.equal(existsSync(committedMetaPath), true);
  const committedMeta = JSON.parse(readFileSync(committedMetaPath, "utf8"));
  assert.equal(committedMeta.moduleCount, committedMeta.modules.length);
  assert.ok(committedMeta.moduleCount > 0);
  assert.ok(committedMeta.symbolCount > 0);
  assert.equal(
    committedMeta.modules.some((mod) => mod.split(".").some((seg) => seg.startsWith("_"))),
    false,
  );

  assert.deepEqual(validatePythonRootExports(pythonSdkDir, { version: committedMeta.version }), []);

  const searchJs = readFileSync(path.join(pythonSdkDir, "search.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(searchJs, sandbox);
  if (requiresStrictPythonRootExports(committedMeta.version)) {
    for (const symbol of REQUIRED_ROOT_PYTHON_EXPORTS) {
      const hits = sandbox.window.pdocSearch(symbol);
      assert.ok(
        hits.some((hit) => hit.doc.fullname === `turboism.${symbol}`),
        `Expected committed search.js to match turboism.${symbol}`,
      );
    }
  }
  assert.equal(
    Array.from(sandbox.window.pdocSearch("turboism._runtime")).some(
      (hit) =>
        hit.doc.modulename.split(".").some((seg) => seg.startsWith("_")) ||
        hit.doc.fullname.split(".").some((seg) => seg.startsWith("_")),
    ),
    false,
  );
  assert.deepEqual(Array.from(sandbox.window.pdocSearch("turboism._dispatch_table")), []);
});

test("validatePythonRootExports rejects missing root HTML/search exports, Java package leaks, and private search entries", () => {
  assert.equal(REQUIRED_ROOT_PYTHON_EXPORTS.length, 17);
  assert.ok(REQUIRED_ROOT_PYTHON_EXPORTS.includes("ClosableSdkObject"));
  assert.ok(REQUIRED_ROOT_PYTHON_EXPORTS.includes("ScriptCancelledError"));
  assert.ok(REQUIRED_ROOT_PYTHON_EXPORTS.includes("SdkWritableStream"));

  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-root-exports-"));
  try {
    const allSections = REQUIRED_ROOT_PYTHON_EXPORTS.map(
      (sym) => `<section id="${sym}"></section>`,
    ).join("");
    writeFileSync(
      path.join(fixture, "turboism.html"),
      `<html><body><main><p>Python SDK for Turboism.</p>${allSections}</main></body></html>`,
    );
    const { script: validSearchJs } = buildLightweightPythonSearchScript(
      REQUIRED_ROOT_PYTHON_EXPORTS.map((sym) => ({
        fullname: `turboism.${sym}`,
        modulename: "turboism",
        qualname: sym,
        kind: sym[0] === sym[0].toUpperCase() ? "class" : "function",
        doc: `<p>Doc for ${sym}.</p>`,
      })),
    );
    writeFileSync(path.join(fixture, "search.js"), validSearchJs);
    assert.deepEqual(validatePythonRootExports(fixture), []);

    // Missing symbols from turboism.html + Java Javadoc leak
    const withoutMissingHtmlExports = REQUIRED_ROOT_PYTHON_EXPORTS.filter(
      (sym) =>
        sym !== "authoring_transaction" &&
        sym !== "ClosableSdkObject" &&
        sym !== "ScriptCancelledError",
    )
      .map((sym) => `<section id="${sym}"></section>`)
      .join("");
    writeFileSync(
      path.join(fixture, "turboism.html"),
      `<html><body><main><p>Use dev.turboism.sdk.plugin.PluginContext.</p>${withoutMissingHtmlExports}</main></body></html>`,
    );
    // Missing symbols from search.js + private module leak
    const badSearchPayload = JSON.stringify({
      m: ["turboism", "turboism._runtime"],
      e: [
        ...REQUIRED_ROOT_PYTHON_EXPORTS.filter(
          (sym) =>
            sym !== "SdkFuture" && sym !== "SdkWritableStream" && sym !== "ScriptCancelledError",
        ).map((sym) => [0, sym, 1, ""]),
        [1, "BridgeConnection", 1, ""],
      ],
    });
    writeFileSync(path.join(fixture, "search.js"), `const data = ${badSearchPayload};\n`);

    const errors = validatePythonRootExports(fixture);
    assert.ok(
      errors.some((msg) => msg.includes('Missing top-level export "authoring_transaction"')),
    );
    assert.ok(errors.some((msg) => msg.includes('Missing top-level export "ClosableSdkObject"')));
    assert.ok(
      errors.some((msg) => msg.includes('Missing top-level export "ScriptCancelledError"')),
    );
    assert.ok(errors.some((msg) => msg.includes("dev.turboism.sdk.")));
    assert.ok(
      errors.some((msg) => msg.includes('Missing top-level search entry "turboism.SdkFuture"')),
    );
    assert.ok(
      errors.some((msg) =>
        msg.includes('Missing top-level search entry "turboism.SdkWritableStream"'),
      ),
    );
    assert.ok(
      errors.some((msg) =>
        msg.includes('Missing top-level search entry "turboism.ScriptCancelledError"'),
      ),
    );
    assert.ok(
      errors.some((msg) => msg.includes("Private module leaked into search.js: turboism._runtime")),
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

function referenceFullLocaleCompareSearch(items, term) {
  const kindBonus = { module: 20, class: 15, function: 10, variable: 5 };
  const raw = typeof term === "string" ? term.trim().toLowerCase() : "";
  if (!raw) return [];
  const tokens = raw.split(/[\s.,:/()]+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const matches = [];
  for (const item of items) {
    const leaf =
      (item.qualname ? item.qualname.split(".").pop() : item.modulename.split(".").pop()) ||
      item.fullname;
    const leafLow = leaf.toLowerCase();
    const qualLow = item.qualname.toLowerCase();
    const fullLow = item.fullname.toLowerCase();
    const sumLow = item.summary.toLowerCase();

    let score = 0;
    let matchedAll = true;
    for (const token of tokens) {
      if (leafLow === token || qualLow === token || fullLow === token) {
        score += 1000;
      } else if (leafLow.startsWith(token) || qualLow.startsWith(token)) {
        score += 400;
      } else if (qualLow.includes(token)) {
        score += 200;
      } else if (fullLow.includes(token)) {
        score += 100;
      } else if (sumLow.includes(token)) {
        score += 25;
      } else {
        matchedAll = false;
        break;
      }
    }
    if (!matchedAll) continue;
    if (fullLow === raw || qualLow === raw || leafLow === raw) score += 500;
    score += kindBonus[item.kind] || 0;
    matches.push({ item, score });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.fullname.length !== b.item.fullname.length) {
      return a.item.fullname.length - b.item.fullname.length;
    }
    return a.item.fullname.localeCompare(b.item.fullname);
  });

  return matches.map(({ item, score }) => ({
    ref: item.fullname,
    score,
    doc: {
      fullname: item.fullname,
      qualname: item.qualname,
      modulename: item.modulename,
      kind: item.kind,
      doc: item.summary ? `<p>${item.summary}</p>` : "",
      funcdef: item.kind === "function" ? "def" : "",
      signature: item.kind === "function" ? "()" : "",
    },
  }));
}

test("bounded Top-K window.pdocSearch matches full localeCompare ranking on tie-score, tie-length, and multi-token queries", () => {
  // Deliberately unsorted input with many equal-score, equal-length ties across kinds and modules.
  const rawDocs = [
    {
      modulename: "turboism.zeta",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.beta",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.alfa",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.gama",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.delt",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.epsi",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.iota",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.kapa",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.lmbd",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.omic",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.sigm",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.thea",
      qualname: "NodeItem",
      kind: "class",
      doc: "<p>Handles node mesh.</p>",
    },
    {
      modulename: "turboism.cubism",
      qualname: "Node",
      kind: "function",
      doc: "<p>Returns node mesh.</p>",
    },
    {
      modulename: "turboism.cubism",
      qualname: "NodeTree",
      kind: "class",
      doc: "<p>Tree of node mesh items.</p>",
    },
    {
      modulename: "turboism.cubism",
      qualname: "node_value",
      kind: "variable",
      doc: "<p>Default node mesh value.</p>",
    },
    { modulename: "turboism.node", qualname: "", kind: "module", doc: "<p>Node mesh module.</p>" },
    {
      modulename: "turboism.ui",
      qualname: "Panel",
      kind: "class",
      doc: "<p>Displays node mesh diagnostics.</p>",
    },
  ];

  const { script } = buildLightweightPythonSearchScript(rawDocs);
  const sandbox = { window: {} };
  vm.runInNewContext(script, sandbox);

  const normalizedItems = rawDocs.map((doc) => ({
    modulename: doc.modulename,
    qualname: doc.qualname,
    fullname: doc.qualname ? `${doc.modulename}.${doc.qualname}` : doc.modulename,
    kind: doc.kind,
    summary: doc.doc.replace(/<[^>]+>/g, "").trim(),
  }));

  for (const query of ["NodeItem", "node", "node mesh", "turboism", "missing_symbol", "   "]) {
    const expectedAll = referenceFullLocaleCompareSearch(normalizedItems, query);
    const actualDefault = sandbox.window.pdocSearch(query);

    assert.equal(actualDefault.totalMatches, expectedAll.length, `totalMatches for "${query}"`);
    assert.ok(actualDefault.length <= DEFAULT_SEARCH_RESULT_LIMIT);
    assert.deepEqual(
      structuredClone(Array.from(actualDefault)),
      expectedAll.slice(0, DEFAULT_SEARCH_RESULT_LIMIT),
    );

    const actualTop3 = sandbox.window.pdocSearch(query, 3);
    assert.equal(actualTop3.totalMatches, expectedAll.length);
    assert.deepEqual(structuredClone(Array.from(actualTop3)), expectedAll.slice(0, 3));

    const actualOpt5 = sandbox.window.pdocSearch(query, { limit: 5 });
    assert.equal(actualOpt5.totalMatches, expectedAll.length);
    assert.deepEqual(structuredClone(Array.from(actualOpt5)), expectedAll.slice(0, 5));

    const actualZero = sandbox.window.pdocSearch(query, 0);
    assert.equal(actualZero.totalMatches, expectedAll.length);
    assert.deepEqual(structuredClone(Array.from(actualZero)), []);

    const actualAll = sandbox.window.pdocSearch(query, Infinity);
    assert.equal(actualAll.totalMatches, expectedAll.length);
    assert.deepEqual(structuredClone(Array.from(actualAll)), expectedAll);
  }
});

test("committed public/api/python-sdk/search.js preserves pre-sort order and bounded Top-K equivalence", () => {
  const searchJsPath = path.join(REPO_ROOT, "public", "api", "python-sdk", "search.js");
  const script = readFileSync(searchJsPath, "utf8");
  const marker = "  const data = ";
  const start = script.indexOf(marker);
  assert.notEqual(start, -1);
  const end = script.indexOf(";\n", start + marker.length);
  assert.notEqual(end, -1);
  const payload = JSON.parse(script.slice(start + marker.length, end));
  const kinds = ["module", "class", "function", "variable"];

  const items = [];
  let prevFullname = null;
  for (const [modIdx, qualname, kindCode, summary] of payload.e) {
    const modulename = payload.m[modIdx];
    const fullname = qualname ? `${modulename}.${qualname}` : modulename;
    if (prevFullname !== null) {
      assert.ok(
        prevFullname.localeCompare(fullname) <= 0,
        `search.js payload is not pre-sorted: ${prevFullname} > ${fullname}`,
      );
    }
    prevFullname = fullname;
    items.push({
      modulename,
      qualname,
      fullname,
      kind: kinds[kindCode] || "variable",
      summary,
    });
  }

  const sandbox = { window: {} };
  vm.runInNewContext(script, sandbox);

  for (const query of ["a", "c", "cubism", "cubism model"]) {
    const expected = referenceFullLocaleCompareSearch(items, query);
    const actual = sandbox.window.pdocSearch(query);
    assert.equal(actual.length, Math.min(DEFAULT_SEARCH_RESULT_LIMIT, expected.length));
    assert.equal(actual.totalMatches, expected.length);
    assert.deepEqual(
      structuredClone(Array.from(actual)),
      expected.slice(0, DEFAULT_SEARCH_RESULT_LIMIT),
    );
  }
});

test("patchPythonSdkSearchHtml patches pdoc search UI idempotently and all committed Python SDK HTML pages are patched", () => {
  const sampleHtml = [
    '<!doctype html><html><body><main class="pdoc"></main><script>',
    '    const searchBox = document.querySelector(".pdoc input[type=search]");',
    '    searchBox.addEventListener("input", function () {',
    "        let url = new URL(window.location);",
    "        if (searchBox.value.trim()) {",
    '            url.hash = "";',
    '            url.searchParams.set("search", searchBox.value);',
    "        } else {",
    '            url.searchParams.delete("search");',
    "        }",
    '        history.replaceState("", "", url.toString());',
    "        onInput();",
    "    });",
    '    window.addEventListener("popstate", onInput);',
    "    function onInput() {",
    "        setContent((() => {",
    "            const results = search(term);",
    "",
    "            let html;",
    "            if (results.length === 0) {",
    "                html = `No search results for '${escapeHTML(term)}'.`",
    "            } else {",
    '                html = `<h4>${results.length} search result${results.length > 1 ? "s" : ""} for \'${escapeHTML(term)}\'.</h4>`;',
    "            }",
    "            for (let result of results.slice(0, 10)) {}",
    "        })());",
    "    }",
    '    searchBox.addEventListener("keydown", e => {',
    '        if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {',
    '            let focused = currentContent.querySelector(".search-result.focused");',
    "            if (!focused) {",
    '                currentContent.querySelector(".search-result").classList.add("focused");',
    "            } else if (false) {}",
    "        }",
    "    });",
    "</script></body></html>",
  ].join("\n");

  const patched = patchPythonSdkSearchHtml(sampleHtml);
  assert.notEqual(patched, sampleHtml);
  assert.ok(patched.includes(`const SEARCH_DEBOUNCE_MS = ${DEFAULT_SEARCH_DEBOUNCE_MS};`));
  assert.ok(patched.includes(`const results = search(term, ${DEFAULT_SEARCH_RESULT_LIMIT});`));
  assert.ok(
    patched.includes(
      'const totalMatches = typeof results.totalMatches === "number" ? results.totalMatches : results.length;',
    ),
  );
  assert.ok(patched.includes("scheduleInput();"));
  assert.ok(patched.includes("cancelScheduledInput();"));
  assert.equal(patchPythonSdkSearchHtml(patched), patched, "patching must be idempotent");

  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-patch-"));
  try {
    writeFileSync(path.join(fixture, "index.html"), "<!doctype html><html></html>");
    writeFileSync(path.join(fixture, "turboism.html"), sampleHtml);
    assert.equal(patchPythonSdkSearchPages(fixture), 1);
    assert.equal(patchPythonSdkSearchPages(fixture), 0);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }

  // Verify every committed Python SDK module HTML page (excluding index.html redirect) uses
  // the shared externalized pdoc-search-ui.js containing the debounced Top-K search patch.
  const pythonSdkDir = path.join(REPO_ROOT, "public", "api", "python-sdk");
  const sharedSearchUiPath = path.join(pythonSdkDir, "pdoc-search-ui.js");
  assert.ok(
    existsSync(sharedSearchUiPath),
    "Missing shared public/api/python-sdk/pdoc-search-ui.js",
  );
  const sharedSearchUi = readFileSync(sharedSearchUiPath, "utf8");
  assert.ok(
    sharedSearchUi.includes(`const SEARCH_DEBOUNCE_MS = ${DEFAULT_SEARCH_DEBOUNCE_MS};`),
    "Missing debounced search patch in pdoc-search-ui.js",
  );
  assert.ok(
    sharedSearchUi.includes(`const results = search(term, ${DEFAULT_SEARCH_RESULT_LIMIT});`),
    "Missing bounded Top-K search call in pdoc-search-ui.js",
  );
  assert.ok(
    sharedSearchUi.includes("totalMatches"),
    "Missing totalMatches handling in pdoc-search-ui.js",
  );
  assert.ok(
    sharedSearchUi.includes('getAttribute("data-pdoc-root")'),
    "Missing data-pdoc-root prefix resolution in pdoc-search-ui.js",
  );

  const htmlFiles = [];
  const collectHtml = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) collectHtml(fullPath);
      else if (entry.isFile() && entry.name.endsWith(".html")) htmlFiles.push(fullPath);
    }
  };
  collectHtml(pythonSdkDir);

  let modulePages = 0;
  for (const file of htmlFiles) {
    if (path.relative(pythonSdkDir, file) === "index.html") continue;
    modulePages += 1;
    const html = readFileSync(file, "utf8");
    const relDir = path.relative(path.dirname(file), pythonSdkDir).split(path.sep).join("/");
    const expectedPrefix = relDir ? `${relDir}/` : "";
    const expectedTag = `<script data-turboism-pdoc-search src="${expectedPrefix}pdoc-search-ui.js" data-pdoc-root="${expectedPrefix}" defer></script>`;
    assert.ok(
      html.includes(expectedTag),
      `Missing externalized pdoc-search-ui.js tag (${expectedTag}) in ${file}`,
    );
    assert.doesNotMatch(
      html,
      /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?window\.pdocSearch[\s\S]*?<\/script>/i,
      `Inline pdoc search script should be externalized in ${file}`,
    );
  }
  const committedMeta = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "python-sdk-metadata.json"), "utf8"),
  );
  assert.equal(modulePages, committedMeta.moduleCount);
  assert.ok(modulePages >= 73);
});

test("externalizePdocSearchScript and externalizePythonSdkSearchPages unify depth prefixes idempotently and fail loudly on template drift", () => {
  const makeRawPdocHtml = (prefix) =>
    [
      '<!doctype html><html><head><title>mod</title></head><body><nav class="pdoc"><input type="search"></nav><main class="pdoc"></main><script>',
      '    const searchBox = document.querySelector(".pdoc input[type=search]");',
      '    searchBox.addEventListener("input", function () {',
      "        let url = new URL(window.location);",
      "        if (searchBox.value.trim()) {",
      '            url.hash = "";',
      '            url.searchParams.set("search", searchBox.value);',
      "        } else {",
      '            url.searchParams.delete("search");',
      "        }",
      '        history.replaceState("", "", url.toString());',
      "        onInput();",
      "    });",
      '    window.addEventListener("popstate", onInput);',
      "    async function initialize() {",
      '        const script = document.createElement("script");',
      "        script.onload = () => resolve(window.pdocSearch);",
      `        script.src = "${prefix}search.js";`,
      "    }",
      "    function onInput() {",
      "        setContent((() => {",
      "            const results = search(term);",
      "",
      "            let html;",
      "            if (results.length === 0) {",
      "                html = `No search results for '${escapeHTML(term)}'.`",
      "            } else {",
      '                html = `<h4>${results.length} search result${results.length > 1 ? "s" : ""} for \'${escapeHTML(term)}\'.</h4>`;',
      "            }",
      "            for (let result of results.slice(0, 10)) {",
      `                let url = \`${prefix}\${doc.modulename.replaceAll(".", "/")}.html\`;`,
      "            }",
      "        })());",
      "    }",
      '    searchBox.addEventListener("keydown", e => {',
      '        if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {',
      '            let focused = currentContent.querySelector(".search-result.focused");',
      "            if (!focused) {",
      '                currentContent.querySelector(".search-result").classList.add("focused");',
      "            } else if (false) {}",
      "        }",
      "    });",
      "</script></body></html>",
    ].join("\n");

  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-ext-"));
  try {
    mkdirSync(path.join(fixture, "turboism", "cubism", "service"), { recursive: true });
    const indexPath = path.join(fixture, "index.html");
    const rootPage = path.join(fixture, "turboism.html");
    const nestedPage = path.join(fixture, "turboism", "cubism", "service", "query.html");
    writeFileSync(
      indexPath,
      '<!doctype html><html><head><meta http-equiv="refresh" content="0; url=./turboism.html"/></head></html>',
    );
    writeFileSync(rootPage, makeRawPdocHtml(""));
    writeFileSync(nestedPage, makeRawPdocHtml("../../../"));

    assert.equal(externalizePythonSdkSearchPages(fixture), 2);
    const sharedJsPath = path.join(fixture, "pdoc-search-ui.js");
    assert.ok(existsSync(sharedJsPath));
    const sharedJs = readFileSync(sharedJsPath, "utf8");
    assert.ok(sharedJs.includes("script.src = `${pdocRoot}search.js`;"));
    assert.ok(
      sharedJs.includes('let url = `${pdocRoot}${doc.modulename.replaceAll(".", "/")}.html`;'),
    );
    assert.ok(sharedJs.includes(`const SEARCH_DEBOUNCE_MS = ${DEFAULT_SEARCH_DEBOUNCE_MS};`));
    assert.ok(sharedJs.includes(`const results = search(term, ${DEFAULT_SEARCH_RESULT_LIMIT});`));

    const rootHtml = readFileSync(rootPage, "utf8");
    const nestedHtml = readFileSync(nestedPage, "utf8");
    assert.ok(
      rootHtml.includes(
        '<script data-turboism-pdoc-search src="pdoc-search-ui.js" data-pdoc-root="" defer></script>',
      ),
    );
    assert.ok(
      nestedHtml.includes(
        '<script data-turboism-pdoc-search src="../../../pdoc-search-ui.js" data-pdoc-root="../../../" defer></script>',
      ),
    );

    // Second run must be strictly idempotent
    assert.equal(externalizePythonSdkSearchPages(fixture), 0);
    assert.equal(readFileSync(sharedJsPath, "utf8"), sharedJs);
    assert.equal(readFileSync(rootPage, "utf8"), rootHtml);
    assert.equal(readFileSync(nestedPage, "utf8"), nestedHtml);

    // Unrecognized inline pdoc search template must throw a readable error
    assert.throws(
      () =>
        externalizePdocSearchScript(
          '<!doctype html><html><body><script>window.pdocSearch; script.src = "custom.js";</script></body></html>',
          "../",
        ),
      /Unable to externalize pdoc inline search script/,
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
