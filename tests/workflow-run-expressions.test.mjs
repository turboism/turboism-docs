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
  directoryChanged = "false",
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
        DIRECTORY_CHANGED: directoryChanged,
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

  // 5. Scheduled run with only plugin directory upstream change must run.
  const scheduledDirectoryChange = runSyncGateScenario({
    script,
    eventName: "schedule",
    stableChanged: "false",
    betaChanged: "false",
    pythonChanged: "false",
    directoryChanged: "true",
    remoteSha: staleSha,
  });
  assert.equal(scheduledDirectoryChange.outputs.should_sync, "true");
  assert.match(scheduledDirectoryChange.outputs.reason, /directory=true/);
});

function parseWorkflowSteps(workflowText) {
  const lines = workflowText.split(/\r?\n/);
  const steps = [];
  let current = null;
  let offset = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineStart = offset;
    offset += line.length + 1;

    const stepMatch = line.match(/^(\s*)-\s+name:\s+(.+?)\s*$/);
    if (stepMatch) {
      if (current) {
        steps.push(current);
      }
      current = {
        name: stepMatch[2],
        indent: stepMatch[1].length,
        index: lineStart,
        lines: [],
      };
      continue;
    }

    if (current) {
      const trimmed = line.trim();
      const lineIndent = line.length - line.trimStart().length;
      if (
        trimmed !== "" &&
        lineIndent <= current.indent &&
        !line.startsWith(`${" ".repeat(current.indent)}  `)
      ) {
        steps.push(current);
        current = null;
        continue;
      }
      current.lines.push(line);
    }
  }
  if (current) {
    steps.push(current);
  }

  return steps.map((step) => {
    const body = step.lines.join("\n");
    const propIndent = step.indent + 2;
    let ifExpr = "";
    const env = {};
    let run = "";

    for (let i = 0; i < step.lines.length; i += 1) {
      const line = step.lines[i];
      const indent = line.length - line.trimStart().length;
      if (indent !== propIndent) continue;

      const trimmed = line.trim();
      if (trimmed.startsWith("if:")) {
        ifExpr = trimmed.slice("if:".length).trim();
      } else if (trimmed === "env:") {
        for (let j = i + 1; j < step.lines.length; j += 1) {
          const sub = step.lines[j];
          if (sub.trim() === "") continue;
          const subIndent = sub.length - sub.trimStart().length;
          if (subIndent <= propIndent) break;
          const kv = sub.match(/^\s+([A-Z0-9_]+):\s*(.+?)\s*$/);
          if (kv) {
            env[kv[1]] = kv[2];
          }
        }
      } else if (trimmed.startsWith("run:")) {
        const rest = trimmed.slice("run:".length).trim();
        if (rest === "|") {
          const runLines = [];
          for (let j = i + 1; j < step.lines.length; j += 1) {
            const sub = step.lines[j];
            if (sub.trim() === "") {
              runLines.push("");
              continue;
            }
            const subIndent = sub.length - sub.trimStart().length;
            if (subIndent <= propIndent) break;
            runLines.push(sub.trim());
          }
          run = runLines.join("\n").trim();
        } else {
          run = rest;
        }
      }
    }

    return {
      name: step.name,
      index: step.index,
      body,
      ifExpr,
      env,
      run,
    };
  });
}

function getRequiredStep(steps, name) {
  const step = steps.find((entry) => entry.name === name);
  assert.ok(step, `expected workflow step "${name}"`);
  return step;
}

function extractNodeScriptCommandArgs(runText, scriptRelPath) {
  const lines = runText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith(`node ${scriptRelPath}`));
  assert.equal(
    lines.length,
    1,
    `expected exactly one invocation of "node ${scriptRelPath}", found ${lines.length} in:\n${runText}`,
  );
  const tokens = lines[0]
    .split(/\s+/)
    .slice(2)
    .map((token) => token.replace(/^"(.*)"$/, "$1").replace(/="(.*)"$/, "=$1"));
  return tokens;
}

test("sync-sdk-docs.yml syncs channels, directory contract, MCP catalogs, and error codes with canonical release refs", () => {
  const syncWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "sync-sdk-docs.yml"), "utf8");
  const steps = parseWorkflowSteps(syncWorkflow);

  const directoryTargetStep = getRequiredStep(
    steps,
    "Check plugin directory upstream HEAD against directory contract snapshot",
  );
  const syncGateStep = getRequiredStep(steps, "Decide whether SDK sync is required");
  assert.ok(
    directoryTargetStep.index < syncGateStep.index,
    "directory_target check must run before sync_gate",
  );
  assert.equal(
    syncGateStep.env.DIRECTORY_CHANGED,
    "${{ steps.directory_target.outputs.directory_changed }}",
  );

  const directoryCheckout = getRequiredStep(steps, "Check out plugin directory source");
  assert.match(
    directoryCheckout.body,
    /uses:\s+actions\/checkout@[0-9a-f]{40}/,
    "plugin directory checkout must pin a 40-char SHA",
  );
  assert.match(
    directoryCheckout.body,
    /repository:\s+turboism\/turboism-plugin-directory/,
    "plugin directory checkout must target turboism/turboism-plugin-directory",
  );
  assert.match(
    directoryCheckout.body,
    /path:\s+\.directory-source/,
    "plugin directory checkout must use .directory-source",
  );
  assert.match(
    directoryCheckout.body,
    /persist-credentials:\s+false/,
    "plugin directory checkout must set persist-credentials: false",
  );

  const installerStep = getRequiredStep(steps, "Sync installer contract data");
  const channelsStep = getRequiredStep(steps, "Sync documentation channel versions");
  const directoryContractStep = getRequiredStep(steps, "Sync plugin directory contract data");
  const stableMcpStep = getRequiredStep(steps, "Sync Stable MCP catalog");
  const betaMcpStep = getRequiredStep(steps, "Sync Beta MCP catalog");
  const buildMcpStep = getRequiredStep(steps, "Build MCP catalog index");
  const stableErrorCodesStep = getRequiredStep(
    steps,
    "Sync Stable error codes data and reference docs",
  );
  const betaErrorCodesStep = getRequiredStep(
    steps,
    "Sync Beta error codes data and reference docs",
  );
  const cleanupStep = getRequiredStep(steps, "Clean temporary source checkouts");
  const releaseCheckStep = getRequiredStep(steps, "Install dependencies and verify release checks");

  assert.ok(
    installerStep.index < channelsStep.index,
    "sync-channels.mjs must run after sync-installer-contract.mjs",
  );
  assert.ok(
    channelsStep.index < stableMcpStep.index,
    "sync-channels.mjs must run before sync-mcp-catalog.mjs",
  );
  assert.ok(
    stableMcpStep.index < buildMcpStep.index && betaMcpStep.index < buildMcpStep.index,
    "sync-mcp-catalog.mjs steps must run before build-mcp-catalog-index.mjs",
  );
  assert.ok(
    directoryContractStep.index < cleanupStep.index &&
      stableMcpStep.index < cleanupStep.index &&
      betaMcpStep.index < cleanupStep.index &&
      buildMcpStep.index < cleanupStep.index &&
      stableErrorCodesStep.index < cleanupStep.index &&
      betaErrorCodesStep.index < cleanupStep.index,
    "all source-dependent sync steps must run before Clean temporary source checkouts",
  );
  assert.ok(
    channelsStep.index < releaseCheckStep.index && cleanupStep.index < releaseCheckStep.index,
    "sync-channels.mjs and cleanup must run before npm run release:check",
  );

  // Stable MCP catalog contract
  assert.equal(stableMcpStep.env.JAVA_VERSION, "${{ steps.targets.outputs.version }}");
  const stableMcpArgs = extractNodeScriptCommandArgs(
    stableMcpStep.run,
    "scripts/sync-mcp-catalog.mjs",
  );
  assert.deepEqual(stableMcpArgs, [
    "--source-root=.sdk-source",
    "--channel=stable",
    "--stable-ref=v$JAVA_VERSION",
    "--git-ref=HEAD",
  ]);

  // Beta MCP catalog contract
  assert.match(
    betaMcpStep.ifExpr,
    /steps\.targets\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta MCP catalog sync must be guarded by steps.targets.outputs.beta_enabled == 'true'",
  );
  assert.equal(betaMcpStep.env.BETA_VERSION, "${{ steps.targets.outputs.beta_version }}");
  const betaMcpArgs = extractNodeScriptCommandArgs(betaMcpStep.run, "scripts/sync-mcp-catalog.mjs");
  assert.deepEqual(betaMcpArgs, [
    "--source-root=.beta-sdk-source",
    "--channel=beta",
    "--beta-ref=v$BETA_VERSION",
    "--git-ref=HEAD",
  ]);

  // Stable error codes contract
  assert.equal(stableErrorCodesStep.env.JAVA_VERSION, "${{ steps.targets.outputs.version }}");
  const stableErrorSyncArgs = extractNodeScriptCommandArgs(
    stableErrorCodesStep.run,
    "scripts/sync-error-codes.mjs",
  );
  assert.deepEqual(stableErrorSyncArgs, [
    "--source=.sdk-source",
    "--channel=stable",
    "--ref=v$JAVA_VERSION",
    "--git-ref=HEAD",
  ]);
  const stableErrorDocsArgs = extractNodeScriptCommandArgs(
    stableErrorCodesStep.run,
    "scripts/generate-error-codes-docs.mjs",
  );
  assert.deepEqual(stableErrorDocsArgs, ["--channel=stable"]);
  assert.ok(
    stableErrorCodesStep.run.indexOf("scripts/sync-error-codes.mjs") <
      stableErrorCodesStep.run.indexOf("scripts/generate-error-codes-docs.mjs"),
    "sync-error-codes.mjs must run before generate-error-codes-docs.mjs for Stable",
  );

  // Beta error codes contract
  assert.match(
    betaErrorCodesStep.ifExpr,
    /steps\.targets\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta error codes sync must be guarded by steps.targets.outputs.beta_enabled == 'true'",
  );
  assert.equal(betaErrorCodesStep.env.BETA_VERSION, "${{ steps.targets.outputs.beta_version }}");
  const betaErrorSyncArgs = extractNodeScriptCommandArgs(
    betaErrorCodesStep.run,
    "scripts/sync-error-codes.mjs",
  );
  assert.deepEqual(betaErrorSyncArgs, [
    "--source=.beta-sdk-source",
    "--channel=beta",
    "--ref=v$BETA_VERSION",
    "--git-ref=HEAD",
  ]);
  const betaErrorDocsArgs = extractNodeScriptCommandArgs(
    betaErrorCodesStep.run,
    "scripts/generate-error-codes-docs.mjs",
  );
  assert.deepEqual(betaErrorDocsArgs, ["--channel=beta"]);
  assert.ok(
    betaErrorCodesStep.run.indexOf("scripts/sync-error-codes.mjs") <
      betaErrorCodesStep.run.indexOf("scripts/generate-error-codes-docs.mjs"),
    "sync-error-codes.mjs must run before generate-error-codes-docs.mjs for Beta",
  );

  assert.doesNotMatch(
    syncWorkflow,
    /--(?:stable-ref|beta-ref|ref)=HEAD\b/,
    "sync-sdk-docs.yml must never pass HEAD as a canonical metadata sourceRef",
  );

  assert.match(
    cleanupStep.run,
    /\.directory-source/,
    "Clean temporary source checkouts must delete .directory-source",
  );

  const prStep = getRequiredStep(steps, "Open or update SDK sync pull request");
  const pathsMatch = prStep.body.match(/paths=\(([\s\S]*?)\)/);
  assert.ok(pathsMatch, "expected paths=(...) array in PR step");

  const expectedPaths = [
    "docs-channels.json",
    "lib/directory-contract/data.json",
    "lib/mcp/catalog-stable.json",
    "lib/mcp/catalog-beta.json",
    "lib/error-codes/data-stable.json",
    "lib/error-codes/data-beta.json",
    "content/docs/stable/reference/error-codes.mdx",
    "content/docs/stable/reference/error-codes.zh.mdx",
    "content/docs/stable/reference/error-codes.ja.mdx",
    "content/docs/stable/reference/error-codes.ko.mdx",
    "content/docs/beta/reference/error-codes.mdx",
    "content/docs/beta/reference/error-codes.zh.mdx",
    "content/docs/beta/reference/error-codes.ja.mdx",
    "content/docs/beta/reference/error-codes.ko.mdx",
  ];
  for (const expectedPath of expectedPaths) {
    const escaped = expectedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      pathsMatch[1],
      new RegExp(`^\\s*${escaped}\\s*$`, "m"),
      `paths=(...) must include ${expectedPath}`,
    );
  }
  assert.doesNotMatch(
    pathsMatch[1],
    /^\s*lib\/error-codes\/data\.json\s*$/m,
    "paths=(...) must not reference removed lib/error-codes/data.json",
  );
});

test("deploy.yml verifies Stable/Beta error codes and MCP catalogs with canonical release refs and --git-ref=HEAD", () => {
  const deployWorkflow = readFileSync(path.join(WORKFLOWS_DIR, "deploy.yml"), "utf8");
  const steps = parseWorkflowSteps(deployWorkflow);

  const channelsStep = getRequiredStep(steps, "Refresh documentation channel versions");
  const stableErrorCheck = getRequiredStep(steps, "Verify Stable error codes freshness");
  const betaErrorCheck = getRequiredStep(steps, "Verify Beta error codes freshness");
  const stableMcpCheck = getRequiredStep(steps, "Verify Stable MCP catalog freshness");
  const betaMcpCheck = getRequiredStep(steps, "Verify Beta MCP catalog freshness");

  assert.ok(
    channelsStep.index < stableErrorCheck.index &&
      channelsStep.index < betaErrorCheck.index &&
      channelsStep.index < stableMcpCheck.index &&
      channelsStep.index < betaMcpCheck.index,
    "freshness --check steps must run after Refresh documentation channel versions",
  );

  assert.equal(stableErrorCheck.env.RELEASE_VERSION, "${{ steps.sdk.outputs.version }}");
  assert.deepEqual(
    extractNodeScriptCommandArgs(stableErrorCheck.run, "scripts/sync-error-codes.mjs"),
    [
      "--source=.sdk-source",
      "--channel=stable",
      "--ref=v$RELEASE_VERSION",
      "--git-ref=HEAD",
      "--check",
    ],
  );

  assert.match(
    betaErrorCheck.ifExpr,
    /steps\.sdk\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta error codes freshness check must be guarded by steps.sdk.outputs.beta_enabled == 'true'",
  );
  assert.equal(betaErrorCheck.env.BETA_VERSION, "${{ steps.sdk.outputs.beta_version }}");
  assert.deepEqual(
    extractNodeScriptCommandArgs(betaErrorCheck.run, "scripts/sync-error-codes.mjs"),
    [
      "--source=.beta-sdk-source",
      "--channel=beta",
      "--ref=v$BETA_VERSION",
      "--git-ref=HEAD",
      "--check",
    ],
  );

  assert.equal(stableMcpCheck.env.RELEASE_VERSION, "${{ steps.sdk.outputs.version }}");
  assert.deepEqual(
    extractNodeScriptCommandArgs(stableMcpCheck.run, "scripts/sync-mcp-catalog.mjs"),
    [
      "--source-root=.sdk-source",
      "--channel=stable",
      "--stable-ref=v$RELEASE_VERSION",
      "--git-ref=HEAD",
      "--check",
    ],
  );

  assert.match(
    betaMcpCheck.ifExpr,
    /steps\.sdk\.outputs\.beta_enabled\s*==\s*'true'/,
    "Beta MCP catalog freshness check must be guarded by steps.sdk.outputs.beta_enabled == 'true'",
  );
  assert.equal(betaMcpCheck.env.BETA_VERSION, "${{ steps.sdk.outputs.beta_version }}");
  assert.deepEqual(extractNodeScriptCommandArgs(betaMcpCheck.run, "scripts/sync-mcp-catalog.mjs"), [
    "--source-root=.beta-sdk-source",
    "--channel=beta",
    "--beta-ref=v$BETA_VERSION",
    "--git-ref=HEAD",
    "--check",
  ]);

  const directoryCheckout = getRequiredStep(
    steps,
    "Check out plugin directory source for contract freshness check",
  );
  const directoryCheck = getRequiredStep(steps, "Verify plugin directory contract freshness");
  const directoryCleanup = getRequiredStep(steps, "Clean temporary plugin directory source");
  const buildReleaseStep = getRequiredStep(steps, "Build release");

  assert.match(
    directoryCheckout.body,
    /uses:\s+actions\/checkout@[0-9a-f]{40}/,
    "deploy.yml plugin directory checkout must pin a 40-char SHA",
  );
  assert.match(
    directoryCheckout.body,
    /repository:\s+turboism\/turboism-plugin-directory/,
    "deploy.yml plugin directory checkout must target turboism/turboism-plugin-directory",
  );
  assert.match(
    directoryCheckout.body,
    /path:\s+\.directory-source/,
    "deploy.yml plugin directory checkout must use .directory-source",
  );
  assert.match(
    directoryCheckout.body,
    /persist-credentials:\s+false/,
    "deploy.yml plugin directory checkout must set persist-credentials: false",
  );
  assert.deepEqual(
    extractNodeScriptCommandArgs(directoryCheck.run, "scripts/sync-directory-contract.mjs"),
    ["--source=.directory-source", "--check"],
  );
  assert.equal(directoryCleanup.ifExpr, "always()");
  assert.match(directoryCleanup.run, /rm\s+-rf\s+\.directory-source/);
  assert.ok(
    directoryCheckout.index < directoryCheck.index &&
      directoryCheck.index < directoryCleanup.index &&
      directoryCleanup.index < buildReleaseStep.index,
    "deploy.yml must checkout, verify, and clean .directory-source before Build release",
  );

  assert.doesNotMatch(
    deployWorkflow,
    /--(?:stable-ref|beta-ref|ref)=HEAD\b/,
    "deploy.yml must never pass HEAD as a canonical metadata sourceRef",
  );
});
