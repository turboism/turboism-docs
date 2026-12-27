import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COMPATIBILITY_UI_STRINGS,
  resolvePartialFeatureParts,
} from "../lib/compatibility-shared.mjs";
import {
  buildCompatibilityData,
  localizeOfficialSourceUrl,
  normalizeLocalizedLabel,
  normalizeOfficialSource,
  readBundledPlugins,
  readPluginTurboismApi,
  resolveReleaseVersion,
} from "../scripts/sync-compatibility.mjs";

const data = JSON.parse(readFileSync("lib/compatibility/data.json", "utf8"));
const LOCALES = ["en", "zh", "ja", "ko"];
const STABLE_SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CUBISM_VERSION_RE = /^\d+\.\d+\.\d{2}$/;

function assertLocalizedLabel(label, context) {
  assert.equal(typeof label, "object", `${context} label must be an object`);
  for (const locale of LOCALES) {
    assert.equal(typeof label[locale], "string", `${context} label.${locale} must be a string`);
    assert.ok(label[locale].trim().length > 0, `${context} label.${locale} must be non-empty`);
  }
}

test("compatibility data satisfies schema structure and internal consistency", () => {
  assert.equal(data.format, "turboism-docs.compatibility/v1");
  assert.match(data.sourceCommit, /^[0-9a-f]{9}$/);
  assert.match(data.sourceCommitFull, /^[0-9a-f]{40}$/);
  assert.ok(data.sourceCommitFull.startsWith(data.sourceCommit));
  assert.equal(data.matrixFormat, "turboism.compatibility-matrix/v1");
  assert.equal(data.boundariesFormat, "turboism.version-boundaries/v1");

  assert.ok(Array.isArray(data.reviewedVersions) && data.reviewedVersions.length > 0);
  for (const version of data.reviewedVersions) {
    assert.match(version, CUBISM_VERSION_RE);
  }
  const expectedRange = `${data.reviewedVersions[0]}–${data.reviewedVersions[data.reviewedVersions.length - 1]}`;
  assert.equal(data.reviewedRange, expectedRange);

  assert.ok(Array.isArray(data.minorLines) && data.minorLines.length > 0);
  const coveredByLines = data.minorLines.flatMap((line) => line.versions);
  assert.deepEqual(coveredByLines, data.reviewedVersions);
  for (const line of data.minorLines) {
    assert.equal(line.count, line.versions.length);
    assert.equal(line.range, `${line.versions[0]}–${line.versions[line.versions.length - 1]}`);
    assert.ok(line.totalCapabilities > 0);
    assert.ok(
      line.admittedCapabilitiesStart >= 0 &&
        line.admittedCapabilitiesStart <= line.admittedCapabilitiesEnd &&
        line.admittedCapabilitiesEnd <= line.totalCapabilities,
    );
    assert.equal(
      line.fullGroups + line.partialGroups + line.noneGroups,
      data.capabilityGroups.length,
    );
  }

  assert.ok(Array.isArray(data.plugins) && data.plugins.length > 0);
  for (const plugin of data.plugins) {
    assert.ok(plugin.directory && plugin.id && plugin.name);
    assert.equal(
      typeof plugin.bundled,
      "boolean",
      `plugin ${plugin.directory} must declare boolean bundled`,
    );
    assert.ok(plugin.supportedCount >= 0 && plugin.supportedCount <= data.reviewedVersions.length);
    for (const feature of plugin.partialFeatures) {
      assertLocalizedLabel(feature.label, `plugin ${plugin.directory} feature ${feature.key}`);
    }
  }
  const demoPlugin = data.plugins.find((p) => p.directory === "demo");
  assert.ok(demoPlugin, "demo plugin must remain present in compatibility data");
  assert.equal(demoPlugin.bundled, false, "development-only demo plugin must not be bundled");
  assert.equal(
    data.plugins.filter((p) => p.bundled).length,
    40,
    "expected 40 bundled first-party plugins",
  );

  assert.ok(Array.isArray(data.capabilityGroups) && data.capabilityGroups.length > 0);
  for (const group of data.capabilityGroups) {
    assertLocalizedLabel(group.label, `capability group ${group.id}`);
    assert.ok(group.totalCapabilities > 0);
    for (const line of data.minorLines) {
      const cell = group.minorCoverage[line.line];
      assert.ok(cell, `group ${group.id} missing coverage for ${line.line}`);
      assert.equal(cell.total, group.totalCapabilities);
    }
  }

  assert.ok(Array.isArray(data.restrictedCapabilities));
  for (const cap of data.restrictedCapabilities) {
    assertLocalizedLabel(cap.label, `restricted capability ${cap.id}`);
    assert.ok(cap.admittedRange && cap.missingRange);
  }
});

test("release table covers current Stable release and preserves 0.44.0 history", () => {
  assert.ok(Array.isArray(data.releases) && data.releases.length >= 2);
  const current = data.releases[0];
  const previous = data.releases.find((r) => r.version === "0.44.0");
  assert.ok(current);
  assert.match(current.version, STABLE_SEMVER_RE);
  assert.notEqual(current.version, "0.44.0");
  assert.equal(current.channel, "stable");
  assert.deepEqual(current.cubismVersions, data.reviewedVersions);
  assert.equal(current.cubismRange, data.reviewedRange);
  assert.deepEqual(current.platforms, ["windows-x64"]);

  assert.ok(previous);
  assert.equal(previous.channel, "stable");
  assert.deepEqual(previous.cubismVersions, ["5.2.03", "5.3.02", "5.3.03"]);
  assert.deepEqual(previous.platforms, ["windows-x64"]);
});

test("Japanese compatibility labels use 貢献 instead of simplified Chinese 贡献", () => {
  const syncScript = readFileSync("scripts/sync-compatibility.mjs", "utf8");
  const jaLabelMatches = [...syncScript.matchAll(/\bja:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(jaLabelMatches.length > 0, "sync-compatibility.mjs must define ja labels");
  for (const label of jaLabelMatches) {
    assert.ok(
      !label.includes("贡献"),
      `Japanese label in sync-compatibility.mjs must not contain simplified Chinese 贡献: ${label}`,
    );
  }
  assert.ok(
    jaLabelMatches.some((label) => label.includes("貢献")),
    "Japanese labels in sync-compatibility.mjs must use Japanese 貢献",
  );

  const jaDataLabels = [];
  for (const plugin of data.plugins) {
    for (const feature of plugin.partialFeatures) {
      jaDataLabels.push(feature.label.ja);
    }
  }
  for (const group of data.capabilityGroups) {
    jaDataLabels.push(group.label.ja);
  }
  for (const cap of data.restrictedCapabilities) {
    jaDataLabels.push(cap.label.ja);
  }
  assert.ok(jaDataLabels.length > 0);
  for (const label of jaDataLabels) {
    assert.ok(
      !label.includes("贡献"),
      `Japanese label in lib/compatibility/data.json must not contain simplified Chinese 贡献: ${label}`,
    );
  }
  assert.ok(
    jaDataLabels.some((label) => label.includes("貢献")),
    "Japanese labels in lib/compatibility/data.json must use Japanese 貢献",
  );
});

test("Chinese compatibility labels use unified Warp Deformer terminology", () => {
  const datasets = [data, JSON.parse(readFileSync("lib/compatibility/beta-data.json", "utf8"))];
  for (const dataset of datasets) {
    const group = dataset.capabilityGroups.find((entry) => entry.id === "warp-mirror");
    assert.equal(group?.label.zh, "弯曲变形器镜像");
  }
});

test("sync-compatibility rewrites source label variants to the documented terminology", () => {
  assert.equal(
    normalizeLocalizedLabel({ en: "Warp deformer mirror", zh: "曲面变形器镜像" }).zh,
    "弯曲变形器镜像",
  );
  assert.equal(normalizeLocalizedLabel({ ja: "物理演算贡献", zh: "贡献" }).ja, "物理演算貢献");
  assert.equal(normalizeLocalizedLabel({ zh: "贡献" }).zh, "贡献");
  assert.deepEqual(normalizeLocalizedLabel({ en: "Warp deformer mirror", ko: "워프" }), {
    en: "Warp deformer mirror",
    ko: "워프",
  });
  assert.equal(normalizeLocalizedLabel(null), null);
  assert.equal(normalizeLocalizedLabel("Warp deformer mirror"), "Warp deformer mirror");
});

test("all officialSource entries localize Live2D manual URLs and feature names across en/zh/ja/ko", () => {
  const entries = [];
  for (const plugin of data.plugins) {
    for (const feature of plugin.partialFeatures) {
      if (feature.officialSource) {
        entries.push({
          context: `plugin ${plugin.directory} feature ${feature.key}`,
          source: feature.officialSource,
          expectNames: true,
        });
      }
    }
  }
  for (const cap of data.restrictedCapabilities) {
    if (cap.officialSource) {
      entries.push({
        context: `restricted capability ${cap.id}`,
        source: cap.officialSource,
        expectNames: false,
      });
    }
  }

  assert.equal(entries.length, 11, "expected 11 officialSource entries in compatibility data");
  for (const { context, source, expectNames } of entries) {
    assert.equal(source.url, undefined, `${context} must use localized urls instead of bare url`);
    assert.equal(typeof source.urls, "object", `${context} must define urls object`);
    assert.match(source.urls.en, /^https:\/\/docs\.live2d\.com\/en\/cubism-editor-manual\//);
    assert.match(source.urls.zh, /^https:\/\/docs\.live2d\.com\/zh-CHS\/cubism-editor-manual\//);
    assert.match(source.urls.ja, /^https:\/\/docs\.live2d\.com\/cubism-editor-manual\//);
    assert.match(source.urls.ko, /^https:\/\/docs\.live2d\.com\/ko\/cubism-editor-manual\//);
    assert.ok(!source.urls.en.includes("/zh-CHS/"));
    assert.ok(!source.urls.ja.includes("/zh-CHS/"));
    assert.ok(!source.urls.ko.includes("/zh-CHS/"));

    if (expectNames) {
      for (const key of ["nameEn", "nameZh", "nameJa", "nameKo"]) {
        assert.equal(typeof source[key], "string", `${context} must define ${key}`);
        assert.ok(source[key].trim().length > 0, `${context}.${key} must be non-empty`);
      }
    }
  }

  const mapped = localizeOfficialSourceUrl(
    "https://docs.live2d.com/zh-CHS/cubism-editor-manual/updates-history5-1/",
  );
  assert.deepEqual(mapped, {
    en: "https://docs.live2d.com/en/cubism-editor-manual/updates-history5-1/",
    zh: "https://docs.live2d.com/zh-CHS/cubism-editor-manual/updates-history5-1/",
    ja: "https://docs.live2d.com/cubism-editor-manual/updates-history5-1/",
    ko: "https://docs.live2d.com/ko/cubism-editor-manual/updates-history5-1/",
  });

  const normalized = normalizeOfficialSource({
    version: "5.3.00",
    url: "https://docs.live2d.com/zh-CHS/cubism-editor-manual/updates-history/",
    nameZh: "部件离屏绘制（可设部件不透明度与剪贴蒙版）",
    nameEn: "Part offscreen drawing (part opacity and clipping masks)",
  });
  assert.ok(normalized.nameJa && normalized.nameJa !== normalized.nameEn);
  assert.ok(normalized.nameKo && normalized.nameKo !== normalized.nameEn);
  assert.equal(normalized.urls.ja, "https://docs.live2d.com/cubism-editor-manual/updates-history/");
  assert.equal(
    normalized.urls.ko,
    "https://docs.live2d.com/ko/cubism-editor-manual/updates-history/",
  );
});

test("all four locales split artist compatibility guide from SDK reference compatibility matrix", () => {
  for (const suffix of ["", ".zh", ".ja", ".ko"]) {
    const useMeta = JSON.parse(readFileSync(`content/docs/stable/use/meta${suffix}.json`, "utf8"));
    assert.ok(
      useMeta.pages.includes("compatibility"),
      `use/meta${suffix}.json must include compatibility`,
    );

    const refMeta = JSON.parse(
      readFileSync(`content/docs/stable/reference/meta${suffix}.json`, "utf8"),
    );
    assert.ok(
      refMeta.pages.includes("compatibility-matrix"),
      `reference/meta${suffix}.json must include compatibility-matrix`,
    );

    const usePage = readFileSync(`content/docs/stable/use/compatibility${suffix}.mdx`, "utf8");
    assert.match(usePage, /<CompatibilityReleaseSummary\b/);
    assert.match(usePage, /<CompatibilityReleaseTable\b/);
    assert.match(usePage, /<CompatibilityCurrentVersion\b/);
    assert.match(usePage, /<CompatibilityPluginTable\b/);
    assert.doesNotMatch(
      usePage,
      /<CompatibilityCoverageSummary\b/,
      `use/compatibility${suffix}.mdx must not embed CompatibilityCoverageSummary`,
    );
    assert.doesNotMatch(
      usePage,
      /<CompatibilityCapabilityTable\b/,
      `use/compatibility${suffix}.mdx must not embed CompatibilityCapabilityTable`,
    );
    assert.match(
      usePage,
      /\(\.\.\/reference\/compatibility-matrix\)/,
      `use/compatibility${suffix}.mdx must link to ../reference/compatibility-matrix`,
    );
    assert.doesNotMatch(
      usePage,
      /\b0\.67\.4\b/,
      `use/compatibility${suffix}.mdx must not hardcode 0.67.4`,
    );
    assert.doesNotMatch(
      usePage,
      /\b5\.3\.04\b/,
      `use/compatibility${suffix}.mdx must not hardcode 5.3.04`,
    );

    const refPage = readFileSync(
      `content/docs/stable/reference/compatibility-matrix${suffix}.mdx`,
      "utf8",
    );
    assert.match(refPage, /<CompatibilityCoverageSummary\b/);
    assert.match(refPage, /<CompatibilityCapabilityTable\b/);
    assert.match(refPage, /<CompatibilityReviewedRange\b/);
    assert.match(refPage, /<CompatibilityMinorLineRange\b/);
    assert.match(
      refPage,
      /\(\.\.\/use\/compatibility\)/,
      `reference/compatibility-matrix${suffix}.mdx must link back to ../use/compatibility`,
    );
    assert.doesNotMatch(
      refPage,
      /\b0\.67\.4\b/,
      `reference/compatibility-matrix${suffix}.mdx must not hardcode 0.67.4`,
    );
    assert.doesNotMatch(
      refPage,
      /\b5\.3\.04\b/,
      `reference/compatibility-matrix${suffix}.mdx must not hardcode 5.3.04`,
    );
    assert.match(refPage, /5\.1\.02/);
    assert.match(refPage, /5\.2\.00/);
  }
});

test("sync-compatibility fails closed on missing or malformed inputs", () => {
  const dir = mkdtempSync(join(tmpdir(), "turboism-compat-test-"));
  try {
    assert.throws(
      () => buildCompatibilityData(dir, { releaseVersion: "0.70.16" }),
      /Missing required version boundaries file/,
    );

    const boundariesDir = join(dir, "compatibility", "cubism");
    mkdirSync(boundariesDir, { recursive: true });
    writeFileSync(join(boundariesDir, "version-boundaries.json"), "{bad json", "utf8");
    assert.throws(
      () => buildCompatibilityData(dir, { releaseVersion: "0.70.16" }),
      /Malformed JSON in version boundaries file/,
    );

    writeFileSync(
      join(boundariesDir, "version-boundaries.json"),
      JSON.stringify({ format: "turboism.version-boundaries/v1", boundaries: [] }),
      "utf8",
    );
    assert.throws(
      () => buildCompatibilityData(dir, { releaseVersion: "0.70.16" }),
      /Missing generated compatibility matrix/,
    );

    const matrixDir = join(dir, "build", "generated", "compatibility", "cubism");
    mkdirSync(matrixDir, { recursive: true });
    writeFileSync(join(matrixDir, "compatibility-matrix.json"), "{bad json", "utf8");
    assert.throws(
      () => buildCompatibilityData(dir, { releaseVersion: "0.70.16" }),
      /Malformed JSON in compatibility matrix file/,
    );

    assert.throws(() => readBundledPlugins(dir), /Missing required release plugins manifest/);
    const packagingDir = join(dir, "packaging");
    mkdirSync(packagingDir, { recursive: true });
    writeFileSync(join(packagingDir, "release-plugins.txt"), "# empty\n", "utf8");
    assert.throws(() => readBundledPlugins(dir), /Release plugins manifest is empty/);
    writeFileSync(
      join(packagingDir, "release-plugins.txt"),
      ":plugins:acp\n:plugins:mcp\n",
      "utf8",
    );
    assert.deepEqual([...readBundledPlugins(dir)], ["acp", "mcp"]);

    assert.throws(
      () => resolveReleaseVersion({ releaseVersion: "0.70.16-beta.1" }),
      /Invalid Stable release version/,
    );
    assert.throws(
      () => resolveReleaseVersion({ publicationTargetPath: join(dir, "missing.json") }),
      /Publication target metadata file not found/,
    );
    const badTarget = join(dir, "target.json");
    writeFileSync(badTarget, JSON.stringify({ version: "not-a-version" }), "utf8");
    assert.throws(
      () => resolveReleaseVersion({ publicationTargetPath: badTarget }),
      /Invalid or missing Stable release version/,
    );
    const goodTarget = join(dir, "good-target.json");
    writeFileSync(goodTarget, JSON.stringify({ version: "0.70.16" }), "utf8");
    assert.equal(resolveReleaseVersion({ publicationTargetPath: goodTarget }), "0.70.16");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const tablesSource = readFileSync("components/compatibility-tables.tsx", "utf8");
const sharedCompatibilitySource = readFileSync("lib/compatibility-shared.mjs", "utf8");

test("all four locales define localized captions for all five compatibility tables", () => {
  const captionKeys = [
    "releaseTableCaption",
    "pluginTableCaption",
    "minorLineSummaryTableCaption",
    "capabilityGroupTableCaption",
    "restrictedCapabilityTableCaption",
  ];

  for (const locale of ["en", "zh", "ja", "ko"]) {
    const strings = COMPATIBILITY_UI_STRINGS[locale];
    assert.ok(strings, `COMPATIBILITY_UI_STRINGS must define locale "${locale}"`);

    for (const key of captionKeys) {
      assert.equal(
        typeof strings[key],
        "string",
        `COMPATIBILITY_UI_STRINGS.${locale}.${key} must be a string`,
      );
      assert.ok(
        strings[key].trim().length > 0,
        `COMPATIBILITY_UI_STRINGS.${locale}.${key} must be a non-empty string`,
      );
    }
  }
});

test("compatibility tables use focusable ScrollableTableRegion wrappers and sr-only captions", () => {
  const helperMatch = tablesSource.match(/function ScrollableTableRegion\([\s\S]*?\n\}\n/);
  assert.ok(helperMatch, "ScrollableTableRegion helper must be defined");
  const helperBody = helperMatch[0];

  assert.match(helperBody, /role="region"/);
  assert.match(helperBody, /aria-label=\{caption\}/);
  assert.match(helperBody, /tabIndex=\{0\}/);
  assert.match(helperBody, /focus-visible:outline-2 focus-visible:outline-offset-2/);

  const regionUsages = tablesSource.match(/<ScrollableTableRegion\b/g) ?? [];
  assert.equal(
    regionUsages.length,
    5,
    "All five compatibility tables must use ScrollableTableRegion",
  );

  const srOnlyCaptions = tablesSource.match(/<caption className="sr-only">/g) ?? [];
  assert.equal(
    srOnlyCaptions.length,
    5,
    "All five compatibility tables must render an sr-only caption",
  );
});

test("compatibility tables declare scope='col' on column headers and scope='row' on row headers", () => {
  const bareThTags = tablesSource.match(/<th\b(?![^>]*\bscope=)/g) ?? [];
  assert.equal(
    bareThTags.length,
    0,
    "Every <th> in compatibility-tables.tsx must declare a scope attribute",
  );

  const colHeaders = tablesSource.match(/<th\b[^>]*\bscope="col"/g) ?? [];
  assert.equal(
    colHeaders.length,
    18,
    "All 18 <thead> <th> templates across the five tables must declare scope='col'",
  );

  const rowHeaders = tablesSource.match(/<th\b[^>]*\bscope="row"/g) ?? [];
  assert.equal(
    rowHeaders.length,
    5,
    "All five compatibility tables must render a <th scope='row'> in tbody",
  );
});

test("renderCoverageCell hides raw status glyphs and provides sr-only text alternatives", () => {
  const fnMatch = tablesSource.match(/function renderCoverageCell\([\s\S]*?\n\}/);
  assert.ok(fnMatch, "renderCoverageCell must be defined");
  const fnBody = fnMatch[0];

  for (const glyph of ["✓", "✗", "◐ → ✓", "◐"]) {
    assert.ok(
      fnBody.includes(`<span aria-hidden="true">${glyph}</span>`),
      `renderCoverageCell must wrap "${glyph}" in <span aria-hidden="true">`,
    );
  }

  for (const labelKey of ["statusFullLabel", "statusNoneLabel", "statusPartialLabel"]) {
    assert.ok(
      fnBody.includes(`<span className="sr-only">{s.${labelKey}}</span>`),
      `renderCoverageCell must render sr-only text using s.${labelKey}`,
    );
  }
});

test("resolveReleaseVersion supports Beta prerelease versions when channel is beta", () => {
  assert.equal(
    resolveReleaseVersion({ channel: "beta", releaseVersion: "0.70.18-beta.1" }),
    "0.70.18-beta.1",
  );
  assert.throws(
    () => resolveReleaseVersion({ channel: "beta", releaseVersion: "not-a-version" }),
    /Invalid Beta release version/,
  );
});

test("beta compatibility data covers Beta prerelease alongside current Stable and 0.44.0", () => {
  const betaData = JSON.parse(readFileSync("lib/compatibility/beta-data.json", "utf8"));
  assert.equal(betaData.format, "turboism-docs.compatibility/v1");
  assert.ok(Array.isArray(betaData.releases) && betaData.releases.length >= 3);
  assert.equal(betaData.releases[0].channel, "beta");
  assert.match(betaData.releases[0].version, /^\d+\.\d+\.\d+-beta\.\d+$/);
  assert.equal(betaData.releases[1].channel, "stable");
  assert.match(betaData.releases[1].version, STABLE_SEMVER_RE);
  assert.ok(betaData.releases.some((r) => r.version === "0.44.0" && r.channel === "stable"));
  assert.equal(
    betaData.plugins.filter((p) => p.bundled).length,
    42,
    "expected 42 bundled first-party plugins in beta compatibility data",
  );
  for (const plugin of betaData.plugins.filter((p) => p.bundled)) {
    assert.equal(
      typeof plugin.turboismApi,
      "string",
      `bundled beta plugin ${plugin.directory} must declare turboismApi`,
    );
    assert.match(
      plugin.turboismApi,
      /^\[(\d+\.\d+\.\d+),(\d+\.\d+\.\d+)?\)$/,
      `bundled beta plugin ${plugin.directory} must have a valid turboismApi range`,
    );
  }
  assert.match(tablesSource, /getCompatibilityData\(channel\)/);
  assert.match(tablesSource, /getReleaseChannelName/);
});

test("readPluginTurboismApi reads compatibility.turboismApi from plugin.json and rejects malformed JSON", () => {
  const dir = mkdtempSync(join(tmpdir(), "turboism-plugin-api-test-"));
  try {
    assert.equal(readPluginTurboismApi(dir, "missing-plugin"), null);

    const pluginMetaDir = join(
      dir,
      "plugins",
      "mcp",
      "src",
      "main",
      "resources",
      "META-INF",
      "turboism",
    );
    mkdirSync(pluginMetaDir, { recursive: true });
    writeFileSync(
      join(pluginMetaDir, "plugin.json"),
      JSON.stringify({
        id: "dev.turboism.plugin.mcp",
        compatibility: { turboismApi: "[0.70.19,)" },
      }),
      "utf8",
    );
    assert.equal(readPluginTurboismApi(dir, "mcp"), "[0.70.19,)");

    writeFileSync(join(pluginMetaDir, "plugin.json"), "{bad json", "utf8");
    assert.throws(
      () => readPluginTurboismApi(dir, "mcp"),
      /Malformed JSON in plugin manifest for mcp/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CompatibilityPluginTable uses human-readable names, filters bundled plugins, and omits internal CI jargon", () => {
  assert.match(tablesSource, /activeData\.plugins\.filter\(\(plugin\) => plugin\.bundled\)/);
  assert.match(tablesSource, /\{plugin\.name\}/);
  assert.doesNotMatch(tablesSource, /<code>\{plugin\.directory\}<\/code>/);

  assert.match(tablesSource, /resolvePartialFeatureParts\(/);
  const sampleNote = data.plugins
    .flatMap((plugin) => plugin.partialFeatures)
    .find((feature) => feature.boundaryPrefix && feature.officialSource);
  assert.ok(sampleNote, "Expected at least one partial feature with officialSource");
  for (const locale of LOCALES) {
    const parts = resolvePartialFeatureParts(sampleNote, locale);
    assert.equal(parts.suffixUrl, sampleNote.officialSource.urls[locale]);
    assert.ok(parts.suffixText && parts.suffixText.length > 0);
  }

  const forbiddenTerms = [
    "validation/cubism-version-matrix/campaign-jobs.json",
    "FINAL campaign result",
    "FINAL 结果",
    "FINAL 結果",
    "FINAL 결과",
    "triage",
    "probe drift",
    "探针漂移",
    "プローブドリフト",
    "프로브 드리프트",
    "narrowing selector contract",
    "class-pin gate",
    "选择器契约",
    "セレクタコントラクト",
    "선택자 계약",
  ];
  for (const term of forbiddenTerms) {
    assert.ok(
      !tablesSource.includes(term),
      `components/compatibility-tables.tsx must not expose internal CI or compiler term "${term}"`,
    );
    assert.ok(
      !sharedCompatibilitySource.includes(term),
      `lib/compatibility-shared.mjs must not expose internal CI or compiler term "${term}"`,
    );
  }
});
