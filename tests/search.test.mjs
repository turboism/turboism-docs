import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createI18nSearchAPI } from "fumadocs-core/search/server";
import { defineI18n } from "fumadocs-core/i18n";
import { createCjkTokenizer, createSearchLocaleMap } from "../lib/search-tokenizer.mjs";
import {
  SEARCH_CACHE_CONTROL,
  SEARCH_ERROR_CACHE_CONTROL,
  createChannelSearchHandler,
} from "../lib/search-route.mjs";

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

test("RootProvider configures /docs/api/search matching basePath with ChannelSearchDialog", () => {
  const nextConfig = readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  const langLayout = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "layout.tsx"), "utf8");

  assert.match(nextConfig, /basePath:\s*["']\/docs["']/);
  assert.match(
    langLayout,
    /<RootProvider[^>]*search=\{\{[\s\S]*SearchDialog:\s*ChannelSearchDialog[\s\S]*options:\s*\{\s*api:\s*["']\/docs\/api\/search["']\s*\}[\s\S]*\}\}/,
    "RootProvider must wire ChannelSearchDialog and set search.options.api to /docs/api/search",
  );
});

test("search API route configures separate stable and beta search handlers with localeMap", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  assert.match(route, /createFromSource\s*\(\s*stableSource\s*,\s*\{[\s\S]*localeMap/);
  assert.match(route, /createFromSource\s*\(\s*betaSource\s*,\s*\{[\s\S]*localeMap/);

  const localeMap = createSearchLocaleMap();
  assert.deepEqual(Object.keys(localeMap).sort(), [...LOCALES].sort());
  assert.equal(localeMap.en.language, "english");
  for (const locale of ["zh", "ja", "ko"]) {
    assert.equal(typeof localeMap[locale].tokenizer?.tokenize, "function");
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
  assert.match(channelLayout, /<DocsLayout\b[\s\S]*baseOptions\(lang\)/);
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

test("search API route defers channel creation instead of eagerly calling createFromSource at module load", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  assert.match(route, /createChannelSearchHandler\s*\(/);
  assert.match(route, /createStableHandler:\s*\(\)\s*=>/);
  assert.match(route, /createBetaHandler:\s*\(\)\s*=>/);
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
