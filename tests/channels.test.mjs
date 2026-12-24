import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkChannelContentGuards } from "../scripts/docs-guards.mjs";
import {
  compareReleaseVersions,
  cubismRangeFrom,
  deriveChannelManifest,
  fetchChannelReleases,
  releaseSeries,
} from "../scripts/sync-channels.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function manifestFixture() {
  return {
    format: "turboism-docs.channels/v1",
    repository: "turboism/Turboism",
    retiredVersions: ["0.67.4"],
    channels: {
      stable: {
        id: "stable",
        version: "0.70.16",
        label: "Stable 0.70.16",
        cubismRange: "5.0.00\u20135.3.05",
        cubismMaxVersion: "5.3.05",
        sdkChannel: "stable",
        sdkVersion: "0.70.16",
        basePath: "",
        contentDir: "content/docs/stable",
        disallowedVersionPrefixes: ["0.70.17"],
        disallowedTerms: ["python"],
      },
      beta: {
        id: "beta",
        version: "0.70.17-beta.3",
        label: "Beta 0.70.17-beta.3",
        cubismRange: "5.0.00\u20135.3.05",
        cubismMaxVersion: "5.3.05",
        sdkChannel: "beta",
        sdkVersion: "0.70.17-beta.3",
        basePath: "/beta",
        contentDir: "content/docs/beta",
        noindex: true,
        disallowedVersionPrefixes: [],
        disallowedTerms: [],
      },
    },
  };
}

function releaseFixture(version, cubismVersions) {
  return { version, compatibility: { cubismEditor: { versions: cubismVersions } } };
}

const RELEASES = {
  stable: releaseFixture("0.70.16", ["5.0.00", "5.3.04", "5.3.05"]),
  beta: releaseFixture("0.70.18-beta.1", ["5.0.00", "5.3.05"]),
};

test("releaseSeries strips prerelease tags and compareReleaseVersions orders numeric segments", () => {
  assert.equal(releaseSeries("0.70.18-beta.1"), "0.70.18");
  assert.equal(compareReleaseVersions("0.70.18", "0.70.16"), 1);
  assert.equal(compareReleaseVersions("0.70.16", "0.70.18-beta.1"), -1);
  assert.equal(compareReleaseVersions("0.70.16", "0.70.16"), 0);
});

test("cubismRangeFrom sorts the advertised editor versions and reports the newest", () => {
  assert.deepEqual(cubismRangeFrom(RELEASES.beta), { min: "5.0.00", max: "5.3.05" });
  assert.equal(cubismRangeFrom({ version: "1.0.0" }), null);
});

test("deriveChannelManifest publishes the live Stable and Beta versions instead of placeholders", () => {
  const { manifest, changes } = deriveChannelManifest(manifestFixture(), RELEASES);

  assert.equal(manifest.channels.stable.version, "0.70.16");
  assert.equal(manifest.channels.beta.version, "0.70.18-beta.1");
  assert.equal(manifest.channels.beta.label, "Beta 0.70.18-beta.1");
  assert.equal(manifest.channels.beta.sdkVersion, "0.70.18-beta.1");
  assert.equal(manifest.channels.stable.label, "Stable 0.70.16");
  assert.ok(changes.some((change) => change.includes("channels.beta.version")));
  assert.doesNotMatch(JSON.stringify(manifest), /beta\.x|-\d*\.?x"/);
});

test("deriveChannelManifest keeps editorial channel fields untouched", () => {
  const { manifest } = deriveChannelManifest(manifestFixture(), RELEASES);

  assert.equal(manifest.channels.beta.basePath, "/beta");
  assert.equal(manifest.channels.beta.contentDir, "content/docs/beta");
  assert.equal(manifest.channels.beta.noindex, true);
  assert.deepEqual(manifest.channels.stable.disallowedTerms, ["python"]);
  assert.deepEqual(manifest.retiredVersions, ["0.67.4"]);
});

test("deriveChannelManifest auto-appends the live Beta series to the Stable citation ban", () => {
  const { manifest, changes } = deriveChannelManifest(manifestFixture(), RELEASES);

  assert.deepEqual(manifest.channels.stable.disallowedVersionPrefixes, ["0.70.17", "0.70.18"]);
  assert.ok(
    changes.some(
      (change) => change.includes("disallowedVersionPrefixes") && change.includes("0.70.18"),
    ),
  );
});

test("deriveChannelManifest is idempotent so repeated syncs produce no diff", () => {
  const first = deriveChannelManifest(manifestFixture(), RELEASES);
  const second = deriveChannelManifest(first.manifest, RELEASES);

  assert.deepEqual(second.manifest, first.manifest);
  assert.deepEqual(second.changes, []);
});

test("deriveChannelManifest does not ban a Beta series that is not ahead of Stable", () => {
  const releases = {
    stable: releaseFixture("0.70.18", ["5.3.05"]),
    beta: releaseFixture("0.70.18-beta.1", ["5.3.05"]),
  };
  const { manifest } = deriveChannelManifest(manifestFixture(), releases);

  assert.deepEqual(manifest.channels.stable.disallowedVersionPrefixes, ["0.70.17"]);
  assert.deepEqual(manifest.channels.beta.disallowedVersionPrefixes, []);
});

test("deriveChannelManifest records superseded Beta prefixes without banning active Beta series", () => {
  const previous = manifestFixture();
  const { manifest: advanced } = deriveChannelManifest(previous, {
    stable: releaseFixture("0.70.16", ["5.1.02", "5.3.05"]),
    beta: releaseFixture("0.70.18-beta.1", ["5.1.02", "5.3.05"]),
  });

  assert.deepEqual(advanced.channels.beta.disallowedVersionPrefixes, ["0.70.17"]);

  const { manifest: idempotent } = deriveChannelManifest(advanced, {
    stable: releaseFixture("0.70.16", ["5.1.02", "5.3.05"]),
    beta: releaseFixture("0.70.18-beta.2", ["5.1.02", "5.3.05"]),
  });
  assert.deepEqual(idempotent.channels.beta.disallowedVersionPrefixes, ["0.70.17"]);
});

test("checkChannelContentGuards enforces Beta disallowedVersionPrefixes while exempting bracketed ranges", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "turboism-channel-guard-"));
  try {
    mkdirSync(path.join(tempRoot, "content", "docs", "stable"), { recursive: true });
    mkdirSync(path.join(tempRoot, "content", "docs", "beta"), { recursive: true });
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "guide.mdx"),
      "---\ntitle: Guide\n---\n\nInstall 0.70.17-beta.3 or 0.70.17 to test.\n",
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "range-ok.mdx"),
      '---\ntitle: Range\n---\n\nLegacy plugins declared `"turboismApi": "[0.70.16,0.70.17)"` and current Beta is 0.70.18-beta.1.\n',
      "utf8",
    );

    const manifest = {
      retiredVersions: ["0.70.15"],
      channels: {
        stable: {
          id: "stable",
          version: "0.70.16",
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: ["0.70.17", "0.70.18"],
          disallowedTerms: ["python"],
        },
        beta: {
          id: "beta",
          version: "0.70.18-beta.1",
          contentDir: "content/docs/beta",
          disallowedVersionPrefixes: ["0.70.17"],
          disallowedTerms: [],
        },
      },
    };

    const issues = checkChannelContentGuards(tempRoot, manifest);
    assert.equal(issues.length, 2);
    assert.ok(issues.every((msg) => msg.includes("guide.mdx") && !msg.includes("range-ok.mdx")));
    assert.ok(issues.some((msg) => msg.includes("0.70.17-beta.3")));
    assert.ok(issues.some((msg) => msg.includes("0.70.17")));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("fetchChannelReleases rejects non-ready or malformed channel metadata", async () => {
  const notReady = async () => ({
    ok: true,
    json: async () => ({ status: "not_published" }),
  });
  await assert.rejects(() => fetchChannelReleases({ fetchImpl: notReady }), /not publishable/);

  const failing = async () => ({ ok: false, status: 503, json: async () => ({}) });
  await assert.rejects(() => fetchChannelReleases({ fetchImpl: failing }), /failed with 503/);

  const ok = async (url) => ({
    ok: true,
    json: async () => ({
      status: "ready",
      release: releaseFixture(url.includes("beta") ? "0.70.18-beta.1" : "0.70.16", ["5.3.05"]),
    }),
  });
  const releases = await fetchChannelReleases({ fetchImpl: ok });
  assert.equal(releases.stable.version, "0.70.16");
  assert.equal(releases.beta.version, "0.70.18-beta.1");
});

test("committed docs-channels.json carries concrete release versions with matching labels", () => {
  const manifest = JSON.parse(readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"));

  for (const channelId of ["stable", "beta"]) {
    const block = manifest.channels[channelId];
    assert.match(block.version, /^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/, `${channelId} version`);
    assert.equal(block.label, `${channelId === "beta" ? "Beta" : "Stable"} ${block.version}`);
    assert.equal(block.sdkVersion, block.version);
    assert.match(block.cubismRange, /^\d+\.\d+\.\d+\u2013\d+\.\d+\.\d+$/);
  }
});

test("generated sync JSON files keep canonical JSON.stringify formatting", () => {
  const files = [
    "docs-channels.json",
    "lib/compatibility/data.json",
    "lib/compatibility/beta-data.json",
    "lib/installer-contract/data.json",
    "sdk-metadata.json",
  ];
  for (const file of files) {
    const raw = readFileSync(path.join(REPO_ROOT, file), "utf8");
    assert.equal(
      raw,
      `${JSON.stringify(JSON.parse(raw), null, 2)}\n`,
      `${file} must stay in canonical sync-script formatting`,
    );
  }
});
