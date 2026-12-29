import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const WORKFLOWS_DIR = path.join(REPO_ROOT, ".github", "workflows");

export function findInlineRunExpressions(content, filePath = "<workflow>") {
  const lines = content.split(/\r?\n/);
  const findings = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const match = raw.match(/^(\s*(?:-\s+)?)run\s*:(.*)$/);
    if (!match || raw.trimStart().startsWith("#")) {
      i += 1;
      continue;
    }

    const keyIndent = match[1].length;
    const valuePart = match[2].trim();

    if (/^[|>](?:[+-]\d*|\d*[+-]?)(?:\s+#.*)?$/.test(valuePart)) {
      i += 1;
      let blockIndent = null;
      while (i < lines.length) {
        const line = lines[i];
        if (line.trim() === "") {
          i += 1;
          continue;
        }
        const indent = line.length - line.trimStart().length;
        if (indent <= keyIndent) {
          break;
        }
        if (blockIndent === null) {
          blockIndent = indent;
        }
        if (indent < blockIndent) {
          break;
        }
        if (line.includes("${{")) {
          findings.push({ file: filePath, line: i + 1, text: line.trim() });
        }
        i += 1;
      }
      continue;
    }

    if (valuePart.includes("${{")) {
      findings.push({ file: filePath, line: i + 1, text: raw.trim() });
    }
    i += 1;
    while (i < lines.length) {
      const line = lines[i];
      if (line.trim() === "") {
        i += 1;
        continue;
      }
      const indent = line.length - line.trimStart().length;
      if (indent <= keyIndent) {
        break;
      }
      if (line.includes("${{")) {
        findings.push({ file: filePath, line: i + 1, text: line.trim() });
      }
      i += 1;
    }
  }

  return findings;
}

test("findInlineRunExpressions flags inline expressions in run blocks and allows env/if/with", () => {
  const unsafe = [
    "jobs:",
    "  deploy:",
    "    steps:",
    "      - name: Unsafe inline",
    '        run: echo "${{ steps.deploy.outputs.url }}"',
    "      - name: Unsafe block",
    "        run: |",
    "          set -euo pipefail",
    '          echo "${{ inputs.version }}"',
  ].join("\n");

  const findings = findInlineRunExpressions(unsafe, "fixture.yml");
  assert.equal(findings.length, 2);
  assert.equal(findings[0].line, 5);
  assert.equal(findings[1].line, 9);

  const safe = [
    "concurrency:",
    "  group: deploy-${{ github.ref }}",
    "jobs:",
    "  deploy:",
    "    if: ${{ github.ref == 'refs/heads/main' }}",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "        with:",
    "          ref: ${{ github.sha }}",
    "      - name: Safe step",
    "        env:",
    "          DEPLOYMENT_URL: ${{ steps.deploy.outputs.url }}",
    '        run: echo "$DEPLOYMENT_URL"',
  ].join("\n");

  assert.deepEqual(findInlineRunExpressions(safe, "safe.yml"), []);
});

test("GitHub Actions workflow run blocks contain zero inline ${{ expressions", () => {
  const workflowFiles = readdirSync(WORKFLOWS_DIR)
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .sort();
  assert.ok(workflowFiles.length > 0, "expected at least one workflow file");

  const offenses = [];
  for (const name of workflowFiles) {
    const content = readFileSync(path.join(WORKFLOWS_DIR, name), "utf8");
    offenses.push(...findInlineRunExpressions(content, `.github/workflows/${name}`));
  }

  assert.deepEqual(
    offenses,
    [],
    `Found inline \${{ ... }} expressions in workflow run: blocks:\n${offenses
      .map((item) => `  ${item.file}:${item.line}: ${item.text}`)
      .join("\n")}`,
  );
});

test("deploy.yml validates deployment_url as a single https:// URL and avoids workflow-level VERCEL_TOKEN", () => {
  const deployWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "deploy.yml"), "utf8");
  assert.match(deployWorkflow, /\^https:\/\/\[\^\[:space:\]\]\+\$/);
  const beforeJobs = deployWorkflow.split(/^jobs:/m)[0];
  assert.equal(
    beforeJobs.includes("VERCEL_TOKEN"),
    false,
    "VERCEL_TOKEN must not be exposed at workflow level",
  );
});

test("sync-sdk-docs.yml scopes SDK_SYNC_PR_TOKEN to the PR step env with github.token fallback", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");
  const beforeJobs = syncWorkflow.split(/^jobs:/m)[0];
  assert.equal(
    beforeJobs.includes("SDK_SYNC_PR_TOKEN"),
    false,
    "SDK_SYNC_PR_TOKEN must not be exposed before jobs:",
  );

  const prStepMatch = syncWorkflow.match(
    /-\s+name:\s+Open or update SDK sync pull request\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(prStepMatch, "expected Open or update SDK sync pull request step");

  const prStep = prStepMatch[1];
  const envSectionMatch = prStep.match(/\benv:\r?\n([\s\S]*?)\r?\n\s+run:/);
  assert.ok(envSectionMatch, "expected env: block before run: in PR step");

  const envSection = envSectionMatch[1];
  assert.match(
    envSection,
    /GH_TOKEN:\s+\$\{\{.*secrets\.SDK_SYNC_PR_TOKEN\s*\|\|\s*github\.token\s*\}\}/,
    "PR step env must declare GH_TOKEN with secrets.SDK_SYNC_PR_TOKEN || github.token fallback",
  );
  assert.match(
    envSection,
    /HAS_SDK_SYNC_PR_TOKEN:\s+\$\{\{\s*secrets\.SDK_SYNC_PR_TOKEN\s*!=\s*''\s*\}\}/,
    "PR step env must declare HAS_SDK_SYNC_PR_TOKEN",
  );
  assert.match(
    envSection,
    /GITHUB_REPOSITORY:\s+\$\{\{\s*github\.repository\s*\}\}/,
    "PR step env must declare GITHUB_REPOSITORY",
  );
});

test("sync-sdk-docs.yml stages docs-channels.json and guards PR creation permissions before git push", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");
  const prStepMatch = syncWorkflow.match(
    /-\s+name:\s+Open or update SDK sync pull request\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(prStepMatch, "expected Open or update SDK sync pull request step");

  const prStep = prStepMatch[1];
  const envSectionMatch = prStep.match(/\benv:\r?\n([\s\S]*?)\r?\n\s+run:/);
  assert.ok(envSectionMatch, "expected env: block before run: in PR step");
  assert.match(
    envSectionMatch[1],
    /ALLOW_DEFAULT_TOKEN_PR:\s+\$\{\{\s*vars\.SDK_SYNC_ALLOW_DEFAULT_TOKEN_PR\s*\}\}/,
    "PR step env must declare ALLOW_DEFAULT_TOKEN_PR from vars.SDK_SYNC_ALLOW_DEFAULT_TOKEN_PR",
  );

  const runSectionMatch = prStep.match(/\brun:\s*\|\r?\n([\s\S]*)$/);
  assert.ok(runSectionMatch, "expected run: | block in PR step");
  const runScript = runSectionMatch[1];

  const pathsMatch = runScript.match(/paths=\(([\s\S]*?)\)/);
  assert.ok(pathsMatch, "expected paths=(...) array in PR step");
  assert.match(
    pathsMatch[1],
    /^\s*docs-channels\.json\s*$/m,
    "paths=(...) must include docs-channels.json",
  );

  const prListIndex = runScript.indexOf('gh pr list --head "$branch" --state open');
  const guardIndex = runScript.indexOf(
    'if [ -z "$pr_number" ] && [ "$allow_default_token_pr" != "true" ]; then',
  );
  const gitCommitIndex = runScript.indexOf('git commit -m "$pr_title"');
  const gitPushIndex = runScript.indexOf(
    'git push --force-with-lease="refs/heads/${branch}:${remote_sha}" origin "$branch"',
  );

  assert.ok(prListIndex !== -1, "expected gh pr list check in PR step");
  assert.ok(guardIndex !== -1, "expected pre-push default token PR permission guard");
  assert.ok(gitCommitIndex !== -1, "expected git commit in PR step");
  assert.ok(gitPushIndex !== -1, "expected git push in PR step");
  assert.ok(
    prListIndex < guardIndex,
    "gh pr list must run before the pre-push PR permission guard",
  );
  assert.ok(guardIndex < gitCommitIndex, "pre-push PR permission guard must run before git commit");
  assert.ok(gitCommitIndex < gitPushIndex, "git commit must run before git push");

  assert.match(
    runScript,
    /if \[ -z "\$remote_sha" \]; then[\s\S]*?git push origin --delete "\$branch"/,
    "fallback cleanup must only delete remote branch when remote_sha was empty before push",
  );
});

test("sync-sdk-docs.yml runs local diff short-circuit and preflight credential checks before heavy builds", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");

  const beforeSteps = syncWorkflow.split(/^\s*steps:/m)[0];
  assert.equal(
    beforeSteps.includes("SDK_SYNC_PR_TOKEN"),
    false,
    "SDK_SYNC_PR_TOKEN must not be exposed at workflow or job level",
  );

  const targetsIndex = syncWorkflow.indexOf(
    "- name: Resolve approved Java Stable, Java Beta, and Python SDK targets",
  );
  const gateIndex = syncWorkflow.indexOf("- name: Decide whether SDK sync is required");
  const mintIndex = syncWorkflow.indexOf("- name: Mint GitHub App token for SDK sync PRs");
  const preflightIndex = syncWorkflow.indexOf("- name: Preflight verify SDK sync PR credentials");
  const checkoutStableIndex = syncWorkflow.indexOf(
    "- name: Check out immutable Java Stable SDK source",
  );
  const releaseCheckIndex = syncWorkflow.indexOf(
    "- name: Install dependencies and verify release checks",
  );

  assert.ok(targetsIndex !== -1, "expected target resolution step");
  assert.ok(gateIndex !== -1, "expected sync_gate short-circuit step");
  assert.ok(mintIndex !== -1, "expected GitHub App token minting step");
  assert.ok(preflightIndex !== -1, "expected preflight credential verification step");
  assert.ok(checkoutStableIndex !== -1, "expected Java Stable checkout step");
  assert.ok(releaseCheckIndex !== -1, "expected release:check step");

  assert.ok(targetsIndex < gateIndex, "targets step must precede sync_gate");
  assert.ok(gateIndex < mintIndex, "sync_gate must precede GitHub App token minting");
  assert.ok(mintIndex < preflightIndex, "token minting must precede preflight credential check");
  assert.ok(
    preflightIndex < checkoutStableIndex,
    "preflight credential check must run before cross-repo checkouts",
  );
  assert.ok(
    checkoutStableIndex < releaseCheckIndex,
    "cross-repo checkouts must precede release:check",
  );

  assert.match(syncWorkflow, /node scripts\/publish-sdk-api\.mjs check-local/);
  assert.match(syncWorkflow, /node scripts\/publish-sdk-api\.mjs check-beta/);
  assert.match(syncWorkflow, /node scripts\/publish-sdk-api\.mjs check-python/);

  const preflightStepMatch = syncWorkflow.match(
    /-\s+name:\s+Preflight verify SDK sync PR credentials\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(preflightStepMatch, "expected Preflight verify SDK sync PR credentials step");
  const preflightStep = preflightStepMatch[1];

  const envSectionMatch = preflightStep.match(/\benv:\r?\n([\s\S]*?)\r?\n\s+run:/);
  assert.ok(envSectionMatch, "expected env: block before run: in preflight step");
  const envSection = envSectionMatch[1];

  assert.match(
    envSection,
    /GH_TOKEN:\s+\$\{\{.*secrets\.SDK_SYNC_PR_TOKEN\s*\|\|\s*github\.token\s*\}\}/,
    "preflight step env must declare GH_TOKEN with secrets.SDK_SYNC_PR_TOKEN || github.token fallback",
  );
  assert.match(
    envSection,
    /HAS_SDK_SYNC_PR_TOKEN:\s+\$\{\{\s*secrets\.SDK_SYNC_PR_TOKEN\s*!=\s*''\s*\}\}/,
    "preflight step env must declare HAS_SDK_SYNC_PR_TOKEN",
  );
  assert.match(
    envSection,
    /ALLOW_DEFAULT_TOKEN_PR:\s+\$\{\{\s*vars\.SDK_SYNC_ALLOW_DEFAULT_TOKEN_PR\s*\}\}/,
    "preflight step env must declare ALLOW_DEFAULT_TOKEN_PR",
  );
  assert.match(
    envSection,
    /GITHUB_REPOSITORY:\s+\$\{\{\s*github\.repository\s*\}\}/,
    "preflight step env must declare GITHUB_REPOSITORY",
  );

  assert.match(
    preflightStep,
    /gh api "repos\/\$\{GITHUB_REPOSITORY\}"/,
    "preflight step must verify dedicated tokens against repos/${GITHUB_REPOSITORY}",
  );
  assert.match(
    preflightStep,
    /if \[ -z "\$OPEN_PR_NUMBER" \] && \[ "\$allow_default_token_pr" != "true" \]; then/,
    "preflight step must abort when falling back to github.token without an open PR or explicit opt-in",
  );
});

function extractSyncGateRunScript(syncWorkflow) {
  const gateStepMatch = syncWorkflow.match(
    /-\s+name:\s+Decide whether SDK sync is required\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(gateStepMatch, "expected Decide whether SDK sync is required step");
  const gateStep = gateStepMatch[1];

  const runSectionMatch = gateStep.match(/\brun:\s*\|\r?\n([\s\S]*)$/);
  assert.ok(runSectionMatch, "expected run: | block in sync_gate step");

  const lines = runSectionMatch[1].split(/\r?\n/);
  const nonEmptyIndents = lines
    .filter((line) => line.trim() !== "")
    .map((line) => line.length - line.trimStart().length);
  const minIndent = Math.min(...nonEmptyIndents);
  return lines.map((line) => (line.length >= minIndent ? line.slice(minIndent) : "")).join("\n");
}

function runSyncGateScenario({
  script,
  eventName,
  forceSync = "",
  stableChanged = "false",
  betaChanged = "false",
  pythonChanged = "false",
  javaVersion = "0.70.16",
  remoteSha = "",
  headSha = "d05302db00000000000000000000000000000000",
  prNumber = "",
}) {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "sync-gate-test-"));
  try {
    const binDir = path.join(tmpDir, "bin");
    const outputFile = path.join(tmpDir, "github-output.txt");
    const summaryFile = path.join(tmpDir, "github-summary.md");
    const gitStub = path.join(tmpDir, "git");
    const ghStub = path.join(tmpDir, "gh");

    writeFileSync(outputFile, "", "utf8");
    writeFileSync(summaryFile, "", "utf8");

    writeFileSync(
      gitStub,
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        'if [ "${1:-}" = "ls-remote" ]; then',
        '  if [ -n "${STUB_REMOTE_SHA:-}" ]; then',
        '    printf "%s\\trefs/heads/automation/sync-sdk-docs-%s\\n" "$STUB_REMOTE_SHA" "$JAVA_VERSION"',
        "  fi",
        "  exit 0",
        "fi",
        'if [ "${1:-}" = "rev-parse" ] && [ "${2:-}" = "HEAD" ]; then',
        '  printf "%s\\n" "$STUB_HEAD_SHA"',
        "  exit 0",
        "fi",
        'echo "unexpected git invocation: $*" >&2',
        "exit 1",
      ].join("\n"),
      "utf8",
    );
    chmodSync(gitStub, 0o755);

    writeFileSync(
      ghStub,
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        'if [ "${1:-}" = "pr" ] && [ "${2:-}" = "list" ]; then',
        '  if [ -n "${STUB_PR_NUMBER:-}" ]; then',
        '    printf "%s\\n" "$STUB_PR_NUMBER"',
        "  fi",
        "  exit 0",
        "fi",
        'echo "unexpected gh invocation: $*" >&2',
        "exit 1",
      ].join("\n"),
      "utf8",
    );
    chmodSync(ghStub, 0o755);

    const stdout = execFileSync("bash", ["-c", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${tmpDir}:${binDir}:${process.env.PATH ?? ""}`,
        EVENT_NAME: eventName,
        FORCE_SYNC: forceSync,
        STABLE_CHANGED: stableChanged,
        BETA_CHANGED: betaChanged,
        PYTHON_CHANGED: pythonChanged,
        JAVA_VERSION: javaVersion,
        GITHUB_OUTPUT: outputFile,
        GITHUB_STEP_SUMMARY: summaryFile,
        STUB_REMOTE_SHA: remoteSha,
        STUB_HEAD_SHA: headSha,
        STUB_PR_NUMBER: prNumber,
      },
    });

    const outputs = Object.fromEntries(
      readFileSync(outputFile, "utf8")
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const sep = line.indexOf("=");
          return [line.slice(0, sep), line.slice(sep + 1)];
        }),
    );
    const summary = readFileSync(summaryFile, "utf8");
    return { stdout, outputs, summary };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("sync-sdk-docs.yml sync_gate ignores stale orphaned branches when no SDK versions changed", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");
  const script = extractSyncGateRunScript(syncWorkflow);

  assert.doesNotMatch(
    script,
    /elif \[ "\$has_orphaned_branch" = "true" \]; then\s*\n\s*should_sync="true"/,
    "sync_gate must not bypass has_version_change via has_orphaned_branch",
  );
  assert.match(
    script,
    /::notice::/,
    "sync_gate must emit a ::notice:: when ignoring a stale remote branch",
  );

  const staleSha = "3e497cae00000000000000000000000000000000";

  // 1. Scheduled run with no version changes and a stale remote branch (no open PR) must skip.
  const scheduledStale = runSyncGateScenario({
    script,
    eventName: "schedule",
    remoteSha: staleSha,
  });
  assert.equal(scheduledStale.outputs.should_sync, "false");
  assert.equal(scheduledStale.outputs.branch, "automation/sync-sdk-docs-0.70.16");
  assert.match(scheduledStale.stdout, /::notice::.*automation\/sync-sdk-docs-0\.70\.16/);
  assert.match(scheduledStale.summary, /SDK Sync Skipped/);
  assert.match(scheduledStale.summary, /Stale remote branch.*automation\/sync-sdk-docs-0\.70\.16/);

  // 2. Manual dispatch with force_sync=false, no version changes, and stale branch must skip.
  const dispatchNoForce = runSyncGateScenario({
    script,
    eventName: "workflow_dispatch",
    forceSync: "false",
    remoteSha: staleSha,
  });
  assert.equal(dispatchNoForce.outputs.should_sync, "false");
  assert.match(dispatchNoForce.stdout, /::notice::.*automation\/sync-sdk-docs-0\.70\.16/);
  assert.match(dispatchNoForce.summary, /Stale remote branch/);

  // 3. Manual dispatch with force_sync=true must still run.
  const dispatchForce = runSyncGateScenario({
    script,
    eventName: "workflow_dispatch",
    forceSync: "true",
    remoteSha: staleSha,
  });
  assert.equal(dispatchForce.outputs.should_sync, "true");

  // 4. Scheduled run with a real SDK version change must still run.
  const scheduledVersionChange = runSyncGateScenario({
    script,
    eventName: "schedule",
    betaChanged: "true",
    remoteSha: staleSha,
  });
  assert.equal(scheduledVersionChange.outputs.should_sync, "true");
});

test("sync-sdk-docs.yml syncs channels, directory contract, MCP catalogs, and error codes before cleanup and release:check", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");

  const directoryCheckoutMatch = syncWorkflow.match(
    /-\s+name:\s+Check out plugin directory source\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(directoryCheckoutMatch, "expected plugin directory checkout step");
  const directoryCheckout = directoryCheckoutMatch[1];
  assert.match(
    directoryCheckout,
    /uses:\s+actions\/checkout@[0-9a-f]{40}/,
    "plugin directory checkout must pin a 40-char SHA",
  );
  assert.match(
    directoryCheckout,
    /repository:\s+turboism\/turboism-plugin-directory/,
    "plugin directory checkout must target turboism/turboism-plugin-directory",
  );
  assert.match(
    directoryCheckout,
    /path:\s+\.directory-source/,
    "plugin directory checkout must use .directory-source",
  );
  assert.match(
    directoryCheckout,
    /persist-credentials:\s+false/,
    "plugin directory checkout must set persist-credentials: false",
  );

  const installerIndex = syncWorkflow.indexOf(
    "node scripts/sync-installer-contract.mjs --source=.sdk-source",
  );
  const channelsIndex = syncWorkflow.indexOf("node scripts/sync-channels.mjs");
  const directoryContractIndex = syncWorkflow.indexOf(
    "node scripts/sync-directory-contract.mjs --source=.directory-source",
  );
  const stableMcpIndex = syncWorkflow.indexOf(
    "node scripts/sync-mcp-catalog.mjs --source-root=.sdk-source --channel=stable --stable-ref=HEAD",
  );
  const betaMcpIndex = syncWorkflow.indexOf(
    "node scripts/sync-mcp-catalog.mjs --source-root=.beta-sdk-source --channel=beta --beta-ref=HEAD",
  );
  const buildMcpIndex = syncWorkflow.indexOf("node scripts/build-mcp-catalog-index.mjs");
  const errorCodesSyncIndex = syncWorkflow.indexOf(
    "node scripts/sync-error-codes.mjs --source=.sdk-source",
  );
  const errorCodesDocsIndex = syncWorkflow.indexOf("node scripts/generate-error-codes-docs.mjs");
  const cleanupIndex = syncWorkflow.indexOf("- name: Clean temporary source checkouts");
  const releaseCheckIndex = syncWorkflow.indexOf("npm run release:check");

  assert.ok(installerIndex !== -1, "expected installer contract sync command");
  assert.ok(channelsIndex !== -1, "expected sync-channels.mjs command");
  assert.ok(directoryContractIndex !== -1, "expected sync-directory-contract.mjs command");
  assert.ok(stableMcpIndex !== -1, "expected stable sync-mcp-catalog.mjs command");
  assert.ok(betaMcpIndex !== -1, "expected beta sync-mcp-catalog.mjs command");
  assert.ok(buildMcpIndex !== -1, "expected build-mcp-catalog-index.mjs command");
  assert.ok(errorCodesSyncIndex !== -1, "expected sync-error-codes.mjs command");
  assert.ok(errorCodesDocsIndex !== -1, "expected generate-error-codes-docs.mjs command");
  assert.ok(cleanupIndex !== -1, "expected Clean temporary source checkouts step");
  assert.ok(releaseCheckIndex !== -1, "expected npm run release:check command");

  assert.ok(
    installerIndex < channelsIndex,
    "sync-channels.mjs must run after sync-installer-contract.mjs",
  );
  assert.ok(
    channelsIndex < stableMcpIndex,
    "sync-channels.mjs must run before sync-mcp-catalog.mjs",
  );
  assert.ok(
    stableMcpIndex < buildMcpIndex && betaMcpIndex < buildMcpIndex,
    "sync-mcp-catalog.mjs steps must run before build-mcp-catalog-index.mjs",
  );
  assert.ok(
    errorCodesSyncIndex < errorCodesDocsIndex,
    "sync-error-codes.mjs must run before generate-error-codes-docs.mjs",
  );
  assert.ok(
    directoryContractIndex < cleanupIndex &&
      stableMcpIndex < cleanupIndex &&
      betaMcpIndex < cleanupIndex &&
      buildMcpIndex < cleanupIndex &&
      errorCodesSyncIndex < cleanupIndex &&
      errorCodesDocsIndex < cleanupIndex,
    "all source-dependent sync steps must run before Clean temporary source checkouts",
  );
  assert.ok(
    channelsIndex < releaseCheckIndex && cleanupIndex < releaseCheckIndex,
    "sync-channels.mjs and cleanup must run before npm run release:check",
  );

  const betaMcpStepMatch = syncWorkflow.match(
    /-\s+name:\s+Sync Beta MCP catalog\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(betaMcpStepMatch, "expected Sync Beta MCP catalog step");
  assert.match(
    betaMcpStepMatch[1],
    /if:.*steps\.targets\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta MCP catalog sync must be guarded by steps.targets.outputs.beta_enabled == 'true'",
  );

  const cleanupStepMatch = syncWorkflow.match(
    /-\s+name:\s+Clean temporary source checkouts\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(cleanupStepMatch, "expected Clean temporary source checkouts step");
  assert.match(
    cleanupStepMatch[1],
    /\.directory-source/,
    "Clean temporary source checkouts must delete .directory-source",
  );

  const prStepMatch = syncWorkflow.match(
    /-\s+name:\s+Open or update SDK sync pull request\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(prStepMatch, "expected Open or update SDK sync pull request step");
  const pathsMatch = prStepMatch[1].match(/paths=\(([\s\S]*?)\)/);
  assert.ok(pathsMatch, "expected paths=(...) array in PR step");

  const expectedPaths = [
    "docs-channels.json",
    "lib/directory-contract/data.json",
    "lib/mcp/catalog-stable.json",
    "lib/mcp/catalog-beta.json",
    "lib/error-codes/data.json",
    "content/docs/stable/reference/error-codes.mdx",
    "content/docs/stable/reference/error-codes.zh.mdx",
    "content/docs/stable/reference/error-codes.ja.mdx",
    "content/docs/stable/reference/error-codes.ko.mdx",
  ];
  for (const expectedPath of expectedPaths) {
    const escaped = expectedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      pathsMatch[1],
      new RegExp(`^\\s*${escaped}\\s*$`, "m"),
      `paths=(...) must include ${expectedPath}`,
    );
  }
});

test("deploy.yml verifies error codes and Stable/Beta MCP catalog freshness with --check after sync-channels", () => {
  const deployWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "deploy.yml"), "utf8");

  const channelsIndex = deployWorkflow.indexOf("- name: Refresh documentation channel versions");
  const errorCodesCheckIndex = deployWorkflow.indexOf(
    "node scripts/sync-error-codes.mjs --source=.sdk-source --check",
  );
  const stableMcpCheckIndex = deployWorkflow.indexOf(
    "node scripts/sync-mcp-catalog.mjs --source-root=.sdk-source --channel=stable --stable-ref=HEAD --check",
  );
  const betaMcpCheckIndex = deployWorkflow.indexOf(
    "node scripts/sync-mcp-catalog.mjs --source-root=.beta-sdk-source --channel=beta --beta-ref=HEAD --check",
  );

  assert.ok(channelsIndex !== -1, "expected Refresh documentation channel versions step");
  assert.ok(errorCodesCheckIndex !== -1, "expected error codes --check step");
  assert.ok(stableMcpCheckIndex !== -1, "expected Stable MCP catalog --check step");
  assert.ok(betaMcpCheckIndex !== -1, "expected Beta MCP catalog --check step");

  assert.ok(
    channelsIndex < errorCodesCheckIndex &&
      channelsIndex < stableMcpCheckIndex &&
      channelsIndex < betaMcpCheckIndex,
    "freshness --check steps must run after Refresh documentation channel versions",
  );

  const betaMcpCheckStepMatch = deployWorkflow.match(
    /-\s+name:\s+Verify Beta MCP catalog freshness\r?\n([\s\S]*?)(?=\r?\n\s+-\s+name:|\s*$)/,
  );
  assert.ok(betaMcpCheckStepMatch, "expected Verify Beta MCP catalog freshness step");
  assert.match(
    betaMcpCheckStepMatch[1],
    /if:\s*steps\.sdk\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta MCP catalog freshness check must be guarded by steps.sdk.outputs.beta_enabled == 'true'",
  );
});
