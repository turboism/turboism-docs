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
  buildErrorCodeResultUrl,
  fuseErrorCodeSearchResults,
  loadChannelErrorCodesIndex,
  searchErrorCodes,
} from "../lib/error-codes-search.mjs";
import {
  ERROR_CODE_BLOCKING_VALUES,
  ERROR_CODES_UI_STRINGS,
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

test("error-codes CSS and client component wire :has(:target) highlight, hashchange sync, and reserved row-action slot", () => {
  const globalsCss = readFileSync(path.join(REPO_ROOT, "app", "globals.css"), "utf8");
  const interactiveSource = readFileSync(
    path.join(REPO_ROOT, "components", "error-codes-interactive.tsx"),
    "utf8",
  );

  assert.match(
    globalsCss,
    /\[data-error-codes-content\]\s+tbody\s+tr:has\(\[data-error-codes-anchor\]:target\)/,
    "app/globals.css must style targeted error-code rows via :has([data-error-codes-anchor]:target)",
  );
  assert.match(
    globalsCss,
    /\[data-error-codes-content\]\s+tbody\s+tr\[data-error-codes-highlighted="true"\]/,
    "app/globals.css must style hash-synced error-code rows via data-error-codes-highlighted",
  );
  assert.match(
    globalsCss,
    /\[data-error-codes-content\]\s+td:has\(\[data-error-codes-anchor\]\)\s*\{[\s\S]*padding-inline-end:\s*4\.5rem;/,
    "app/globals.css must reserve inline-end space in the first column to prevent hydration reflow",
  );
  assert.match(
    globalsCss,
    /\[data-error-codes-content\]\s+\[data-error-codes-row-actions\]\s*\{[\s\S]*position:\s*absolute;/,
    "app/globals.css must position [data-error-codes-row-actions] inside the reserved slot",
  );
  assert.match(
    interactiveSource,
    /\buseSyncExternalStore\b/,
    "components/error-codes-interactive.tsx must subscribe to hashchange via useSyncExternalStore",
  );
  assert.match(
    interactiveSource,
    /row\.dataset\.errorCodesHighlighted\s*=\s*"true"/,
    "components/error-codes-interactive.tsx must sync data-error-codes-highlighted onto the active row",
  );
});
