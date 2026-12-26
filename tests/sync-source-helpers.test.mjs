import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  assertExpectedFrameworkVersion,
  parseRequiredOptionValue,
  readGitCommit,
  readTurboismFrameworkVersion,
  resolveTurboismSourceRoot,
  writeOrCheckJsonArtifact,
} from "../scripts/sync-source-helpers.mjs";

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "turboism-sync-helpers-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function createFakeGradleRoot(rootDir) {
  mkdirSync(rootDir, { recursive: true });
  writeFileSync(join(rootDir, "gradlew"), "#!/bin/sh\n", "utf8");
  return rootDir;
}

test("parseRequiredOptionValue trims values and rejects empty input", () => {
  assert.equal(
    parseRequiredOptionValue("--expected-version= 0.70.18-beta.1 ", "--expected-version"),
    "0.70.18-beta.1",
  );
  assert.throws(
    () => parseRequiredOptionValue("--expected-version=", "--expected-version"),
    /--expected-version requires a non-empty value\./,
  );
  assert.throws(
    () => parseRequiredOptionValue("--output=   ", "--output"),
    /--output requires a non-empty value\./,
  );
});

test("resolveTurboismSourceRoot prioritizes explicit argument and fails closed when invalid", () => {
  withTempDir((root) => {
    const docsRoot = join(root, "workspace", "turboism-docs");
    mkdirSync(docsRoot, { recursive: true });
    const envSource = createFakeGradleRoot(join(root, "env-source"));
    const explicitValid = createFakeGradleRoot(join(root, "explicit-valid"));
    const explicitInvalid = join(root, "explicit-invalid");
    mkdirSync(explicitInvalid, { recursive: true });

    assert.equal(
      resolveTurboismSourceRoot({
        sourceArgument: explicitValid,
        docsRoot,
        env: { TURBOISM_SOURCE_ROOT: envSource },
      }),
      resolve(explicitValid),
    );

    // Invalid explicit path must not fall back to TURBOISM_SOURCE_ROOT or conventional dirs.
    assert.throws(
      () =>
        resolveTurboismSourceRoot({
          sourceArgument: explicitInvalid,
          docsRoot,
          env: { TURBOISM_SOURCE_ROOT: envSource },
          notFoundMessage: "Explicit root invalid.",
        }),
      /Explicit root invalid\./,
    );

    // Custom explicit validator preserves caller-specific error messages.
    assert.throws(
      () =>
        resolveTurboismSourceRoot({
          sourceArgument: explicitInvalid,
          docsRoot,
          env: { TURBOISM_SOURCE_ROOT: envSource },
          validateExplicitRoot: (resolved) => {
            throw new Error(`Missing required version boundaries file: ${resolved}`);
          },
        }),
      /Missing required version boundaries file:/,
    );
  });
});

test("resolveTurboismSourceRoot prefers TURBOISM_SOURCE_ROOT over extraCandidates and upward traversal", () => {
  withTempDir((root) => {
    const docsRoot = join(root, "workspace", "turboism-docs");
    mkdirSync(docsRoot, { recursive: true });
    const envSource = createFakeGradleRoot(join(root, "env-source"));
    const extraSource = createFakeGradleRoot(join(docsRoot, ".sdk-source"));
    createFakeGradleRoot(join(root, "workspace", "Turboism"));

    assert.equal(
      resolveTurboismSourceRoot({
        docsRoot,
        env: { TURBOISM_SOURCE_ROOT: envSource },
        extraCandidates: [extraSource],
      }),
      resolve(envSource),
    );

    assert.equal(
      resolveTurboismSourceRoot({
        docsRoot,
        env: {},
        extraCandidates: [extraSource],
      }),
      resolve(extraSource),
    );
  });
});

test("resolveTurboismSourceRoot probes Turboism and turboism upward from docsRoot", () => {
  withTempDir((root) => {
    const docsRoot = join(root, "a", "b", "turboism-docs");
    mkdirSync(docsRoot, { recursive: true });
    const lowerSource = createFakeGradleRoot(join(root, "a", "turboism"));

    assert.equal(
      resolveTurboismSourceRoot({
        docsRoot,
        env: {},
      }),
      resolve(lowerSource),
    );

    // Uppercase Turboism takes precedence over lowercase turboism at the same level.
    const upperSource = createFakeGradleRoot(join(root, "a", "Turboism"));
    assert.equal(
      resolveTurboismSourceRoot({
        docsRoot,
        env: {},
      }),
      resolve(upperSource),
    );
  });
});

test("readTurboismFrameworkVersion and assertExpectedFrameworkVersion validate exact and prerelease versions", () => {
  withTempDir((root) => {
    assert.throws(() => readTurboismFrameworkVersion(root), /Turboism version source is missing:/);

    const gradleDir = join(root, "gradle");
    mkdirSync(gradleDir, { recursive: true });
    const versionFile = join(gradleDir, "common-java.gradle.kts");

    writeFileSync(versionFile, "// no version assignment\n", "utf8");
    assert.throws(
      () => readTurboismFrameworkVersion(root),
      /Unable to read turboismFrameworkVersion from the source tree\./,
    );

    writeFileSync(
      versionFile,
      'rootProject.extra["turboismFrameworkVersion"] = "0.68.0"\n',
      "utf8",
    );
    const sourceVersion = readTurboismFrameworkVersion(root);
    assert.equal(sourceVersion, "0.68.0");

    assert.doesNotThrow(() => assertExpectedFrameworkVersion(undefined, sourceVersion));
    assert.doesNotThrow(() => assertExpectedFrameworkVersion("0.68.0", sourceVersion));
    assert.doesNotThrow(() => assertExpectedFrameworkVersion("0.68.0-beta.1", sourceVersion));

    assert.throws(
      () => assertExpectedFrameworkVersion("0.69.0", sourceVersion),
      /Expected version 0\.69\.0 does not match source version 0\.68\.0\./,
    );
    assert.throws(
      () =>
        assertExpectedFrameworkVersion("0.69.0-beta.1", sourceVersion, {
          sourceVersionLabel: "source base version",
        }),
      /Expected version 0\.69\.0-beta\.1 does not match source base version 0\.68\.0\./,
    );
  });
});

test("readGitCommit returns 9-char short hash and 40-char full hash from a git repository", () => {
  withTempDir((repoDir) => {
    execFileSync("git", ["init"], { cwd: repoDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: repoDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: repoDir,
      stdio: "ignore",
    });
    writeFileSync(join(repoDir, "README.md"), "test\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: repoDir, stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "init"], { cwd: repoDir, stdio: "ignore" });

    const { short, full } = readGitCommit(repoDir);
    assert.match(short, /^[0-9a-f]{9}$/);
    assert.match(full, /^[0-9a-f]{40}$/);
    assert.ok(full.startsWith(short));
  });
});

test("writeOrCheckJsonArtifact writes JSON and enforces --check missing and stale errors", () => {
  withTempDir((root) => {
    const outputPath = join(root, "nested", "artifact.json");
    const data = { format: "test/v1", count: 2 };
    const logs = [];
    const logger = { log: (message) => logs.push(message) };

    assert.throws(
      () =>
        writeOrCheckJsonArtifact({
          outputPath,
          data,
          check: true,
          artifactLabel: "Installer contract",
          syncCommand: "node scripts/sync-installer-contract.mjs",
          logger,
        }),
      /Installer contract file is missing:/,
    );

    const written = writeOrCheckJsonArtifact({
      outputPath,
      data,
      check: false,
      wroteMessage: "Wrote artifact",
      logger,
    });
    assert.equal(written.status, "written");
    assert.equal(readFileSync(outputPath, "utf8"), `${JSON.stringify(data, null, 2)}\n`);
    assert.deepEqual(logs, ["Wrote artifact"]);

    const checked = writeOrCheckJsonArtifact({
      outputPath,
      data,
      check: true,
      okMessage: "OK artifact",
      logger,
    });
    assert.equal(checked.status, "ok");
    assert.deepEqual(logs, ["Wrote artifact", "OK artifact"]);

    assert.throws(
      () =>
        writeOrCheckJsonArtifact({
          outputPath,
          data: { format: "test/v1", count: 3 },
          check: true,
          artifactLabel: "Compatibility data",
          syncCommand: "node scripts/sync-compatibility.mjs",
          logger,
        }),
      /Compatibility data is out of date:.*Run 'node scripts\/sync-compatibility\.mjs'\./,
    );
  });
});
