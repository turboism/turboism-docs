import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createI18nSearchAPI } from "fumadocs-core/search/server";
import { defineI18n } from "fumadocs-core/i18n";
import { createCjkTokenizer, createSearchLocaleMap } from "../lib/search-tokenizer.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT_ROOT = path.join(REPO_ROOT, "content", "docs");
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

function parseMdxRecord(filePath) {
  const rel = path.relative(CONTENT_ROOT, filePath).replaceAll(path.sep, "/");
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
  const url = `/${locale}/${slug}`;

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
}

test("RootProvider configures static per-locale /docs/api/search matching basePath", () => {
  const nextConfig = readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  const langLayout = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "layout.tsx"), "utf8");

  assert.match(nextConfig, /basePath:\s*["']\/docs["']/);
  assert.match(
    langLayout,
    /<RootProvider[^>]*search=\{\{\s*options:\s*\{\s*type:\s*["']static["'],\s*api:\s*`\/docs\/api\/search\/\$\{lang\}`\s*\}\s*\}\}/,
    "RootProvider must set static search.options.api to /docs/api/search/${lang}",
  );
});

test("search API route configures static search with localeMap for all four locales", () => {
  const route = readFileSync(path.join(REPO_ROOT, "app", "api", "search", "route.ts"), "utf8");
  const searchLib = readFileSync(path.join(REPO_ROOT, "lib", "search.ts"), "utf8");
  assert.match(route, /staticGET\s*:\s*GET/);
  assert.match(searchLib, /createFromSource\s*\(\s*source\s*,\s*\{\s*localeMap\s*\}\s*\)/);

  const localeMap = createSearchLocaleMap();
  assert.deepEqual(Object.keys(localeMap).sort(), [...LOCALES].sort());
  assert.equal(localeMap.en.language, "english");
  for (const locale of ["zh", "ja", "ko"]) {
    assert.equal(typeof localeMap[locale].tokenizer?.tokenize, "function");
  }
});

test("home page renders HomeSearch and inner docs page labels mobile SidebarTrigger", () => {
  const homePage = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "(home)", "page.tsx"), "utf8");
  const slugPage = readFileSync(path.join(REPO_ROOT, "app", "[lang]", "[...slug]", "page.tsx"), "utf8");
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");

  assert.match(homePage, /<HomeSearch\s*\/>/);

  assert.match(slugPage, /<SidebarTrigger[\s\S]*aria-label=\{sidebarTriggerLabels\[lang\]\}/);

  for (const locale of LOCALES) {
    assert.match(layoutShared, new RegExp(`${locale}:\\s*"[^"]+"`), `missing localized label for ${locale}`);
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

test("i18n search API indexes all 184 MDX files and returns localized results across en, zh, ja, and ko", async () => {
  const files = collectMdxFiles(CONTENT_ROOT);
  assert.equal(files.length, 184, "Expected all 184 MDX files to be indexed");

  const indexes = files.map(parseMdxRecord);
  const i18n = defineI18n({
    defaultLanguage: "en",
    languages: LOCALES,
    fallbackLanguage: "en",
    hideLocale: "never",
    parser: "dot",
  });

  const searchApi = createI18nSearchAPI("advanced", {
    i18n,
    indexes,
    localeMap: createSearchLocaleMap(),
  });

  const cases = [
    { locale: "en", query: "plugin" },
    { locale: "en", query: "Python SDK" },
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

  for (const { locale, query } of cases) {
    const reqUrl = new URL("https://turboism.dev/docs/api/search");
    reqUrl.searchParams.set("query", query);
    reqUrl.searchParams.set("locale", locale);

    const response = await searchApi.GET(new Request(reqUrl));
    assert.equal(response.status, 200, `Expected HTTP 200 for ${locale} query "${query}"`);

    const results = await response.json();
    assert.ok(
      Array.isArray(results) && results.length > 0,
      `Expected matching results for ${locale} query "${query}"`,
    );
    assert.ok(
      results.every((item) => item.url.startsWith(`/${locale}/`)),
      `Expected all results for ${locale} query "${query}" to belong to locale /${locale}/`,
    );
  }
});
