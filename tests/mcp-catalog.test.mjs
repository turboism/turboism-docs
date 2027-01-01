import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import {
  buildMcpCatalogDomCache,
  createMcpCopyDelegate,
  formatMcpCopyMessage,
  formatMcpFilterResultsSummary,
  isMcpCatalogPagePath,
  syncMcpCatalogDom,
} from "../lib/mcp-catalog-client.mjs";
import {
  buildMcpCatalogFilterIndex,
  filterMcpCatalog,
  isCatalogAnchorHidden,
} from "../lib/mcp-catalog-filter.mjs";
import { buildMcpCatalogClientStrings } from "../lib/mcp-catalog-ui-strings.mjs";
import {
  buildMcpLlmsSummary,
  getMcpCatalogData,
  groupMcpToolsByDomain,
  MCP_CATALOG_UI_STRINGS,
  MCP_OPERATION_EFFECTS,
  renderMcpCatalogReferenceMarkdown,
  renderMcpCatalogSummaryMarkdown,
} from "../lib/mcp-catalog-shared.mjs";
import {
  buildMcpResultUrl,
  fuseMcpSearchResults,
  loadChannelMcpCatalogIndex,
  searchMcpCatalog,
} from "../lib/mcp-catalog-search.mjs";
import { buildChannelLlmsPath } from "../lib/page-actions.mjs";
import {
  BETA_SEARCH_SCOPES,
  SEARCH_SCOPE_MCP,
  STABLE_SEARCH_SCOPES,
  coerceSearchScopeForChannel,
  getAvailableSearchScopes,
  normalizeSearchScope,
} from "../lib/search-scope.mjs";
import { createChannelSearchHandler } from "../lib/search-route.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("tracked and generated MCP catalogs exist for both Stable and Beta with valid schemas", () => {
  for (const channel of [CHANNEL_STABLE, CHANNEL_BETA]) {
    const trackedPath = path.join(REPO_ROOT, "lib", "mcp", `catalog-${channel}.json`);
    const generatedPath = path.join(REPO_ROOT, "lib", "generated", `mcp-catalog-${channel}.json`);
    assert.ok(existsSync(trackedPath), `Missing tracked catalog: ${trackedPath}`);
    assert.ok(existsSync(generatedPath), `Missing generated index: ${generatedPath}`);

    const catalog = getMcpCatalogData(channel);
    assert.equal(catalog.channel, channel);
    assert.equal(catalog.protocolVersion, "2025-11-25");
    assert.ok(catalog.tools.length >= 80, `${channel} should expose synced MCP tools`);
    assert.ok(catalog.resources.length >= 15, `${channel} should expose synced MCP resources`);
    assert.ok(catalog.resourceTemplates.length >= 2, `${channel} should expose resource templates`);
    assert.ok(catalog.prompts.length >= 10, `${channel} should expose prompts`);
    assert.ok(catalog.errorCodes.length >= 15, `${channel} should include structured error codes`);

    const generated = JSON.parse(readFileSync(generatedPath, "utf8"));
    assert.equal(generated.channel, channel);
    assert.equal(
      generated.entries.length,
      catalog.tools.length +
        catalog.resources.length +
        catalog.resourceTemplates.length +
        catalog.prompts.length,
    );

    const anchors = new Set();
    for (const entry of generated.entries) {
      assert.ok(entry.anchor, `Missing anchor for ${entry.name}`);
      assert.ok(!anchors.has(entry.anchor), `Duplicate anchor: ${entry.anchor}`);
      anchors.add(entry.anchor);
    }
  }
});

test("Stable MCP catalog excludes Beta-only terms and Beta catalog reflects expanded toolset", () => {
  const stable = getMcpCatalogData(CHANNEL_STABLE);
  const beta = getMcpCatalogData(CHANNEL_BETA);

  assert.ok(
    beta.tools.length > stable.tools.length,
    `Expected Beta tools (${beta.tools.length}) > Stable tools (${stable.tools.length})`,
  );
  assert.ok(
    stable.tools.some((t) => t.name === "turboism.model_objects.apply"),
    "Stable catalog should include turboism.model_objects.apply",
  );
  assert.ok(
    beta.tools.some((t) => t.name === "turboism.model_objects.read"),
    "Beta catalog should include turboism.model_objects.read",
  );
  assert.ok(
    beta.tools.some(
      (t) => t.name === "turboism.transaction.execute" && t.effect === "TRANSACTION_CONTROL",
    ),
    "Transaction tool should carry TRANSACTION_CONTROL effect",
  );

  const stableSerialized = JSON.stringify(stable).toLowerCase();
  assert.equal(
    stableSerialized.includes("python-sdk"),
    false,
    "Stable catalog must not leak python-sdk",
  );
});

test("MCP Markdown summary and reference render cleanly across all four locales", () => {
  for (const locale of ["en", "zh", "ja", "ko"]) {
    const summary = renderMcpCatalogSummaryMarkdown({ locale, channel: CHANNEL_STABLE });
    assert.ok(summary.includes("2025-11-25"));
    assert.ok(summary.includes("0.70.16"));

    const reference = renderMcpCatalogReferenceMarkdown({ locale, channel: CHANNEL_BETA });
    assert.ok(reference.includes("turboism.model_objects.read"));
    assert.ok(reference.includes("turboism://active/document"));
    assert.ok(reference.includes("STALE_STATE"));
    assert.equal(/<[A-Z][A-Za-z0-9]*/.test(reference), false, "No raw JSX tags in Markdown output");
  }

  const groups = groupMcpToolsByDomain(getMcpCatalogData(CHANNEL_BETA));
  assert.ok(groups.length >= 20, "Tools should be grouped across multiple domains");
});

test("buildMcpLlmsSummary generates channel-specific anchor links and security guidance", () => {
  const stableSummary = buildMcpLlmsSummary({ channel: CHANNEL_STABLE, locale: "en" });
  const betaSummary = buildMcpLlmsSummary({ channel: CHANNEL_BETA, locale: "en" });

  assert.ok(stableSummary.includes("https://turboism.dev/docs/en/build-a-plugin/mcp#mcp-tool-"));
  assert.ok(betaSummary.includes("https://turboism.dev/docs/en/beta/build-a-plugin/mcp#mcp-tool-"));
  assert.ok(stableSummary.includes("TurboismMcpBridge"));
  assert.ok(betaSummary.includes("127.0.0.1"));
});

test("MCP search scope is available in both Stable and Beta and ranks MCP entries accurately", async () => {
  assert.equal(normalizeSearchScope("mcp"), SEARCH_SCOPE_MCP);
  assert.ok(STABLE_SEARCH_SCOPES.includes(SEARCH_SCOPE_MCP));
  assert.ok(BETA_SEARCH_SCOPES.includes(SEARCH_SCOPE_MCP));
  assert.deepEqual(getAvailableSearchScopes(CHANNEL_STABLE), STABLE_SEARCH_SCOPES);
  assert.equal(coerceSearchScopeForChannel("mcp", CHANNEL_STABLE), SEARCH_SCOPE_MCP);
  assert.equal(coerceSearchScopeForChannel("mcp", CHANNEL_BETA), SEARCH_SCOPE_MCP);

  const betaIndex = await loadChannelMcpCatalogIndex(CHANNEL_BETA);
  const toolHits = searchMcpCatalog(betaIndex, "turboism.model_objects.read", {
    locale: "zh",
    limit: 5,
  });
  assert.ok(toolHits.length >= 1);
  assert.equal(toolHits[0].mcp.name, "turboism.model_objects.read");
  assert.equal(
    toolHits[0].url,
    buildMcpResultUrl({
      channel: CHANNEL_BETA,
      locale: "zh",
      anchor: "mcp-tool-turboism-model-objects-read",
    }),
  );

  const resourceHits = searchMcpCatalog(betaIndex, "turboism://active/document", {
    locale: "en",
    limit: 5,
  });
  assert.ok(resourceHits.length >= 1);
  assert.equal(resourceHits[0].mcp.kind, "resource");
  assert.equal(resourceHits[0].mcp.name, "turboism://active/document");
});

test("search route handles scope=mcp without invoking docs handler and fuses MCP hits in scope=all", async () => {
  let docsCalls = 0;
  const betaIndex = await loadChannelMcpCatalogIndex(CHANNEL_BETA);

  const GET = createChannelSearchHandler({
    createStableHandler: () => ({
      GET: () => {
        docsCalls += 1;
        return Response.json([{ id: "doc-1", type: "page", url: "/docs/en/use", content: "Use" }]);
      },
    }),
    createBetaHandler: () => ({
      GET: () => {
        docsCalls += 1;
        return Response.json([
          {
            id: "doc-beta",
            type: "page",
            url: "/docs/en/beta/build-a-plugin/mcp",
            content: "MCP turboism.transaction.execute",
          },
        ]);
      },
    }),
    searchMcpCatalog: ({ locale, query, limit, includeScore }) =>
      searchMcpCatalog(betaIndex, query, { locale, limit, includeScore }),
  });

  const mcpOnlyRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=turboism.transaction.execute&tag=beta&scope=mcp&locale=ja",
    ),
  );
  assert.equal(mcpOnlyRes.status, 200);
  assert.equal(docsCalls, 0, "scope=mcp must skip docs handler");
  const mcpOnlyBody = await mcpOnlyRes.json();
  assert.ok(mcpOnlyBody.length >= 1);
  assert.equal(mcpOnlyBody[0].mcp.name, "turboism.transaction.execute");
  assert.ok(mcpOnlyBody[0].url.startsWith("/docs/ja/beta/build-a-plugin/mcp#"));

  const allRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=turboism.transaction.execute&tag=beta&scope=all&locale=en",
    ),
  );
  assert.equal(allRes.status, 200);
  assert.equal(docsCalls, 1);
  const allBody = await allRes.json();
  assert.ok(allBody.some((item) => item.mcp?.name === "turboism.transaction.execute"));
  assert.ok(allBody.some((item) => item.id === "doc-beta"));
});

test("fuseMcpSearchResults promotes MCP identifier queries and strips internal _score", () => {
  const fused = fuseMcpSearchResults({
    mergedResults: [{ id: "doc-1", type: "page", url: "/docs/en/use", content: "Doc" }],
    mcpResults: [
      {
        id: "mcp:beta:tool:turboism.transaction.execute",
        type: "page",
        url: "/docs/en/beta/build-a-plugin/mcp#mcp-tool-turboism-transaction-execute",
        content: "turboism.transaction.execute",
        mcp: {
          kind: "tool",
          name: "turboism.transaction.execute",
          domain: "transaction",
          effect: "TRANSACTION_CONTROL",
          summary: "Execute transaction",
        },
        _score: 1200,
      },
    ],
    query: "turboism.transaction.execute",
  });
  assert.equal(fused[0].id, "mcp:beta:tool:turboism.transaction.execute");
  assert.equal("_score" in fused[0], false);
});

test("buildChannelLlmsPath returns channel-aware llms.txt paths", () => {
  assert.equal(buildChannelLlmsPath(CHANNEL_STABLE), "/llms.txt");
  assert.equal(buildChannelLlmsPath(CHANNEL_BETA), "/beta/llms.txt");
});

test("MCP catalog components preserve valid <dl> nesting, keyboard-scrollable tables, and th[scope=col]", () => {
  const source = readFileSync(path.join(REPO_ROOT, "components", "mcp-catalog.tsx"), "utf8");

  const dlMatch = source.match(/<dl\b[\s\S]*?<\/dl>/);
  assert.ok(dlMatch, "McpCatalogSummary must render a <dl> element");
  const dlBlock = dlMatch[0];
  assert.doesNotMatch(
    dlBlock,
    /<a\b[^>]*>[\s\S]*?<dt\b/,
    "<dl> must not directly wrap <dt>/<dd> inside an <a> element",
  );
  assert.match(
    dlBlock,
    /<div\b[\s\S]*?has-\[a:focus-visible\]:outline-2[\s\S]*?<dt\b[\s\S]*?<a\b[\s\S]*?after:absolute[\s\S]*?after:inset-0[\s\S]*?<\/a>[\s\S]*?<\/dt>[\s\S]*?<dd\b/,
    "<dl> must wrap <dt>/<dd> pairs in a <div> with a stretched link inside <dt> and card-level focus-visible outline",
  );

  const wrapperMatch = source.match(/function McpScrollableTable\([\s\S]*?return\s*\([\s\S]*?\n\}/);
  assert.ok(wrapperMatch, "components/mcp-catalog.tsx must define McpScrollableTable");
  const wrapperBlock = wrapperMatch[0];
  assert.match(wrapperBlock, /role="group"/);
  assert.match(wrapperBlock, /aria-labelledby=\{labelledBy\}/);
  assert.match(wrapperBlock, /tabIndex=\{0\}/);
  assert.match(wrapperBlock, /overflow-x-auto/);
  assert.match(
    wrapperBlock,
    /focus-visible:outline-2\s+focus-visible:outline-offset-2\s+focus-visible:outline-fd-primary/,
  );

  const expectedLabelledBy = [
    "labelledBy={group.anchor}",
    'labelledBy="mcp-catalog-resources"',
    'labelledBy="mcp-catalog-templates"',
    'labelledBy="mcp-catalog-prompts"',
    'labelledBy="mcp-catalog-errors"',
  ];
  for (const prop of expectedLabelledBy) {
    assert.ok(
      source.includes(`<McpScrollableTable ${prop}>`),
      `McpCatalogReference must wrap table with <McpScrollableTable ${prop}>`,
    );
  }
  assert.equal(
    (source.match(/<McpScrollableTable\b/g) ?? []).length,
    (source.match(/<table\b/g) ?? []).length,
    "Every <table> in components/mcp-catalog.tsx must be wrapped in McpScrollableTable",
  );

  const allThTags = source.match(/<th\b[^>]*>/g) ?? [];
  assert.ok(allThTags.length >= 13, "Expected all reference table header cells to be present");
  for (const thTag of allThTags) {
    assert.match(thTag, /\bscope="col"/, `Every <th> must declare scope="col": ${thTag}`);
  }
});

test("in-page MCP catalog filter matches keywords, effects, transaction eligibility, and hides empty domains", () => {
  for (const [channel, expectedTools, expectedDomains] of [
    [CHANNEL_STABLE, 89, 20],
    [CHANNEL_BETA, 147, 28],
  ]) {
    const catalog = getMcpCatalogData(channel);
    const groups = groupMcpToolsByDomain(catalog);
    const index = buildMcpCatalogFilterIndex({ catalog, groups, locale: "en" });

    const baseline = filterMcpCatalog(index);
    assert.equal(baseline.hasActiveFilter, false);
    assert.equal(baseline.matchedTools, expectedTools);
    assert.equal(baseline.totalTools, expectedTools);
    assert.equal(baseline.matchedDomains, expectedDomains);
    assert.equal(baseline.totalDomains, expectedDomains);

    // Filter by EXTERNAL_SIDE_EFFECT
    const externalOnly = filterMcpCatalog(index, { effects: ["EXTERNAL_SIDE_EFFECT"] });
    assert.equal(externalOnly.hasActiveFilter, true);
    assert.ok(externalOnly.matchedTools > 0);
    assert.ok(externalOnly.matchedTools < expectedTools);
    assert.ok(externalOnly.matchedDomains < expectedDomains);
    for (const tool of catalog.tools) {
      assert.equal(
        externalOnly.visibleToolAnchors.has(tool.anchor),
        tool.effect === "EXTERNAL_SIDE_EFFECT",
      );
    }

    // Multi-select effects (OR semantics)
    const writeOrExternal = filterMcpCatalog(index, {
      effects: ["EXTERNAL_SIDE_EFFECT", "UNDOABLE_WRITE"],
    });
    assert.ok(writeOrExternal.matchedTools > externalOnly.matchedTools);
    for (const tool of catalog.tools) {
      assert.equal(
        writeOrExternal.visibleToolAnchors.has(tool.anchor),
        tool.effect === "EXTERNAL_SIDE_EFFECT" || tool.effect === "UNDOABLE_WRITE",
      );
    }

    // Transaction eligible only
    const txOnly = filterMcpCatalog(index, { txOnly: true });
    assert.ok(txOnly.matchedTools > 0);
    for (const tool of catalog.tools) {
      assert.equal(txOnly.visibleToolAnchors.has(tool.anchor), Boolean(tool.transactionEligible));
    }

    // Combined effect + txOnly
    const readAndTx = filterMcpCatalog(index, { effects: ["READ"], txOnly: true });
    for (const tool of catalog.tools) {
      assert.equal(
        readAndTx.visibleToolAnchors.has(tool.anchor),
        tool.effect === "READ" && Boolean(tool.transactionEligible),
      );
    }
  }

  // Localized keyword matching across tools, resources, templates, prompts, and error codes
  const betaCatalog = getMcpCatalogData(CHANNEL_BETA);
  const betaGroups = groupMcpToolsByDomain(betaCatalog);
  const zhIndex = buildMcpCatalogFilterIndex({
    catalog: betaCatalog,
    groups: betaGroups,
    locale: "zh",
  });

  // Case-insensitive tool name match
  const modelObjects = filterMcpCatalog(zhIndex, { query: "MODEL_OBJECTS.READ" });
  assert.equal(modelObjects.visibleToolAnchors.has("mcp-tool-turboism-model-objects-read"), true);
  assert.ok(modelObjects.matchedTools >= 1);

  // Localized Chinese domain label match ("动画" -> animation domain)
  const zhAnimation = filterMcpCatalog(zhIndex, { query: "动画" });
  assert.equal(zhAnimation.visibleDomainIds.has("animation"), true);
  assert.ok((zhAnimation.domainCounts.get("animation") ?? 0) >= 1);

  // Input/output summary match
  const sampleTool = betaCatalog.tools.find((t) => t.inputSummary && t.inputSummary.length > 6);
  assert.ok(sampleTool, "Expected a tool with non-empty inputSummary");
  const byInputSummary = filterMcpCatalog(zhIndex, { query: sampleTool.inputSummary.slice(0, 12) });
  assert.equal(byInputSummary.visibleToolAnchors.has(sampleTool.anchor), true);

  // Synchronous error code & resource filtering
  const staleState = filterMcpCatalog(zhIndex, { query: "stale_state" });
  assert.ok(staleState.matchedErrors >= 1);
  assert.equal(
    staleState.visibleErrorAnchors.has(
      betaCatalog.errorCodes.find((e) => e.code === "STALE_STATE").anchor,
    ),
    true,
  );

  const activeDoc = filterMcpCatalog(zhIndex, { query: "turboism://active/document" });
  assert.ok(activeDoc.matchedResources >= 1);
  assert.equal(
    activeDoc.visibleResourceAnchors.has(
      betaCatalog.resources.find((r) => r.uri === "turboism://active/document").anchor,
    ),
    true,
  );

  // Empty state when nothing matches
  const emptyResult = filterMcpCatalog(zhIndex, { query: "__no_such_mcp_entry_xyz__" });
  assert.equal(emptyResult.totalMatched, 0);
  assert.equal(emptyResult.matchedTools, 0);
  assert.equal(emptyResult.matchedDomains, 0);
  assert.equal(emptyResult.matchedResources, 0);
  assert.equal(emptyResult.matchedTemplates, 0);
  assert.equal(emptyResult.matchedPrompts, 0);
  assert.equal(emptyResult.matchedErrors, 0);

  // Hash anchor visibility check
  assert.equal(
    isCatalogAnchorHidden("mcp-tool-turboism-model-objects-read", zhIndex, emptyResult),
    true,
  );
  assert.equal(isCatalogAnchorHidden("mcp-domain-animation", zhIndex, emptyResult), true);
  assert.equal(isCatalogAnchorHidden("mcp-catalog-errors", zhIndex, emptyResult), true);
  assert.equal(
    isCatalogAnchorHidden(
      "mcp-tool-turboism-model-objects-read",
      zhIndex,
      filterMcpCatalog(zhIndex),
    ),
    false,
  );
  assert.equal(isCatalogAnchorHidden("unrelated-heading", zhIndex, emptyResult), false);
});

test("MCP_CATALOG_UI_STRINGS covers all 4 locales completely and keeps client bundle isolated from catalog JSON", () => {
  const locales = ["en", "zh", "ja", "ko"];
  const enKeys = Object.keys(MCP_CATALOG_UI_STRINGS.en).sort();

  for (const locale of locales) {
    const strings = MCP_CATALOG_UI_STRINGS[locale];
    assert.ok(strings, `Missing UI strings for locale: ${locale}`);
    assert.deepEqual(
      Object.keys(strings).sort(),
      enKeys,
      `UI string keys mismatch for locale: ${locale}`,
    );

    for (const effect of MCP_OPERATION_EFFECTS) {
      assert.ok(strings.effectLabels[effect], `Missing effectLabel ${effect} for ${locale}`);
    }

    assert.ok(strings.filterRegionLabel.trim().length > 0);
    assert.ok(strings.filterSearchLabel.trim().length > 0);
    assert.ok(strings.filterSearchPlaceholder.trim().length > 0);
    assert.ok(strings.filterClearSearchLabel.trim().length > 0);
    assert.ok(strings.filterEffectLabel.trim().length > 0);
    assert.ok(strings.filterTxOnlyLabel.trim().length > 0);
    assert.ok(strings.filterResetLabel.trim().length > 0);
    assert.ok(strings.filterEmptyTitle.trim().length > 0);
    assert.ok(strings.filterEmptyDescription.trim().length > 0);
    assert.ok(strings.filterEmptyToolsDescription.trim().length > 0);

    const summary = strings.filterResultsSummary(12, 147, 5, 28);
    assert.ok(summary.includes("12") && summary.includes("147") && summary.includes("28"));
    assert.ok(strings.copyIdentifierLabel("turboism.ping").includes("turboism.ping"));
    assert.ok(strings.copiedIdentifierStatus("turboism.ping").includes("turboism.ping"));
    assert.ok(strings.copyFailedStatus("turboism.ping").includes("turboism.ping"));

    if (locale !== "en") {
      assert.notEqual(
        strings.filterResetLabel,
        MCP_CATALOG_UI_STRINGS.en.filterResetLabel,
        `Expected localized filterResetLabel for ${locale}`,
      );
      assert.notEqual(
        strings.filterEmptyTitle,
        MCP_CATALOG_UI_STRINGS.en.filterEmptyTitle,
        `Expected localized filterEmptyTitle for ${locale}`,
      );
    }
  }

  const serverSource = readFileSync(path.join(REPO_ROOT, "components", "mcp-catalog.tsx"), "utf8");
  assert.doesNotMatch(
    serverSource,
    /^\s*["']use client["']/,
    "components/mcp-catalog.tsx must remain a Server Component",
  );

  const clientSource = readFileSync(
    path.join(REPO_ROOT, "components", "mcp-catalog-interactive.tsx"),
    "utf8",
  );
  assert.doesNotMatch(
    clientSource,
    /mcp-catalog-shared|catalog-(stable|beta)\.json/,
    "components/mcp-catalog-interactive.tsx must not import raw catalog JSON modules",
  );
  assert.doesNotMatch(
    clientSource,
    /mcp-catalog-ui-strings|MCP_CATALOG_UI_STRINGS/,
    "components/mcp-catalog-interactive.tsx must not statically import 4-locale UI strings",
  );
  assert.match(
    clientSource,
    /\buseDeferredValue\b/,
    "components/mcp-catalog-interactive.tsx must defer keyword filter updates",
  );
  assert.doesNotMatch(
    serverSource,
    /\bMcpCopyButton\b/,
    "components/mcp-catalog.tsx must not instantiate per-row client McpCopyButton components",
  );
  assert.match(
    serverSource,
    /data-mcp-copy-button=""/,
    "components/mcp-catalog.tsx must render static server-side copy buttons",
  );
});

test("buildMcpCatalogClientStrings extracts serializable single-locale templates matching all 4 locales", () => {
  for (const locale of ["en", "zh", "ja", "ko"]) {
    const full = MCP_CATALOG_UI_STRINGS[locale];
    const client = buildMcpCatalogClientStrings(locale);

    // Must be pure JSON-serializable data (no functions).
    const roundTripped = JSON.parse(JSON.stringify(client));
    assert.deepEqual(roundTripped, client);

    assert.equal(
      formatMcpFilterResultsSummary(client.filterResultsSummaryTemplate, {
        matchedTools: 12,
        totalTools: 147,
        matchedDomains: 5,
        totalDomains: 28,
      }),
      full.filterResultsSummary(12, 147, 5, 28),
    );

    // Includes `{...}` braces and `$&` to verify single-pass substitution safety.
    const uriTemplate = "turboism://model/{modelId}/parameters?x=$&";
    assert.equal(
      formatMcpCopyMessage(client.copyIdentifierLabelTemplate, uriTemplate),
      full.copyIdentifierLabel(uriTemplate),
    );
    assert.equal(
      formatMcpCopyMessage(client.copiedIdentifierStatusTemplate, uriTemplate),
      full.copiedIdentifierStatus(uriTemplate),
    );
    assert.equal(
      formatMcpCopyMessage(client.copyFailedStatusTemplate, uriTemplate),
      full.copyFailedStatus(uriTemplate),
    );
  }
});

test("createMcpCopyDelegate handles delegated clicks, error fallback, rapid repeat timer resets, and dispose", async () => {
  const strings = buildMcpCatalogClientStrings("zh");
  const announcements = [];
  const scheduled = new Map();
  let nextTimerId = 1;
  const clearedTimers = [];

  function setTimer(callback, delayMs) {
    const id = nextTimerId++;
    scheduled.set(id, {
      callback: () => {
        scheduled.delete(id);
        callback();
      },
      delayMs,
    });
    return id;
  }

  function clearTimer(id) {
    clearedTimers.push(id);
    scheduled.delete(id);
  }

  function createMockCopyButton(value) {
    const attrs = new Map([
      ["aria-label", formatMcpCopyMessage(strings.copyIdentifierLabelTemplate, value)],
      ["title", formatMcpCopyMessage(strings.copyIdentifierLabelTemplate, value)],
    ]);
    const button = {
      dataset: { copyValue: value, copyState: "idle" },
      setAttribute(name, val) {
        attrs.set(name, val);
      },
      getAttribute(name) {
        return attrs.get(name) ?? null;
      },
      closest(selector) {
        return selector === "[data-mcp-copy-button]" ? button : null;
      },
    };
    const svgChild = {
      closest(selector) {
        return selector === "[data-mcp-copy-button]" ? button : null;
      },
    };
    return { button, svgChild, attrs };
  }

  let copyResults = [{ ok: true }, { ok: false }];
  const copiedValues = [];
  const delegate = createMcpCopyDelegate({
    strings,
    copyText: async (value) => {
      copiedValues.push(value);
      return copyResults.shift() ?? { ok: true };
    },
    announce: (msg) => announcements.push(msg),
    setTimer,
    clearTimer,
  });

  // Unrelated click is ignored.
  assert.equal(delegate.handleClick({ target: { closest: () => null } }), null);

  // Success path via nested SVG target.
  const first = createMockCopyButton("turboism.ping");
  const okHandled = await delegate.handleClick({ target: first.svgChild });
  assert.equal(okHandled, true);
  assert.deepEqual(copiedValues, ["turboism.ping"]);
  assert.equal(first.button.dataset.copyState, "copied");
  assert.equal(first.attrs.get("aria-label"), "已复制 turboism.ping");
  assert.equal(first.attrs.get("title"), "已复制 turboism.ping");
  assert.deepEqual(announcements, ["已复制 turboism.ping"]);
  assert.equal(scheduled.size, 1);
  const [firstTimerId, firstTimer] = [...scheduled.entries()][0];
  assert.equal(firstTimer.delayMs, 2000);

  // Rapid repeat click clears previous timer before resetting.
  const failHandled = await delegate.handleClick({ target: first.button });
  assert.equal(failHandled, true);
  assert.ok(clearedTimers.includes(firstTimerId));
  assert.equal(first.button.dataset.copyState, "error");
  assert.equal(
    first.attrs.get("aria-label"),
    MCP_CATALOG_UI_STRINGS.zh.copyFailedStatus("turboism.ping"),
  );
  assert.equal(scheduled.size, 1);
  const [, errorTimer] = [...scheduled.entries()][0];
  assert.equal(errorTimer.delayMs, 3000);

  // Firing reset timer restores idle state and idle aria-label/title.
  errorTimer.callback();
  assert.equal(first.button.dataset.copyState, "idle");
  assert.equal(first.attrs.get("aria-label"), "复制 turboism.ping");
  assert.equal(first.attrs.get("title"), "复制 turboism.ping");

  // Dispose clears active timers.
  copyResults = [{ ok: true }];
  await delegate.handleClick({ target: first.button });
  assert.equal(scheduled.size, 1);
  delegate.dispose();
  assert.equal(scheduled.size, 0);
});

test("buildMcpCatalogDomCache and syncMcpCatalogDom avoid repeated queries and perform diff-only writes", () => {
  let hiddenWrites = 0;
  let textWrites = 0;
  let queryCalls = 0;

  function makeNode({ dataset = {}, textContent = "", children = {} } = {}) {
    let hidden = false;
    let text = textContent;
    return {
      dataset,
      get hidden() {
        return hidden;
      },
      set hidden(value) {
        hiddenWrites += 1;
        hidden = value;
      },
      get textContent() {
        return text;
      },
      set textContent(value) {
        textWrites += 1;
        text = value;
      },
      querySelector(selector) {
        queryCalls += 1;
        return children[selector] ?? null;
      },
    };
  }

  const catalog = getMcpCatalogData(CHANNEL_STABLE);
  const groups = groupMcpToolsByDomain(catalog);
  const index = buildMcpCatalogFilterIndex({ catalog, groups, locale: "en" });

  const toolRows = index.tools.map((t) => makeNode({ dataset: { mcpAnchor: t.anchor } }));
  const resourceRows = index.resources.map((r) => makeNode({ dataset: { mcpAnchor: r.anchor } }));
  const templateRows = index.resourceTemplates.map((t) =>
    makeNode({ dataset: { mcpAnchor: t.anchor } }),
  );
  const promptRows = index.prompts.map((p) => makeNode({ dataset: { mcpAnchor: p.anchor } }));
  const errorRows = index.errorCodes.map((e) => makeNode({ dataset: { mcpAnchor: e.anchor } }));
  const domainGroups = index.domains.map((d) =>
    makeNode({
      dataset: { mcpDomain: d.id, mcpTotal: String(d.total) },
      children: { "[data-mcp-domain-group-count]": makeNode({ textContent: `${d.total} Tools` }) },
    }),
  );
  const domainChips = index.domains.map((d) =>
    makeNode({
      dataset: { mcpDomain: d.id, mcpTotal: String(d.total) },
      children: { "[data-mcp-domain-chip-count]": makeNode({ textContent: `(${d.total})` }) },
    }),
  );
  const domainNav = makeNode();
  const sections = [
    ["tools", `(${index.tools.length})`],
    ["resources", `(${index.resources.length})`],
    ["templates", `(${index.resourceTemplates.length})`],
    ["prompts", `(${index.prompts.length})`],
    ["errors", `(${index.errorCodes.length})`],
  ].map(([key, initialCount]) =>
    makeNode({
      dataset: { mcpSection: key },
      children: { "[data-mcp-section-count]": makeNode({ textContent: initialCount }) },
    }),
  );

  const queryMap = {
    "[data-mcp-tool-row]": toolRows,
    "[data-mcp-resource-row]": resourceRows,
    "[data-mcp-template-row]": templateRows,
    "[data-mcp-prompt-row]": promptRows,
    "[data-mcp-error-row]": errorRows,
    "[data-mcp-domain-group]": domainGroups,
    "[data-mcp-domain-chip]": domainChips,
    "[data-mcp-section]": sections,
  };
  const root = {
    querySelectorAll(selector) {
      queryCalls += 1;
      return queryMap[selector] ?? [];
    },
    querySelector(selector) {
      queryCalls += 1;
      return selector === "[data-mcp-domain-nav]" ? domainNav : null;
    },
  };

  const cache = buildMcpCatalogDomCache(root);
  const buildQueries = queryCalls;
  assert.ok(buildQueries > 0);

  // Syncing baseline state performs 0 queries and 0 writes because SSR defaults already match.
  syncMcpCatalogDom(cache, filterMcpCatalog(index), "Tools");
  assert.equal(queryCalls, buildQueries);
  assert.equal(hiddenWrites, 0);
  assert.equal(textWrites, 0);

  // Applying a filter performs 0 queries and writes only changed nodes.
  const readFilter = filterMcpCatalog(index, { effects: ["READ"] });
  syncMcpCatalogDom(cache, readFilter, "Tools");
  assert.equal(queryCalls, buildQueries);
  assert.ok(hiddenWrites > 0);
  assert.ok(textWrites > 0);

  // Re-applying identical filter performs 0 queries and 0 writes.
  const writesAfterFirstFilter = hiddenWrites + textWrites;
  syncMcpCatalogDom(cache, readFilter, "Tools");
  assert.equal(queryCalls, buildQueries);
  assert.equal(hiddenWrites + textWrites, writesAfterFirstFilter);
});

test("route-scoped MDX registration isolates McpCatalogReference to MCP catalog pages", () => {
  for (const validPath of [
    "build-a-plugin/mcp.mdx",
    "build-a-plugin/mcp.zh.mdx",
    "build-a-plugin/mcp.ja.mdx",
    "build-a-plugin/mcp.ko.mdx",
    "/build-a-plugin/mcp.mdx",
    "build-a-plugin\\mcp.zh.mdx",
    "build-a-plugin/mcp",
  ]) {
    assert.equal(isMcpCatalogPagePath(validPath), true, `Expected MCP page match: ${validPath}`);
  }

  for (const nonMcpPath of [
    "",
    "index.mdx",
    "use/index.mdx",
    "build-a-plugin/index.mdx",
    "build-a-plugin/mcp-bridge.mdx",
    "build-a-plugin/mcp/advanced.mdx",
    "reference/keyboard-shortcuts.mdx",
  ]) {
    assert.equal(isMcpCatalogPagePath(nonMcpPath), false, `Expected non-MCP path: ${nonMcpPath}`);
  }

  const mdxSource = readFileSync(path.join(REPO_ROOT, "components", "mdx.tsx"), "utf8");
  assert.doesNotMatch(
    mdxSource,
    /components\/mcp-catalog|McpCatalogReference|McpCatalogSummary/,
    "components/mdx.tsx must not globally import or register MCP catalog components",
  );

  const docsPageSource = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  assert.match(
    docsPageSource,
    /isMcpCatalogPagePath\(page\.path\)/,
    "lib/docs-page.tsx must gate MCP catalog MDX components with isMcpCatalogPagePath",
  );
  assert.match(
    docsPageSource,
    /import\("@\/components\/mcp-catalog"\)/,
    "lib/docs-page.tsx must dynamically import MCP catalog components only on MCP routes",
  );
});
