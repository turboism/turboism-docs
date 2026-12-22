import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync("lib/compatibility/data.json", "utf8"));

test("compatibility data records pinned source commit and reviewed versions", () => {
  assert.equal(data.format, "turboism-docs.compatibility/v1");
  assert.equal(data.sourceCommit, "5e0f8b02c");
  assert.equal(data.reviewedVersions.length, 20);
  assert.equal(data.reviewedRange, "5.0.00–5.3.04");
  assert.equal(data.plugins.length, 32);
  assert.equal(data.capabilityGroups.length, 37);
  assert.equal(data.restrictedCapabilities.length, 14);
});

test("release table covers 0.67.4 stable and 0.44.0 history", () => {
  const current = data.releases.find((r) => r.version === "0.67.4");
  const previous = data.releases.find((r) => r.version === "0.44.0");
  assert.ok(current);
  assert.equal(current.channel, "stable");
  assert.equal(current.cubismVersions.length, 20);
  assert.equal(current.cubismRange, "5.0.00–5.3.04");
  assert.deepEqual(current.platforms, ["windows-x64"]);
  assert.ok(previous);
  assert.deepEqual(previous.cubismVersions, ["5.2.03", "5.3.02", "5.3.03"]);
  assert.deepEqual(previous.platforms, ["windows-x64"]);
});

test("all four locales provide compatibility pages and navigation entries", () => {
  for (const suffix of ["", ".zh", ".ja", ".ko"]) {
    const meta = JSON.parse(
      readFileSync(`content/docs/stable/use/meta${suffix}.json`, "utf8"),
    );
    assert.ok(
      meta.pages.includes("compatibility"),
      `meta${suffix}.json must include compatibility`,
    );

    const page = readFileSync(
      `content/docs/stable/use/compatibility${suffix}.mdx`,
      "utf8",
    );
    assert.match(page, /<CompatibilityReleaseTable\b/);
    assert.match(page, /<CompatibilityPluginTable\b/);
    assert.match(page, /<CompatibilityCapabilityTable\b/);
    assert.match(page, /0\.44\.0/);
    assert.match(page, /0\.70\.16/);
    assert.match(page, /5\.1\.02/);
    assert.match(page, /5\.2\.00/);
  }
});

const tablesSource = readFileSync("components/compatibility-tables.tsx", "utf8");

test("all four locales define localized captions for all five compatibility tables", () => {
  const captionKeys = [
    "releaseTableCaption",
    "pluginTableCaption",
    "minorLineSummaryTableCaption",
    "capabilityGroupTableCaption",
    "restrictedCapabilityTableCaption",
  ];

  for (const locale of ["en", "zh", "ja", "ko"]) {
    const localePattern = new RegExp(
      `\\b${locale}:\\s*\\{([\\s\\S]*?)\\n  \\},`,
    );
    const localeMatch = tablesSource.match(localePattern);
    assert.ok(localeMatch, `UI_STRINGS must define locale "${locale}"`);

    for (const key of captionKeys) {
      const valuePattern = new RegExp(`\\b${key}:\\s*(?:\\n\\s*)?"([^"]+)"`);
      const valueMatch = localeMatch[1].match(valuePattern);
      assert.ok(
        valueMatch && valueMatch[1].trim().length > 0,
        `UI_STRINGS.${locale}.${key} must be a non-empty string`,
      );
    }
  }
});

test("compatibility tables use focusable ScrollableTableRegion wrappers and sr-only captions", () => {
  const helperMatch = tablesSource.match(
    /function ScrollableTableRegion\([\s\S]*?\n\}\n/,
  );
  assert.ok(helperMatch, "ScrollableTableRegion helper must be defined");
  const helperBody = helperMatch[0];

  assert.match(helperBody, /role="region"/);
  assert.match(helperBody, /aria-label=\{caption\}/);
  assert.match(helperBody, /tabIndex=\{0\}/);
  assert.match(
    helperBody,
    /focus-visible:outline-2 focus-visible:outline-offset-2/,
  );

  const regionUsages = tablesSource.match(/<ScrollableTableRegion\b/g) ?? [];
  assert.equal(
    regionUsages.length,
    5,
    "All five compatibility tables must use ScrollableTableRegion",
  );

  const srOnlyCaptions =
    tablesSource.match(/<caption className="sr-only">/g) ?? [];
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
    19,
    "All 19 <thead> <th> templates across the five tables must declare scope='col'",
  );

  const rowHeaders = tablesSource.match(/<th\b[^>]*\bscope="row"/g) ?? [];
  assert.equal(
    rowHeaders.length,
    5,
    "All five compatibility tables must render a <th scope='row'> in tbody",
  );
});

test("renderCoverageCell hides raw status glyphs and provides sr-only text alternatives", () => {
  const fnMatch = tablesSource.match(
    /function renderCoverageCell\([\s\S]*?\n\}/,
  );
  assert.ok(fnMatch, "renderCoverageCell must be defined");
  const fnBody = fnMatch[0];

  for (const glyph of ["✓", "✗", "◐ → ✓", "◐"]) {
    assert.ok(
      fnBody.includes(`<span aria-hidden="true">${glyph}</span>`),
      `renderCoverageCell must wrap "${glyph}" in <span aria-hidden="true">`,
    );
  }

  for (const labelKey of [
    "statusFullLabel",
    "statusNoneLabel",
    "statusPartialLabel",
  ]) {
    assert.ok(
      fnBody.includes(`<span className="sr-only">{s.${labelKey}}</span>`),
      `renderCoverageCell must render sr-only text using s.${labelKey}`,
    );
  }
});
