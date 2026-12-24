import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import {
  KNOWN_EXCEPTIONS,
  SYNC_USAGE,
  buildSdkMetadata,
  classifyBlockers,
  isExactFilePattern,
  parseSyncArgs,
  validateSyncApprovals,
} from "../scripts/sync-sdk-api.mjs";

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
