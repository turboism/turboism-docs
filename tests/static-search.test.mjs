import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { create, insertMultiple, load, save, search } from "zbsearch";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT_ROOT = path.join(REPO_ROOT, "content", "docs");
const LOCALES = ["en", "zh", "ja", "ko"];

function readRepoFile(relPath) {
  return readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function walkMdxFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMdxFiles(full));
    } else if (entry.name.endsWith(".mdx")) {
      results.push(full);
    }
  }
  return results.sort();
}

function detectLocale(filePath) {
  const match = filePath.match(/\.(zh|ja|ko)\.mdx$/);
  return match ? match[1] : "en";
}

function extractFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  const block = match ? match[1] : "";
  const title = block.match(/^title:\s*(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
  const description = block.match(/^description:\s*(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
  const body = match ? content.slice(match[0].length) : content;
  return { title, description, body };
}

test("search API routes and RootProvider are configured for static per-locale search under /docs/api/search", () => {
  const rootRoute = readRepoFile("app/api/search/route.ts");
  assert.match(rootRoute, /export\s+const\s+revalidate\s*=\s*false/);
  assert.match(rootRoute, /staticGET\s*:\s*GET/);

  const localeRoute = readRepoFile("app/api/search/[lang]/route.ts");
  assert.match(localeRoute, /export\s+const\s+revalidate\s*=\s*false/);
  assert.match(localeRoute, /export\s+function\s+generateStaticParams/);
  assert.match(localeRoute, /staticGET/);

  const layout = readRepoFile("app/[lang]/layout.tsx");
  assert.match(layout, /type:\s*["']static["']/);
  assert.match(layout, /api:\s*`\/docs\/api\/search\/\$\{lang\}`/);
});

test("mobile SidebarTrigger has a non-empty localized aria-label for every locale", () => {
  const slugPage = readRepoFile("app/[lang]/[...slug]/page.tsx");
  const layoutShared = readRepoFile("lib/layout.shared.tsx");
  assert.match(slugPage, /<SidebarTrigger[\s\S]*?aria-label=\{sidebarTriggerLabels\[lang\]\}/);
  for (const locale of LOCALES) {
    assert.match(
      layoutShared,
      new RegExp(`${locale}:\\s*"[^"]+"`),
      `Expected non-empty sidebarTriggerLabels entry for locale ${locale}`,
    );
  }
});

test("language-provider defines localized home search copy for every locale", () => {
  const provider = readRepoFile("components/language-provider.tsx");
  for (const key of ["placeholder", "instantBadge", "topicsLabel", "emptyTitle", "emptyDescription"]) {
    const matches = provider.match(new RegExp(`\\b${key}:`, "g")) ?? [];
    assert.ok(
      matches.length >= LOCALES.length,
      `Expected ${key} in language-provider.tsx for all ${LOCALES.length} locales, found ${matches.length}`,
    );
  }
});

test("partitioned per-locale static zbsearch indexes match English and CJK queries after export/load", async () => {
  const allFiles = walkMdxFiles(CONTENT_ROOT);
  const byLocale = Object.fromEntries(LOCALES.map((locale) => [locale, []]));

  for (const file of allFiles) {
    const locale = detectLocale(file);
    const rel = path.relative(CONTENT_ROOT, file).replace(/\.(zh|ja|ko)?\.mdx$/, "");
    const { title, description, body } = extractFrontmatter(readFileSync(file, "utf8"));
    byLocale[locale].push({
      url: `/${locale}/${rel}`,
      content: `${title}\n${description}\n${body.slice(0, 600)}`,
      locale,
    });
  }

  const schema = {
    url: "string",
    content: "string",
    locale: "enum",
  };

  const combinedDb = create({ schema, language: "multilingual" });
  await insertMultiple(combinedDb, LOCALES.flatMap((locale) => byLocale[locale]));
  const combinedSize = JSON.stringify(save(combinedDb)).length;

  const queriesByLocale = {
    en: ["Python SDK", "MCP", "Basics"],
    zh: ["插件", "安装", "基本"],
    ja: ["プラグイン", "インストール", "基本"],
    ko: ["플러그인", "설치", "기본"],
  };

  for (const locale of LOCALES) {
    const db = create({ schema, language: "multilingual" });
    await insertMultiple(db, byLocale[locale]);
    const exported = save(db);
    const serialized = JSON.stringify(exported);

    assert.ok(
      serialized.length < combinedSize,
      `Expected ${locale} index (${serialized.length}B) to be smaller than combined index (${combinedSize}B)`,
    );

    // Reload exactly as fumadocs-core/search/client/orama-static.js does in the browser
    const clientDb = create({ schema: { _: "string" } });
    load(clientDb, JSON.parse(serialized));

    for (const term of queriesByLocale[locale]) {
      const result = await search(clientDb, { term });
      assert.ok(
        result.count > 0,
        `Expected ${locale} static index to match query "${term}", got 0 hits`,
      );
      for (const hit of result.hits) {
        assert.ok(
          hit.document.url.startsWith(`/${locale}/`),
          `Expected ${locale} index hit URL "${hit.document.url}" to belong to /${locale}/`,
        );
      }
    }
  }
});

test("built Next.js static search artifacts (when present) are valid, bounded per locale, and match CJK queries", async () => {
  const searchBodyPath = path.join(REPO_ROOT, ".next", "server", "app", "api", "search.body");
  if (!existsSync(searchBodyPath)) {
    return;
  }

  const combinedRaw = readFileSync(searchBodyPath, "utf8");
  const combinedJson = JSON.parse(combinedRaw);
  assert.equal(combinedJson.type, "i18n");
  for (const locale of LOCALES) {
    assert.ok(combinedJson.data[locale], `Expected combined static index to include ${locale}`);
  }

  const queriesByLocale = {
    en: "Python SDK",
    zh: "插件",
    ja: "プラグイン",
    ko: "플러그인",
  };

  for (const locale of LOCALES) {
    const localeBodyPath = path.join(
      REPO_ROOT,
      ".next",
      "server",
      "app",
      "api",
      "search",
      `${locale}.body`,
    );
    assert.ok(existsSync(localeBodyPath), `Expected built static search file ${localeBodyPath}`);

    const localeRaw = readFileSync(localeBodyPath, "utf8");
    assert.ok(
      localeRaw.length < combinedRaw.length,
      `Expected built ${locale} payload (${localeRaw.length}B) to be smaller than combined payload (${combinedRaw.length}B)`,
    );

    const localeData = JSON.parse(localeRaw);
    assert.equal(localeData.type, "advanced");

    const clientDb = create({ schema: { _: "string" } });
    load(clientDb, localeData);

    const result = await search(clientDb, { term: queriesByLocale[locale] });
    assert.ok(
      result.count > 0,
      `Expected built ${locale} index to match "${queriesByLocale[locale]}"`,
    );
    for (const hit of result.hits) {
      assert.ok(
        hit.document.url.startsWith(`/${locale}/`),
        `Expected built ${locale} hit URL "${hit.document.url}" to start with /${locale}/`,
      );
    }
  }
});
