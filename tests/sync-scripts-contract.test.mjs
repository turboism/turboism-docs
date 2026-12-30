import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { assertCanonicalSourceRef } from "../scripts/sync-source-helpers.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const SYNC_MCP_SCRIPT = join(REPO_ROOT, "scripts", "sync-mcp-catalog.mjs");
const SYNC_ERROR_CODES_SCRIPT = join(REPO_ROOT, "scripts", "sync-error-codes.mjs");

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "turboism-sync-contract-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function writeFixtureFiles(rootDir, files) {
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = join(rootDir, relPath);
    mkdirSync(dirname(absPath), { recursive: true });
    writeFileSync(absPath, content, "utf8");
  }
}

function initGitFixture(rootDir, files, { tag } = {}) {
  mkdirSync(rootDir, { recursive: true });
  execFileSync("git", ["init"], { cwd: rootDir, stdio: "ignore" });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: rootDir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], {
    cwd: rootDir,
    stdio: "ignore",
  });
  writeFixtureFiles(rootDir, files);
  execFileSync("git", ["add", "."], { cwd: rootDir, stdio: "ignore" });
  execFileSync("git", ["commit", "-m", "fixture commit"], { cwd: rootDir, stdio: "ignore" });
  if (tag) {
    execFileSync("git", ["tag", tag], { cwd: rootDir, stdio: "ignore" });
  }
  const full = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: rootDir,
    encoding: "utf8",
  }).trim();
  return { full, short: full.slice(0, 9) };
}

function runNodeScript(scriptPath, args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.TURBOISM_SOURCE_ROOT;
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    env,
    encoding: "utf8",
  });
}

function createMcpFixtureFiles({ pluginVersion, toolName, toolDesc }) {
  const readmeEn = `---
version: ${pluginVersion}
---

## MCP Public Catalog

| Tool | Description |
| --- | --- |
| \`${toolName}\` | ${toolDesc} |

| Resource | Description |
| --- | --- |
| \`turboism://guides/overview\` | Overview guide (text/markdown). |

### Resource templates

- \`turboism://active/model/parameters/{parameterId}\`
`;

  const toolJava = `package dev.turboism.plugin.mcp;
public class ToolReg {
  void register() {
    registerTool("${toolName}", McpOperationEffect.READ);
  }
}
`;

  const promptJava = `package dev.turboism.plugin.mcp.domain.common;
public class McpPromptCatalog {
  private static PromptDef def() {
    return new PromptDef(
      "inspect_model",
      "Inspect the active model state.",
      List.of()
    );
  }
}
`;

  return {
    "plugins/mcp/README.md": readmeEn,
    "plugins/mcp/src/main/java/dev/turboism/plugin/mcp/ToolReg.java": toolJava,
    "plugins/mcp/src/main/java/dev/turboism/plugin/mcp/domain/common/McpPromptCatalog.java":
      promptJava,
  };
}

function createErrorCodesFixtureFiles({ includeShellLocalizer = false } = {}) {
  const files = {
    "runtime/src/main/java/dev/turboism/kernel/KernelReportSnapshotFactory.java": `package dev.turboism.kernel;
public class KernelReportSnapshotFactory {
  private static String stableFailureMessage(String code) {
    return switch (code) {
      case "PLUGIN_DESCRIPTOR_MISSING" -> "Plugin descriptor is missing.";
      case "DUPLICATE_PLUGIN_ID" -> "Duplicate plugin ID detected.";
      default -> "Unknown failure";
    };
  }
}
`,
    "runtime/src/main/java/dev/turboism/pluginmanagement/CoordinatedPluginUpdateService.java": `package dev.turboism.pluginmanagement;
public class CoordinatedPluginUpdateService {
  public static final String CODE_BUSY = "PLUGIN_INSTALL_BUSY";
  String fail() {
    return "PLUGIN_INSTALL_BUSY";
  }
}
`,
    "packaging/windows-installer/installer.nsi": `!define BAT_INTEGRATION_ATTENTION_EXIT_CODE 20
Function Check
  SetErrorLevel 2
FunctionEnd
`,
    "packaging/windows-installer/configure_turboism.ps1": `$script:InvalidArgsExitCode = 10
`,
  };

  if (includeShellLocalizer) {
    files["runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java"] =
      `package dev.turboism.shell;
import java.util.Optional;
public class ShellResultLocalizer {
  static Optional<String> formatStructuredCode(String code) {
    return switch (code) {
      case "PLUGIN_DESCRIPTOR_MISSING" -> Optional.of(i18n.text("error.plugin.descriptor.missing"));
      case CoordinatedPluginUpdateService.CODE_BUSY -> Optional.of(i18n.text("error.plugin.install.busy"));
      default -> Optional.empty();
    };
  }
}
`;
  }

  return files;
}

test("assertCanonicalSourceRef rejects HEAD variants and accepts release tags", () => {
  assert.equal(assertCanonicalSourceRef("v0.70.16"), "v0.70.16");
  assert.equal(assertCanonicalSourceRef("v0.70.19-beta.1"), "v0.70.19-beta.1");
  for (const invalid of ["", "   ", "HEAD", "head", "HEAD~1", "HEAD^", "HEAD@{0}"]) {
    assert.throws(() => assertCanonicalSourceRef(invalid, "--stable-ref"));
  }
});

test("sync-mcp-catalog.mjs fails closed on invalid --source-root and rejects HEAD sourceRef", () => {
  withTempDir((root) => {
    const validRepo = join(root, "valid-repo");
    initGitFixture(
      validRepo,
      createMcpFixtureFiles({
        pluginVersion: "0.68.24",
        toolName: "turboism.model.inspect",
        toolDesc: "Inspect active model state.",
      }),
    );

    const nonexistent = join(root, "does-not-exist");
    const invalidRootRun = runNodeScript(
      SYNC_MCP_SCRIPT,
      [`--source-root=${nonexistent}`, "--channel=stable", "--check"],
      { TURBOISM_SOURCE_ROOT: validRepo },
    );
    assert.notEqual(invalidRootRun.status, 0);
    assert.match(invalidRootRun.stderr, /Could not locate turboism\/Turboism Git repository/);

    const headRefRun = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${validRepo}`,
      "--channel=stable",
      "--stable-ref=HEAD",
      "--check",
    ]);
    assert.notEqual(headRefRun.status, 0);
    assert.match(headRefRun.stderr, /--stable-ref must be a canonical release ref/);

    const allChannelGitRefRun = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${validRepo}`,
      "--channel=all",
      "--git-ref=HEAD",
      "--check",
    ]);
    assert.notEqual(allChannelGitRefRun.status, 0);
    assert.match(allChannelGitRefRun.stderr, /--git-ref can only be used with a single --channel/);
  });
});

test("sync-mcp-catalog.mjs reads shallow HEAD via --git-ref=HEAD while recording canonical Stable and Beta sourceRef", () => {
  withTempDir((root) => {
    const stableRepo = join(root, "sdk-source");
    const stableCommit = initGitFixture(
      stableRepo,
      createMcpFixtureFiles({
        pluginVersion: "0.68.24",
        toolName: "turboism.model.inspect",
        toolDesc: "Inspect active model state.",
      }),
    );
    const betaRepo = join(root, "beta-sdk-source");
    const betaCommit = initGitFixture(
      betaRepo,
      createMcpFixtureFiles({
        pluginVersion: "0.68.30",
        toolName: "turboism.model_objects.read",
        toolDesc: "Read model objects.",
      }),
    );

    const stableOut = join(root, "catalog-stable.json");
    const betaOut = join(root, "catalog-beta.json");

    const syncStable = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${stableRepo}`,
      "--channel=stable",
      "--stable-ref=v0.70.16",
      "--git-ref=HEAD",
      `--output=${stableOut}`,
    ]);
    assert.equal(syncStable.status, 0, syncStable.stderr);
    const stableData = JSON.parse(readFileSync(stableOut, "utf8"));
    assert.equal(stableData.sourceRef, "v0.70.16");
    assert.equal(stableData.sourceCommit, stableCommit.short);
    assert.equal(stableData.sourceCommitFull, stableCommit.full);

    const checkStable = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${stableRepo}`,
      "--channel=stable",
      "--stable-ref=v0.70.16",
      "--git-ref=HEAD",
      `--output=${stableOut}`,
      "--check",
    ]);
    assert.equal(checkStable.status, 0, checkStable.stderr);

    // Drift detection must fail closed with the artifactLabel message.
    writeFileSync(stableOut, JSON.stringify({ ...stableData, sourceRef: "HEAD" }, null, 2) + "\n");
    const driftedStable = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${stableRepo}`,
      "--channel=stable",
      "--stable-ref=v0.70.16",
      "--git-ref=HEAD",
      `--output=${stableOut}`,
      "--check",
    ]);
    assert.notEqual(driftedStable.status, 0);
    assert.match(driftedStable.stderr, /MCP catalog \(stable\) is out of date:/);

    const syncBeta = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${betaRepo}`,
      "--channel=beta",
      "--beta-ref=v0.70.19-beta.1",
      "--git-ref=HEAD",
      `--output=${betaOut}`,
    ]);
    assert.equal(syncBeta.status, 0, syncBeta.stderr);
    const betaData = JSON.parse(readFileSync(betaOut, "utf8"));
    assert.equal(betaData.sourceRef, "v0.70.19-beta.1");
    assert.equal(betaData.sourceCommit, betaCommit.short);
    assert.equal(betaData.sourceCommitFull, betaCommit.full);

    const checkBeta = runNodeScript(SYNC_MCP_SCRIPT, [
      `--source-root=${betaRepo}`,
      "--channel=beta",
      "--beta-ref=v0.70.19-beta.1",
      "--git-ref=HEAD",
      `--output=${betaOut}`,
      "--check",
    ]);
    assert.equal(checkBeta.status, 0, checkBeta.stderr);
  });
});

test("sync-error-codes.mjs handles shallow baselines without ShellResultLocalizer.java and enforces strict checks with it", () => {
  withTempDir((root) => {
    // 1. Fail closed on invalid --source and reject --ref=HEAD
    const nonexistent = join(root, "missing-repo");
    const invalidSourceRun = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${nonexistent}`,
      "--channel=stable",
      "--check",
    ]);
    assert.notEqual(invalidSourceRun.status, 0);
    assert.match(invalidSourceRun.stderr, /Turboism Git repository not found/);

    // 2. Shallow baseline WITHOUT ShellResultLocalizer.java (like v0.70.16)
    const legacyRepo = join(root, "legacy-sdk-source");
    const legacyCommit = initGitFixture(
      legacyRepo,
      createErrorCodesFixtureFiles({ includeShellLocalizer: false }),
    );
    const legacyOut = join(root, "data-stable.json");
    const summaryFile = join(root, "step-summary.md");

    const headRefRun = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${legacyRepo}`,
      "--channel=stable",
      "--ref=HEAD",
      "--check",
    ]);
    assert.notEqual(headRefRun.status, 0);
    assert.match(headRefRun.stderr, /--ref must be a canonical release ref/);

    const legacySync = runNodeScript(
      SYNC_ERROR_CODES_SCRIPT,
      [
        `--source=${legacyRepo}`,
        "--channel=stable",
        "--ref=v0.70.16",
        "--git-ref=HEAD",
        `--output=${legacyOut}`,
      ],
      { GITHUB_STEP_SUMMARY: summaryFile },
    );
    assert.equal(legacySync.status, 0, legacySync.stderr);
    assert.match(legacySync.stdout, /ShellResultLocalizer\.java is not present/);
    assert.match(readFileSync(summaryFile, "utf8"), /ShellResultLocalizer\.java.*v0\.70\.16/);

    const legacyData = JSON.parse(readFileSync(legacyOut, "utf8"));
    assert.equal(legacyData.sourceRef, "v0.70.16");
    assert.equal(legacyData.sourceCommit, legacyCommit.short);
    assert.equal(legacyData.sourceFiles.shellResultLocalizer, undefined);
    assert.ok(legacyData.runtimeErrorCodes.some((entry) => entry.code === "PLUGIN_INSTALL_BUSY"));

    const legacyCheck = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${legacyRepo}`,
      "--channel=stable",
      "--ref=v0.70.16",
      "--git-ref=HEAD",
      `--output=${legacyOut}`,
      "--check",
    ]);
    assert.equal(legacyCheck.status, 0, legacyCheck.stderr);

    // 3. Future baseline WITH ShellResultLocalizer.java
    const modernRepo = join(root, "modern-sdk-source");
    initGitFixture(modernRepo, createErrorCodesFixtureFiles({ includeShellLocalizer: true }));
    const modernOut = join(root, "data-modern.json");

    const modernSync = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${modernRepo}`,
      "--channel=stable",
      "--ref=v0.71.0",
      "--git-ref=HEAD",
      `--output=${modernOut}`,
    ]);
    assert.equal(modernSync.status, 0, modernSync.stderr);
    assert.doesNotMatch(modernSync.stdout, /ShellResultLocalizer\.java is not present/);

    const modernData = JSON.parse(readFileSync(modernOut, "utf8"));
    assert.equal(modernData.sourceRef, "v0.71.0");
    assert.equal(
      modernData.sourceFiles.shellResultLocalizer,
      "runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java",
    );
    const busyEntry = modernData.runtimeErrorCodes.find(
      (entry) => entry.code === "PLUGIN_INSTALL_BUSY",
    );
    assert.equal(busyEntry?.i18nKey, "error.plugin.install.busy");

    const modernCheckOk = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${modernRepo}`,
      "--channel=stable",
      "--ref=v0.71.0",
      "--git-ref=HEAD",
      `--output=${modernOut}`,
      "--check",
    ]);
    assert.equal(modernCheckOk.status, 0, modernCheckOk.stderr);

    // Drift must fail closed with non-zero exit code.
    writeFileSync(
      modernOut,
      JSON.stringify({ ...modernData, runtimeErrorCodes: [] }, null, 2) + "\n",
    );
    const modernCheckDrift = runNodeScript(SYNC_ERROR_CODES_SCRIPT, [
      `--source=${modernRepo}`,
      "--channel=stable",
      "--ref=v0.71.0",
      "--git-ref=HEAD",
      `--output=${modernOut}`,
      "--check",
    ]);
    assert.notEqual(modernCheckDrift.status, 0);
    assert.match(modernCheckDrift.stderr, /Error codes catalog \(stable\) is out of date:/);
  });
});
