import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  publicationTarget,
  needsPublication,
  pythonPublicationTarget,
  needsPythonPublication,
  collectPublishedReleases,
  compareReleaseVersions,
  selectLatestPythonRelease,
} from "../scripts/publish-sdk-api.mjs";

const sha = "5e0f8b02cf644d9f35e836d9d9712af21422434e";
const policy = {
  repository: "turboism/Turboism", channel: "stable",
  approvalScope: "published-stable-releases",
  approvedPublicSurface: true, approvedPreviewSurface: true, approvedKnownExceptions: true,
};
const release = { tag_name: "v0.67.4", draft: false, prerelease: false };

test("binds publication to the exact published stable source and version", () => {
  assert.deepEqual(publicationTarget(policy, release, sha), {
    repository: "turboism/Turboism", tag: "v0.67.4", version: "0.67.4", sourceRevision: sha,
  });
});

test("standing approval permits new published Stable releases without a per-version pin", () => {
  assert.equal(publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "a".repeat(40)).version, "0.68.0");
});

test("rejects drafts, prereleases, moving refs and malformed tags", () => {
  for (const candidate of [{ ...release, draft: true }, { ...release, prerelease: true },
    { ...release, tag_name: "v0.68.1-beta.10" }, { ...release, tag_name: "main" }]) {
    assert.throws(() => publicationTarget(policy, candidate, sha), /published stable release/);
  }
  assert.throws(() => publicationTarget(policy, release, "main"), /full source commit/);
});

test("requires all three explicit approvals without truthy coercion", () => {
  for (const key of ["approvedPublicSurface", "approvedPreviewSurface", "approvedKnownExceptions"]) {
    for (const value of [false, undefined, "true"]) {
      assert.throws(() => publicationTarget({ ...policy, [key]: value }, release, sha), /explicit/);
    }
  }
});

test("rejects another repository or an unreviewed channel", () => {
  assert.throws(() => publicationTarget({ ...policy, repository: "other/repo" }, release, sha), /stable release feed/);
  assert.throws(() => publicationTarget({ ...policy, channel: "beta" }, release, sha), /stable release feed/);
  assert.throws(() => publicationTarget({ ...policy, approvalScope: "all-branches" }, release, sha), /stable release feed/);
});

test("skips an unchanged deployment and retries missing or older published output", () => {
  const target = publicationTarget(policy, release, sha);
  assert.equal(needsPublication(target, null), true);
  assert.equal(needsPublication(target, target), false);
  assert.equal(needsPublication(publicationTarget(policy, { ...release, tag_name: "v0.67.5" }, "b".repeat(40)), target), true);
  assert.equal(needsPublication(publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "b".repeat(40)), target), true);
});

test("refuses a production downgrade, a moved tag or malformed deployed identity", () => {
  const target = publicationTarget(policy, release, sha);
  const newer = publicationTarget(policy, { ...release, tag_name: "v0.68.0" }, "b".repeat(40));
  assert.throws(() => needsPublication(target, newer), /downgrade/);
  assert.throws(() => needsPublication({ ...target, sourceRevision: "b".repeat(40) }, target), /tag moved/);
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
  assert.throws(() => publicationTarget(dualChannelPolicy, betaRelease, pythonSha), /published stable release/);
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
    () => pythonPublicationTarget(dualChannelPolicy, { ...betaRelease, tag_name: "v0.70.17-beta.4" }, pythonSha),
    /pinned beta prerelease/,
  );
  assert.throws(
    () =>
      pythonPublicationTarget(
        { ...dualChannelPolicy, python: { ...dualChannelPolicy.python, approvedPublicSurface: false } },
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
  assert.throws(
    () => needsPythonPublication(target, next),
    /downgrade/,
  );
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
  assert.equal(selectLatestPythonRelease(latestPythonPolicy, releases).tag_name, "v0.70.17-beta.10");

  const withStable = [...releases, { tag_name: "v0.70.17", draft: false, prerelease: false }];
  assert.equal(selectLatestPythonRelease(latestPythonPolicy, withStable).tag_name, "v0.70.17");

  assert.throws(
    () => pythonPublicationTarget(latestPythonPolicy, { tag_name: "v0.70.19-0.nightly.4", draft: false, prerelease: true }, pythonSha),
    /non-nightly beta prerelease/,
  );
  assert.throws(
    () => selectLatestPythonRelease(latestPythonPolicy, [{ tag_name: "v0.70.19-0.nightly.4", draft: false, prerelease: true }]),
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
    pythonPublicationTarget(actualPolicy, { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true }, pythonSha).tag,
    "v0.70.18-beta.1",
  );
  assert.throws(
    () => publicationTarget(actualPolicy, { tag_name: "v0.70.18-beta.1", draft: false, prerelease: true }, pythonSha),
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
