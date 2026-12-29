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

test("checkChannelContentGuards allows Beta historical introduction and API floor contexts across locales while still blocking prereleases and non-historical bare mentions", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "turboism-beta-history-guard-"));
  try {
    mkdirSync(path.join(tempRoot, "content", "docs", "stable"), { recursive: true });
    mkdirSync(path.join(tempRoot, "content", "docs", "beta"), { recursive: true });

    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "history-ok.mdx"),
      [
        "---",
        "title: History",
        "---",
        "",
        "| Modeling guides (`0.70.17 Beta`) | Service |",
        "Python plugins require Turboism 0.70.17 Beta or later.",
        "Out-of-process Python runtime support (replacing GraalJS starting in 0.70.17 Beta).",
        'Starting in 0.70.17, plugins declare an API floor of at least `0.70.17` (e.g. `"[0.70.17,)"`).',
        "In Beta `0.70.18-beta.1` (including `0.70.17` and `0.70.18` SDK additions), new APIs landed.",
        "",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "history-ok.zh.mdx"),
      [
        "---",
        "title: 历史",
        "---",
        "",
        "| 建模参考线（`0.70.17 Beta`） | 服务 |",
        "进程外 Python 运行时支持（自 0.70.17 Beta 起替代 GraalJS）。",
        "0.70.17 Beta 之前的发行版提供 GraalJS。",
        "部分官方插件要求更高的 API 下限，例如 `0.67.2`、`0.70.17` 或 `0.70.18`。",
        "在 Beta `0.70.18-beta.1`（包含 `0.70.17` 和 `0.70.18` SDK 新增项）中新增了接口。",
        "",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "history-ok.ja.mdx"),
      [
        "---",
        "title: 履歴",
        "---",
        "",
        "| Modeling guides（`0.70.17 Beta`） | サービス |",
        "Python プラグインには Turboism 0.70.17 Beta 以降が必要です。",
        '下限 `0.70.17` 以上（例: `"[0.70.17,)"`）を指定してください。',
        "Beta `0.70.18-beta.1`（`0.70.17` および `0.70.18` の SDK 追加項目を含む）で追加されました。",
        "",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "history-ok.ko.mdx"),
      [
        "---",
        "title: 기록",
        "---",
        "",
        "| 모델링 가이드(`0.70.17 Beta`) | 서비스 |",
        "프로세스 외부 Python SDK 런타임 지원(0.70.17 Beta부터 GraalJS 대체).",
        "Python 런타임은 최소 `0.70.17` 하한을 요구합니다.",
        "Beta `0.70.18-beta.1`(`0.70.17` 및 `0.70.18` SDK 추가 항목 포함)에서 추가되었습니다.",
        "",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "stale-prerelease.mdx"),
      "---\ntitle: Stale Prerelease\n---\n\nBuilt starting in `0.70.17-beta.3`.\n",
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "bare-non-historical.mdx"),
      "---\ntitle: Bare\n---\n\nCurrent Beta release is 0.70.17.\n",
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "beta", "retired-historical.mdx"),
      "---\ntitle: Retired\n---\n\nStarting in 0.67.4 Beta, this was supported.\n",
      "utf8",
    );
    writeFileSync(
      path.join(tempRoot, "content", "docs", "stable", "stable-historical-leak.mdx"),
      "---\ntitle: Stable Leak\n---\n\nStarting in 0.70.17 Beta, Python plugins were added.\n",
      "utf8",
    );

    const manifest = {
      retiredVersions: ["0.67.4"],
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
    assert.ok(!issues.some((msg) => msg.includes("history-ok")), issues.join("\n"));
    assert.ok(
      issues.some(
        (msg) =>
          msg.includes('Disallowed version "0.70.17-beta.3"') &&
          msg.includes("stale-prerelease.mdx"),
      ),
    );
    assert.ok(
      issues.some(
        (msg) =>
          msg.includes('Disallowed version "0.70.17"') && msg.includes("bare-non-historical.mdx"),
      ),
    );
    assert.ok(
      issues.some(
        (msg) => msg.includes('Retired version "0.67.4"') && msg.includes("retired-historical.mdx"),
      ),
    );
    assert.ok(
      issues.some(
        (msg) =>
          msg.includes('Disallowed version "0.70.17" for stable channel') &&
          msg.includes("stable-historical-leak.mdx"),
      ),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("simulated deriveChannelManifest output passes checkChannelContentGuards across all real repository docs", () => {
  const committed = JSON.parse(readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"));
  const { manifest: derived } = deriveChannelManifest(committed, RELEASES);

  assert.ok(
    derived.channels.beta.disallowedVersionPrefixes.includes("0.70.17"),
    "expected derived beta disallowedVersionPrefixes to include 0.70.17",
  );
  assert.deepEqual(checkChannelContentGuards(REPO_ROOT, derived), []);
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
    "lib/directory-contract/data.json",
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

test("docs-page probes opposite channel before notFound and outputs noindex metadata with CrossChannelRecovery", () => {
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const recovery = readFileSync(
    path.join(REPO_ROOT, "components", "cross-channel-recovery.tsx"),
    "utf8",
  );
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");

  assert.match(docsPage, /import\s+\{\s*CrossChannelRecovery\s*\}/);
  assert.match(docsPage, /if\s*\(!page\)\s*\{[\s\S]*resolveChannelTargets\(lang,\s*docSlug\)/);
  assert.match(docsPage, /if\s*\(!otherPage\)\s*notFound\(\);/);
  assert.match(docsPage, /<CrossChannelRecovery\b/);
  assert.match(
    docsPage,
    /if\s*\(!page\)\s*\{[\s\S]*robots:\s*\{\s*index:\s*false,\s*follow:\s*false,?\s*\}/,
    "cross-channel recovery metadata must set robots: { index: false, follow: false }",
  );
  assert.match(recovery, /data-cross-channel-recovery=/);
  assert.match(recovery, /<DocsTitle\b/);
  assert.match(recovery, /<OpenSearchButton\b/);

  for (const key of [
    "prereleaseFallbackAction",
    "recoveryEyebrowToBeta",
    "recoveryEyebrowToStable",
    "recoveryTitleToBeta",
    "recoveryTitleToStable",
    "recoveryBodyToBeta",
    "recoveryBodyToStable",
    "recoveryPrimaryToBeta",
    "recoveryPrimaryToStable",
    "recoveryReturnStableHome",
    "recoveryReturnBetaHome",
    "recoverySearchAction",
  ]) {
    const matches = [...layoutShared.matchAll(new RegExp(`\\b${key}:`, "g"))];
    assert.equal(matches.length, 5, `Expected interface + 4 localized entries for ${key}`);
  }
});

test("BetaPrereleaseBanner and compact ChannelSwitcher expose fallback notices transparently without mobile Beta duplication", () => {
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const channelLayout = readFileSync(
    path.join(REPO_ROOT, "components", "docs-channel-layout.tsx"),
    "utf8",
  );
  const banner = readFileSync(
    path.join(REPO_ROOT, "components", "beta-prerelease-banner.tsx"),
    "utf8",
  );
  const switcher = readFileSync(path.join(REPO_ROOT, "components", "channel-switcher.tsx"), "utf8");

  assert.match(banner, /isFallback:\s*boolean/);
  assert.match(banner, /labels\.prereleaseFallbackAction/);
  assert.match(banner, /labels\.fallbackToStableRoot/);
  assert.match(banner, /data-beta-fallback-note=/);
  assert.match(
    docsPage,
    /<BetaPrereleaseBanner[\s\S]*isFallback=\{stableTarget\.isFallback\}/,
    "lib/docs-page.tsx must pass isFallback to BetaPrereleaseBanner",
  );

  assert.match(switcher, /hideFallbackNotice\?:\s*boolean/);
  assert.match(switcher, /hideFallbackNotice\s*=\s*false/);
  assert.doesNotMatch(
    switcher,
    /variant === VARIANT_SIDEBAR && inactiveFallbackNote/,
    "ChannelSwitcher must render inactiveFallbackNote in compact mode as well as sidebar mode",
  );
  assert.match(
    switcher,
    /\{!hideFallbackNotice && inactiveFallbackNote && \([\s\S]*data-channel-fallback-notice=/,
  );
  assert.match(
    docsPage,
    /<ChannelSwitcher[\s\S]*variant="compact"[\s\S]*hideFallbackNotice=\{Boolean\(stableTarget\)\}[\s\S]*\{stableTarget && \(\s*<BetaPrereleaseBanner/,
    "lib/docs-page.tsx must suppress the compact ChannelSwitcher fallback notice when BetaPrereleaseBanner is rendered immediately below it",
  );
  assert.doesNotMatch(
    channelLayout,
    /hideFallbackNotice/,
    "sidebar ChannelSwitcher in docs-channel-layout.tsx must keep showing fallback notices",
  );
});

test("root and locale 404 boundaries align on contrast, icons, and dual-channel recovery actions", () => {
  const rootNotFound = readFileSync(path.join(REPO_ROOT, "app", "not-found.tsx"), "utf8");
  const localeNotFound = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "not-found.tsx"),
    "utf8",
  );
  const copyFile = readFileSync(
    path.join(REPO_ROOT, "components", "docs-not-found-copy.ts"),
    "utf8",
  );
  const openSearch = readFileSync(
    path.join(REPO_ROOT, "components", "open-search-button.tsx"),
    "utf8",
  );

  assert.match(rootNotFound, /text-\[var\(--tb-muted-on-soft\)\]/);
  assert.doesNotMatch(rootNotFound, /text-\[var\(--tb-muted\)\]/);
  assert.match(rootNotFound, /import\s+\{\s*ArrowRight,\s*Home\s*\}\s+from\s+["']lucide-react["']/);
  assert.match(rootNotFound, /import\s+\{\s*CHANNEL_BETA\s*\}\s+from\s+["']@\/lib\/channels["']/);
  assert.match(rootNotFound, /<Home\b/);
  assert.match(rootNotFound, /<ArrowRight\b/);
  assert.match(rootNotFound, /href=\{`\/\$\{locale\}`\}/);
  assert.match(rootNotFound, /href=\{`\/\$\{locale\}\/\$\{CHANNEL_BETA\}`\}/);
  assert.match(rootNotFound, /copy\.stableHomeAction/);
  assert.match(rootNotFound, /copy\.switchToBetaAction/);
  assert.match(rootNotFound, /data-not-found-home-action=""/);
  assert.match(rootNotFound, /data-not-found-switch-channel-action=""/);
  assert.match(rootNotFound, /min-h-11/);
  assert.match(rootNotFound, /focus-visible:outline-2/);
  assert.doesNotMatch(
    rootNotFound,
    /OpenSearchButton|useSearchContext/,
    "root app/not-found.tsx renders outside app/[lang]/layout.tsx and must not depend on search context",
  );

  assert.match(localeNotFound, /getChannelFromPathname\(pathname\)/);
  assert.match(localeNotFound, /\/\$\{language\}\/\$\{CHANNEL_BETA\}/);
  assert.match(localeNotFound, /<OpenSearchButton\b/);
  assert.match(localeNotFound, /data-not-found-home-action=/);
  assert.match(localeNotFound, /data-not-found-switch-channel-action=/);
  assert.match(openSearch, /useSearchContext\(\)/);
  assert.match(openSearch, /setOpenSearch\(true\)/);

  for (const key of [
    "stableBadgeLabel",
    "betaBadgeLabel",
    "stableHomeAction",
    "betaHomeAction",
    "switchToStableAction",
    "switchToBetaAction",
    "searchAction",
  ]) {
    const matches = [...copyFile.matchAll(new RegExp(`\\b${key}:`, "g"))];
    assert.equal(matches.length, 5, `Expected interface + 4 localized entries for ${key}`);
  }
});

test("checkChannelContentGuards enforces every Stable disallowedTerms entry from docs-channels.json including PYTHON_* and PythonInterpreterPreflight without false positives", () => {
  const liveManifest = JSON.parse(readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"));
  assert.deepEqual(checkChannelContentGuards(REPO_ROOT), []);

  const stableTerms = liveManifest.channels.stable.disallowedTerms;
  assert.ok(stableTerms.length > 0, "Expected non-empty Stable disallowedTerms");

  const tempRoot = mkdtempSync(path.join(tmpdir(), "turboism-disallowed-terms-"));
  try {
    mkdirSync(path.join(tempRoot, "content", "docs", "stable"), { recursive: true });
    mkdirSync(path.join(tempRoot, "content", "docs", "beta"), { recursive: true });

    const manifest = {
      retiredVersions: [],
      channels: {
        stable: {
          id: "stable",
          version: liveManifest.channels.stable.version,
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: [],
          disallowedTerms: stableTerms,
        },
        beta: {
          id: "beta",
          version: liveManifest.channels.beta.version,
          contentDir: "content/docs/beta",
          disallowedVersionPrefixes: [],
          disallowedTerms: [],
        },
      },
    };

    const samples = [
      ...stableTerms.map((term) => ({ term, snippet: `Avoid using ${term} in stable docs.` })),
      { term: "python", snippet: "Encountered `PYTHON_RUNTIME_UNAVAILABLE` at startup." },
      { term: "python", snippet: "See `PythonInterpreterPreflight` for details." },
    ];

    for (const { term, snippet } of samples) {
      writeFileSync(
        path.join(tempRoot, "content", "docs", "stable", "sample.mdx"),
        `---\ntitle: Sample\n---\n\n${snippet}\n`,
        "utf8",
      );
      const issues = checkChannelContentGuards(tempRoot, manifest);
      assert.ok(
        issues.some((msg) => msg.includes(`Disallowed term "${term}"`)),
        `Expected checkChannelContentGuards to reject "${snippet}" via term "${term}", got: ${JSON.stringify(issues)}`,
      );
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
