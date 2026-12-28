import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
  DEFAULT_SEARCH_LOCALE,
  SEARCH_CACHE_CONTROL,
  SEARCH_ERROR_CACHE_CONTROL,
  createChannelSearchHandler,
  normalizeSearchLocale,
} from "../lib/search-route.mjs";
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
  buildOppositeChannelSearchUrl,
  getOppositeChannel,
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
  const langLayout = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "layout.tsx"), "utf8");
  const lazyWrapper = readFileSync(
    path.join(REPO_ROOT, "components", "lazy-channel-search-dialog.tsx"),
    "utf8",
  );

  assert.match(nextConfig, /basePath:\s*["']\/docs["']/);
  assert.doesNotMatch(
    langLayout,
    /^import\s+\{[^}]*ChannelSearchDialog[^}]*\}\s+from\s+["']@\/components\/channel-search-dialog["']/m,
    "app/[lang]/layout.tsx must not statically import ChannelSearchDialog",
  );
  assert.match(
    langLayout,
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

test("search API route configures per-channel dynamic source imports and per-locale tokenizer options", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  assert.doesNotMatch(
    route,
    /^import\s+\{[^}]*(?:stableSource|betaSource)[^}]*\}\s+from\s+["']@\/lib\/source["']/m,
  );
  assert.match(route, /import\(["']@\/lib\/source-stable["']\)/);
  assert.match(route, /import\(["']@\/lib\/source-beta["']\)/);
  assert.match(route, /source\.getPages\(locale\)/);
  assert.match(route, /createSearchLocaleOptions\(locale\)/);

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
  assert.equal(stableFiles.length, 188, "Expected all 188 Stable MDX files to be indexed");
  assert.equal(betaFiles.length, 192, "Expected all 192 Beta MDX files to be indexed");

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
    /onKeyDown=\{\(event\)\s*=>\s*\{\s*if\s*\(event\.key === "Enter"\)\s*\{\s*event\.stopPropagation\(\);\s*\}\s*\}\}/,
    "ChannelSearchDialog must stop Enter keydown propagation on TagsListItem so SearchDialogList does not intercept it",
  );
});

/**
 * Standalone reference implementation of the original linear-scan SDK symbol
 * scorer used to verify 100% behavioral equivalence of the inverted-index
 * candidate pruning and scoring hot-path refactor.
 */
function referenceLinearSearchSdkSymbols(preparedIndex, rawQuery, options = {}) {
  const scope = normalizeSearchScope(options.scope);
  if (scope === "docs") return [];
  const trimmed = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (trimmed.length === 0) return [];

  const maxResults =
    typeof options.limit === "number" && options.limit >= 0
      ? options.limit
      : scope === "all"
        ? DEFAULT_FUSED_SDK_LIMIT
        : 30;
  if (maxResults === 0) return [];

  const kindBonus = {
    type: 60,
    class: 60,
    package: 50,
    module: 50,
    member: 20,
    function: 20,
    variable: 10,
  };
  const matchCamel = (queryTokens, entryTokens) => {
    if (queryTokens.length === 0 || entryTokens.length === 0) return 0;
    let exactHits = 0;
    let prefixHits = 0;
    for (const qt of queryTokens) {
      let best = 0;
      for (const et of entryTokens) {
        if (et === qt) {
          best = 2;
          break;
        }
        if (et.startsWith(qt)) {
          best = Math.max(best, 1);
        }
      }
      if (best === 0) return 0;
      if (best === 2) exactHits += 1;
      else prefixHits += 1;
    }
    if (exactHits === queryTokens.length && queryTokens.length === entryTokens.length) return 480;
    if (exactHits === queryTokens.length) return 400;
    return 300 + exactHits * 30 + prefixHits * 10;
  };

  const rawLower = trimmed.toLowerCase();
  const terms = rawLower.split(/\s+/).filter(Boolean);
  const queryTokens = splitIdentifierTokens(trimmed);
  const languageFilter = scope === "java" ? "java" : scope === "python" ? "python" : null;
  const top = [];

  for (const entry of preparedIndex.items) {
    if (languageFilter && entry.language !== languageFilter) continue;

    let score = 0;
    let isExact = false;
    const isContainerKind = entry.kind === "package" || entry.kind === "module";
    const isTypeKind = entry.kind === "type" || entry.kind === "class";
    const hasSymbolPunctuationOrCase = /[A-Z._()]/.test(trimmed);

    const matchesQualified =
      entry.qualifiedLower === rawLower ||
      (entry.ownerLeafLower && entry.ownerLeafLower === rawLower);
    const matchesLeaf =
      !isContainerKind && (entry.leafLower === rawLower || entry.nameNoParensLower === rawLower);

    if (matchesQualified || matchesLeaf) {
      isExact = matchesQualified || isTypeKind || hasSymbolPunctuationOrCase;
      score += 1200;
      if (isTypeKind) score += 140;
      else if (isContainerKind) score += 120;
    } else if (
      entry.leafLower.startsWith(rawLower) ||
      entry.nameNoParensLower.startsWith(rawLower) ||
      (entry.ownerLeafLower && entry.ownerLeafLower.startsWith(rawLower)) ||
      entry.qualifiedLower.startsWith(rawLower)
    ) {
      score += 550;
    }

    if (queryTokens.length > 0) {
      const camelScore = matchCamel(queryTokens, entry.camelTokens);
      if (camelScore > 0) score += camelScore;
    }

    let allTermsMatched = true;
    for (const term of terms) {
      if (
        entry.leafLower === term ||
        entry.nameNoParensLower === term ||
        entry.qualifiedLower === term
      ) {
        score += 320;
      } else if (
        entry.leafLower.startsWith(term) ||
        entry.nameNoParensLower.startsWith(term) ||
        entry.qualifiedLower.startsWith(term)
      ) {
        score += 220;
      } else if (entry.leafLower.includes(term) || entry.nameNoParensLower.includes(term)) {
        score += 160;
      } else if (entry.qualifiedLower.includes(term)) {
        score += 110;
      } else if (term.length >= 3 && entry.summaryLower && entry.summaryLower.includes(term)) {
        score += 30;
      } else {
        const matchedCamel = entry.camelTokens.some((et) => et.startsWith(term));
        if (matchedCamel) {
          score += 140;
        } else {
          allTermsMatched = false;
          break;
        }
      }
    }
    if (!allTermsMatched || score === 0) continue;
    score += kindBonus[entry.kind] ?? 0;

    if (top.length === maxResults) {
      const worst = top[maxResults - 1];
      if (score < worst.score || (score === worst.score && entry.nameLen >= worst.entry.nameLen)) {
        continue;
      }
    }
    let pos = top.length < maxResults ? top.length : maxResults - 1;
    if (top.length < maxResults) top.push(null);
    while (pos > 0) {
      const prev = top[pos - 1];
      const better =
        score > prev.score ||
        (score === prev.score && entry.nameLen < prev.entry.nameLen) ||
        (score === prev.score &&
          entry.nameLen === prev.entry.nameLen &&
          entry.qualifiedLen < prev.entry.qualifiedLen);
      if (better) {
        top[pos] = prev;
        pos -= 1;
      } else {
        break;
      }
    }
    top[pos] = { entry, score, isExact };
  }

  return top.map(({ entry, score, isExact }) => {
    const item = {
      id: entry.id,
      type: "page",
      url: entry.url,
      content: entry.name,
      sdk: {
        language: entry.language,
        kind: entry.kind,
        symbol: entry.name,
        container: entry.container,
        owner: entry.owner,
        summary: entry.summary,
      },
    };
    if (options.includeScore) {
      return { ...item, _score: score, _exact: isExact };
    }
    return item;
  });
}

test("prepareSdkSymbolIndex builds per-language Uint32Array inverted indexes and prunes candidates during search", () => {
  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(REPO_ROOT);
  const stablePrepared = prepareSdkSymbolIndex(stableIndex);
  const betaPrepared = prepareSdkSymbolIndex(betaIndex);

  // Partition integrity & backward-compatible items array
  assert.equal(stablePrepared.partitions.java.items.length, stablePrepared.items.length);
  assert.equal(stablePrepared.partitions.python.items.length, 0);
  assert.equal(
    betaPrepared.partitions.java.items.length + betaPrepared.partitions.python.items.length,
    betaPrepared.items.length,
  );
  assert.ok(betaPrepared.partitions.java.trigrams instanceof Map);
  assert.ok(betaPrepared.partitions.python.trigrams instanceof Map);
  assert.ok(betaPrepared.partitions.java.exact instanceof Map);
  assert.ok(betaPrepared.partitions.python.exact instanceof Map);

  // Posting lists must be strictly ascending Uint32Arrays
  const actPosting = betaPrepared.partitions.java.trigrams.get("act");
  assert.ok(actPosting instanceof Uint32Array && actPosting.length > 0);
  for (let i = 1; i < actPosting.length; i += 1) {
    assert.ok(actPosting[i] > actPosting[i - 1], "trigram posting list must be strictly ascending");
  }
  const exactPosting = betaPrepared.partitions.java.exact.get("actionregistry");
  assert.ok(exactPosting instanceof Uint32Array && exactPosting.length > 0);

  // Instrument partition item accesses to assert inverted-index pruning and language isolation
  let javaReads = 0;
  let pythonReads = 0;
  const wrapItems = (arr, onRead) =>
    new Proxy(arr, {
      get(target, prop, receiver) {
        if (typeof prop === "string" && /^\d+$/.test(prop)) {
          onRead();
        }
        return Reflect.get(target, prop, receiver);
      },
    });

  const instrumentedBeta = {
    ...betaPrepared,
    partitions: {
      java: {
        ...betaPrepared.partitions.java,
        items: wrapItems(betaPrepared.partitions.java.items, () => {
          javaReads += 1;
        }),
      },
      python: {
        ...betaPrepared.partitions.python,
        items: wrapItems(betaPrepared.partitions.python.items, () => {
          pythonReads += 1;
        }),
      },
    },
  };

  // 1. Specific 3-gram query evaluates only a tiny fraction of 24,521 symbols
  javaReads = 0;
  pythonReads = 0;
  const regHits = searchSdkSymbols(instrumentedBeta, "ActionRegistry", {
    scope: "all",
    includeScore: true,
  });
  assert.ok(regHits.length > 0);
  assert.ok(
    javaReads + pythonReads < 200,
    `Expected inverted index to prune ActionRegistry candidates below 200, got ${javaReads + pythonReads}`,
  );

  // 2. Zero-hit query short-circuits on missing trigram with 0 item evaluations
  javaReads = 0;
  pythonReads = 0;
  assert.deepEqual(searchSdkSymbols(instrumentedBeta, "xyznotfound", { scope: "all" }), []);
  assert.equal(javaReads, 0, "Zero-hit query must not scan Java items");
  assert.equal(pythonReads, 0, "Zero-hit query must not scan Python items");

  // 3. Single-language scope completely skips the opposite partition
  javaReads = 0;
  pythonReads = 0;
  const pyOnly = searchSdkSymbols(instrumentedBeta, "turboism.action", { scope: "python" });
  assert.ok(pyOnly.length > 0);
  assert.equal(javaReads, 0, "scope=python must not touch Java partition");
  assert.ok(pythonReads > 0 && pythonReads < 500);

  // 4. Short-term (< 3 chars) query falls back to target language partition only
  javaReads = 0;
  pythonReads = 0;
  const shortJava = searchSdkSymbols(instrumentedBeta, "ab", { scope: "java" });
  assert.ok(shortJava.length > 0);
  assert.equal(javaReads, betaPrepared.partitions.java.items.length);
  assert.equal(pythonReads, 0, "Short-term scope=java fallback must not touch Python partition");
});

test("searchSdkSymbols matches reference linear scan 100% across real Stable/Beta indexes, scopes, and query shapes", () => {
  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(REPO_ROOT);
  const stablePrepared = prepareSdkSymbolIndex(stableIndex);
  const betaPrepared = prepareSdkSymbolIndex(betaIndex);

  const scopes = ["all", "java", "python", "docs"];
  const queries = [
    "a",
    "ab",
    "id",
    "ActionRegistry",
    "AbstractTurboismPlugin",
    "ActionRegistry.Action",
    "action registry",
    "get parameter value",
    "turboism.action",
    "dev.turboism.sdk.cubism.expressionpose",
    "model",
    "get id",
    "action menu",
    "model parameter",
    "xyznotfound",
  ];

  for (const [label, prepared] of [
    ["stable", stablePrepared],
    ["beta", betaPrepared],
  ]) {
    for (const scope of scopes) {
      for (const query of queries) {
        const actual = searchSdkSymbols(prepared, query, { scope, includeScore: true });
        const expected = referenceLinearSearchSdkSymbols(prepared, query, {
          scope,
          includeScore: true,
        });
        assert.deepEqual(
          actual,
          expected,
          `Result/score mismatch on ${label} scope=${scope} query=${JSON.stringify(query)}`,
        );
      }
    }
  }
});

test("searchSdkSymbols 3-gram index preserves 100% recall across leaf, nameNoParens, ownerLeaf, qualified, camelTokens, summary, and container-name branches", () => {
  const syntheticRaw = {
    schemaVersion: 1,
    channel: "beta",
    sources: {
      java: { version: "1.0.0", basePath: "/docs/sdk-beta" },
      python: { version: "1.0.0", basePath: "/docs/python-sdk" },
    },
    containers: ["dev.example.pkg", "pypkg.submod"],
    owners: ["OwnerWidget"],
    entries: [
      // Java package whose name differs from container
      [0, 0, "custompkgalias", 0, -1, "", "Package summary mentioning zephyr"],
      // Java type with camelCase tokens and summary-only keyword
      [0, 1, "CamelTokenSymbol", 0, -1, "", "Handles kaleidoscope interpolation"],
      // Java member with parens and owner
      [0, 2, "computeValue(int, String)", 0, 0, "computeValue(int,java.lang.String)", ""],
      // Python module
      [1, 3, "pypkg.submod", 1, -1, "", "Python module summary with nebula"],
      // Python function with snake_case and summary-only keyword
      [1, 5, "render_frame_buffer", 1, -1, "", "Flushes vertex pipeline"],
    ],
  };

  const prepared = prepareSdkSymbolIndex(syntheticRaw);
  const testCases = [
    ["custompkgalias", "java", "custompkgalias"],
    ["zephyr", "java", "custompkgalias"],
    ["CamelTokenSymbol", "java", "CamelTokenSymbol"],
    ["cam tok", "java", "CamelTokenSymbol"],
    ["kaleidoscope", "java", "CamelTokenSymbol"],
    ["computeValue", "java", "computeValue(int, String)"],
    ["OwnerWidget.computeValue", "java", "computeValue(int, String)"],
    ["dev.example.pkg.OwnerWidget.computeValue", "java", "computeValue(int, String)"],
    ["nebula", "python", "pypkg.submod"],
    ["render frame", "python", "render_frame_buffer"],
    ["vertex", "python", "render_frame_buffer"],
    ["co", "java", "computeValue(int, String)"],
    ["re", "python", "render_frame_buffer"],
  ];

  for (const [query, scope, expectedSymbol] of testCases) {
    const actual = searchSdkSymbols(prepared, query, { scope, includeScore: true });
    const expected = referenceLinearSearchSdkSymbols(prepared, query, {
      scope,
      includeScore: true,
    });
    assert.deepEqual(
      actual,
      expected,
      `Synthetic equivalence mismatch for query=${JSON.stringify(query)} scope=${scope}`,
    );
    assert.ok(
      actual.some((item) => item.sdk.symbol === expectedSymbol),
      `Expected ${expectedSymbol} for query=${JSON.stringify(query)} scope=${scope}`,
    );
  }
});

test("getAvailableSearchScopes and coerceSearchScopeForChannel isolate Python SDK scope to Beta", () => {
  assert.deepEqual(getAvailableSearchScopes(CHANNEL_STABLE), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
  ]);
  assert.deepEqual(getAvailableSearchScopes(CHANNEL_BETA), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
    SEARCH_SCOPE_PYTHON,
  ]);
  assert.deepEqual(getAvailableSearchScopes(undefined), [
    SEARCH_SCOPE_ALL,
    SEARCH_SCOPE_DOCS,
    SEARCH_SCOPE_JAVA,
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
