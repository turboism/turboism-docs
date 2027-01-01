import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "../lib/channel-routing.mjs";
import {
  buildErrorCodesFilterIndex,
  filterErrorCodes,
  isErrorCodeAnchorHidden,
} from "../lib/error-codes-filter.mjs";
import {
  formatErrorCodesSummary,
  formatErrorCodeTemplate,
} from "../lib/error-codes-filter-runtime.mjs";
import {
  buildErrorCodeResultUrl,
  fuseErrorCodeSearchResults,
  loadChannelErrorCodesIndex,
  searchErrorCodes,
} from "../lib/error-codes-search.mjs";
import {
  ERROR_CODE_BLOCKING_VALUES,
  ERROR_CODES_UI_STRINGS,
  getErrorCodesClientStrings,
} from "../lib/error-codes-ui-strings.mjs";
import { cleanProcessedMarkdown } from "../lib/llms-format.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("buildErrorCodesFilterIndex enforces Stable/Beta channel isolation across all four locales", () => {
  for (const locale of DOC_LANGUAGES) {
    const stableIndex = buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale });
    const betaIndex = buildErrorCodesFilterIndex({ channel: CHANNEL_BETA, locale });

    assert.equal(stableIndex.channel, CHANNEL_STABLE);
    assert.equal(stableIndex.locale, locale);
    assert.equal(stableIndex.groups.length, 6);
    assert.equal(stableIndex.entries.length, 49);
    assert.equal(
      stableIndex.groups.some((g) => g.id === "python-interpreter-preflight"),
      false,
      "Stable filter index must not include python-interpreter-preflight group",
    );
    assert.equal(
      stableIndex.entries.some((e) => e.code === "PYTHON_RUNTIME_UNAVAILABLE"),
      false,
      "Stable filter index must not include PYTHON_RUNTIME_UNAVAILABLE",
    );

    assert.equal(betaIndex.channel, CHANNEL_BETA);
    assert.equal(betaIndex.locale, locale);
    assert.equal(betaIndex.groups.length, 7);
    assert.equal(betaIndex.entries.length, 58);
    assert.equal(
      betaIndex.groups.some((g) => g.id === "python-interpreter-preflight"),
      true,
      "Beta filter index should include python-interpreter-preflight group",
    );
    assert.equal(
      betaIndex.entries.some((e) => e.code === "PYTHON_RUNTIME_UNAVAILABLE"),
      true,
      "Beta filter index should include PYTHON_RUNTIME_UNAVAILABLE",
    );

    for (const blocking of ERROR_CODE_BLOCKING_VALUES) {
      assert.ok(
        stableIndex.blockingLabels[blocking],
        `Missing blocking label "${blocking}" for ${locale}`,
      );
    }
    assert.ok(ERROR_CODES_UI_STRINGS[locale].filterSearchPlaceholder);
    assert.ok(ERROR_CODES_UI_STRINGS[locale].copyCodeLabel("PLUGIN_INSTALL_BUSY"));
    assert.ok(ERROR_CODES_UI_STRINGS[locale].copyLinkLabel("PLUGIN_INSTALL_BUSY"));
  }
});

test("filterErrorCodes filters by keyword, domain group, blocking status, and supports empty state", () => {
  const index = buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale: "en" });

  const unfiltered = filterErrorCodes(index);
  assert.equal(unfiltered.hasActiveFilter, false);
  assert.equal(unfiltered.matchedEntries, 49);
  assert.equal(unfiltered.matchedGroups, 6);

  const hashMatch = filterErrorCodes(index, { query: "HASH_MISMATCH" });
  assert.equal(hashMatch.hasActiveFilter, true);
  assert.equal(hashMatch.visibleAnchors.has("plugin_artifact_hash_mismatch"), true);
  assert.equal(hashMatch.matchedGroups, 1);

  const exitSix = filterErrorCodes(index, { query: "exit-code-6" });
  assert.equal(exitSix.visibleAnchors.has("exit-code-6"), true);
  assert.equal(exitSix.matchedEntries, 1);

  const partialOnly = filterErrorCodes(index, { blocking: ["partial"] });
  assert.equal(partialOnly.matchedEntries, 1);
  assert.equal(partialOnly.visibleAnchors.has("exit-code-2"), true);
  assert.equal(partialOnly.visibleGroupIds.has("installer-exit-codes"), true);
  assert.equal(partialOnly.visibleGroupIds.has("startup-plugin-loading"), false);

  const groupFiltered = filterErrorCodes(index, {
    groups: ["installer-exit-codes"],
    blocking: ["no"],
  });
  assert.equal(groupFiltered.matchedEntries, 2);
  assert.equal(groupFiltered.visibleAnchors.has("exit-code-4"), true);
  assert.equal(groupFiltered.visibleAnchors.has("exit-code-6"), true);
  assert.equal(groupFiltered.visibleAnchors.has("exit-code-3"), false);

  const empty = filterErrorCodes(index, { query: "NON_EXISTENT_ERROR_CODE_XYZ" });
  assert.equal(empty.hasActiveFilter, true);
  assert.equal(empty.matchedEntries, 0);
  assert.equal(empty.matchedGroups, 0);
});

test("isErrorCodeAnchorHidden detects hidden entries and groups when filters are active", () => {
  const index = buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale: "en" });

  const unfiltered = filterErrorCodes(index);
  assert.equal(isErrorCodeAnchorHidden("exit-code-3", index, unfiltered), false);
  assert.equal(isErrorCodeAnchorHidden("installer-exit-codes", index, unfiltered), false);

  const filtered = filterErrorCodes(index, { groups: ["download-mirror-network"] });
  assert.equal(isErrorCodeAnchorHidden("exit-code-3", index, filtered), true);
  assert.equal(isErrorCodeAnchorHidden("installer-exit-codes", index, filtered), true);
  assert.equal(isErrorCodeAnchorHidden("download-mirror-network", index, filtered), false);
  assert.equal(isErrorCodeAnchorHidden("plugin_mirror_unavailable", index, filtered), false);
  assert.equal(isErrorCodeAnchorHidden("unknown-anchor", index, filtered), false);
});

test("searchErrorCodes returns exact #anchor URLs and fuseErrorCodeSearchResults promotes strong hits", () => {
  const stableIndex = loadChannelErrorCodesIndex(CHANNEL_STABLE);
  const betaIndex = loadChannelErrorCodesIndex(CHANNEL_BETA);

  assert.equal(
    buildErrorCodeResultUrl({
      channel: CHANNEL_STABLE,
      locale: "zh",
      anchor: "plugin_artifact_hash_mismatch",
    }),
    "/docs/zh/reference/error-codes#plugin_artifact_hash_mismatch",
  );
  assert.equal(
    buildErrorCodeResultUrl({
      channel: CHANNEL_BETA,
      locale: "ja",
      anchor: "python_runtime_unavailable",
    }),
    "/docs/ja/beta/reference/error-codes#python_runtime_unavailable",
  );

  const hashHits = searchErrorCodes(stableIndex, "PLUGIN_ARTIFACT_HASH_MISMATCH", {
    locale: "en",
    includeScore: true,
  });
  assert.equal(hashHits[0]?.url, "/docs/en/reference/error-codes#plugin_artifact_hash_mismatch");
  assert.equal(hashHits[0]?.errorCode.blocking, "yes");

  const exitHits = searchErrorCodes(stableIndex, "6", { locale: "zh", includeScore: true });
  assert.equal(exitHits[0]?.url, "/docs/zh/reference/error-codes#exit-code-6");
  assert.equal(exitHits[0]?.errorCode.kind, "exit-code");

  const stablePythonHits = searchErrorCodes(stableIndex, "PYTHON_RUNTIME_UNAVAILABLE", {
    locale: "en",
  });
  assert.equal(
    stablePythonHits.some((item) => item.errorCode.code === "PYTHON_RUNTIME_UNAVAILABLE"),
    false,
  );

  const betaPythonHits = searchErrorCodes(betaIndex, "PYTHON_RUNTIME_UNAVAILABLE", {
    locale: "en",
    includeScore: true,
  });
  assert.equal(
    betaPythonHits[0]?.url,
    "/docs/en/beta/reference/error-codes#python_runtime_unavailable",
  );

  const fused = fuseErrorCodeSearchResults({
    mergedResults: [
      { id: "doc-1", type: "page", url: "/docs/en/troubleshooting", content: "Docs" },
    ],
    errorCodeResults: hashHits,
    query: "PLUGIN_ARTIFACT_HASH_MISMATCH",
  });
  assert.equal(fused[0].url, "/docs/en/reference/error-codes#plugin_artifact_hash_mismatch");
  assert.equal("_score" in fused[0], false);
});

test("cleanProcessedMarkdown strips ErrorCodesInteractive wrapper while preserving static tables", () => {
  const raw = readFileSync(
    path.join(REPO_ROOT, "content", "docs", "stable", "reference", "error-codes.mdx"),
    "utf8",
  );
  const cleaned = cleanProcessedMarkdown(raw, {
    channel: CHANNEL_STABLE,
    language: "en",
    pagePath: "reference/error-codes.mdx",
  });

  assert.equal(cleaned.includes("<ErrorCodesInteractive>"), false);
  assert.equal(cleaned.includes("</ErrorCodesInteractive>"), false);
  assert.ok(cleaned.includes("## Installer Exit Codes [#installer-exit-codes]"));
  assert.ok(cleaned.includes("`PLUGIN_ARTIFACT_HASH_MISMATCH`"));
});

test("buildErrorCodesFilterIndex caches immutable indexes per (channel, locale)", () => {
  for (const locale of DOC_LANGUAGES) {
    const stableA = buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale });
    const stableB = buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale });
    const betaA = buildErrorCodesFilterIndex({ channel: CHANNEL_BETA, locale });
    const betaB = buildErrorCodesFilterIndex({ channel: CHANNEL_BETA, locale });

    assert.equal(stableA, stableB, `Stable cache hit must return same instance for ${locale}`);
    assert.equal(betaA, betaB, `Beta cache hit must return same instance for ${locale}`);
    assert.notEqual(stableA, betaA, `Stable and Beta indexes must stay isolated for ${locale}`);

    assert.equal(Object.isFrozen(stableA), true);
    assert.equal(Object.isFrozen(stableA.blockingLabels), true);
    assert.equal(Object.isFrozen(stableA.groups), true);
    assert.equal(Object.isFrozen(stableA.entries), true);
    assert.equal(Object.isFrozen(stableA.groups[0]), true);
    assert.equal(Object.isFrozen(stableA.entries[0]), true);
  }

  assert.notEqual(
    buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale: "en" }),
    buildErrorCodesFilterIndex({ channel: CHANNEL_STABLE, locale: "zh" }),
  );
});

test("getErrorCodesClientStrings returns serializable single-locale templates matching UI strings", () => {
  for (const locale of DOC_LANGUAGES) {
    const clientStrings = getErrorCodesClientStrings(locale);
    const uiStrings = ERROR_CODES_UI_STRINGS[locale];

    assert.equal(Object.isFrozen(clientStrings), true);
    assert.deepEqual(JSON.parse(JSON.stringify(clientStrings)), clientStrings);
    for (const [key, value] of Object.entries(clientStrings)) {
      assert.equal(
        typeof value,
        "string",
        `Client string "${key}" for ${locale} must be a serializable string`,
      );
    }

    assert.equal(
      formatErrorCodesSummary(clientStrings.filterResultsSummaryTemplate, 12, 49, 2, 6),
      uiStrings.filterResultsSummary(12, 49, 2, 6),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copyCodeLabelTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copyCodeLabel("PLUGIN_INSTALL_BUSY"),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copiedCodeStatusTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copiedCodeStatus("PLUGIN_INSTALL_BUSY"),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copyCodeFailedStatusTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copyCodeFailedStatus("PLUGIN_INSTALL_BUSY"),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copyLinkLabelTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copyLinkLabel("PLUGIN_INSTALL_BUSY"),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copiedLinkStatusTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copiedLinkStatus("PLUGIN_INSTALL_BUSY"),
    );
    assert.equal(
      formatErrorCodeTemplate(clientStrings.copyLinkFailedStatusTemplate, "PLUGIN_INSTALL_BUSY"),
      uiStrings.copyLinkFailedStatus("PLUGIN_INSTALL_BUSY"),
    );
  }
});

test("ErrorCodesInteractive enforces route-level registration and client bundle boundaries", () => {
  const mdxSource = readFileSync(path.join(REPO_ROOT, "components", "mdx.tsx"), "utf8");
  const docsPageSource = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const clientSource = readFileSync(
    path.join(REPO_ROOT, "components", "error-codes-interactive.tsx"),
    "utf8",
  );
  const runtimeSource = readFileSync(
    path.join(REPO_ROOT, "lib", "error-codes-filter-runtime.mjs"),
    "utf8",
  );

  assert.equal(
    mdxSource.includes("ErrorCodesInteractive"),
    false,
    "components/mdx.tsx must not globally register ErrorCodesInteractive",
  );
  assert.equal(
    mdxSource.includes("@/components/error-codes"),
    false,
    "components/mdx.tsx must not statically import @/components/error-codes",
  );
  assert.match(
    docsPageSource,
    /docSlug\.join\("\/"\)\s*===\s*"reference\/error-codes"[\s\S]*?import\("@\/components\/error-codes"\)/,
    "lib/docs-page.tsx must dynamically import @/components/error-codes on reference/error-codes",
  );

  assert.equal(
    clientSource.includes("error-codes-filter-runtime.mjs"),
    true,
    "ErrorCodesInteractiveClient must import from error-codes-filter-runtime.mjs",
  );
  assert.equal(
    clientSource.includes("error-codes-filter.mjs"),
    false,
    "ErrorCodesInteractiveClient must not import server-side error-codes-filter.mjs",
  );
  assert.equal(
    clientSource.includes("error-codes-ui-strings.mjs"),
    false,
    "ErrorCodesInteractiveClient must not import all-locale error-codes-ui-strings.mjs",
  );
  assert.equal(
    clientSource.includes("catalog.mjs"),
    false,
    "ErrorCodesInteractiveClient must not import catalog.mjs",
  );
  assert.equal(
    clientSource.includes("data-stable.json") || clientSource.includes("data-beta.json"),
    false,
    "ErrorCodesInteractiveClient must not import channel JSON data",
  );
  assert.equal(
    clientSource.includes("createPortal"),
    false,
    "ErrorCodesInteractiveClient must not mount row copy buttons via createPortal",
  );

  assert.equal(
    runtimeSource.includes("catalog.mjs"),
    false,
    "error-codes-filter-runtime.mjs must not import catalog.mjs",
  );
  assert.equal(
    runtimeSource.includes("data-stable.json") || runtimeSource.includes("data-beta.json"),
    false,
    "error-codes-filter-runtime.mjs must not import channel JSON data",
  );
  assert.equal(
    runtimeSource.includes("error-codes-ui-strings.mjs"),
    false,
    "error-codes-filter-runtime.mjs must not import error-codes-ui-strings.mjs",
  );
});
