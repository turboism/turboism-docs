import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  PYTHON_SYNC_USAGE,
  REQUIRED_ROOT_PYTHON_EXPORTS,
  buildLightweightPythonSearchScript,
  buildPdocArgs,
  buildPythonSdkMetadata,
  discoverPrivatePythonSubmodules,
  extractPdocSearchDocuments,
  parsePythonSyncArgs,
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
    assert.ok(pdocArgs.includes("--no-show-source"));
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("scanPythonDocsForBlockedContent blocks private _*.html pages and oversized search.js", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-py-scan-"));
  try {
    mkdirSync(path.join(fixture, "turboism"), { recursive: true });
    writeFileSync(path.join(fixture, "index.html"), "<html><body>ok</body></html>");
    writeFileSync(path.join(fixture, "turboism.html"), "<html><body>ok</body></html>");
    writeFileSync(path.join(fixture, "turboism", "_dispatch_table.html"), "<html></html>");
    writeFileSync(path.join(fixture, "turboism", "_runtime.html"), "<html></html>");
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
      overBudget.blockedMatches.some((match) => match.includes("search index exceeds size budget")),
    );

    rmSync(path.join(fixture, "turboism", "_dispatch_table.html"));
    rmSync(path.join(fixture, "turboism", "_runtime.html"));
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
          },
        },
        _isPrebuiltIndex: true,
      }) +
      ";",
    "// mirrored",
    "})();",
  ].join("\n");

  const extracted = extractPdocSearchDocuments(rawSearchJs);
  assert.equal(extracted.length, 4);

  const { script, modules, symbolCount } = buildLightweightPythonSearchScript(extracted);
  assert.deepEqual(modules, ["turboism.cubism.model", "turboism.plugin"]);
  assert.equal(symbolCount, 2);
  assert.doesNotMatch(script, /_runtime/);
  assert.doesNotMatch(script, /__init__/);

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
});

test("buildPythonSdkMetadata returns sorted public modules and committed python-sdk artifacts satisfy guards", () => {
  const meta = buildPythonSdkMetadata({
    version: "0.70.19-beta.1",
    tag: "v0.70.19-beta.1",
    commitSha: "2b475824707265681f384c9e9502f0c43e5097f5",
    modules: ["turboism.ui", "turboism._runtime", "turboism.action", "turboism.action"],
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

  assert.deepEqual(validatePythonRootExports(pythonSdkDir), []);

  const searchJs = readFileSync(path.join(pythonSdkDir, "search.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(searchJs, sandbox);
  for (const symbol of REQUIRED_ROOT_PYTHON_EXPORTS) {
    const hits = sandbox.window.pdocSearch(symbol);
    assert.ok(
      hits.some((hit) => hit.doc.fullname === `turboism.${symbol}`),
      `Expected committed search.js to match turboism.${symbol}`,
    );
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

    // Missing symbol from turboism.html + Java Javadoc leak
    const withoutAuthoring = REQUIRED_ROOT_PYTHON_EXPORTS.filter(
      (sym) => sym !== "authoring_transaction",
    )
      .map((sym) => `<section id="${sym}"></section>`)
      .join("");
    writeFileSync(
      path.join(fixture, "turboism.html"),
      `<html><body><main><p>Use dev.turboism.sdk.plugin.PluginContext.</p>${withoutAuthoring}</main></body></html>`,
    );
    // Missing symbol from search.js + private module leak
    const badSearchPayload = JSON.stringify({
      m: ["turboism", "turboism._runtime"],
      e: [
        ...REQUIRED_ROOT_PYTHON_EXPORTS.filter((sym) => sym !== "SdkFuture").map((sym) => [
          0,
          sym,
          1,
          "",
        ]),
        [1, "BridgeConnection", 1, ""],
      ],
    });
    writeFileSync(path.join(fixture, "search.js"), `const data = ${badSearchPayload};\n`);

    const errors = validatePythonRootExports(fixture);
    assert.ok(
      errors.some((msg) => msg.includes('Missing top-level export "authoring_transaction"')),
    );
    assert.ok(errors.some((msg) => msg.includes("dev.turboism.sdk.")));
    assert.ok(
      errors.some((msg) => msg.includes('Missing top-level search entry "turboism.SdkFuture"')),
    );
    assert.ok(
      errors.some((msg) => msg.includes("Private module leaked into search.js: turboism._runtime")),
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
