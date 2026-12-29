import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  CHANNELS,
  GITHUB_API_MAX_BUFFER,
  RELEASES_PER_PAGE,
  RELEASE_LIST_JQ,
  PYTHON_RELEASES_JQ_FILTER,
  buildGithubApiArgs,
  checkLocalChannelRelease,
  fetchGithubApi,
  fetchPublishedReleases,
  publicationTarget,
  needsPublication,
  validateLocalPublication,
  latestSuccessfulDeploymentSha,
  needsMainDeployment,
  shouldTriggerScheduledDeploy,
  pythonPublicationTarget,
  needsPythonPublication,
  validateLocalChannelTarget,
  validateLocalPythonMetadata,
  validateLocalPythonPublication,
  collectPublishedReleases,
  compareReleaseVersions,
  fetchPublishedReleasesPage,
  github,
  selectLatestPythonRelease,
  selectLatestBetaJavaRelease,
  betaJavaPublicationTarget,
  needsBetaJavaPublication,
  validateLocalBetaJavaPublication,
} from "../scripts/publish-sdk-api.mjs";
import { isTransientGradleMavenError, runGradleWithRetry } from "../scripts/sync-sdk-api.mjs";

const sha = "5e0f8b02cf644d9f35e836d9d9712af21422434e";
const policy = {
  repository: "turboism/Turboism",
  channel: "stable",
  approvalScope: "published-stable-releases",
  approvedPublicSurface: true,
  approvedPreviewSurface: true,
  approvedKnownExceptions: true,
};
const release = { tag_name: "v0.67.4", draft: false, prerelease: false };

test("binds publication to the exact published stable source and version", () => {
  assert.deepEqual(publicationTarget(policy, release, sha), {
    repository: "turboism/Turboism",
    tag: "v0.67.4",
    version: "0.67.4",
    sourceRevision: sha,
  });
});

test("standing approval permits new published Stable releases without a per-version pin", () => {
  assert.equal(
    publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "a".repeat(40)).version,
    "0.68.0",
  );
});

test("rejects drafts, prereleases, moving refs and malformed tags", () => {
  for (const candidate of [
    { ...release, draft: true },
    { ...release, prerelease: true },
    { ...release, tag_name: "v0.68.1-beta.10" },
    { ...release, tag_name: "main" },
  ]) {
    assert.throws(() => publicationTarget(policy, candidate, sha), /published stable release/);
  }
  assert.throws(() => publicationTarget(policy, release, "main"), /full source commit/);
});

test("requires all three explicit approvals without truthy coercion", () => {
  for (const key of [
    "approvedPublicSurface",
    "approvedPreviewSurface",
    "approvedKnownExceptions",
  ]) {
    for (const value of [false, undefined, "true"]) {
      assert.throws(() => publicationTarget({ ...policy, [key]: value }, release, sha), /explicit/);
    }
  }
});

test("rejects another repository or an unreviewed channel", () => {
  assert.throws(
    () => publicationTarget({ ...policy, repository: "other/repo" }, release, sha),
    /stable release feed/,
  );
  assert.throws(
    () => publicationTarget({ ...policy, channel: "beta" }, release, sha),
    /stable release feed/,
  );
  assert.throws(
    () => publicationTarget({ ...policy, approvalScope: "all-branches" }, release, sha),
    /stable release feed/,
  );
});

test("skips an unchanged deployment and retries missing or older published output", () => {
  const target = publicationTarget(policy, release, sha);
  assert.equal(needsPublication(target, null), true);
  assert.equal(needsPublication(target, target), false);
  assert.equal(
    needsPublication(
      publicationTarget(policy, { ...release, tag_name: "v0.67.5" }, "b".repeat(40)),
      target,
    ),
    true,
  );
  assert.equal(
    needsPublication(
      publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "b".repeat(40)),
      target,
    ),
    true,
  );
});

test("refuses a production downgrade, a moved tag or malformed deployed identity", () => {
  const target = publicationTarget(policy, release, sha);
  const newer = publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "b".repeat(40));
  assert.throws(() => needsPublication(target, newer), /downgrade/);
  assert.throws(
    () => needsPublication({ ...target, sourceRevision: "b".repeat(40) }, target),
    /tag moved/,
  );
  assert.throws(() => needsPublication(target, { version: "0.67.4" }), /Invalid production/);
});

const pythonSha = "5195a3561c241925f0b5b7eadb1bd7e480455c44";
const dualChannelPolicy = {
  ...policy,
  python: {
    repository: "turboism/Turboism",
    channel: "beta",
    approvalScope: "pinned-prerelease-or-stable",
    pinnedTag: "v0.70.17-beta.3",
    approvedPublicSurface: true,
  },
};
const betaRelease = { tag_name: "v0.70.17-beta.3", draft: false, prerelease: true };

test("python channel accepts explicitly pinned beta prerelease without weakening Java stable gate", () => {
  assert.deepEqual(pythonPublicationTarget(dualChannelPolicy, betaRelease, pythonSha), {
    repository: "turboism/Turboism",
    channel: "beta",
    tag: "v0.70.17-beta.3",
    version: "0.70.17-beta.3",
    sourceRevision: pythonSha,
  });
  assert.throws(
    () => publicationTarget(dualChannelPolicy, betaRelease, pythonSha),
    /published stable release/,
  );
});

test("python channel also accepts published stable releases", () => {
  const stableRelease = { tag_name: "v0.70.17", draft: false, prerelease: false };
  assert.deepEqual(pythonPublicationTarget(dualChannelPolicy, stableRelease, pythonSha), {
    repository: "turboism/Turboism",
    channel: "stable",
    tag: "v0.70.17",
    version: "0.70.17",
    sourceRevision: pythonSha,
  });
});

test("python channel rejects drafts, unpinned prereleases, missing approvals, and invalid policies", () => {
  assert.throws(
    () => pythonPublicationTarget(dualChannelPolicy, { ...betaRelease, draft: true }, pythonSha),
    /non-draft/,
  );
  assert.throws(
    () =>
      pythonPublicationTarget(
        dualChannelPolicy,
        { ...betaRelease, tag_name: "v0.70.17-beta.4" },
        pythonSha,
      ),
    /pinned beta prerelease/,
  );
  assert.throws(
    () =>
      pythonPublicationTarget(
        {
          ...dualChannelPolicy,
          python: { ...dualChannelPolicy.python, approvedPublicSurface: false },
        },
        betaRelease,
        pythonSha,
      ),
    /explicit approvedPublicSurface/,
  );
  assert.throws(
    () => pythonPublicationTarget(policy, betaRelease, pythonSha),
    /explicit Turboism python channel policy/,
  );
});

test("needsPythonPublication detects missing, updated, unchanged, and moved-tag states", () => {
  const target = pythonPublicationTarget(dualChannelPolicy, betaRelease, pythonSha);
  assert.equal(needsPythonPublication(target, null), true);
  assert.equal(needsPythonPublication(target, target), false);
  const next = pythonPublicationTarget(
    dualChannelPolicy,
    { tag_name: "v0.70.17", draft: false, prerelease: false },
    "c".repeat(40),
  );
  assert.equal(needsPythonPublication(next, target), true);
  assert.throws(
    () => needsPythonPublication({ ...target, sourceRevision: "d".repeat(40) }, target),
    /tag moved/,
  );
  assert.throws(() => needsPythonPublication(target, next), /downgrade/);
});

const latestPythonPolicy = {
  ...policy,
  python: {
    repository: "turboism/Turboism",
    channel: "beta",
    approvalScope: "latest-prerelease-or-stable",
    approvedPublicSurface: true,
  },
};

test("compareReleaseVersions orders beta.10 above beta.3 and stable above beta", () => {
  assert.ok(compareReleaseVersions("0.70.17-beta.10", "0.70.17-beta.3") > 0);
  assert.ok(compareReleaseVersions("0.70.17", "0.70.17-beta.10") > 0);
  assert.ok(compareReleaseVersions("0.70.18-beta.1", "0.70.17") > 0);
  assert.equal(compareReleaseVersions("0.70.17-beta.3", "0.70.17-beta.3"), 0);
  assert.throws(() => compareReleaseVersions("0.70.17-beta.01", "0.70.17"), /leading zero/);
});

test("latest-prerelease-or-stable selects highest published beta or stable while excluding drafts and nightly", () => {
  const releases = [
    { tag_name: "v0.70.17-beta.3", draft: false, prerelease: true },
    { tag_name: "v0.70.17-beta.10", draft: false, prerelease: true },
    { tag_name: "v0.70.18-beta.1", draft: true, prerelease: true },
    { tag_name: "v0.70.19-0.nightly.4", draft: false, prerelease: true },
    { tag_name: "v0.70.16", draft: false, prerelease: false },
  ];
  assert.equal(
    selectLatestPythonRelease(latestPythonPolicy, releases).tag_name,
    "v0.70.17-beta.10",
  );

  const withStable = [...releases, { tag_name: "v0.70.17", draft: false, prerelease: false }];
  assert.equal(selectLatestPythonRelease(latestPythonPolicy, withStable).tag_name, "v0.70.17");

  assert.throws(
    () =>
      pythonPublicationTarget(
        latestPythonPolicy,
        { tag_name: "v0.70.19-0.nightly.4", draft: false, prerelease: true },
        pythonSha,
      ),
    /non-nightly beta prerelease/,
  );
  assert.throws(
    () =>
      selectLatestPythonRelease(latestPythonPolicy, [
        { tag_name: "v0.70.19-0.nightly.4", draft: false, prerelease: true },
      ]),
    /No eligible published release/,
  );
});

test("repository sdk-publication.json keeps Java stable-only while enabling Python latest-prerelease-or-stable", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const actualPolicy = JSON.parse(readFileSync(join(repoRoot, "sdk-publication.json"), "utf8"));
  assert.equal(actualPolicy.channel, "stable");
  assert.equal(actualPolicy.approvalScope, "published-stable-releases");
  assert.equal(actualPolicy.python.channel, "beta");
  assert.equal(actualPolicy.python.approvalScope, "latest-prerelease-or-stable");
  assert.equal("pinnedTag" in actualPolicy.python, false);
  assert.equal(actualPolicy.python.approvedPublicSurface, true);
  assert.equal(
    pythonPublicationTarget(
      actualPolicy,
      { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
      pythonSha,
    ).tag,
    "v0.70.18-beta.1",
  );
  assert.throws(
    () =>
      publicationTarget(
        actualPolicy,
        { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
        pythonSha,
      ),
    /published stable release/,
  );
});

test("collectPublishedReleases paginates beyond the first GitHub releases page", () => {
  const pages = {
    1: Array.from({ length: 100 }, (_, index) => ({ tag_name: `v0.70.${index}-beta.1` })),
    2: [{ tag_name: "v0.70.16", draft: false, prerelease: false }],
  };
  const requestedPages = [];
  const releases = collectPublishedReleases((page) => {
    requestedPages.push(page);
    return pages[page] ?? [];
  });
  assert.deepEqual(requestedPages, [1, 2]);
  assert.equal(releases.length, 101);
  assert.equal(releases.at(-1).tag_name, "v0.70.16");
  assert.throws(
    () => collectPublishedReleases(() => Array.from({ length: 2 }), { perPage: 2, maxPages: 1 }),
    /exceeded 1 pages/,
  );
});

test("github passes explicit maxBuffer and optional --jq filter to gh api", () => {
  const calls = [];
  const fakeExec = (file, args, options) => {
    calls.push({ file, args, options });
    return JSON.stringify({ tag_name: "v0.70.16", draft: false, prerelease: false });
  };

  assert.ok(GITHUB_API_MAX_BUFFER >= 16 * 1024 * 1024);

  const plain = github("repos/turboism/Turboism/releases/latest", { exec: fakeExec });
  assert.equal(plain.tag_name, "v0.70.16");
  assert.deepEqual(calls[0], {
    file: "gh",
    args: ["api", "repos/turboism/Turboism/releases/latest"],
    options: { encoding: "utf8", maxBuffer: GITHUB_API_MAX_BUFFER },
  });

  github("repos/turboism/Turboism/releases?per_page=100&page=1", {
    jq: PYTHON_RELEASES_JQ_FILTER,
    exec: fakeExec,
  });
  assert.deepEqual(calls[1], {
    file: "gh",
    args: [
      "api",
      "repos/turboism/Turboism/releases?per_page=100&page=1",
      "--jq",
      PYTHON_RELEASES_JQ_FILTER,
    ],
    options: { encoding: "utf8", maxBuffer: GITHUB_API_MAX_BUFFER },
  });
});

test("fetchPublishedReleasesPage projects only tag_name, draft, and prerelease with maxBuffer", () => {
  const calls = [];
  const pages = {
    1: Array.from({ length: 100 }, (_, index) => ({
      tag_name: `v0.70.${index}-beta.1`,
      draft: false,
      prerelease: true,
    })),
    2: [{ tag_name: "v0.70.16", draft: false, prerelease: false }],
  };
  const fakeExec = (file, args, options) => {
    calls.push({ file, args, options });
    const pageMatch = /[?&]page=(\d+)/.exec(args[1]);
    const page = Number(pageMatch?.[1] ?? 1);
    return JSON.stringify(pages[page] ?? []);
  };

  assert.equal(PYTHON_RELEASES_JQ_FILTER, "[.[] | {tag_name, draft, prerelease}]");

  const releases = collectPublishedReleases((page) =>
    fetchPublishedReleasesPage(page, { exec: fakeExec }),
  );
  assert.equal(releases.length, 101);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], {
    file: "gh",
    args: [
      "api",
      `repos/turboism/Turboism/releases?per_page=${RELEASES_PER_PAGE}&page=1`,
      "--jq",
      "[.[] | {tag_name, draft, prerelease}]",
    ],
    options: { encoding: "utf8", maxBuffer: GITHUB_API_MAX_BUFFER },
  });
  assert.deepEqual(calls[1], {
    file: "gh",
    args: [
      "api",
      `repos/turboism/Turboism/releases?per_page=${RELEASES_PER_PAGE}&page=2`,
      "--jq",
      "[.[] | {tag_name, draft, prerelease}]",
    ],
    options: { encoding: "utf8", maxBuffer: GITHUB_API_MAX_BUFFER },
  });
});

test("validateLocalPublication enforces exact match between cached publication.json and resolved target", () => {
  const target = publicationTarget(policy, release, sha);
  assert.doesNotThrow(() => validateLocalPublication(target, { ...target }));
  assert.throws(() => validateLocalPublication(target, null), /Missing or invalid/);
  assert.throws(
    () => validateLocalPublication(target, { ...target, sourceRevision: "b".repeat(40) }),
    /does not match resolved target/,
  );
  assert.throws(
    () => validateLocalPublication(target, { ...target, tag: "v0.67.5", version: "0.67.5" }),
    /does not match resolved target/,
  );
});

test("latestSuccessfulDeploymentSha skips failed and in-progress deployments to find the newest success", () => {
  const newerSha = "5b527ec0265f4a907accb82ab3ac9e9eea90d7a4";
  const olderSha = "1111111111111111111111111111111111111111";
  const deployments = [
    { id: 3, sha: newerSha },
    { id: 2, sha: newerSha },
    { id: 1, sha: olderSha },
  ];
  const statusesById = {
    3: [{ state: "failure" }],
    2: [{ state: "in_progress" }],
    1: [{ state: "success" }],
  };
  assert.equal(
    latestSuccessfulDeploymentSha(deployments, (id) => statusesById[id]),
    olderSha,
  );
  assert.equal(
    latestSuccessfulDeploymentSha([{ id: 3, sha: newerSha }], () => [{ state: "failure" }]),
    null,
  );
  assert.equal(
    latestSuccessfulDeploymentSha([], () => []),
    null,
  );
});

test("shouldTriggerScheduledDeploy triggers when main commit is undeployed even if SDK tag matches production", () => {
  const target = publicationTarget(policy, release, sha);
  const currentMain = "5b527ec0265f4a907accb82ab3ac9e9eea90d7a4";
  const previousDeployedMain = "1111111111111111111111111111111111111111";

  // Same SDK, but latest successful production deployment is an older commit (e.g. latest push failed)
  assert.deepEqual(
    shouldTriggerScheduledDeploy({
      target,
      published: target,
      currentSha: currentMain,
      latestSuccessSha: previousDeployedMain,
    }),
    { changed: true, sdkChanged: false, mainUndeployed: true },
  );

  // Same SDK, no successful production deployment yet
  assert.deepEqual(
    shouldTriggerScheduledDeploy({
      target,
      published: target,
      currentSha: currentMain,
      latestSuccessSha: null,
    }),
    { changed: true, sdkChanged: false, mainUndeployed: true },
  );

  // Both SDK and main commit are already successfully deployed
  assert.deepEqual(
    shouldTriggerScheduledDeploy({
      target,
      published: target,
      currentSha: currentMain,
      latestSuccessSha: currentMain,
    }),
    { changed: false, sdkChanged: false, mainUndeployed: false },
  );

  // Newer Stable SDK available even when main commit is already deployed
  const newerTarget = publicationTarget(
    policy,
    { ...release, tag_name: "v0.68.0" },
    "b".repeat(40),
  );
  assert.deepEqual(
    shouldTriggerScheduledDeploy({
      target: newerTarget,
      published: target,
      currentSha: currentMain,
      latestSuccessSha: currentMain,
    }),
    { changed: true, sdkChanged: true, mainUndeployed: false },
  );

  assert.throws(() => needsMainDeployment("not-a-sha", currentMain), /full 40-character SHA/);
});

test("isTransientGradleMavenError detects Maven HTTP 429 and 5xx errors and ignores non-transient failures", () => {
  assert.equal(
    isTransientGradleMavenError(
      "Could not GET 'https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/1.9.24/kotlin-stdlib-1.9.24.pom'. Received status code 429 from server: Too Many Requests",
    ),
    true,
  );
  assert.equal(
    isTransientGradleMavenError("Received status code 503 from server: Service Unavailable"),
    true,
  );
  assert.equal(isTransientGradleMavenError("HTTP 502 Bad Gateway"), true);
  assert.equal(isTransientGradleMavenError("HTTP/1.1 504 Gateway Timeout"), true);
  assert.equal(
    isTransientGradleMavenError("Received status code 404 from server: Not Found"),
    false,
  );
  assert.equal(isTransientGradleMavenError("error: cannot find symbol"), false);
});

test("runGradleWithRetry retries transient 429/5xx failures with bounded exponential backoff and succeeds", async () => {
  const delays = [];
  const warnings = [];
  let attempts = 0;

  await runGradleWithRetry(
    async () => {
      attempts += 1;
      if (attempts === 1) {
        return {
          status: 1,
          signal: null,
          output: "Received status code 429 from server: Too Many Requests",
        };
      }
      if (attempts === 2) {
        return {
          status: 1,
          signal: null,
          output: "Received status code 503 from server: Service Unavailable",
        };
      }
      return { status: 0, signal: null, output: "BUILD SUCCESSFUL" };
    },
    {
      maxAttempts: 4,
      baseDelayMs: 1000,
      maxDelayMs: 1500,
      sleep: async (ms) => {
        delays.push(ms);
      },
      logger: { warn: (message) => warnings.push(message) },
    },
  );

  assert.equal(attempts, 3);
  assert.deepEqual(delays, [1000, 1500]);
  assert.equal(warnings.length, 2);
});

test("runGradleWithRetry fails immediately on non-transient errors and clearly after retries are exhausted", async () => {
  let nonTransientAttempts = 0;
  await assert.rejects(
    () =>
      runGradleWithRetry(
        async () => {
          nonTransientAttempts += 1;
          return {
            status: 1,
            signal: null,
            output: "Compilation failed; see the compiler error output.",
          };
        },
        {
          maxAttempts: 4,
          sleep: async () => {
            throw new Error("sleep should not be called for non-transient errors");
          },
          logger: { warn: () => {} },
        },
      ),
    /Gradle :sdk:javadoc failed \(exit code 1\)/,
  );
  assert.equal(nonTransientAttempts, 1);

  const exhaustedDelays = [];
  let transientAttempts = 0;
  await assert.rejects(
    () =>
      runGradleWithRetry(
        async () => {
          transientAttempts += 1;
          return {
            status: 1,
            signal: null,
            output: "Received status code 429 from server: Too Many Requests",
          };
        },
        {
          maxAttempts: 3,
          baseDelayMs: 100,
          maxDelayMs: 150,
          sleep: async (ms) => {
            exhaustedDelays.push(ms);
          },
          logger: { warn: () => {} },
        },
      ),
    /failed after 3 attempts due to transient Maven HTTP 429\/5xx errors/,
  );
  assert.equal(transientAttempts, 3);
  assert.deepEqual(exhaustedDelays, [100, 150]);
});

test("fetchGithubApi sets explicit maxBuffer and supports --jq field projection for large payloads", () => {
  assert.ok(GITHUB_API_MAX_BUFFER >= 16 * 1024 * 1024);
  assert.equal(RELEASES_PER_PAGE, 50);
  assert.deepEqual(
    buildGithubApiArgs("repos/turboism/Turboism/releases?per_page=50&page=1", {
      jq: RELEASE_LIST_JQ,
    }),
    ["api", "repos/turboism/Turboism/releases?per_page=50&page=1", "--jq", RELEASE_LIST_JQ],
  );

  let capturedOptions = null;
  let capturedArgs = null;
  const largePayload = JSON.stringify(
    Array.from({ length: 2000 }, (_, i) => ({
      tag_name: `v0.70.${i}`,
      draft: false,
      prerelease: false,
      padding: "x".repeat(600),
    })),
  );
  assert.ok(Buffer.byteLength(largePayload, "utf8") > 1024 * 1024);

  const parsed = fetchGithubApi("repos/turboism/Turboism/releases?per_page=50&page=1", {
    jq: RELEASE_LIST_JQ,
    execFile: (cmd, args, options) => {
      assert.equal(cmd, "gh");
      capturedArgs = args;
      capturedOptions = options;
      return largePayload;
    },
  });
  assert.equal(parsed.length, 2000);
  assert.equal(capturedOptions.maxBuffer, GITHUB_API_MAX_BUFFER);
  assert.ok(capturedArgs.includes("--jq"));
});

test("fetchPublishedReleases paginates across 50-item pages with --jq projection", () => {
  const seenEndpoints = [];
  const makePage = (start, count) =>
    Array.from({ length: count }, (_, idx) => ({
      tag_name: `v0.70.${start + idx}`,
      draft: false,
      prerelease: false,
    }));

  const releases = fetchPublishedReleases("turboism/Turboism", {
    fetchApi: (endpoint, options) => {
      seenEndpoints.push(endpoint);
      assert.equal(options?.jq, RELEASE_LIST_JQ);
      if (endpoint.endsWith("page=1")) return makePage(1, RELEASES_PER_PAGE);
      if (endpoint.endsWith("page=2")) return makePage(51, RELEASES_PER_PAGE);
      if (endpoint.endsWith("page=3")) return makePage(101, 12);
      throw new Error(`Unexpected page request: ${endpoint}`);
    },
  });

  assert.equal(releases.length, 112);
  assert.deepEqual(seenEndpoints, [
    "repos/turboism/Turboism/releases?per_page=50&page=1",
    "repos/turboism/Turboism/releases?per_page=50&page=2",
    "repos/turboism/Turboism/releases?per_page=50&page=3",
  ]);
});

const betaJavaPolicy = {
  ...policy,
  javaBeta: {
    repository: "turboism/Turboism",
    channel: "beta",
    approvalScope: "latest-prerelease-or-stable",
    outputDir: "public/api/sdk-beta",
    metadataFile: "sdk-beta-metadata.json",
    noindex: true,
    approvedPublicSurface: true,
    approvedPreviewSurface: true,
    approvedKnownExceptions: true,
  },
};

test("javaBeta target selects latest non-draft beta prerelease and enforces noindex + isolation", () => {
  const releases = [
    { tag_name: "v0.70.16", draft: false, prerelease: false },
    { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
    { tag_name: "v0.70.18-beta.2", draft: true, prerelease: true },
    { tag_name: "v0.70.19-0.nightly.1", draft: false, prerelease: true },
  ];
  const selected = selectLatestBetaJavaRelease(betaJavaPolicy, releases);
  assert.equal(selected?.tag_name, "v0.70.18-beta.1");

  const target = betaJavaPublicationTarget(betaJavaPolicy, selected, pythonSha);
  assert.deepEqual(target, {
    repository: "turboism/Turboism",
    channel: "beta",
    tag: "v0.70.18-beta.1",
    version: "0.70.18-beta.1",
    sourceRevision: pythonSha,
    outputDir: "public/api/sdk-beta",
    metadataFile: "sdk-beta-metadata.json",
    noindex: true,
  });

  assert.equal(needsBetaJavaPublication(target, null), true);
  assert.equal(needsBetaJavaPublication(target, target), false);
  assert.throws(
    () =>
      betaJavaPublicationTarget(
        { ...betaJavaPolicy, javaBeta: { ...betaJavaPolicy.javaBeta, noindex: false } },
        selected,
        pythonSha,
      ),
    /noindex: true/,
  );
  assert.throws(
    () =>
      betaJavaPublicationTarget(
        {
          ...betaJavaPolicy,
          javaBeta: { ...betaJavaPolicy.javaBeta, outputDir: "public/api/sdk" },
        },
        selected,
        pythonSha,
      ),
    /separate from public\/api\/sdk/,
  );
});

test("validateLocalBetaJavaPublication and validateLocalPythonPublication enforce exact identity", () => {
  const betaTarget = betaJavaPublicationTarget(
    betaJavaPolicy,
    { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
    pythonSha,
  );
  assert.doesNotThrow(() =>
    validateLocalBetaJavaPublication(betaTarget, {
      repository: "turboism/Turboism",
      channel: "beta",
      version: "0.70.18-beta.1",
      tag: "v0.70.18-beta.1",
      sourceRevision: pythonSha,
      outputDir: "public/api/sdk-beta",
      noindex: true,
    }),
  );
  assert.throws(
    () =>
      validateLocalBetaJavaPublication(betaTarget, {
        repository: "turboism/Turboism",
        channel: "beta",
        version: "0.70.18-beta.1",
        tag: "v0.70.18-beta.1",
        sourceRevision: pythonSha,
        outputDir: "public/api/sdk-beta",
        noindex: false,
      }),
    /does not match/,
  );
  assert.throws(
    () =>
      validateLocalBetaJavaPublication(betaTarget, {
        repository: "turboism/Turboism",
        channel: "beta",
        version: "0.70.17-beta.3",
        tag: "v0.70.17-beta.3",
        sourceRevision: pythonSha,
      }),
    /does not match/,
  );

  const pyTarget = pythonPublicationTarget(latestPythonPolicy, betaRelease, pythonSha);
  assert.doesNotThrow(() =>
    validateLocalPythonPublication(pyTarget, {
      repository: "turboism/Turboism",
      channel: "beta",
      version: "0.70.17-beta.3",
      tag: "v0.70.17-beta.3",
      sourceRevision: pythonSha,
    }),
  );
  assert.throws(
    () =>
      validateLocalPythonPublication(pyTarget, {
        repository: "turboism/Turboism",
        channel: "beta",
        version: "0.70.17-beta.1",
        tag: "v0.70.17-beta.1",
        sourceRevision: pythonSha,
      }),
    /does not match/,
  );
});

test("committed sdk-publication.json configures isolated noindex javaBeta policy", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const committed = JSON.parse(readFileSync(join(repoRoot, "sdk-publication.json"), "utf8"));
  assert.equal(committed.javaBeta?.outputDir, "public/api/sdk-beta");
  assert.equal(committed.javaBeta?.metadataFile, "sdk-beta-metadata.json");
  assert.equal(committed.javaBeta?.noindex, true);
  assert.equal(committed.javaBeta?.channel, "beta");
  assert.equal(committed.javaBeta?.approvalScope, "latest-prerelease-or-stable");
  assert.equal(committed.python?.outputDir, "public/api/python-sdk");
  assert.equal(committed.python?.metadataFile, "python-sdk-metadata.json");
  assert.equal(committed.python?.noindex, true);

  assert.throws(
    () =>
      pythonPublicationTarget(
        {
          ...latestPythonPolicy,
          python: { ...latestPythonPolicy.python, metadataFile: "sdk-metadata.json" },
        },
        betaRelease,
        pythonSha,
      ),
    /separate from sdk-metadata\.json/,
  );
  assert.throws(
    () =>
      pythonPublicationTarget(
        {
          ...latestPythonPolicy,
          python: { ...latestPythonPolicy.python, metadataFile: "../escape.json" },
        },
        betaRelease,
        pythonSha,
      ),
    /separate from sdk-metadata\.json/,
  );
});

test("shared local publication validation reports channel-specific paths and identity errors", () => {
  const stableTarget = publicationTarget(policy, release, sha);
  const pyTarget = pythonPublicationTarget(latestPythonPolicy, betaRelease, pythonSha);
  const betaTarget = betaJavaPublicationTarget(
    betaJavaPolicy,
    { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
    pythonSha,
  );

  assert.throws(
    () => validateLocalPublication(stableTarget, null),
    /^Error: Missing or invalid local public\/api\/sdk\/publication\.json\.$/,
  );
  assert.throws(
    () => validateLocalPythonPublication(pyTarget, null),
    /^Error: Missing or invalid local public\/api\/python-sdk\/publication\.json\.$/,
  );
  assert.throws(
    () => validateLocalBetaJavaPublication(betaTarget, null),
    /^Error: Missing or invalid local public\/api\/sdk-beta\/publication\.json\.$/,
  );

  assert.throws(
    () => validateLocalPublication(stableTarget, {}),
    new RegExp(
      `Local public/api/sdk/publication\\.json \\(unknown@unknown\\) does not match resolved target \\(${stableTarget.tag}@${stableTarget.sourceRevision}\\)\\.`,
    ),
  );
  assert.throws(
    () => validateLocalPythonPublication(pyTarget, { ...pyTarget, repository: "other/repo" }),
    new RegExp(
      `Local public/api/python-sdk/publication\\.json \\(${pyTarget.tag}@${pyTarget.sourceRevision}\\) does not match resolved target \\(${pyTarget.tag}@${pyTarget.sourceRevision}\\)\\.`,
    ),
  );
  assert.throws(
    () =>
      validateLocalBetaJavaPublication(betaTarget, {
        ...betaTarget,
        outputDir: "public/api/other",
      }),
    new RegExp(
      `Local public/api/sdk-beta/publication\\.json \\(${betaTarget.tag}@${betaTarget.sourceRevision}\\) does not match resolved target \\(${betaTarget.tag}@${betaTarget.sourceRevision}\\)\\.`,
    ),
  );
});

test("shared prerelease helpers preserve channel-specific error messages and disabled Beta Java guard", () => {
  assert.throws(
    () => selectLatestBetaJavaRelease(policy, [betaRelease]),
    /Beta Java SDK policy is not configured in sdk-publication\.json\./,
  );
  assert.throws(
    () => betaJavaPublicationTarget(policy, betaRelease, pythonSha),
    /Beta Java SDK policy is not configured in sdk-publication\.json\./,
  );

  assert.throws(
    () => selectLatestPythonRelease(latestPythonPolicy, null),
    /Expected an array of GitHub releases when resolving the latest Python SDK release\./,
  );
  assert.throws(
    () => selectLatestBetaJavaRelease(betaJavaPolicy, null),
    /Expected an array of GitHub releases when resolving the latest Beta Java SDK release\./,
  );
  assert.throws(
    () => selectLatestBetaJavaRelease(betaJavaPolicy, []),
    /No eligible published release found for the Beta Java SDK documentation policy\./,
  );

  const pinnedBetaPolicy = {
    ...betaJavaPolicy,
    javaBeta: {
      ...betaJavaPolicy.javaBeta,
      approvalScope: "pinned-prerelease-or-stable",
      pinnedTag: "v0.70.18-beta.1",
    },
  };
  assert.throws(
    () =>
      betaJavaPublicationTarget(
        pinnedBetaPolicy,
        { tag_name: "v0.70.18-beta.2", draft: false, prerelease: true },
        pythonSha,
      ),
    /Beta Java SDK documentation requires a published stable release or the explicitly pinned beta prerelease\./,
  );
  assert.throws(
    () =>
      betaJavaPublicationTarget(
        betaJavaPolicy,
        { tag_name: "v0.70.18-beta.1", draft: true, prerelease: true },
        pythonSha,
      ),
    /Beta Java SDK documentation requires a non-draft published release\./,
  );
  assert.throws(
    () =>
      betaJavaPublicationTarget(
        betaJavaPolicy,
        { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true },
        "not-a-sha",
      ),
    /The release tag must resolve to a full source commit SHA\./,
  );
});

test("checkLocalChannelRelease reports stable_changed accurately and outputs false when all three local publication.json files match targets", () => {
  const tempDir = mkdtempSync(join(tmpdir(), "turboism-check-local-"));
  const outputFile = join(tempDir, "github-output.txt");
  const logs = [];
  try {
    const stableTarget = publicationTarget(policy, release, sha);
    const unchanged = checkLocalChannelRelease(CHANNELS.stable, {
      resolveTarget: () => stableTarget,
      readLocal: () => ({ ...stableTarget }),
      outputFile,
      log: (line) => logs.push(line),
    });
    assert.deepEqual(unchanged, { target: stableTarget, changed: false });

    const newerTarget = publicationTarget(
      policy,
      { ...release, tag_name: "v0.68.0" },
      "b".repeat(40),
    );
    const advanced = checkLocalChannelRelease(CHANNELS.stable, {
      resolveTarget: () => newerTarget,
      readLocal: () => ({ ...stableTarget }),
      outputFile,
      log: (line) => logs.push(line),
    });
    assert.deepEqual(advanced, { target: newerTarget, changed: true });

    const missingLocal = checkLocalChannelRelease(CHANNELS.stable, {
      resolveTarget: () => stableTarget,
      readLocal: () => null,
      outputFile,
      log: (line) => logs.push(line),
    });
    assert.deepEqual(missingLocal, { target: stableTarget, changed: true });

    assert.equal(
      readFileSync(outputFile, "utf8"),
      "stable_changed=false\nstable_changed=true\nstable_changed=true\n",
    );

    const committedOutputFile = join(tempDir, "committed-output.txt");
    const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    const committedStable = JSON.parse(
      readFileSync(join(repoRoot, "public", "api", "sdk", "publication.json"), "utf8"),
    );
    const committedBeta = JSON.parse(
      readFileSync(join(repoRoot, "public", "api", "sdk-beta", "publication.json"), "utf8"),
    );
    const committedPython = JSON.parse(
      readFileSync(join(repoRoot, "public", "api", "python-sdk", "publication.json"), "utf8"),
    );

    const stableRes = checkLocalChannelRelease(CHANNELS.stable, {
      resolveTarget: () => committedStable,
      outputFile: committedOutputFile,
      log: () => {},
    });
    const betaRes = checkLocalChannelRelease(CHANNELS.betaJava, {
      resolveTarget: () => committedBeta,
      outputFile: committedOutputFile,
      log: () => {},
    });
    const pythonRes = checkLocalChannelRelease(CHANNELS.python, {
      resolveTarget: () => committedPython,
      outputFile: committedOutputFile,
      log: () => {},
    });

    assert.equal(stableRes.changed, false);
    assert.equal(betaRes.changed, false);
    assert.equal(pythonRes.changed, false);
    assert.equal(
      readFileSync(committedOutputFile, "utf8"),
      "stable_changed=false\nbeta_changed=false\npython_changed=false\n",
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("validateLocalPythonMetadata and validateLocalChannelTarget enforce Python SDK metadata parity", () => {
  const pyTargetWithMeta = pythonPublicationTarget(
    {
      ...latestPythonPolicy,
      python: { ...latestPythonPolicy.python, metadataFile: "python-sdk-metadata.json" },
    },
    betaRelease,
    pythonSha,
  );
  const matchingPublication = {
    repository: pyTargetWithMeta.repository,
    channel: pyTargetWithMeta.channel,
    version: pyTargetWithMeta.version,
    tag: pyTargetWithMeta.tag,
    sourceRevision: pyTargetWithMeta.sourceRevision,
  };
  const matchingMetadata = {
    version: pyTargetWithMeta.version,
    tag: pyTargetWithMeta.tag,
    commitSha: pyTargetWithMeta.sourceRevision,
  };

  assert.doesNotThrow(() => validateLocalPythonMetadata(pyTargetWithMeta, matchingMetadata));
  assert.doesNotThrow(() =>
    validateLocalPythonPublication(pyTargetWithMeta, matchingPublication, matchingMetadata),
  );

  for (const invalidMetadata of [null, undefined, "invalid", 123, []]) {
    assert.throws(
      () => validateLocalPythonMetadata(pyTargetWithMeta, invalidMetadata),
      /^Error: Missing or invalid local python-sdk-metadata\.json\.$/,
    );
  }

  assert.throws(
    () =>
      validateLocalPythonMetadata(pyTargetWithMeta, {
        ...matchingMetadata,
        version: "0.70.17-beta.1",
      }),
    /Local python-sdk-metadata\.json .* does not match resolved target/,
  );
  assert.throws(
    () =>
      validateLocalPythonMetadata(pyTargetWithMeta, {
        ...matchingMetadata,
        tag: "v0.70.17-beta.1",
      }),
    /Local python-sdk-metadata\.json .* does not match resolved target/,
  );
  assert.throws(
    () =>
      validateLocalPythonMetadata(pyTargetWithMeta, {
        ...matchingMetadata,
        commitSha: "b".repeat(40),
      }),
    /Local python-sdk-metadata\.json .* does not match resolved target/,
  );

  const localPubPath = CHANNELS.python.localPublicationPath(pyTargetWithMeta);
  const localMetaPath = CHANNELS.python.localMetadataPath(pyTargetWithMeta);
  assert.ok(localMetaPath?.endsWith("python-sdk-metadata.json"));

  const files = new Map([
    [CHANNELS.python.targetFile, pyTargetWithMeta],
    [localPubPath, matchingPublication],
    [localMetaPath, matchingMetadata],
  ]);
  const readFromMap = (filePath) => {
    if (!files.has(filePath)) {
      throw new Error(`ENOENT: ${filePath}`);
    }
    return files.get(filePath);
  };

  assert.deepEqual(
    validateLocalChannelTarget(CHANNELS.python, { readJson: readFromMap }),
    pyTargetWithMeta,
  );

  files.delete(localMetaPath);
  assert.throws(
    () => validateLocalChannelTarget(CHANNELS.python, { readJson: readFromMap }),
    /Missing or unreadable local Python SDK metadata/,
  );

  files.set(localMetaPath, { ...matchingMetadata, commitSha: "c".repeat(40) });
  assert.throws(
    () => validateLocalChannelTarget(CHANNELS.python, { readJson: readFromMap }),
    /Local python-sdk-metadata\.json .* does not match resolved target/,
  );

  // When metadataFile is omitted from policy/target, metadata validation is skipped.
  const pyTargetWithoutMeta = pythonPublicationTarget(latestPythonPolicy, betaRelease, pythonSha);
  assert.equal(CHANNELS.python.localMetadataPath(pyTargetWithoutMeta), null);
  const filesWithoutMeta = new Map([
    [CHANNELS.python.targetFile, pyTargetWithoutMeta],
    [localPubPath, matchingPublication],
  ]);
  assert.deepEqual(
    validateLocalChannelTarget(CHANNELS.python, {
      readJson: (filePath) => {
        if (!filesWithoutMeta.has(filePath)) throw new Error(`ENOENT: ${filePath}`);
        return filesWithoutMeta.get(filePath);
      },
    }),
    pyTargetWithoutMeta,
  );

  // Committed Python SDK publication.json and python-sdk-metadata.json match each other.
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const committedPub = JSON.parse(
    readFileSync(join(repoRoot, "public", "api", "python-sdk", "publication.json"), "utf8"),
  );
  const committedMeta = JSON.parse(
    readFileSync(join(repoRoot, "python-sdk-metadata.json"), "utf8"),
  );
  assert.doesNotThrow(() =>
    validateLocalPythonMetadata(
      { ...committedPub, metadataFile: "python-sdk-metadata.json" },
      committedMeta,
    ),
  );
});

test("deploy.yml python-sdk-cache caches both python.outputDir and python.metadataFile", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const committedPolicy = JSON.parse(readFileSync(join(repoRoot, "sdk-publication.json"), "utf8"));
  const deployWorkflow = readFileSync(join(repoRoot, ".github", "workflows", "deploy.yml"), "utf8");

  const lines = deployWorkflow.split(/\r?\n/);
  const idIndex = lines.findIndex((line) => /^\s*id:\s*python-sdk-cache\s*$/.test(line));
  assert.notEqual(idIndex, -1, "Expected python-sdk-cache step in .github/workflows/deploy.yml");

  const stepIndent = lines[idIndex].match(/^(\s*)/)[1].length;
  let stepEnd = lines.length;
  for (let i = idIndex + 1; i < lines.length; i += 1) {
    if (new RegExp(`^\\s{0,${Math.max(0, stepIndent - 2)}}-\\s+`).test(lines[i])) {
      stepEnd = i;
      break;
    }
  }
  const stepLines = lines.slice(idIndex, stepEnd);

  const pathIndex = stepLines.findIndex((line) => /^\s*path:\s*/.test(line));
  assert.notEqual(pathIndex, -1, "Expected path field in python-sdk-cache step");

  const pathLine = stepLines[pathIndex];
  const pathIndent = pathLine.match(/^(\s*)/)[1].length;
  const inlineValue = pathLine.replace(/^\s*path:\s*/, "").trim();
  const cachedPaths = [];
  if (inlineValue && !/^[|>][-+]?$/.test(inlineValue)) {
    cachedPaths.push(inlineValue.replace(/^["']|["']$/g, ""));
  } else {
    for (let i = pathIndex + 1; i < stepLines.length; i += 1) {
      const candidate = stepLines[i];
      if (!candidate.trim()) continue;
      const indent = candidate.match(/^(\s*)/)[1].length;
      if (indent <= pathIndent) break;
      cachedPaths.push(candidate.trim());
    }
  }

  assert.ok(
    cachedPaths.includes(committedPolicy.python.outputDir),
    `python-sdk-cache path must include ${committedPolicy.python.outputDir}, got: ${JSON.stringify(cachedPaths)}`,
  );
  assert.ok(
    cachedPaths.includes(committedPolicy.python.metadataFile),
    `python-sdk-cache path must include ${committedPolicy.python.metadataFile}, got: ${JSON.stringify(cachedPaths)}`,
  );
});

test("CLI rejects invalid subcommands and malformed argument counts with exact Usage message", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const scriptPath = join(repoRoot, "scripts", "publish-sdk-api.mjs");
  const expectedUsage =
    "Usage: node scripts/publish-sdk-api.mjs resolve | check | check-local | validate | validate-local | sync <source-directory> | resolve-python | check-python | validate-local-python | sync-python <source-directory> | resolve-beta | check-beta | validate-local-beta | sync-beta <source-directory>";

  for (const args of [
    [],
    ["unknown-command"],
    ["resolve", "unexpected-arg"],
    ["check-local", "unexpected-arg"],
    ["sync"],
    ["sync-python"],
    ["sync-beta"],
    ["sync", "dir-a", "dir-b"],
  ]) {
    const result = spawnSync(process.execPath, [scriptPath, ...args], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(expectedUsage.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});
