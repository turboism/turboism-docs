import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { createI18nSearchAPI, createSearchAPI } from "fumadocs-core/search/server";
import { defineI18n } from "fumadocs-core/i18n";
import {
  DEFAULT_NORMALIZATION_CACHE_MAX_SIZE,
  createCjkTokenizer,
  createSearchLocaleMap,
  createSearchLocaleOptions,
} from "../lib/search-tokenizer.mjs";
import {
  DOCS_SEARCH_INDEX_SCHEMA_VERSION,
  createPrebuiltDocsSearchHandler,
  loadChannelDocsSearchHandler,
  restoreDocsSearchDatabase,
} from "../lib/docs-search.mjs";
import {
  DOCS_SEARCH_CHANNELS,
  DOCS_SEARCH_LOCALES,
  getDocsSearchIndexFilename,
  writeChannelDocsSearchIndexes,
} from "../scripts/build-docs-search-index.mjs";
import { readChannelDeletions } from "../scripts/compose-channels.mjs";
import {
  DEFAULT_SEARCH_LOCALE,
  SEARCH_CACHE_CONTROL,
  SEARCH_ERROR_CACHE_CONTROL,
  createChannelSearchHandler,
  normalizeSearchLocale,
} from "../lib/search-route.mjs";
import { loadChannelErrorCodesIndex, searchErrorCodes } from "../lib/error-codes-search.mjs";
import {
  DEFAULT_FUSED_SDK_LIMIT,
  DEFAULT_SEARCH_SCOPE,
  loadChannelSdkSymbolIndex,
  mergeSearchResults,
  normalizeSearchScope,
  prepareSdkSymbolIndex,
  searchSdkSymbols,
  splitIdentifierTokens,
} from "../lib/sdk-symbol-search.mjs";
import {
  buildChannelSdkSymbolIndexes,
  parseJavadocSearchIndex,
  parsePythonSearchIndex,
} from "../scripts/build-sdk-symbol-index.mjs";
import {
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_PYTHON,
  coerceSearchScopeForChannel,
  getAvailableSearchScopes,
} from "../lib/search-scope.mjs";
import { CHANNEL_BETA, CHANNEL_STABLE, getChannelFromPathname } from "../lib/channel-routing.mjs";
import {
  KEYBOARD_SHORTCUT_ENTRIES,
  getKeyboardShortcutsForChannel,
  groupKeyboardShortcuts,
} from "../lib/keyboard-shortcuts-data.mjs";
import {
  DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE,
  buildOppositeChannelSearchUrl,
  createScopedSearchClient,
  createSearchResultCache,
  getOppositeChannel,
  isAbortError,
  probeOppositeChannel,
  shouldProbeOppositeChannel,
} from "../lib/search-fallback.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const STABLE_CONTENT_ROOT = path.join(REPO_ROOT, "content", "docs", "stable");
const BETA_CONTENT_ROOT = path.join(REPO_ROOT, "content", "docs", ".channels", "beta");
const LOCALES = ["en", "zh", "ja", "ko"];

function collectMdxFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMdxFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".mdx")) {
      files.push(fullPath);
    }
  }
  return files;
}

function parseMdxRecord(contentRoot, basePrefix) {
  return (filePath) => {
    const rel = path.relative(contentRoot, filePath).replaceAll(path.sep, "/");
    const localeMatch = rel.match(/\.(zh|ja|ko)\.mdx$/);
    const locale = localeMatch ? localeMatch[1] : "en";
    const slug = rel.replace(/\.(zh|ja|ko)\.mdx$/, "").replace(/\.mdx$/, "");
    const raw = readFileSync(filePath, "utf8");
    const frontmatterMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    const frontmatter = frontmatterMatch ? frontmatterMatch[1] : "";
    const body = frontmatterMatch ? frontmatterMatch[2] : raw;
    const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
    const descMatch = frontmatter.match(/^description:\s*(.+)$/m);
    const title = (titleMatch ? titleMatch[1] : slug).trim().replace(/^["']|["']$/g, "");
    const description = (descMatch ? descMatch[1] : "").trim().replace(/^["']|["']$/g, "");
    const url = `/${locale}${basePrefix}/${slug}`;

    return {
      id: url,
      title,
      description,
      url,
      locale,
      structuredData: {
        headings: [],
        contents: [
          {
            heading: undefined,
            content: `${title}\n${description}\n${body}`,
          },
        ],
      },
    };
  };
}

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(?:[cm]?[jt]sx?)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

test("RootProvider configures /docs/api/search matching basePath with lazy ChannelSearchDialog and preload: false", () => {
  const nextConfig = readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  const sharedLayout = readFileSync(
    path.join(REPO_ROOT, "components", "docs-language-layout.tsx"),
    "utf8",
  );
  const langLayout = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "layout.tsx"), "utf8");
  const lazyWrapper = readFileSync(
    path.join(REPO_ROOT, "components", "lazy-channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(nextConfig, /basePath:\s*["']\/docs["']/);
  assert.doesNotMatch(
    sharedLayout,
    /^import\s+\{[^}]*ChannelSearchDialog[^}]*\}\s+from\s+["']@\/components\/channel-search-dialog["']/m,
    "components/docs-language-layout.tsx must not statically import ChannelSearchDialog",
  );
  assert.doesNotMatch(
    langLayout,
    /^import\s+\{[^}]*ChannelSearchDialog[^}]*\}\s+from\s+["']@\/components\/channel-search-dialog["']/m,
    "app/[lang]/layout.tsx must not statically import ChannelSearchDialog",
  );
  assert.match(
    langLayout,
    /<DocsLanguageLayout\b/,
    "app/[lang]/layout.tsx must delegate shell rendering to DocsLanguageLayout",
  );
  assert.match(
    sharedLayout,
    /<RootProvider[^>]*search=\{\{[\s\S]*SearchDialog:\s*LazyChannelSearchDialog[\s\S]*preload:\s*false[\s\S]*options:\s*\{[\s\S]*api:\s*["']\/docs\/api\/search["'][\s\S]*tags:\s*searchTags[\s\S]*\}[\s\S]*\}\}/,
    "RootProvider must wire LazyChannelSearchDialog, set preload: false, and pass search.options.api=/docs/api/search with localized tags",
  );
  assert.match(
    lazyWrapper,
    /^\s*["']use client["'];/m,
    "components/lazy-channel-search-dialog.tsx must be a Client Component",
  );
  assert.match(
    lazyWrapper,
    /import\(["']@\/components\/channel-search-dialog["']\)/,
    "components/lazy-channel-search-dialog.tsx must dynamically import ChannelSearchDialog",
  );
  assert.match(
    lazyWrapper,
    /ssr:\s*false|React\.lazy|\blazy\(/,
    "components/lazy-channel-search-dialog.tsx must disable SSR or use React.lazy",
  );
});

test("client components never import server-only @/lib/layout.shared", () => {
  const dirsToCheck = ["app", "components", "lib"].map((dir) => path.join(REPO_ROOT, dir));
  const offenders = [];

  for (const dir of dirsToCheck) {
    for (const filePath of collectSourceFiles(dir)) {
      const source = readFileSync(filePath, "utf8");
      if (!/^\s*["']use client["'];?/m.test(source)) continue;
      if (
        /from\s+["'](?:@\/lib\/layout\.shared|(?:\.\.?\/)+lib\/layout\.shared)["']/.test(source)
      ) {
        offenders.push(path.relative(REPO_ROOT, filePath));
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `Client components must not import @/lib/layout.shared: ${offenders.join(", ")}`,
  );
});

test("search API route decouples from MDX sources, loads prebuilt indexes, and wires build/tracing config", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  const nextConfig = readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));

  assert.doesNotMatch(
    route,
    /lib\/source(?:-stable|-beta)?/,
    "app/api/search/route.ts must not import lib/source, lib/source-stable, or lib/source-beta",
  );
  assert.doesNotMatch(
    route,
    /fumadocs-mdx/,
    "app/api/search/route.ts must not import fumadocs-mdx",
  );
  assert.match(route, /loadChannelDocsSearchHandler/);
  assert.match(route, /from\s+["']@\/lib\/docs-search\.mjs["']/);

  assert.match(
    nextConfig,
    /outputFileTracingIncludes:\s*\{[\s\S]*["']\/api\/search["']:\s*\[[\s\S]*["']\.\/lib\/generated\/docs-search-\*\.json["']/,
    "next.config.ts must include ./lib/generated/docs-search-*.json in outputFileTracingIncludes['/api/search']",
  );

  for (const scriptName of ["dev", "build", "release:check"]) {
    const cmd = pkg.scripts[scriptName];
    assert.ok(typeof cmd === "string", `Expected package.json script ${scriptName}`);
    const composeIdx = cmd.indexOf("scripts/compose-channels.mjs");
    const docsIndexIdx = cmd.indexOf("scripts/build-docs-search-index.mjs");
    assert.ok(
      composeIdx >= 0 && docsIndexIdx > composeIdx,
      `Expected ${scriptName} to run scripts/build-docs-search-index.mjs after scripts/compose-channels.mjs`,
    );
  }

  const localeMap = createSearchLocaleMap();
  assert.deepEqual(Object.keys(localeMap).sort(), [...LOCALES].sort());
  assert.equal(localeMap.en.language, "english");
  assert.equal(createSearchLocaleOptions("en").language, "english");
  for (const locale of ["zh", "ja", "ko"]) {
    assert.equal(localeMap[locale].language, "");
    assert.equal(typeof localeMap[locale].tokenizer?.tokenize, "function");
    const singleOpts = createSearchLocaleOptions(locale);
    assert.equal(singleOpts.language, "");
    assert.equal(typeof singleOpts.tokenizer?.tokenize, "function");
  }
});

test("docs layout wires localized search trigger and docs page labels mobile SidebarTrigger", () => {
  const channelLayout = readFileSync(
    path.join(REPO_ROOT, "components", "docs-channel-layout.tsx"),
    "utf8",
  );
  const stableLayout = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "(stable)", "layout.tsx"),
    "utf8",
  );
  const betaLayout = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "beta", "layout.tsx"),
    "utf8",
  );
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");

  assert.match(stableLayout, /<DocsChannelLayout\b[\s\S]*CHANNEL_STABLE/);
  assert.match(betaLayout, /<DocsChannelLayout\b[\s\S]*CHANNEL_BETA/);
  assert.match(channelLayout, /<AccessibleDocsLayout\b[\s\S]*baseOptions\(lang\)/);
  assert.match(docsPage, /<SidebarTrigger[\s\S]*aria-label=\{sidebarTriggerLabels\[lang\]\}/);

  for (const locale of LOCALES) {
    assert.match(
      layoutShared,
      new RegExp(`${locale}:\\s*"[^"]+"`),
      `missing localized label for ${locale}`,
    );
  }
});

test("CJK tokenizer supports word, substring, and mixed Latin queries", () => {
  const zhTokenizer = createCjkTokenizer("zh");
  const zhTokens = zhTokenizer.tokenize("安装和使用 Turboism，管理插件");
  assert.ok(zhTokens.includes("安装"));
  assert.ok(zhTokens.includes("插件"));
  assert.ok(zhTokens.includes("turboism"));

  const jaTokenizer = createCjkTokenizer("ja");
  const jaTokens = jaTokenizer.tokenize("プラグインのライフサイクルとインストール");
  assert.ok(jaTokens.includes("プラ"));
  assert.ok(jaTokens.includes("サイ"));
  assert.ok(jaTokens.includes("イン"));

  const koTokenizer = createCjkTokenizer("ko");
  const koTokens = koTokenizer.tokenize("Turboism 설치와 플러그인 관리");
  assert.ok(koTokens.includes("설치"));
  assert.ok(koTokens.includes("러그"));
  assert.ok(koTokens.includes("turboism"));
});

test("channel-scoped i18n search API isolates Stable and Beta indexes across all four locales", async () => {
  const stableFiles = collectMdxFiles(STABLE_CONTENT_ROOT);
  const betaFiles = collectMdxFiles(BETA_CONTENT_ROOT);
  assert.equal(stableFiles.length, 196, "Expected all 196 Stable MDX files to be indexed");
  assert.equal(betaFiles.length, 200, "Expected all 200 Beta MDX files to be indexed");

  const i18n = defineI18n({
    defaultLanguage: "en",
    languages: LOCALES,
    fallbackLanguage: "en",
    hideLocale: "never",
    parser: "dot",
  });

  const stableSearchApi = createI18nSearchAPI("advanced", {
    i18n,
    indexes: stableFiles.map(parseMdxRecord(STABLE_CONTENT_ROOT, "")),
    localeMap: createSearchLocaleMap(),
  });

  const betaSearchApi = createI18nSearchAPI("advanced", {
    i18n,
    indexes: betaFiles.map(parseMdxRecord(BETA_CONTENT_ROOT, "/beta")),
    localeMap: createSearchLocaleMap(),
  });

  const stableCases = [
    { locale: "en", query: "plugin" },
    { locale: "en", query: "GraalJS" },
    { locale: "zh", query: "插件" },
    { locale: "zh", query: "安装" },
    { locale: "zh", query: "更新" },
    { locale: "ja", query: "プラグイン" },
    { locale: "ja", query: "インストール" },
    { locale: "ja", query: "ラグイン" },
    { locale: "ko", query: "플러그인" },
    { locale: "ko", query: "설치" },
    { locale: "ko", query: "러그인" },
  ];

  for (const { locale, query } of stableCases) {
    const reqUrl = new URL("https://turboism.dev/docs/api/search");
    reqUrl.searchParams.set("query", query);
    reqUrl.searchParams.set("locale", locale);

    const response = await stableSearchApi.GET(new Request(reqUrl));
    assert.equal(response.status, 200, `Expected HTTP 200 for ${locale} query "${query}"`);

    const results = await response.json();
    assert.ok(
      Array.isArray(results) && results.length > 0,
      `Expected matching results for ${locale} query "${query}"`,
    );
    assert.ok(
      results.every((item) => item.url.startsWith(`/${locale}/`) && !item.url.includes("/beta/")),
      `Expected all Stable results for ${locale} query "${query}" to stay in Stable /${locale}/`,
    );
  }

  // Searching for Python on Stable returns zero Beta Python pages
  const stablePythonUrl = new URL("https://turboism.dev/docs/api/search?query=Python&locale=en");
  const stablePythonResults = await (
    await stableSearchApi.GET(new Request(stablePythonUrl))
  ).json();
  assert.ok(
    stablePythonResults.every(
      (item) => !item.url.includes("/beta/") && !item.url.includes("python-sdk"),
    ),
    `Expected zero Beta Python pages on Stable, got: ${JSON.stringify(stablePythonResults.map((r) => r.url))}`,
  );

  // Searching for GraalJS on Stable returns the Stable GraalJS guide
  const stableGraalUrl = new URL("https://turboism.dev/docs/api/search?query=GraalJS&locale=en");
  const stableGraalResults = await (await stableSearchApi.GET(new Request(stableGraalUrl))).json();
  assert.ok(
    stableGraalResults.some((item) => item.url.includes("/en/build-a-plugin/graaljs-scripts")),
    "Expected Stable search for GraalJS to return Stable GraalJS guide",
  );

  // Searching for Python on Beta returns Beta Python guides
  const betaPythonUrl = new URL("https://turboism.dev/docs/api/search?query=Python&locale=en");
  const betaPythonResults = await (await betaSearchApi.GET(new Request(betaPythonUrl))).json();
  assert.ok(
    betaPythonResults.length > 0 &&
      betaPythonResults.some((item) => item.url.includes("/en/beta/build-a-plugin/python-sdk")),
    "Expected Beta search for Python to return Beta Python SDK guide",
  );
  assert.ok(
    betaPythonResults.every((item) => item.url.startsWith("/en/beta/")),
    "Expected all Beta search results to stay within /en/beta/",
  );
});

test("search API route defers channel and locale creation instead of eagerly calling createFromSource at module load", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  assert.match(route, /createChannelSearchHandler\s*\(/);
  assert.match(route, /createStableHandler:\s*\(locale\)\s*=>/);
  assert.match(route, /createBetaHandler:\s*\(locale\)\s*=>/);
  assert.doesNotMatch(route, /^(?:export\s+)?const\s+\w+\s*=\s*createFromSource\s*\(/m);
});

test("createChannelSearchHandler lazily initializes channels, shares CJK segmenters, and sets CDN Cache-Control headers", async () => {
  const OriginalSegmenter = Intl.Segmenter;
  let segmenterAllocations = 0;

  Intl.Segmenter = class TrackedSegmenter extends OriginalSegmenter {
    constructor(...args) {
      segmenterAllocations++;
      super(...args);
    }
  };

  try {
    // Load a fresh tokenizer module instance to verify cold-start segmenter allocation counts.
    const freshTokenizerModule = await import(
      `../lib/search-tokenizer.mjs?cold-start=${Date.now()}`
    );

    const stableFiles = collectMdxFiles(STABLE_CONTENT_ROOT);
    const betaFiles = collectMdxFiles(BETA_CONTENT_ROOT);
    const i18n = defineI18n({
      defaultLanguage: "en",
      languages: LOCALES,
      fallbackLanguage: "en",
      hideLocale: "never",
      parser: "dot",
    });

    let stableInitCount = 0;
    let betaInitCount = 0;

    const GET = createChannelSearchHandler({
      createStableHandler: () => {
        stableInitCount++;
        return createI18nSearchAPI("advanced", {
          i18n,
          indexes: stableFiles.map(parseMdxRecord(STABLE_CONTENT_ROOT, "")),
          localeMap: freshTokenizerModule.createSearchLocaleMap(),
        });
      },
      createBetaHandler: () => {
        betaInitCount++;
        return createI18nSearchAPI("advanced", {
          i18n,
          indexes: betaFiles.map(parseMdxRecord(BETA_CONTENT_ROOT, "/beta")),
          localeMap: freshTokenizerModule.createSearchLocaleMap(),
        });
      },
    });

    // Before any request arrives: zero channel initialization and zero Intl.Segmenter allocations.
    assert.equal(stableInitCount, 0);
    assert.equal(betaInitCount, 0);
    assert.equal(segmenterAllocations, 0);

    // Cold-start Stable request initializes only stableSource and at most one set of CJK segmenters.
    const stableRes1 = await GET(
      new Request("https://turboism.dev/docs/api/search?query=plugin&locale=en&tag=stable"),
    );
    assert.equal(stableRes1.status, 200);
    assert.equal(stableRes1.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    assert.match(stableRes1.headers.get("cache-control") ?? "", /\bpublic\b/);
    assert.match(stableRes1.headers.get("cache-control") ?? "", /\bs-maxage=\d+\b/);
    assert.match(stableRes1.headers.get("cache-control") ?? "", /\bstale-while-revalidate=\d+\b/);
    assert.equal(stableInitCount, 1);
    assert.equal(betaInitCount, 0);
    assert.ok(
      segmenterAllocations >= 1 && segmenterAllocations <= 3,
      `Expected at most 3 CJK Intl.Segmenter allocations on Stable cold start, got ${segmenterAllocations}`,
    );

    const stableResults1 = await stableRes1.json();
    assert.ok(stableResults1.length > 0);
    assert.ok(
      stableResults1.every((item) => item.url.startsWith("/en/") && !item.url.includes("/beta/")),
    );

    // Repeat Stable request reuses the initialized handler and allocates zero new segmenters.
    const segmentersAfterStable = segmenterAllocations;
    const stableRes2 = await GET(
      new Request("https://turboism.dev/docs/api/search?query=GraalJS&locale=en&tag=stable"),
    );
    assert.equal(stableRes2.status, 200);
    assert.equal(stableRes2.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    assert.equal(stableInitCount, 1);
    assert.equal(betaInitCount, 0);
    assert.equal(segmenterAllocations, segmentersAfterStable);

    // First Beta request initializes betaSource on demand and reuses shared CJK segmenters.
    const betaRes1 = await GET(
      new Request("https://turboism.dev/docs/api/search?query=Python&locale=en&tag=beta"),
    );
    assert.equal(betaRes1.status, 200);
    assert.equal(betaRes1.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    assert.equal(stableInitCount, 1);
    assert.equal(betaInitCount, 1);
    assert.equal(
      segmenterAllocations,
      segmentersAfterStable,
      "Expected Beta initialization to reuse cached per-locale Intl.Segmenter instances",
    );

    const betaResults1 = await betaRes1.json();
    assert.ok(betaResults1.length > 0);
    assert.ok(betaResults1.every((item) => item.url.startsWith("/en/beta/")));

    // Repeat Beta request via channel=beta reuses the cached Beta handler.
    const betaRes2 = await GET(
      new Request("https://turboism.dev/docs/api/search?query=Python&locale=en&channel=beta"),
    );
    assert.equal(betaRes2.status, 200);
    assert.equal(betaRes2.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    assert.equal(betaInitCount, 1);
  } finally {
    Intl.Segmenter = OriginalSegmenter;
  }
});

test("createChannelSearchHandler marks non-200 and thrown error responses as no-store", async () => {
  const errorStatusHandler = createChannelSearchHandler({
    createStableHandler: () => ({
      GET: async () => Response.json({ error: "Service unavailable" }, { status: 503 }),
    }),
    createBetaHandler: () => ({
      GET: async () => {
        throw new Error("Simulated search index failure");
      },
    }),
  });

  const unavailableRes = await errorStatusHandler(
    new Request("https://turboism.dev/docs/api/search?query=plugin&locale=en&tag=stable"),
  );
  assert.equal(unavailableRes.status, 503);
  assert.equal(unavailableRes.headers.get("cache-control"), SEARCH_ERROR_CACHE_CONTROL);

  const thrownRes = await errorStatusHandler(
    new Request("https://turboism.dev/docs/api/search?query=plugin&locale=en&tag=beta"),
  );
  assert.equal(thrownRes.status, 500);
  assert.equal(thrownRes.headers.get("cache-control"), SEARCH_ERROR_CACHE_CONTROL);
});

test("createChannelSearchHandler cold-start initializes only the requested (channel, locale) shard", async () => {
  const stableRecords = collectMdxFiles(STABLE_CONTENT_ROOT).map(
    parseMdxRecord(STABLE_CONTENT_ROOT, ""),
  );
  const betaRecords = collectMdxFiles(BETA_CONTENT_ROOT).map(
    parseMdxRecord(BETA_CONTENT_ROOT, "/beta"),
  );

  /** @type {string[]} */
  const initializedSlots = [];

  const GET = createChannelSearchHandler({
    createStableHandler: (locale) => {
      initializedSlots.push(`stable:${locale}`);
      return createSearchAPI("advanced", {
        indexes: stableRecords.filter((record) => record.locale === locale),
        ...createSearchLocaleOptions(locale),
      });
    },
    createBetaHandler: (locale) => {
      initializedSlots.push(`beta:${locale}`);
      return createSearchAPI("advanced", {
        indexes: betaRecords.filter((record) => record.locale === locale),
        ...createSearchLocaleOptions(locale),
      });
    },
  });

  // Cold-start zh Stable request must only build stable:zh, never en/ja/ko or beta.
  const zhRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?locale=zh&tag=stable&query=%E6%8F%92%E4%BB%B6",
    ),
  );
  assert.equal(zhRes.status, 200);
  assert.equal(zhRes.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
  assert.deepEqual(initializedSlots, ["stable:zh"]);

  const zhResults = await zhRes.json();
  assert.ok(Array.isArray(zhResults) && zhResults.length > 0);
  assert.ok(zhResults.every((item) => item.url.startsWith("/zh/") && !item.url.includes("/beta/")));

  // Repeat zh Stable request reuses the cached stable:zh slot.
  const zhRes2 = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?locale=zh&tag=stable&query=%E5%AE%89%E8%A3%85",
    ),
  );
  assert.equal(zhRes2.status, 200);
  assert.deepEqual(initializedSlots, ["stable:zh"]);
});

test("createChannelSearchHandler normalizes unknown locales to default en without creating unbounded cache keys", async () => {
  assert.equal(normalizeSearchLocale("fr"), DEFAULT_SEARCH_LOCALE);
  assert.equal(normalizeSearchLocale(""), DEFAULT_SEARCH_LOCALE);
  assert.equal(normalizeSearchLocale(null), DEFAULT_SEARCH_LOCALE);
  assert.equal(normalizeSearchLocale("ZH"), "zh");

  /** @type {string[]} */
  const initializedSlots = [];
  /** @type {string[]} */
  const receivedLocales = [];

  const GET = createChannelSearchHandler({
    createStableHandler: (locale) => {
      initializedSlots.push(`stable:${locale}`);
      return {
        GET: async (request) => {
          const url = new URL(request.url);
          receivedLocales.push(url.searchParams.get("locale") ?? "");
          return Response.json([{ id: `stable:${locale}`, url: `/${locale}/intro` }]);
        },
      };
    },
    createBetaHandler: (locale) => {
      initializedSlots.push(`beta:${locale}`);
      return {
        GET: async () => Response.json([{ id: `beta:${locale}`, url: `/${locale}/beta/intro` }]),
      };
    },
  });

  const unknownRes = await GET(
    new Request("https://turboism.dev/docs/api/search?locale=fr&tag=stable&query=plugin"),
  );
  assert.equal(unknownRes.status, 200);
  assert.deepEqual(initializedSlots, ["stable:en"]);

  const missingRes = await GET(
    new Request("https://turboism.dev/docs/api/search?tag=stable&query=plugin"),
  );
  assert.equal(missingRes.status, 200);
  assert.deepEqual(initializedSlots, ["stable:en"]);

  const maliciousRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?locale=arbitrary-untrusted-value&tag=stable&query=plugin",
    ),
  );
  assert.equal(maliciousRes.status, 200);
  assert.deepEqual(initializedSlots, ["stable:en"]);
  assert.deepEqual(receivedLocales, ["en", "en", "en"]);
});

test("createCjkTokenizer skips Intl.Segmenter on pure CJK input and preserves Latin, version, and mixed recall", async () => {
  const OriginalSegmenter = Intl.Segmenter;
  let segmentCalls = 0;
  /** @type {string[]} */
  const segmentedInputs = [];

  Intl.Segmenter = class SpySegmenter extends OriginalSegmenter {
    segment(input) {
      segmentCalls++;
      segmentedInputs.push(input);
      return super.segment(input);
    }
  };

  try {
    const freshTokenizerModule = await import(
      `../lib/search-tokenizer.mjs?single-pass=${Date.now()}`
    );
    const zhTokenizer = freshTokenizerModule.createCjkTokenizer("zh");

    // Pure CJK (with CJK punctuation) must not call Intl.Segmenter at all.
    const pureCjkTokens = zhTokenizer.tokenize("安装和使用，管理插件。");
    assert.equal(segmentCalls, 0, "Pure CJK input should not invoke Intl.Segmenter");
    assert.deepEqual(pureCjkTokens, [
      "安装",
      "装和",
      "和使",
      "使用",
      "用",
      "管理",
      "理插",
      "插件",
      "件",
    ]);

    // Pure Latin with version number and camelCase identifier.
    const latinTokens = zhTokenizer.tokenize("createCjkTokenizer 5.3.05");
    assert.equal(segmentCalls, 1);
    assert.ok(latinTokens.includes("createcjktokenizer"));
    assert.ok(latinTokens.includes("5.3.05"));

    // Mixed CJK + Latin + version + identifier strips CJK before calling Intl.Segmenter.
    const mixedTokens = zhTokenizer.tokenize("版本号5.3.05调用createCjkTokenizer管理插件");
    assert.equal(segmentCalls, 2);
    assert.doesNotMatch(
      segmentedInputs[1],
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u30FC]/u,
      "CJK characters should be stripped before Intl.Segmenter runs",
    );
    assert.ok(mixedTokens.includes("版本"));
    assert.ok(mixedTokens.includes("插件"));
    assert.ok(mixedTokens.includes("5.3.05"));
    assert.ok(mixedTokens.includes("createcjktokenizer"));
  } finally {
    Intl.Segmenter = OriginalSegmenter;
  }
});

test("createCjkTokenizer bounds normalizationCache size to prevent unbounded memory growth", () => {
  const tokenizer = createCjkTokenizer("zh");
  assert.ok(tokenizer.normalizationCache instanceof Map);

  const totalWrites = DEFAULT_NORMALIZATION_CACHE_MAX_SIZE + 500;
  for (let i = 0; i < totalWrites; i++) {
    tokenizer.normalizationCache.set(`key-${i}`, `val-${i}`);
  }

  assert.equal(
    tokenizer.normalizationCache.size,
    DEFAULT_NORMALIZATION_CACHE_MAX_SIZE,
    `Expected normalizationCache size to stay capped at ${DEFAULT_NORMALIZATION_CACHE_MAX_SIZE}`,
  );
  assert.equal(tokenizer.normalizationCache.has("key-0"), false);
  assert.equal(
    tokenizer.normalizationCache.get(`key-${totalWrites - 1}`),
    `val-${totalWrites - 1}`,
  );
});

test("ChannelSearchDialog syncs channel tag on pathname switches and wires debounced opposite-channel probing", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(dialog, /getChannelFromPathname\(pathname\)/);
  assert.match(
    dialog,
    /useOnChange\(activeChannel,\s*\(nextChannel\)\s*=>\s*\{\s*handleChannelChange\(nextChannel\);?\s*\}\)/,
    "ChannelSearchDialog must reset the selected channel tag and coerce scope when pathname switches between Stable and Beta",
  );
  assert.match(dialog, /useDocsSearch\(/);
  assert.match(dialog, /new AbortController\(\)/);
  assert.match(dialog, /controller\.abort\(\)/);
  assert.match(dialog, /shouldProbeOppositeChannel\(/);
  assert.match(dialog, /probeOppositeChannel\(/);
  assert.match(dialog, /onClick=\{\(\) => handleChannelChange\(oppositeChannel\)\}/);

  assert.equal(getChannelFromPathname("/en"), CHANNEL_STABLE);
  assert.equal(getChannelFromPathname("/en/build-a-plugin/graaljs-scripts"), CHANNEL_STABLE);
  assert.equal(getChannelFromPathname("/docs/zh/use/overview"), CHANNEL_STABLE);
  assert.equal(getChannelFromPathname("/en/beta"), CHANNEL_BETA);
  assert.equal(getChannelFromPathname("/zh/beta/build-a-plugin/python-sdk"), CHANNEL_BETA);
  assert.equal(getChannelFromPathname("/docs/ja/beta/does-not-exist"), CHANNEL_BETA);
});

test("ChannelSearchDialog resyncs channel and coerces scope when reopened on the same channel", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );

  const handlerIndex = dialog.indexOf("const handleChannelChange = useCallback(");
  const openChangeIndex = dialog.indexOf("useOnChange(open,");
  assert.notEqual(handlerIndex, -1, "Expected handleChannelChange definition");
  assert.notEqual(openChangeIndex, -1, "Expected useOnChange(open, ...) hook");
  assert.ok(
    handlerIndex < openChangeIndex,
    "handleChannelChange must be declared before useOnChange(open, ...)",
  );

  assert.match(
    dialog,
    /useOnChange\(open,\s*\(nextOpen\)\s*=>\s*\{\s*if\s*\(nextOpen\)\s*\{\s*handleChannelChange\(defaultTag \?\? activeChannel\);\s*\}\s*else\s*\{\s*setIsComposing\(false\);\s*\}\s*\}\)/,
    "ChannelSearchDialog must resync channel tag via handleChannelChange(defaultTag ?? activeChannel) when reopened and reset isComposing when closed",
  );

  // Returning from Beta's Python-only scope to Stable must coerce scope back to all.
  assert.equal(coerceSearchScopeForChannel(SEARCH_SCOPE_PYTHON, CHANNEL_BETA), SEARCH_SCOPE_PYTHON);
  assert.equal(coerceSearchScopeForChannel(SEARCH_SCOPE_PYTHON, CHANNEL_STABLE), SEARCH_SCOPE_ALL);
});

test("shouldProbeOppositeChannel only triggers on open dialog with non-empty query and completed zero results", () => {
  assert.equal(getOppositeChannel(CHANNEL_STABLE), CHANNEL_BETA);
  assert.equal(getOppositeChannel(CHANNEL_BETA), CHANNEL_STABLE);

  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "Python",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_STABLE,
    }),
    true,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "GraalJS",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_BETA,
    }),
    true,
  );

  // Must not trigger when closed, loading, empty/whitespace query, errored, or when results exist.
  assert.equal(
    shouldProbeOppositeChannel({
      open: false,
      query: "Python",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "   ",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "Python",
      isLoading: true,
      results: [],
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "Python",
      isLoading: false,
      results: "empty",
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "plugin",
      isLoading: false,
      results: [{ id: "1", url: "/en/use/overview" }],
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "Python",
      isLoading: false,
      results: [],
      error: new Error("Primary search failed"),
      activeChannel: CHANNEL_STABLE,
    }),
    false,
  );
});

test("probeOppositeChannel fetches opposite channel hits, supports AbortController cancellation, and silently degrades on errors", async () => {
  const betaUrl = buildOppositeChannelSearchUrl({
    api: "/docs/api/search",
    query: "Python",
    locale: "zh",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
  });
  assert.equal(betaUrl, "https://turboism.dev/docs/api/search?query=Python&locale=zh&tag=beta");

  // 1. Stable -> Beta finds hits
  const requestedUrls = [];
  const foundResult = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "ScriptService",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: async (url) => {
      requestedUrls.push(String(url));
      return Response.json([
        { id: "1", url: "/en/beta/build-a-plugin/python-sdk" },
        { id: "2", url: "/en/beta/build-a-plugin/python-events" },
      ]);
    },
  });
  assert.deepEqual(foundResult, {
    status: "found",
    targetChannel: CHANNEL_BETA,
    hitCount: 2,
    url: "https://turboism.dev/docs/api/search?query=ScriptService&locale=en&tag=beta",
    results: [
      { id: "1", url: "/en/beta/build-a-plugin/python-sdk" },
      { id: "2", url: "/en/beta/build-a-plugin/python-events" },
    ],
  });
  assert.deepEqual(requestedUrls, [
    "https://turboism.dev/docs/api/search?query=ScriptService&locale=en&tag=beta",
  ]);

  // 2. Beta -> Stable finds empty results
  const emptyResult = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "definitely-nonexistent-term",
    locale: "ja",
    targetChannel: CHANNEL_STABLE,
    origin: "https://turboism.dev",
    fetchImpl: async () => Response.json([]),
  });
  assert.deepEqual(emptyResult, {
    status: "empty",
    targetChannel: CHANNEL_STABLE,
    hitCount: 0,
    url: "https://turboism.dev/docs/api/search?query=definitely-nonexistent-term&locale=ja&tag=stable",
    results: [],
  });

  // 3. Aborted before fetch starts
  const preAborted = new AbortController();
  preAborted.abort();
  let fetchCalledWhenPreAborted = false;
  const preAbortedResult = await probeOppositeChannel({
    query: "Python",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    signal: preAborted.signal,
    origin: "https://turboism.dev",
    fetchImpl: async () => {
      fetchCalledWhenPreAborted = true;
      return Response.json([]);
    },
  });
  assert.equal(fetchCalledWhenPreAborted, false);
  assert.deepEqual(preAbortedResult, {
    status: "aborted",
    targetChannel: CHANNEL_BETA,
    hitCount: 0,
  });

  // 4. Aborted while in-flight
  const midFlightController = new AbortController();
  const midFlightPromise = probeOppositeChannel({
    query: "Python",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    signal: midFlightController.signal,
    origin: "https://turboism.dev",
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      }),
  });
  midFlightController.abort();
  const midFlightResult = await midFlightPromise;
  assert.deepEqual(midFlightResult, {
    status: "aborted",
    targetChannel: CHANNEL_BETA,
    hitCount: 0,
  });

  // 5. Non-200 HTTP response and network error silently degrade to error status without throwing
  const httpErrorResult = await probeOppositeChannel({
    query: "Python",
    locale: "ko",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: async () => new Response("Service unavailable", { status: 503 }),
  });
  assert.deepEqual(httpErrorResult, {
    status: "error",
    targetChannel: CHANNEL_BETA,
    hitCount: 0,
  });

  const networkErrorResult = await probeOppositeChannel({
    query: "Python",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  assert.deepEqual(networkErrorResult, {
    status: "error",
    targetChannel: CHANNEL_BETA,
    hitCount: 0,
  });
});

test("LazyChannelSearchDialog renders accessible dismissible skeleton only when open and channel-search-copy covers all four locales", () => {
  const lazyWrapper = readFileSync(
    path.join(REPO_ROOT, "components", "lazy-channel-search-dialog.tsx"),
    "utf8",
  );
  assert.match(lazyWrapper, /loading:\s*LazySearchDialogFallback/);
  assert.match(lazyWrapper, /role="dialog"/);
  assert.match(lazyWrapper, /aria-modal="true"/);
  assert.match(lazyWrapper, /aria-busy="true"/);
  assert.match(lazyWrapper, /event\.key === "Escape"/);
  assert.match(lazyWrapper, /if\s*\(!open\)\s*\{\s*return null;\s*\}/);

  const searchCopy = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-copy.ts"),
    "utf8",
  );
  assert.doesNotMatch(searchCopy, /@\/lib\/layout\.shared/);
  assert.match(searchCopy, /\bsearchInputLabel:\s*string;/);
  assert.match(searchCopy, /\bchannelFilterGroupLabel:\s*string;/);
  for (const locale of LOCALES) {
    const localeBlockMatch = searchCopy.match(
      new RegExp(`^\\s*${locale}:\\s*\\{[\\s\\S]*?^\\s*\\},?$`, "m"),
    );
    assert.ok(
      localeBlockMatch,
      `components/channel-search-copy.ts must define localized copy for ${locale}`,
    );
    assert.match(
      localeBlockMatch[0],
      /\bsearchInputLabel:\s*"[^"]+"/,
      `components/channel-search-copy.ts must define searchInputLabel for ${locale}`,
    );
    assert.match(
      localeBlockMatch[0],
      /\bchannelFilterGroupLabel:\s*"[^"]+"/,
      `components/channel-search-copy.ts must define channelFilterGroupLabel for ${locale}`,
    );
  }
  for (const field of ["searchErrorTitle", "searchErrorDescription", "retryAction"]) {
    const matches = [...searchCopy.matchAll(new RegExp(`\\b${field}:\\s*(?:["']|\\n)`, "g"))];
    assert.equal(
      matches.length,
      LOCALES.length,
      `components/channel-search-copy.ts must define ${field} for all four locales`,
    );
  }
});

test("buildChannelSdkSymbolIndexes extracts version-aligned Stable/Beta Java and Python indexes and rejects malformed scripts", () => {
  const stablePub = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "public", "api", "sdk", "publication.json"), "utf8"),
  );
  const betaJavaPub = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "public", "api", "sdk-beta", "publication.json"), "utf8"),
  );
  const betaPythonPub = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "public", "api", "python-sdk", "publication.json"), "utf8"),
  );

  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(REPO_ROOT);

  assert.equal(stableIndex.sources.java.version, stablePub.version);
  assert.equal(stableIndex.sources.java.basePath, "/docs/sdk");
  assert.equal(stableIndex.sources.java.counts.packages, 70);
  assert.equal(stableIndex.sources.java.counts.types, 1183);
  assert.equal(stableIndex.sources.java.counts.members, 9014);
  assert.equal(stableIndex.sources.python, undefined);

  assert.equal(betaIndex.sources.java.version, betaJavaPub.version);
  assert.equal(betaIndex.sources.java.basePath, "/docs/sdk-beta");
  assert.equal(betaIndex.sources.java.counts.packages, 73);
  assert.equal(betaIndex.sources.java.counts.types, 1478);
  assert.equal(betaIndex.sources.java.counts.members, 11873);

  assert.equal(betaIndex.sources.python.version, betaPythonPub.version);
  assert.equal(betaIndex.sources.python.basePath, "/docs/python-sdk");
  assert.equal(betaIndex.sources.python.counts.modules, 73);
  assert.equal(betaIndex.sources.python.counts.symbols, 11097);

  // Malformed static indexes must fail explicitly
  assert.throws(
    () => parseJavadocSearchIndex("window.broken = [];", "typeSearchIndex", "bad-type"),
    /Malformed Javadoc index/,
  );
  assert.throws(
    () =>
      parseJavadocSearchIndex("typeSearchIndex = {not: 'array'};", "typeSearchIndex", "bad-json"),
    /Malformed JSON|expected top-level JSON array/,
  );
  assert.throws(
    () => parsePythonSearchIndex("window.pdocSearch = function() {};", "bad-python"),
    /missing "const data = "/,
  );
  assert.throws(
    () => parsePythonSearchIndex('const data = {"m": "not-array"};\n', "bad-python-shape"),
    /expected \{ m: string\[\], e: array\[\] \}/,
  );
});

test("searchSdkSymbols supports exact, prefix, camelCase, dotted package/module matching, real HTML URLs, and scope filtering", () => {
  assert.equal(normalizeSearchScope("JAVA"), "java");
  assert.equal(normalizeSearchScope("python"), "python");
  assert.equal(normalizeSearchScope("docs"), "docs");
  assert.equal(normalizeSearchScope("unknown-scope"), DEFAULT_SEARCH_SCOPE);
  assert.deepEqual(splitIdentifierTokens("ActionRegistry"), ["action", "registry"]);
  assert.deepEqual(splitIdentifierTokens("Action.default_shortcut"), [
    "action",
    "default",
    "shortcut",
  ]);

  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(REPO_ROOT);
  const stablePrepared = prepareSdkSymbolIndex(stableIndex);
  const betaPrepared = prepareSdkSymbolIndex(betaIndex);

  // 1. Exact Java type lookup on Stable
  const stableActionRegistry = searchSdkSymbols(stablePrepared, "ActionRegistry", {
    scope: "all",
    includeScore: true,
  });
  assert.ok(stableActionRegistry.length > 0);
  assert.equal(stableActionRegistry[0].sdk.language, "java");
  assert.equal(stableActionRegistry[0].sdk.kind, "type");
  assert.equal(stableActionRegistry[0].sdk.symbol, "ActionRegistry");
  assert.equal(
    stableActionRegistry[0].url,
    "/docs/sdk/dev/turboism/sdk/action/ActionRegistry.html",
  );
  assert.equal(
    existsSync(
      path.join(REPO_ROOT, "public", "api", "sdk", "dev/turboism/sdk/action/ActionRegistry.html"),
    ),
    true,
  );

  // 2. CamelCase split query ("action registry") finds ActionRegistry
  const camelHits = searchSdkSymbols(stablePrepared, "action registry", { scope: "java" });
  assert.ok(camelHits.some((item) => item.sdk.symbol === "ActionRegistry"));

  // 3. Java member anchor URL check (constructor / method)
  const memberHits = searchSdkSymbols(stablePrepared, "AbstractTurboismPlugin", {
    scope: "java",
    limit: 20,
  });
  const ctorHit = memberHits.find(
    (item) => item.sdk.kind === "member" && item.sdk.symbol === "AbstractTurboismPlugin()",
  );
  assert.ok(ctorHit, "Expected constructor member hit for AbstractTurboismPlugin()");
  assert.equal(
    ctorHit.url,
    "/docs/sdk/dev/turboism/sdk/plugin/AbstractTurboismPlugin.html#%3Cinit%3E()",
  );

  // 4. Python SDK module and symbol lookup on Beta
  const betaPythonModuleHits = searchSdkSymbols(betaPrepared, "turboism.action", {
    scope: "all",
    includeScore: true,
  });
  assert.ok(betaPythonModuleHits.length > 0);
  assert.equal(betaPythonModuleHits[0].sdk.language, "python");
  assert.equal(betaPythonModuleHits[0].sdk.kind, "module");
  assert.equal(betaPythonModuleHits[0].url, "/docs/python-sdk/turboism/action.html");
  assert.equal(
    existsSync(path.join(REPO_ROOT, "public", "api", "python-sdk", "turboism/action.html")),
    true,
  );

  // 5. Beta-only Java package lookup
  const exprPoseBeta = searchSdkSymbols(betaPrepared, "dev.turboism.sdk.cubism.expressionpose", {
    scope: "java",
  });
  assert.ok(exprPoseBeta.length > 0);
  assert.equal(
    exprPoseBeta[0].url,
    "/docs/sdk-beta/dev/turboism/sdk/cubism/expressionpose/package-summary.html",
  );
  assert.equal(
    searchSdkSymbols(stablePrepared, "dev.turboism.sdk.cubism.expressionpose", { scope: "java" })
      .length,
    0,
  );

  // 6. Scope filtering: python on Stable returns empty; docs returns empty
  assert.deepEqual(searchSdkSymbols(stablePrepared, "action", { scope: "python" }), []);
  assert.deepEqual(searchSdkSymbols(betaPrepared, "ActionRegistry", { scope: "docs" }), []);

  // 7. Broad query caps SDK results in scope=all and preserves MDX guides first
  const broadSdk = searchSdkSymbols(betaPrepared, "model", {
    scope: "all",
    includeScore: true,
  });
  assert.equal(broadSdk.length, DEFAULT_FUSED_SDK_LIMIT);
  const fakeDocs = [
    { id: "doc-1", type: "page", url: "/en/beta/use/models", content: "Models" },
    { id: "doc-2", type: "page", url: "/en/beta/build-a-plugin/model-api", content: "Model API" },
  ];
  const mergedBroad = mergeSearchResults({ docsResults: fakeDocs, sdkResults: broadSdk });
  assert.equal(mergedBroad[0].id, "doc-1");
  assert.equal(mergedBroad[1].id, "doc-2");
  assert.equal(mergedBroad.length, fakeDocs.length + DEFAULT_FUSED_SDK_LIMIT);
});

test("prepareSdkSymbolIndex defers id, url, and camelTokens while preserving exact id/url formatting and camelCase boundary edge cases", () => {
  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(REPO_ROOT);
  const stablePrepared = prepareSdkSymbolIndex(stableIndex);
  const betaPrepared = prepareSdkSymbolIndex(betaIndex);

  assert.equal(stablePrepared.javaBasePath, "/docs/sdk");
  assert.equal(betaPrepared.javaBasePath, "/docs/sdk-beta");
  assert.equal(betaPrepared.pythonBasePath, "/docs/python-sdk");

  for (const prepared of [stablePrepared, betaPrepared]) {
    assert.ok(prepared.items.length > 0);
    for (let i = 0; i < prepared.items.length; i += 1) {
      const entry = prepared.items[i];
      assert.equal("id" in entry, false, "Prepared entry must not eagerly materialize id");
      assert.equal("url" in entry, false, "Prepared entry must not eagerly materialize url");
      assert.equal(
        "camelTokens" in entry,
        false,
        "Prepared entry must not eagerly materialize camelTokens",
      );
      assert.equal(entry.index, i);
      assert.equal(typeof entry.anchor, "string");
    }
  }

  // Synthetic edge cases: index 0 with empty anchor, acronyms, digits, parens, null owner, package/module
  const syntheticPrepared = prepareSdkSymbolIndex({
    channel: "beta",
    sources: {
      java: { basePath: "/docs/sdk-beta" },
      python: { basePath: "/docs/python-sdk" },
    },
    containers: ["dev.turboism.net", "turboism.http_utils"],
    owners: ["URLParser", "HTTP2Server"],
    entries: [
      // index 0 with empty anchor must produce ":0" in id
      [0, 1, "URLParser", 0, -1, "", "Parses URLs"],
      // member with parens and acronym owner
      [0, 2, "parseURL(String,int)", 0, 0, "parseURL(java.lang.String,int)", ""],
      // digit-to-uppercase boundary
      [0, 1, "HTTP2Server", 0, -1, "", ""],
      // package kind (scans container, owner is null)
      [0, 0, "dev.turboism.net", 0, -1, "", ""],
      // python module kind (scans snake_case container)
      [1, 3, "turboism.http_utils", 1, -1, "", ""],
    ],
  });

  const urlParserHits = searchSdkSymbols(syntheticPrepared, "url parser", {
    scope: "java",
    includeScore: true,
  });
  assert.equal(urlParserHits[0].sdk.symbol, "URLParser");
  assert.equal(
    urlParserHits[0].id,
    "sdk:beta:java:type:dev.turboism.net::URLParser:0",
    "Empty anchor at index 0 must format id suffix as :0",
  );
  assert.equal(urlParserHits[0].url, "/docs/sdk-beta/dev/turboism/net/URLParser.html");
  // Exact 2-token camelCase match (480) + "url" leaf startsWith (220) + "parser" leaf includes (160) + type kind bonus (60)
  assert.equal(urlParserHits[0]._score, 920);

  const methodHits = searchSdkSymbols(syntheticPrepared, "parse url", {
    scope: "java",
    includeScore: true,
  });
  const parseMethod = methodHits.find((item) => item.sdk.symbol === "parseURL(String,int)");
  assert.ok(parseMethod, "Expected parenthesized method parseURL(String,int) to match 'parse url'");
  assert.equal(
    parseMethod.id,
    "sdk:beta:java:member:dev.turboism.net:URLParser:parseURL(String,int):parseURL(java.lang.String,int)",
  );
  assert.equal(
    parseMethod.url,
    "/docs/sdk-beta/dev/turboism/net/URLParser.html#parseURL(java.lang.String,int)",
  );
  // Parameter type inside parens must not match as a symbol token
  assert.equal(searchSdkSymbols(syntheticPrepared, "parseURL String", { scope: "java" }).length, 0);

  const http2Hits = searchSdkSymbols(syntheticPrepared, "http2 server", {
    scope: "java",
    includeScore: true,
  });
  assert.equal(http2Hits[0].sdk.symbol, "HTTP2Server");
  assert.equal(http2Hits[0].id, "sdk:beta:java:type:dev.turboism.net::HTTP2Server:2");
  assert.equal(http2Hits[0]._score, 920);

  const pyModHits = searchSdkSymbols(syntheticPrepared, "http utils", {
    scope: "python",
    includeScore: true,
  });
  assert.equal(pyModHits[0].sdk.kind, "module");
  assert.equal(
    pyModHits[0].id,
    "sdk:beta:python:module:turboism.http_utils::turboism.http_utils:4",
  );
  assert.equal(pyModHits[0].url, "/docs/python-sdk/turboism/http_utils.html");

  // Real index id/url & cross-channel equivalence checks
  const stableExact = searchSdkSymbols(stablePrepared, "ActionRegistry", { scope: "java" })[0];
  const betaExact = searchSdkSymbols(betaPrepared, "ActionRegistry", { scope: "java" })[0];
  assert.ok(
    stableExact.id.startsWith("sdk:stable:java:type:dev.turboism.sdk.action::ActionRegistry:"),
  );
  assert.ok(betaExact.id.startsWith("sdk:beta:java:type:dev.turboism.sdk.action::ActionRegistry:"));
  assert.equal(stableExact.url, "/docs/sdk/dev/turboism/sdk/action/ActionRegistry.html");
  assert.equal(betaExact.url, "/docs/sdk-beta/dev/turboism/sdk/action/ActionRegistry.html");

  const stableCamel = searchSdkSymbols(stablePrepared, "action registry", { scope: "java" });
  const camelType = stableCamel.find((item) => item.sdk.symbol === "ActionRegistry");
  assert.ok(camelType);
  assert.equal(camelType.id, stableExact.id);
  assert.equal(camelType.url, stableExact.url);

  const betaPyMod = searchSdkSymbols(betaPrepared, "turboism.action", { scope: "python" })[0];
  assert.ok(betaPyMod.id.startsWith("sdk:beta:python:module:turboism.action::turboism.action:"));
  assert.equal(betaPyMod.url, "/docs/python-sdk/turboism/action.html");
});

test("createChannelSearchHandler fuses MDX + SDK symbols, honors scope, caches per channel, and supports Stable->Beta Python probing", async () => {
  const stableRecords = collectMdxFiles(STABLE_CONTENT_ROOT).map(
    parseMdxRecord(STABLE_CONTENT_ROOT, ""),
  );
  const betaRecords = collectMdxFiles(BETA_CONTENT_ROOT).map(
    parseMdxRecord(BETA_CONTENT_ROOT, "/beta"),
  );

  let docsCalls = 0;
  let sdkCalls = 0;

  const GET = createChannelSearchHandler({
    createStableHandler: (locale) => {
      docsCalls += 1;
      return createSearchAPI("advanced", {
        indexes: stableRecords.filter((record) => record.locale === locale),
        ...createSearchLocaleOptions(locale),
      });
    },
    createBetaHandler: (locale) => {
      docsCalls += 1;
      return createSearchAPI("advanced", {
        indexes: betaRecords.filter((record) => record.locale === locale),
        ...createSearchLocaleOptions(locale),
      });
    },
    searchSdkSymbols: async ({ channel, query, scope, limit, includeScore }) => {
      sdkCalls += 1;
      const index = await loadChannelSdkSymbolIndex(channel, REPO_ROOT);
      return searchSdkSymbols(index, query, { scope, limit, includeScore });
    },
  });

  // 1. Stable zh search for ActionRegistry returns both MDX docs and Stable Java SDK symbol
  const stableRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=ActionRegistry&tag=stable&locale=zh"),
  );
  assert.equal(stableRes.status, 200);
  assert.equal(stableRes.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
  const stableHits = await stableRes.json();
  assert.ok(
    stableHits.some(
      (item) =>
        item.sdk?.language === "java" &&
        item.url === "/docs/sdk/dev/turboism/sdk/action/ActionRegistry.html",
    ),
    "Expected Stable zh search for ActionRegistry to include Stable Java SDK link",
  );
  assert.ok(
    stableHits.some((item) => !item.sdk && item.url.startsWith("/zh/")),
    "Expected Stable zh search for ActionRegistry to include zh MDX docs",
  );

  // 2. Beta en search for turboism.action returns Python SDK module and symbols
  const betaPyRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=turboism.action&tag=beta&locale=en"),
  );
  assert.equal(betaPyRes.status, 200);
  assert.equal(betaPyRes.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
  const betaPyHits = await betaPyRes.json();
  assert.ok(
    betaPyHits.some(
      (item) =>
        item.sdk?.language === "python" && item.url === "/docs/python-sdk/turboism/action.html",
    ),
    "Expected Beta en search for turboism.action to return Python SDK module link",
  );

  // 3. Stable search for Beta-only package and Python SDK scope returns zero results; opposite-channel probe discovers Beta hits
  const stableExprPoseRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=dev.turboism.sdk.cubism.expressionpose&tag=stable&locale=en",
    ),
  );
  assert.deepEqual(await stableExprPoseRes.json(), []);

  const exprPoseProbe = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "dev.turboism.sdk.cubism.expressionpose",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: (url) => GET(new Request(url)),
  });
  assert.equal(exprPoseProbe.status, "found");
  assert.equal(exprPoseProbe.targetChannel, CHANNEL_BETA);
  assert.ok(exprPoseProbe.hitCount > 0);

  const stablePyAllRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=turboism.action&tag=stable&locale=en"),
  );
  assert.deepEqual(await stablePyAllRes.json(), []);

  const pyAllProbeResult = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "turboism.action",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: (url) => GET(new Request(url)),
  });
  assert.equal(pyAllProbeResult.status, "found");
  assert.equal(pyAllProbeResult.targetChannel, CHANNEL_BETA);
  assert.ok(pyAllProbeResult.hitCount > 0);

  const stablePyScopedRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=turboism.action&tag=stable&locale=en&scope=python",
    ),
  );
  assert.deepEqual(await stablePyScopedRes.json(), []);

  const pyProbeResult = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "turboism.action",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    scope: "python",
    origin: "https://turboism.dev",
    fetchImpl: (url) => GET(new Request(url)),
  });
  assert.equal(pyProbeResult.status, "found");
  assert.equal(pyProbeResult.targetChannel, CHANNEL_BETA);
  assert.ok(pyProbeResult.hitCount > 0);

  // 4. scope=docs skips SDK search; scope=java skips MDX initialization for new locale
  const sdkCallsBeforeDocs = sdkCalls;
  const docsOnlyRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=ActionRegistry&tag=stable&locale=en&scope=docs",
    ),
  );
  const docsOnlyHits = await docsOnlyRes.json();
  assert.equal(sdkCalls, sdkCallsBeforeDocs);
  assert.ok(docsOnlyHits.every((item) => !item.sdk));

  const docsCallsBeforeJava = docsCalls;
  const javaOnlyRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=ActionRegistry&tag=stable&locale=ko&scope=java",
    ),
  );
  const javaOnlyHits = await javaOnlyRes.json();
  assert.equal(docsCalls, docsCallsBeforeJava, "scope=java should not initialize MDX handler");
  assert.ok(javaOnlyHits.length > 0 && javaOnlyHits.every((item) => item.sdk?.language === "java"));

  // 5. buildOppositeChannelSearchUrl forwards non-default scope
  assert.equal(
    buildOppositeChannelSearchUrl({
      api: "/docs/api/search",
      query: "turboism.action",
      locale: "en",
      targetChannel: CHANNEL_BETA,
      scope: "python",
      origin: "https://turboism.dev",
    }),
    "https://turboism.dev/docs/api/search?query=turboism.action&locale=en&tag=beta&scope=python",
  );
});

test("ChannelSearchDialog renders scope filters, source badges, static SDK navigation, and 4-locale SDK copy", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );
  const searchCopy = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-copy.ts"),
    "utf8",
  );

  assert.match(dialog, /data-search-scope-bar/);
  assert.match(dialog, /data-search-scope=/);
  assert.match(dialog, /data-search-result-source=/);
  assert.match(dialog, /window\.location\.assign\(rawItem\.url\)/);

  const copyMapSection = searchCopy.slice(searchCopy.indexOf("export const channelSearchCopy"));
  for (const key of ["scopeAll", "scopeDocs", "scopeJava", "scopePython", "symbolKinds"]) {
    const matches = copyMapSection.match(new RegExp(`\\b${key}:`, "g")) ?? [];
    assert.equal(
      matches.length,
      LOCALES.length,
      `Expected ${key} in all ${LOCALES.length} locales in channel-search-copy.ts`,
    );
  }
});

test("ChannelSearchDialog renders accessible error alert with retry counter when query.error is set", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(dialog, /const \[retryCount,\s*setRetryCount\] = useState\(0\)/);
  assert.match(
    dialog,
    /useMemo\(\s*\(\)\s*=>[\s\S]*createScopedSearchClient\([\s\S]*retryCount[\s\S]*\),\s*\[api,\s*locale,\s*currentChannel,\s*effectiveScope,\s*retryCount\],?\s*\)/,
    "ChannelSearchDialog must refresh createScopedSearchClient and its deps when retryCount increments",
  );
  assert.match(
    dialog,
    /\{query\.error \? \([\s\S]*role="alert"[\s\S]*copy\.searchErrorTitle[\s\S]*copy\.searchErrorDescription[\s\S]*onClick=\{handleRetry\}[\s\S]*copy\.retryAction[\s\S]*\) : \([\s\S]*<SearchDialogList\b/,
    "ChannelSearchDialog must render a role='alert' error panel with retry action instead of SearchDialogList when query.error is present",
  );
  assert.match(dialog, /data-search-error=""/);
  assert.match(dialog, /data-search-retry=""/);
  assert.match(dialog, /min-h-11/);
});

test("ChannelSearchDialog provides accessible input label, keyboard-reachable channel buttons, aria-pressed state, and minimum target size", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(
    dialog,
    /<SearchDialogInput\s+aria-label=\{copy\.searchInputLabel\}\s*\/>/,
    "ChannelSearchDialog must pass localized aria-label to SearchDialogInput",
  );
  assert.match(
    dialog,
    /<TagsList[\s\S]*?role="group"[\s\S]*?aria-label=\{copy\.channelFilterGroupLabel\}[\s\S]*?className="gap-1\.5"/,
    "ChannelSearchDialog must give TagsList group semantics, localized aria-label, and gap-1.5 spacing",
  );
  assert.match(
    dialog,
    /<TagsListItem[\s\S]*?tabIndex=\{0\}/,
    "ChannelSearchDialog must override TagsListItem tabIndex to 0 for keyboard reachability",
  );
  assert.match(
    dialog,
    /<TagsListItem[\s\S]*?aria-pressed=\{item\.value === currentChannel\}/,
    "ChannelSearchDialog must expose aria-pressed state on TagsListItem",
  );
  assert.match(
    dialog,
    /<TagsListItem[\s\S]*?className="[^"]*min-h-7[^"]*focus-visible:outline-2[^"]*"/,
    "ChannelSearchDialog must enforce >= 28px minimum target height and focus-visible outline on TagsListItem",
  );
  assert.match(
    dialog,
    /data-search-scope=\{option\.value\}[\s\S]*?className=\{\s*active\s*\?\s*"[^"]*focus-visible:outline-2[^"]*focus-visible:outline-offset-2[^"]*focus-visible:outline-\[var\(--tb-violet\)\][^"]*"\s*:\s*"[^"]*focus-visible:outline-2[^"]*focus-visible:outline-offset-2[^"]*focus-visible:outline-\[var\(--tb-violet\)\][^"]*"\s*\}/,
    "ChannelSearchDialog must explicitly declare brand violet focus-visible outline classes on button[data-search-scope] for both active and inactive states",
  );
  assert.match(
    dialog,
    /onKeyDown=\{\(event\)\s*=>\s*\{\s*if\s*\(event\.key === "Enter"\)\s*\{\s*event\.stopPropagation\(\);\s*\}\s*\}\}/,
    "ChannelSearchDialog must stop Enter keydown propagation on TagsListItem so SearchDialogList does not intercept it",
  );
});

test("getAvailableSearchScopes and coerceSearchScopeForChannel isolate Python SDK scope to Beta", () => {
  assert.deepEqual(getAvailableSearchScopes(CHANNEL_STABLE), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
    "mcp",
  ]);
  assert.deepEqual(getAvailableSearchScopes(CHANNEL_BETA), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
    SEARCH_SCOPE_PYTHON,
    "mcp",
  ]);
  assert.deepEqual(getAvailableSearchScopes(undefined), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
    "mcp",
  ]);

  assert.equal(
    coerceSearchScopeForChannel(SEARCH_SCOPE_PYTHON, CHANNEL_STABLE),
    SEARCH_SCOPE_ALL,
    "Python scope must coerce back to all on Stable",
  );
  assert.equal(coerceSearchScopeForChannel("PYTHON", CHANNEL_STABLE), SEARCH_SCOPE_ALL);
  assert.equal(coerceSearchScopeForChannel(SEARCH_SCOPE_JAVA, CHANNEL_STABLE), SEARCH_SCOPE_JAVA);
  assert.equal(coerceSearchScopeForChannel(SEARCH_SCOPE_DOCS, CHANNEL_STABLE), SEARCH_SCOPE_DOCS);
  assert.equal(coerceSearchScopeForChannel(SEARCH_SCOPE_PYTHON, CHANNEL_BETA), SEARCH_SCOPE_PYTHON);
  assert.equal(coerceSearchScopeForChannel("invalid-scope", CHANNEL_BETA), SEARCH_SCOPE_ALL);

  // Opposite-channel probe must be skipped when Beta searches Python SDK (unavailable on Stable)
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "nonexistent_py_symbol",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_BETA,
      scope: SEARCH_SCOPE_PYTHON,
    }),
    false,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "ActionRegistry",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_BETA,
      scope: SEARCH_SCOPE_JAVA,
    }),
    true,
  );
  assert.equal(
    shouldProbeOppositeChannel({
      open: true,
      query: "ActionRegistry",
      isLoading: false,
      results: [],
      activeChannel: CHANNEL_STABLE,
      scope: SEARCH_SCOPE_DOCS,
    }),
    true,
  );
});

test("ChannelSearchDialog enforces channel-aware scopes, narrow-scope empty recovery, docs highlights/breadcrumbs, native SDK anchor links, and skeleton scope bar", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );
  const searchCopy = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-copy.ts"),
    "utf8",
  );
  const lazyWrapper = readFileSync(
    path.join(REPO_ROOT, "components", "lazy-channel-search-dialog.tsx"),
    "utf8",
  );

  // 1. Channel-aware scope bar and unified channel-change coercion
  assert.match(dialog, /getAvailableSearchScopes\(\s*currentChannel,?\s*\)/);
  assert.match(dialog, /coerceSearchScopeForChannel\(prevScope,\s*resolvedChannel\)/);
  assert.match(dialog, /onTagChange=\{handleChannelChange\}/);

  // 2. Narrow-scope empty state with one-click reset button and 4-locale copy completeness
  assert.match(dialog, /data-search-empty-scope=\{effectiveScope\}/);
  assert.match(dialog, /data-search-reset-scope=""/);
  assert.match(dialog, /onClick=\{\(\) => setScope\(SEARCH_SCOPE_ALL\)\}/);
  assert.match(dialog, /copy\.formatNoResultsInScope\(activeScopeLabel\)/);
  assert.match(dialog, /copy\.formatNoResultsInScopeBothChannels\(activeScopeLabel\)/);

  const copyMapSection = searchCopy.slice(searchCopy.indexOf("export const channelSearchCopy"));
  for (const key of [
    "resetScopeAction",
    "formatNoResultsInScope",
    "formatNoResultsInScopeBothChannels",
  ]) {
    const matches = copyMapSection.match(new RegExp(`\\b${key}:`, "g")) ?? [];
    assert.equal(
      matches.length,
      LOCALES.length,
      `Expected ${key} in all ${LOCALES.length} locales in channel-search-copy.ts`,
    );
  }

  // 3. Docs results preserve keyword highlighting and breadcrumbs alongside sourceDocs badge
  assert.match(dialog, /renderHighlightedContent\(item\.content,\s*item\.contentWithHighlights\)/);
  assert.match(dialog, /data-search-result-breadcrumbs=""/);
  assert.match(dialog, /item\.breadcrumbs\.map\(/);

  // 4. SDK symbol results render native <a href> via useSearchList without nesting inside <button>
  assert.match(dialog, /function SdkSearchResultListItem\(/);
  assert.match(dialog, /useSearchList\(\)/);
  assert.match(
    dialog,
    /<a[\s\S]*?href=\{sdkItem\.url\}[\s\S]*?data-search-result-url=\{sdkItem\.url\}/,
  );
  assert.match(dialog, /event\.metaKey\s*\|\|\s*event\.ctrlKey/);

  // 5. Lazy search dialog skeleton reserves scope bar placeholder height
  assert.match(lazyWrapper, /data-search-scope-bar-skeleton=""/);
  assert.match(lazyWrapper, /getAvailableSearchScopes\(activeChannel\)/);
});

test("createSearchResultCache enforces bounded capacity with LRU eviction on reads and writes", () => {
  assert.equal(DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE, 100);

  const cache = createSearchResultCache(3);
  assert.equal(cache.maxSize, 3);

  cache.set("k1", [{ id: "1" }]);
  cache.set("k2", [{ id: "2" }]);
  cache.set("k3", [{ id: "3" }]);
  assert.equal(cache.size, 3);

  // Reading k1 refreshes its recency, so k2 becomes the least recently used entry.
  assert.deepEqual(cache.get("k1"), [{ id: "1" }]);

  cache.set("k4", [{ id: "4" }]);
  assert.equal(cache.size, 3);
  assert.equal(cache.has("k2"), false, "LRU entry k2 should be evicted");
  assert.equal(cache.has("k1"), true, "Recently read k1 should remain cached");
  assert.equal(cache.has("k3"), true);
  assert.equal(cache.has("k4"), true);

  // Updating an existing key refreshes its recency without growing size.
  cache.set("k3", [{ id: "3-updated" }]);
  cache.set("k5", [{ id: "5" }]);
  assert.equal(cache.size, 3);
  assert.equal(cache.has("k1"), false, "Next LRU entry k1 should be evicted");
  assert.deepEqual(cache.get("k3"), [{ id: "3-updated" }]);
  assert.deepEqual([...cache.keys()], ["k4", "k5", "k3"]);
});

test("createScopedSearchClient aborts superseded and cancelled requests without throwing AbortError or caching failures", async () => {
  const cache = createSearchResultCache(10);
  const requests = [];
  let abortedCount = 0;

  const client = createScopedSearchClient({
    api: "/docs/api/search",
    locale: "en",
    tag: CHANNEL_STABLE,
    scope: SEARCH_SCOPE_ALL,
    retryCount: 0,
    cache,
    origin: "https://turboism.dev",
    fetchImpl: (url, init) => {
      const record = { url: String(url), signal: init?.signal, resolve: null };
      requests.push(record);
      return new Promise((resolve, reject) => {
        record.resolve = resolve;
        init?.signal?.addEventListener("abort", () => {
          abortedCount += 1;
          const err = new Error("The operation was aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    },
  });

  // 1. Rapid consecutive searches abort all earlier in-flight requests
  const promises = [];
  for (let i = 1; i <= 10; i += 1) {
    promises.push(client.search(`query-${i}`));
  }

  assert.equal(requests.length, 10);
  assert.equal(abortedCount, 9, "First 9 superseded requests must be aborted");
  assert.equal(requests[9].signal?.aborted, false, "Latest request must stay active");

  requests[9].resolve(Response.json([{ id: "final", url: "/en/use/overview" }]));
  const settled = await Promise.all(promises);

  for (let i = 0; i < 9; i += 1) {
    assert.deepEqual(settled[i], [], "Aborted requests must resolve cleanly without throwing");
  }
  assert.deepEqual(settled[9], [{ id: "final", url: "/en/use/overview" }]);
  assert.equal(cache.size, 1, "Only the completed final query should be cached");

  // 2. Explicit client.abort() cancels in-flight request without caching or throwing
  const pendingPromise = client.search("pending-close");
  assert.equal(client.abort(), true);
  assert.equal(client.abort(), false);
  assert.deepEqual(await pendingPromise, []);
  assert.equal(cache.size, 1, "Aborted request must not pollute cache");

  // 3. Non-200 HTTP and network failures throw and do not write to cache so retries can recover
  let attempt = 0;
  const retryableClient = createScopedSearchClient({
    api: "/docs/api/search",
    locale: "en",
    tag: CHANNEL_STABLE,
    scope: SEARCH_SCOPE_ALL,
    retryCount: 0,
    cache,
    origin: "https://turboism.dev",
    fetchImpl: async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response("Search unavailable", { status: 503 });
      }
      if (attempt === 2) {
        throw new TypeError("Failed to fetch");
      }
      return Response.json([{ id: "recovered", url: "/en/use/overview" }]);
    },
  });

  await assert.rejects(() => retryableClient.search("flaky"), /Search unavailable/);
  await assert.rejects(() => retryableClient.search("flaky"), /Failed to fetch/);
  assert.equal(
    cache.has("https://turboism.dev/docs/api/search?query=flaky&locale=en&tag=stable"),
    false,
    "Failed requests must not be cached",
  );
  assert.deepEqual(await retryableClient.search("flaky"), [
    { id: "recovered", url: "/en/use/overview" },
  ]);
  assert.equal(attempt, 3);
  assert.equal(isAbortError(Object.assign(new Error("Aborted"), { name: "AbortError" })), true);
  assert.equal(isAbortError(new TypeError("Failed to fetch")), false);
});

test("opposite-channel probe reuses parsed results in clientSearchCache so channel switch avoids duplicate fetch and JSON parse", async () => {
  const cache = createSearchResultCache(10);
  const payload = [
    { id: "py-1", url: "/docs/python-sdk/turboism/action.html", content: "turboism.action" },
    { id: "py-2", url: "/en/beta/build-a-plugin/python-sdk", content: "Python SDK" },
  ];
  const serializedPayload = JSON.stringify(payload);

  let fetchCount = 0;
  let parsedBytes = 0;
  const fetchImpl = async () => {
    fetchCount += 1;
    return {
      ok: true,
      async json() {
        parsedBytes += Buffer.byteLength(serializedPayload, "utf8");
        return JSON.parse(serializedPayload);
      },
      async text() {
        return serializedPayload;
      },
    };
  };

  // 1. Probe opposite channel (Beta) and populate shared LRU cache on success
  const probe = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "turboism.action",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    scope: SEARCH_SCOPE_ALL,
    origin: "https://turboism.dev",
    fetchImpl,
  });
  assert.equal(probe.status, "found");
  assert.equal(probe.hitCount, 2);
  assert.ok(probe.url);
  assert.deepEqual(probe.results, payload);
  cache.set(probe.url, probe.results);

  // 2. Switching channel to Beta hits the cache with 0 extra fetches and 0 extra parsed bytes
  const betaClient = createScopedSearchClient({
    api: "/docs/api/search",
    locale: "en",
    tag: CHANNEL_BETA,
    scope: SEARCH_SCOPE_ALL,
    retryCount: 0,
    cache,
    origin: "https://turboism.dev",
    fetchImpl,
  });
  const switchedResults = await betaClient.search("turboism.action");
  assert.deepEqual(switchedResults, payload);
  assert.equal(fetchCount, 1, "Probe + channel switch must execute only 1 fetch (baseline: 2)");
  assert.equal(
    parsedBytes,
    Buffer.byteLength(serializedPayload, "utf8"),
    "Probe + channel switch must parse JSON payload only once (baseline: 2x bytes)",
  );

  // 3. Modifying query or scope misses cache and triggers a fresh fetch
  const docsScopedBetaClient = createScopedSearchClient({
    api: "/docs/api/search",
    locale: "en",
    tag: CHANNEL_BETA,
    scope: SEARCH_SCOPE_DOCS,
    retryCount: 0,
    cache,
    origin: "https://turboism.dev",
    fetchImpl,
  });
  await docsScopedBetaClient.search("turboism.action");
  assert.equal(fetchCount, 2, "Different scope must miss cache and fetch fresh results");

  // 4. Aborted or errored probes do not return cacheable url/results
  const errorProbe = await probeOppositeChannel({
    api: "/docs/api/search",
    query: "errored",
    locale: "en",
    targetChannel: CHANNEL_BETA,
    origin: "https://turboism.dev",
    fetchImpl: async () => new Response("error", { status: 500 }),
  });
  assert.equal(errorProbe.status, "error");
  assert.equal(errorProbe.url, undefined);
  assert.equal(errorProbe.results, undefined);
});

test("ChannelSearchDialog wires bounded LRU cache, lifecycle abort cleanup, and probe cache write-back", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(
    dialog,
    /createSearchResultCache<UnifiedSearchResult\[\]>\(\s*DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE,?\s*\)/,
  );
  assert.match(dialog, /createScopedSearchClient\(\{[\s\S]*cache:\s*clientSearchCache/);
  assert.match(dialog, /client\.abort\(\)/);
  assert.match(
    dialog,
    /clientSearchCache\.set\(result\.url,\s*result\.results as UnifiedSearchResult\[\]\)/,
  );
});

test("ChannelSearchDialog blocks Enter hijacking on interactive buttons, announces status via persistent live region, and omits invalid aria-selected", () => {
  const dialog = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-dialog.tsx"),
    "utf8",
  );
  const searchCopy = readFileSync(
    path.join(REPO_ROOT, "components", "channel-search-copy.ts"),
    "utf8",
  );

  // 1. Enter propagation is stopped on scope buttons, cross-channel switch button, and close button
  assert.match(
    dialog,
    /function stopEnterPropagation\([\s\S]*?if\s*\(event\.key === "Enter"\)\s*\{\s*event\.stopPropagation\(\);\s*\}/,
  );
  assert.match(
    dialog,
    /<SearchDialogClose\s+onKeyDown=\{stopEnterPropagation\}\s*\/>/,
    "SearchDialogClose must stop Enter propagation so SearchDialogList does not hijack close activation",
  );
  assert.match(
    dialog,
    /data-search-scope=\{option\.value\}[\s\S]*?onKeyDown=\{stopEnterPropagation\}/,
    "Scope filter buttons must stop Enter propagation so SearchDialogList does not hijack scope selection",
  );
  assert.match(
    dialog,
    /data-switch-search-channel=\{oppositeChannel\}[\s\S]*?onKeyDown=\{stopEnterPropagation\}/,
    "Cross-channel fallback button must stop Enter propagation so SearchDialogList does not swallow channel switch",
  );
  assert.doesNotMatch(
    dialog,
    /<SearchDialogInput[^>]*onKeyDown=/,
    "SearchDialogInput must not block Enter propagation so ArrowDown/ArrowUp/Enter result selection keeps working",
  );

  // 2. Persistent role="status" live region covers results count & empty states without duplicating role="status" on checking
  assert.match(
    dialog,
    /<div[\s\S]*?role="status"[\s\S]*?aria-live="polite"[\s\S]*?aria-atomic="true"[\s\S]*?data-search-status=""[\s\S]*?className="sr-only"[\s\S]*?>\s*\{statusMessage\}\s*<\/div>/,
    "ChannelSearchDialog must mount a persistent visually-hidden role='status' live region",
  );
  assert.match(
    dialog,
    /if\s*\(!open\s*\|\|\s*isComposing\s*\|\|\s*!search\.trim\(\)\s*\|\|\s*query\.isLoading\s*\|\|\s*query\.error\)\s*\{\s*return "";\s*\}/,
    "Live region must stay silent while closed, IME composing, empty query, loading, or showing role='alert' error",
  );
  assert.match(dialog, /copy\.formatResultCount\(query\.data\.length\)/);
  assert.doesNotMatch(
    dialog,
    /role="status"[\s\S]{0,80}data-cross-channel-probe-status="checking"/,
    "Checking placeholder must not duplicate role='status' alongside the persistent live region",
  );
  assert.doesNotMatch(
    dialog,
    /aria-live="polite"[\s\S]{0,80}data-cross-channel-probe-status="checking"/,
    "Checking placeholder must not duplicate aria-live='polite' alongside the persistent live region",
  );

  // 3. formatResultCount exists in all 4 locales
  const copyMapSection = searchCopy.slice(searchCopy.indexOf("export const channelSearchCopy"));
  const resultCountMatches = copyMapSection.match(/\bformatResultCount:/g) ?? [];
  assert.equal(
    resultCountMatches.length,
    LOCALES.length,
    `Expected formatResultCount in all ${LOCALES.length} locales in channel-search-copy.ts`,
  );

  // 4. Every SearchDialogListItem render explicitly clears invalid aria-selected
  const listItemTags = dialog.match(/<SearchDialogListItem\b[\s\S]*?>/g) ?? [];
  assert.ok(
    listItemTags.length >= 2,
    "Expected SearchDialogListItem usages in ChannelSearchDialog",
  );
  for (const tag of listItemTags) {
    assert.match(
      tag,
      /aria-selected=\{undefined\}/,
      `Expected every SearchDialogListItem to pass aria-selected={undefined}, got: ${tag}`,
    );
  }
});

test("OpenSearchButton compact variant triggers setOpenSearch(true), meets 44x44px target & a11y requirements, and preserves default variant", () => {
  const require = createRequire(path.join(REPO_ROOT, "package.json"));
  const ts = require("typescript");
  const source = readFileSync(path.join(REPO_ROOT, "components", "open-search-button.tsx"), "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const openCalls = [];
  const SearchIconStub = function SearchIconStub(props) {
    return props;
  };
  const customRequire = (id) => {
    if (id === "fumadocs-ui/contexts/search") {
      return {
        useSearchContext: () => ({
          setOpenSearch: (open) => openCalls.push(open),
        }),
      };
    }
    if (id === "lucide-react") {
      return { Search: SearchIconStub };
    }
    return require(id);
  };

  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", transpiled);
  fn(customRequire, mod, mod.exports);
  const { OpenSearchButton } = mod.exports;

  // Compact variant across all 4 localized search trigger labels
  const localizedLabels = {
    en: "Search documentation",
    zh: "搜索文档",
    ja: "ドキュメントを検索",
    ko: "문서 검색",
  };

  for (const [locale, label] of Object.entries(localizedLabels)) {
    openCalls.length = 0;
    const compactEl = OpenSearchButton({ label, variant: "compact" });

    assert.equal(compactEl.type, "button");
    assert.equal(compactEl.props.type, "button");
    assert.equal(compactEl.props["data-open-search-button"], "");
    assert.equal(compactEl.props["data-open-search-variant"], "compact");
    assert.equal(
      compactEl.props["aria-label"],
      label,
      `Compact OpenSearchButton must expose localized aria-label for ${locale}`,
    );
    assert.match(
      compactEl.props.className,
      /\bmin-h-11\b/,
      "Compact OpenSearchButton must meet >= 44px minimum height",
    );
    assert.match(
      compactEl.props.className,
      /\bmin-w-11\b/,
      "Compact OpenSearchButton must meet >= 44px minimum width",
    );
    assert.match(
      compactEl.props.className,
      /\bfocus-visible:outline-2\b/,
      "Compact OpenSearchButton must keep a visible focus ring",
    );
    assert.match(compactEl.props.className, /border-\[var\(--tb-border\)\]/);

    const [iconEl, labelEl] = compactEl.props.children;
    assert.equal(iconEl.type, SearchIconStub);
    assert.equal(iconEl.props["aria-hidden"], "true");
    assert.equal(labelEl.type, "span");
    assert.equal(labelEl.props.children, label);
    assert.match(labelEl.props.className, /\bhidden\b/);
    assert.match(labelEl.props.className, /\bsm:inline\b/);

    compactEl.props.onClick();
    assert.deepEqual(openCalls, [true]);
  }

  // Default variant preserves existing styling and behavior
  openCalls.length = 0;
  const defaultEl = OpenSearchButton({ label: "Search documentation" });
  assert.equal(defaultEl.props["data-open-search-variant"], "default");
  assert.equal(defaultEl.props["aria-label"], undefined);
  assert.match(defaultEl.props.className, /\bmin-h-11\b/);
  assert.match(defaultEl.props.className, /\bpx-4\b/);
  assert.match(defaultEl.props.className, /text-\[var\(--tb-ink\)\]/);
  const [defaultIconEl, defaultLabelEl] = defaultEl.props.children;
  assert.equal(defaultIconEl.props["aria-hidden"], "true");
  assert.equal(defaultLabelEl.type, "span");
  assert.equal(defaultLabelEl.props.children, "Search documentation");
  assert.equal(defaultLabelEl.props.className, undefined);
  defaultEl.props.onClick();
  assert.deepEqual(openCalls, [true]);
});

test("docs pages mount compact OpenSearchButton with 4-locale searchTriggerLabels in both regular and cross-channel recovery mobile control bars", () => {
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");

  // All 4 locales define non-empty searchTriggerLabels in lib/layout.shared.tsx
  const searchLabelsBlock = layoutShared.match(
    /export const searchTriggerLabels:\s*Record<Language,\s*string>\s*=\s*\{([\s\S]*?)\};/,
  );
  assert.ok(searchLabelsBlock, "Expected searchTriggerLabels export in lib/layout.shared.tsx");
  for (const locale of LOCALES) {
    assert.match(
      searchLabelsBlock[1],
      new RegExp(`\\b${locale}:\\s*"[^"]+"`),
      `Missing searchTriggerLabels entry for locale ${locale}`,
    );
  }

  // Shared mobile control bar is md:hidden and wires SidebarTrigger, compact OpenSearchButton, and compact ChannelSwitcher
  const mobileBarBlock = docsPage.match(/function DocsMobileControlBar\([\s\S]*?\n\}\n/);
  assert.ok(mobileBarBlock, "Expected shared DocsMobileControlBar helper in lib/docs-page.tsx");
  assert.match(mobileBarBlock[0], /data-docs-mobile-controls=""/);
  assert.match(mobileBarBlock[0], /\bmd:hidden\b/);
  assert.match(
    mobileBarBlock[0],
    /<SidebarTrigger[\s\S]*aria-label=\{sidebarTriggerLabels\[lang\]\}/,
  );
  assert.match(
    mobileBarBlock[0],
    /<OpenSearchButton\s+variant="compact"\s+label=\{searchTriggerLabels\[lang\]\}\s*\/>/,
  );
  assert.match(mobileBarBlock[0], /<ChannelSwitcher[\s\S]*variant="compact"/);

  // Both cross-channel recovery and regular docs page branches render DocsMobileControlBar
  const mobileBarUsages = docsPage.match(/<DocsMobileControlBar\b/g) ?? [];
  assert.equal(
    mobileBarUsages.length,
    2,
    "Expected DocsMobileControlBar to be mounted in both cross-channel recovery and regular docs pages",
  );
  assert.match(
    docsPage,
    /<DocsMobileControlBar\b[\s\S]*?<CrossChannelRecovery\b/,
    "Expected cross-channel recovery page to render DocsMobileControlBar",
  );
  assert.match(
    docsPage,
    /<DocsMobileControlBar\b[\s\S]*?<DocsTitle\b/,
    "Expected regular docs page to render DocsMobileControlBar",
  );
});

test("createCjkTokenizer emits full lowercase underscore identifier plus underscore-split subwords", () => {
  for (const locale of ["zh", "ja", "ko"]) {
    const tokenizer = createCjkTokenizer(locale);
    const tokens = tokenizer.tokenize("错误码 PLUGIN_ARTIFACT_HASH_MISMATCH");
    assert.ok(
      tokens.includes("plugin_artifact_hash_mismatch"),
      `Expected full lowercase error code token for ${locale}`,
    );
    for (const part of ["plugin", "artifact", "hash", "mismatch"]) {
      assert.ok(tokens.includes(part), `Expected subword token "${part}" for ${locale}`);
    }

    const fragmentTokens = tokenizer.tokenize("HASH_MISMATCH");
    assert.ok(fragmentTokens.includes("hash_mismatch"));
    assert.ok(fragmentTokens.includes("hash"));
    assert.ok(fragmentTokens.includes("mismatch"));
  }
});

test("search API returns reference/error-codes for runtime error codes, fragments, and installer exit codes across all four locales and both channels", async () => {
  const stableFiles = collectMdxFiles(STABLE_CONTENT_ROOT);
  const betaFiles = collectMdxFiles(BETA_CONTENT_ROOT);
  const i18n = defineI18n({
    defaultLanguage: "en",
    languages: LOCALES,
    fallbackLanguage: "en",
    hideLocale: "never",
    parser: "dot",
  });

  const stableApi = createI18nSearchAPI("advanced", {
    i18n,
    indexes: stableFiles.map(parseMdxRecord(STABLE_CONTENT_ROOT, "")),
    localeMap: createSearchLocaleMap(),
  });
  const betaApi = createI18nSearchAPI("advanced", {
    i18n,
    indexes: betaFiles.map(parseMdxRecord(BETA_CONTENT_ROOT, "/beta")),
    localeMap: createSearchLocaleMap(),
  });

  const handler = createChannelSearchHandler({
    defaultLocale: "en",
    locales: LOCALES,
    createStableHandler: () => stableApi,
    createBetaHandler: () => betaApi,
    searchErrorCodes: ({ channel, locale, query, limit, includeScore }) => {
      const index = loadChannelErrorCodesIndex(channel);
      return searchErrorCodes(index, query, { locale, limit, includeScore });
    },
  });

  const sharedCases = [
    { query: "PLUGIN_ARTIFACT_HASH_MISMATCH", anchor: "plugin_artifact_hash_mismatch" },
    { query: "PLUGIN_PENDING_RECOVERY_REQUIRED", anchor: "plugin_pending_recovery_required" },
    { query: "PLUGIN_DESCRIPTOR_MISSING", anchor: "plugin_descriptor_missing" },
    { query: "HASH_MISMATCH", anchor: "plugin_artifact_hash_mismatch" },
    { query: "2", anchor: "exit-code-2" },
    { query: "3", anchor: "exit-code-3" },
    { query: "4", anchor: "exit-code-4" },
    { query: "6", anchor: "exit-code-6" },
  ];
  const betaOnlyCases = [
    { query: "PYTHON_RUNTIME_UNAVAILABLE", anchor: "python_runtime_unavailable" },
  ];

  for (const { channel, prefix } of [
    { channel: "stable", prefix: "" },
    { channel: "beta", prefix: "/beta" },
  ]) {
    for (const locale of LOCALES) {
      const cases = [
        ...sharedCases,
        ...(locale === "en"
          ? [{ query: "hash mismatch", anchor: "plugin_artifact_hash_mismatch" }]
          : []),
        ...(channel === "beta" ? betaOnlyCases : []),
      ];

      for (const { query, anchor } of cases) {
        const expectedAnchorUrl = `/docs/${locale}${prefix}/reference/error-codes#${anchor}`;
        const reqUrl = new URL("https://turboism.dev/docs/api/search");
        reqUrl.searchParams.set("query", query);
        reqUrl.searchParams.set("locale", locale);
        reqUrl.searchParams.set("channel", channel);

        const response = await handler(new Request(reqUrl));
        assert.equal(response.status, 200);
        const results = await response.json();
        const hit = results.find((item) => item.url === expectedAnchorUrl);
        assert.ok(
          hit,
          `Expected ${channel}/${locale} query "${query}" to hit ${expectedAnchorUrl}, got: ${JSON.stringify(results.slice(0, 5).map((r) => r.url))}`,
        );
        assert.ok(hit.errorCode, `Expected structured errorCode metadata on hit for "${query}"`);
        assert.equal(hit.errorCode.anchor, anchor);
        assert.ok(hit.errorCode.groupLabel, "Expected localized groupLabel");
        assert.ok(hit.errorCode.blockingLabel, "Expected localized blockingLabel");
      }

      if (channel === "stable") {
        const stableErrorCodesPath = path.join(
          STABLE_CONTENT_ROOT,
          "reference",
          locale === "en" ? "error-codes.mdx" : `error-codes.${locale}.mdx`,
        );
        const stableContent = readFileSync(stableErrorCodesPath, "utf8");
        for (const { query: betaQuery } of betaOnlyCases) {
          assert.ok(
            !stableContent.includes(betaQuery),
            `Stable ${locale} reference/error-codes must not include Beta-only code "${betaQuery}"`,
          );
          const reqUrl = new URL("https://turboism.dev/docs/api/search");
          reqUrl.searchParams.set("query", betaQuery);
          reqUrl.searchParams.set("locale", locale);
          reqUrl.searchParams.set("channel", "stable");
          const response = await handler(new Request(reqUrl));
          assert.equal(response.status, 200);
          const results = await response.json();
          assert.equal(
            results.some((item) => item.errorCode?.code === betaQuery),
            false,
            `Stable ${locale} search must not leak Beta-only code "${betaQuery}"`,
          );
        }
      }
    }
  }
});

test("createChannelSearchHandler fuses structured errorCode cards into scope=docs without leaking SDK, MCP, or Beta-only codes", async () => {
  let sdkCalls = 0;
  let mcpCalls = 0;

  const GET = createChannelSearchHandler({
    defaultLocale: "en",
    locales: LOCALES,
    createStableHandler: (locale) => ({
      search: async () => [
        {
          id: `/${locale}/troubleshooting`,
          type: "page",
          url: `/${locale}/troubleshooting`,
          content: "Troubleshooting",
        },
      ],
    }),
    createBetaHandler: (locale) => ({
      search: async () => [
        {
          id: `/${locale}/beta/troubleshooting`,
          type: "page",
          url: `/${locale}/beta/troubleshooting`,
          content: "Beta Troubleshooting",
        },
      ],
    }),
    searchSdkSymbols: async () => {
      sdkCalls += 1;
      return [
        {
          id: "sdk:stable:java:type:dev.turboism.sdk.PluginHash::1",
          type: "page",
          url: "/docs/sdk/dev/turboism/sdk/PluginHash.html",
          content: "PluginHash",
          sdk: { language: "java", symbol: "PluginHash", kind: "type" },
          _score: 1200,
        },
      ];
    },
    searchMcpCatalog: async () => {
      mcpCalls += 1;
      return [
        {
          id: "mcp:stable:tool:verify_plugin",
          type: "page",
          url: "/docs/en/build-a-plugin/mcp#tool-verify-plugin",
          content: "verify_plugin",
          mcp: { kind: "tool", name: "verify_plugin", domain: "plugins" },
          _score: 1100,
        },
      ];
    },
    searchErrorCodes: ({ channel, locale, query, limit, includeScore }) => {
      const index = loadChannelErrorCodesIndex(channel);
      return searchErrorCodes(index, query, { locale, limit, includeScore });
    },
  });

  // Runtime error code query under scope=docs
  const hashRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=PLUGIN_ARTIFACT_HASH_MISMATCH&locale=en&channel=stable&scope=docs",
    ),
  );
  assert.equal(hashRes.status, 200);
  assert.equal(hashRes.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
  const hashResults = await hashRes.json();
  assert.equal(
    hashResults[0]?.url,
    "/docs/en/reference/error-codes#plugin_artifact_hash_mismatch",
    "Expected scope=docs to promote exact runtime error code card to top",
  );
  assert.equal(hashResults[0]?.errorCode?.code, "PLUGIN_ARTIFACT_HASH_MISMATCH");
  assert.equal(hashResults[0]?.errorCode?.anchor, "plugin_artifact_hash_mismatch");
  assert.ok(hashResults.every((item) => !item.sdk && !item.mcp));
  assert.equal(sdkCalls, 0, "scope=docs must skip searchSdkSymbols");
  assert.equal(mcpCalls, 0, "scope=docs must skip searchMcpCatalog");

  // Installer exit code query under scope=docs
  const exitRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=6&locale=zh&channel=stable&scope=docs"),
  );
  assert.equal(exitRes.status, 200);
  const exitResults = await exitRes.json();
  assert.equal(
    exitResults[0]?.url,
    "/docs/zh/reference/error-codes#exit-code-6",
    "Expected scope=docs to return structured exit-code card for query=6",
  );
  assert.equal(exitResults[0]?.errorCode?.kind, "exit-code");
  assert.equal(exitResults[0]?.errorCode?.anchor, "exit-code-6");
  assert.ok(exitResults.every((item) => !item.sdk && !item.mcp));
  assert.equal(sdkCalls, 0);
  assert.equal(mcpCalls, 0);

  // Stable/Beta channel isolation under scope=docs
  const stablePythonRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=PYTHON_RUNTIME_UNAVAILABLE&locale=en&channel=stable&scope=docs",
    ),
  );
  assert.equal(stablePythonRes.status, 200);
  const stablePythonResults = await stablePythonRes.json();
  assert.equal(
    stablePythonResults.some((item) => item.errorCode?.code === "PYTHON_RUNTIME_UNAVAILABLE"),
    false,
    "Stable scope=docs must not return Beta-only PYTHON_RUNTIME_UNAVAILABLE",
  );

  const betaPythonRes = await GET(
    new Request(
      "https://turboism.dev/docs/api/search?query=PYTHON_RUNTIME_UNAVAILABLE&locale=en&channel=beta&scope=docs",
    ),
  );
  assert.equal(betaPythonRes.status, 200);
  const betaPythonResults = await betaPythonRes.json();
  assert.equal(
    betaPythonResults[0]?.url,
    "/docs/en/beta/reference/error-codes#python_runtime_unavailable",
    "Beta scope=docs must return Beta-only PYTHON_RUNTIME_UNAVAILABLE",
  );
  assert.ok(betaPythonResults.every((item) => !item.sdk && !item.mcp));
  assert.equal(sdkCalls, 0);
  assert.equal(mcpCalls, 0);
});

test("prebuilt docs search indexes generate all 8 channel-locale shards without processedMarkdown or deleted Beta pages", async () => {
  const generatedDir = path.join(REPO_ROOT, "lib", "generated");
  const expectedFiles = [];
  for (const channel of DOCS_SEARCH_CHANNELS) {
    for (const locale of DOCS_SEARCH_LOCALES) {
      expectedFiles.push({
        channel,
        locale,
        filePath: path.join(generatedDir, getDocsSearchIndexFilename(channel, locale)),
      });
    }
  }

  if (expectedFiles.some((entry) => !existsSync(entry.filePath))) {
    await writeChannelDocsSearchIndexes(REPO_ROOT);
  }

  const deletedRelPaths = readChannelDeletions(REPO_ROOT);
  const deletedSlugs = deletedRelPaths
    .filter((relPath) => relPath.endsWith(".mdx"))
    .map((relPath) => relPath.replace(/\.(zh|ja|ko)\.mdx$/, "").replace(/\.mdx$/, ""));

  assert.equal(expectedFiles.length, 8);
  for (const { channel, locale, filePath } of expectedFiles) {
    assert.ok(existsSync(filePath), `Expected prebuilt index file ${filePath}`);
    const raw = readFileSync(filePath, "utf8");
    assert.equal(
      raw.includes('"processedMarkdown"'),
      false,
      `Prebuilt index ${filePath} must not contain processedMarkdown`,
    );

    const parsed = JSON.parse(raw);
    assert.equal(parsed.schemaVersion, DOCS_SEARCH_INDEX_SCHEMA_VERSION);
    assert.equal(parsed.channel, channel);
    assert.equal(parsed.locale, locale);
    assert.equal(parsed.type, "advanced");
    assert.equal(parsed.pageCount, channel === CHANNEL_STABLE ? 49 : 50);
    assert.ok(parsed.data && typeof parsed.data === "object");

    if (channel === CHANNEL_BETA && deletedSlugs.length > 0) {
      const docsStore = parsed.data.docs?.docs ?? {};
      const urls = Object.values(docsStore)
        .filter((doc) => doc && typeof doc === "object" && typeof doc.url === "string")
        .map((doc) => doc.url);
      for (const deletedSlug of deletedSlugs) {
        assert.equal(
          urls.some((url) => url === `/${locale}/beta/${deletedSlug}`),
          false,
          `Deleted page /${locale}/beta/${deletedSlug} must not appear in Beta prebuilt index`,
        );
      }
    }
  }
});

test("prebuilt docs search indexes load without document tokenization and preserve recall across all 4 locales and both channels", async () => {
  const generatedDir = path.join(REPO_ROOT, "lib", "generated");
  if (!existsSync(path.join(generatedDir, getDocsSearchIndexFilename(CHANNEL_STABLE, "zh")))) {
    await writeChannelDocsSearchIndexes(REPO_ROOT);
  }

  // Verify cold-start restoreDocsSearchDatabase does not invoke Intl.Segmenter on document content.
  const OriginalSegmenter = Intl.Segmenter;
  let segmenterCallsDuringLoad = 0;
  Intl.Segmenter = class SpySegmenter extends OriginalSegmenter {
    segment(input) {
      segmenterCallsDuringLoad += 1;
      return super.segment(input);
    }
  };

  try {
    const zhPayload = JSON.parse(
      readFileSync(
        path.join(generatedDir, getDocsSearchIndexFilename(CHANNEL_STABLE, "zh")),
        "utf8",
      ),
    );
    const db = restoreDocsSearchDatabase(zhPayload, "zh");
    assert.ok(db);
    assert.equal(
      segmenterCallsDuringLoad,
      0,
      "Restoring a prebuilt CJK index must not tokenize documents during cold-start load",
    );
  } finally {
    Intl.Segmenter = OriginalSegmenter;
  }

  const GET = createChannelSearchHandler({
    createStableHandler: (locale) =>
      loadChannelDocsSearchHandler(CHANNEL_STABLE, locale, generatedDir),
    createBetaHandler: (locale) => loadChannelDocsSearchHandler(CHANNEL_BETA, locale, generatedDir),
  });

  const stableCases = [
    { locale: "en", query: "plugin" },
    { locale: "en", query: "GraalJS" },
    { locale: "zh", query: "插件" },
    { locale: "zh", query: "安装" },
    { locale: "ja", query: "プラグイン" },
    { locale: "ja", query: "ラグイン" },
    { locale: "ko", query: "플러그인" },
    { locale: "ko", query: "러그인" },
  ];

  for (const { locale, query } of stableCases) {
    const reqUrl = new URL("https://turboism.dev/docs/api/search");
    reqUrl.searchParams.set("query", query);
    reqUrl.searchParams.set("locale", locale);
    reqUrl.searchParams.set("tag", "stable");

    const response = await GET(new Request(reqUrl));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    const results = await response.json();
    assert.ok(
      Array.isArray(results) && results.length > 0,
      `Expected prebuilt Stable results for ${locale} query "${query}"`,
    );
    assert.ok(
      results.every(
        (item) =>
          (item.url === `/${locale}` ||
            item.url.startsWith(`/${locale}/`) ||
            item.url.startsWith(`/${locale}#`)) &&
          !item.url.includes("/beta"),
      ),
      `Expected Stable prebuilt results for ${locale} query "${query}" to stay in /${locale}`,
    );
    assert.ok(
      results.some((item) => typeof item.content === "string" && item.content.includes("<mark>")),
      `Expected highlighted <mark> snippets for ${locale} query "${query}"`,
    );
  }

  // Underscore error codes and fragments across all 4 locales
  for (const locale of LOCALES) {
    const query = locale === "en" ? "hash mismatch" : "HASH_MISMATCH";
    const res = await GET(
      new Request(
        `https://turboism.dev/docs/api/search?query=${encodeURIComponent(query)}&locale=${locale}&tag=stable`,
      ),
    );
    assert.equal(res.status, 200);
    const results = await res.json();
    assert.ok(
      results.some((item) => item.url === `/${locale}/reference/error-codes`),
      `Expected prebuilt Stable/${locale} query "${query}" to hit /${locale}/reference/error-codes`,
    );
  }

  // Channel isolation: Beta Python guide appears only in Beta, Stable GraalJS guide appears in Stable
  const betaPythonRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=Python&locale=en&tag=beta"),
  );
  const betaPythonResults = await betaPythonRes.json();
  assert.ok(
    betaPythonResults.some((item) => item.url.includes("/en/beta/build-a-plugin/python-sdk")),
    "Expected Beta prebuilt search for Python to hit /en/beta/build-a-plugin/python-sdk",
  );
  assert.ok(betaPythonResults.every((item) => item.url.startsWith("/en/beta/")));

  const stablePythonRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=Python&locale=en&tag=stable"),
  );
  const stablePythonResults = await stablePythonRes.json();
  assert.ok(
    stablePythonResults.every(
      (item) => !item.url.includes("/beta/") && !item.url.includes("python-sdk"),
    ),
  );

  // Empty query returns [] and unknown locale falls back to en
  const emptyRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=%20%20&locale=zh&tag=stable"),
  );
  assert.equal(emptyRes.status, 200);
  assert.equal(emptyRes.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
  assert.deepEqual(await emptyRes.json(), []);

  const invalidLocaleRes = await GET(
    new Request("https://turboism.dev/docs/api/search?query=plugin&locale=invalid&tag=stable"),
  );
  assert.equal(invalidLocaleRes.status, 200);
  const invalidLocaleResults = await invalidLocaleRes.json();
  assert.ok(
    invalidLocaleResults.length > 0 &&
      invalidLocaleResults.every((item) => item.url.startsWith("/en/")),
  );
});

test("createChannelSearchHandler scope=all uses direct handler.search() without calling handler.GET() or double JSON serialization", async () => {
  let docsSearchCalls = 0;
  let docsGetCalls = 0;
  const originalResponseJson = Response.json;
  let responseJsonCalls = 0;

  Response.json = function trackedResponseJson(...args) {
    responseJsonCalls += 1;
    return originalResponseJson.apply(this, args);
  };

  try {
    const GET = createChannelSearchHandler({
      createStableHandler: () => ({
        search: async (query, options) => {
          docsSearchCalls += 1;
          assert.equal(query, "ActionRegistry");
          assert.equal(options?.locale, "zh");
          return [
            {
              id: "/zh/reference/sdk-api",
              type: "page",
              url: "/zh/reference/sdk-api",
              content: "<mark>ActionRegistry</mark> SDK Guide",
            },
          ];
        },
        GET: async () => {
          docsGetCalls += 1;
          throw new Error("handler.GET must not be invoked when handler.search is available");
        },
      }),
      createBetaHandler: () => createPrebuiltDocsSearchHandler({ data: {} }, "en"),
      searchSdkSymbols: async () => [
        {
          id: "sdk:stable:java:type:dev.turboism.sdk.action::ActionRegistry:1",
          type: "page",
          url: "/docs/sdk/dev/turboism/sdk/action/ActionRegistry.html",
          content: "ActionRegistry",
          sdk: { language: "java", symbol: "ActionRegistry", kind: "type" },
          _score: 1000,
        },
      ],
      searchMcpCatalog: async () => [
        {
          id: "mcp:stable:tool:list_actions",
          type: "page",
          url: "/docs/zh/build-a-plugin/mcp#tool-list-actions",
          content: "list_actions",
          mcp: { kind: "tool", name: "list_actions", domain: "actions" },
          _score: 700,
        },
      ],
    });

    const response = await GET(
      new Request("https://turboism.dev/docs/api/search?query=ActionRegistry&tag=stable&locale=zh"),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), SEARCH_CACHE_CONTROL);
    assert.equal(docsSearchCalls, 1, "scope=all must invoke handler.search() once");
    assert.equal(docsGetCalls, 0, "scope=all must never invoke handler.GET()");
    assert.equal(
      responseJsonCalls,
      1,
      "scope=all must serialize merged results with Response.json() exactly once",
    );

    const results = await response.json();
    assert.ok(results.some((item) => item.url === "/zh/reference/sdk-api"));
    assert.ok(results.some((item) => item.sdk?.symbol === "ActionRegistry"));
    assert.ok(results.some((item) => item.mcp?.name === "list_actions"));

    // scope=docs also uses direct handler.search() and serializes once
    responseJsonCalls = 0;
    const docsOnlyRes = await GET(
      new Request(
        "https://turboism.dev/docs/api/search?query=ActionRegistry&tag=stable&locale=zh&scope=docs",
      ),
    );
    assert.equal(docsOnlyRes.status, 200);
    assert.equal(docsSearchCalls, 2);
    assert.equal(docsGetCalls, 0);
    assert.equal(responseJsonCalls, 1);
  } finally {
    Response.json = originalResponseJson;
  }
});

test("prebuilt docs search shards expand KeyboardShortcutsReference with channel-isolated group anchors, bindings, and plugin IDs across all 8 (channel, locale) shards", async () => {
  const generatedDir = path.join(REPO_ROOT, "lib", "generated");

  for (const channel of DOCS_SEARCH_CHANNELS) {
    const channelEntries = getKeyboardShortcutsForChannel(channel);
    const channelGroups = groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, { channel });
    const uniquePluginIds = [...new Set(channelEntries.map((e) => e.pluginId))];
    const expectedPathPrefix =
      channel === CHANNEL_BETA
        ? "/beta/reference/keyboard-shortcuts"
        : "/reference/keyboard-shortcuts";

    for (const locale of DOCS_SEARCH_LOCALES) {
      const shardPath = path.join(generatedDir, getDocsSearchIndexFilename(channel, locale));
      assert.ok(existsSync(shardPath), `Missing prebuilt shard ${shardPath}`);
      const payload = JSON.parse(readFileSync(shardPath, "utf8"));
      assert.equal(payload.schemaVersion, DOCS_SEARCH_INDEX_SCHEMA_VERSION);

      // Verify serialized index contains all channel-available group anchors for this locale.
      const serialized = readFileSync(shardPath, "utf8");
      for (const group of channelGroups) {
        assert.ok(
          serialized.includes(`#${group.anchor}`),
          `Expected #${group.anchor} in ${channel}:${locale} shard`,
        );
      }
      if (channel === CHANNEL_STABLE) {
        assert.equal(
          serialized.includes("#shortcuts-physics-animation"),
          false,
          `Stable shard ${channel}:${locale} must omit empty #shortcuts-physics-animation`,
        );
      }

      const handler = await loadChannelDocsSearchHandler(channel, locale, generatedDir);

      // Query by shortcut keybinding (Ctrl+K) -> must hit reference/keyboard-shortcuts with a #shortcuts-* anchor.
      const ctrlKHits = await handler.search("Ctrl+K", { limit: 60 });
      assert.ok(
        ctrlKHits.some(
          (item) =>
            item.url.includes(`/${locale}${expectedPathPrefix}#shortcuts-`) ||
            item.url === `/${locale}${expectedPathPrefix}`,
        ),
        `Expected Ctrl+K to hit /${locale}${expectedPathPrefix} in ${channel}:${locale}`,
      );

      // Query by plugin ID (warp-deformer-alt-symmetry) -> must hit #shortcuts-modeling-deformation.
      const pluginHits = await handler.search("warp-deformer-alt-symmetry", { limit: 60 });
      assert.ok(
        pluginHits.some(
          (item) =>
            item.url === `/${locale}${expectedPathPrefix}#shortcuts-modeling-deformation` ||
            item.url === `/${locale}${expectedPathPrefix}`,
        ),
        `Expected warp-deformer-alt-symmetry to hit /${locale}${expectedPathPrefix}#shortcuts-modeling-deformation in ${channel}:${locale}`,
      );

      // Every channel-available pluginId must be retrievable on reference/keyboard-shortcuts.
      for (const pluginId of uniquePluginIds) {
        const hits = await handler.search(pluginId, { limit: 60 });
        assert.ok(
          hits.some((item) => item.url.startsWith(`/${locale}${expectedPathPrefix}`)),
          `Expected pluginId "${pluginId}" to hit /${locale}${expectedPathPrefix} in ${channel}:${locale}`,
        );
      }
    }
  }
});
