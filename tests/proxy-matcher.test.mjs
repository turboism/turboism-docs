import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function extractStringLiterals(arrayBody) {
  const literals = [];
  const pattern = /"((?:\\.|[^"\\])*)"/g;
  for (const match of arrayBody.matchAll(pattern)) {
    literals.push(JSON.parse(match[0]));
  }
  return literals;
}

function loadProxyMatcherRegexes() {
  const proxySource = readFileSync(path.join(REPO_ROOT, "proxy.ts"), "utf8");
  const configMatch = proxySource.match(
    /export\s+const\s+config\s*=\s*\{[\s\S]*?matcher\s*:\s*\[([\s\S]*?)\]/,
  );
  assert.ok(configMatch, "proxy.ts must export a static config.matcher literal array");
  const patterns = extractStringLiterals(configMatch[1]);
  assert.ok(patterns.length > 0, "proxy.ts config.matcher must contain at least one pattern");
  return patterns.map((pattern) => new RegExp(`^${pattern}$`));
}

function loadSupportedLanguages() {
  const i18nSource = readFileSync(path.join(REPO_ROOT, "lib", "i18n.ts"), "utf8");
  const languagesMatch = i18nSource.match(
    /export\s+const\s+languages\s*=\s*\[([\s\S]*?)\]\s*as\s+const/,
  );
  assert.ok(languagesMatch, "lib/i18n.ts must export a const languages array");
  const languages = extractStringLiterals(languagesMatch[1]);
  assert.ok(languages.length > 0, "lib/i18n.ts languages array must not be empty");
  return languages;
}

const matcherRegexes = loadProxyMatcherRegexes();
const matchesProxy = (pathname) => matcherRegexes.some((regex) => regex.test(pathname));

test("proxy.ts matcher excludes localized documentation routes", () => {
  const localizedPaths = [
    "/en",
    "/en/",
    "/en/getting-started",
    "/zh/beta/mcp",
    "/ja/cubism/overview",
    "/ko/getting-started",
  ];

  for (const pathname of localizedPaths) {
    assert.equal(
      matchesProxy(pathname),
      false,
      `Expected localized path "${pathname}" to bypass proxy middleware`,
    );
  }
});

test("proxy.ts matcher still matches unlocalized paths and similarly prefixed segments", () => {
  const unlocalizedPaths = [
    "/",
    "/getting-started",
    "/beta",
    "/english",
    "/zh-cn",
    "/ja-jp/guide",
    "/korean",
  ];

  for (const pathname of unlocalizedPaths) {
    assert.equal(
      matchesProxy(pathname),
      true,
      `Expected unlocalized path "${pathname}" to hit proxy middleware`,
    );
  }
});

test("proxy.ts matcher preserves API, Next.js internals, favicon, and dot-extension exclusions", () => {
  const excludedPaths = [
    "/api/search",
    "/_next/static/chunk.js",
    "/_next/image",
    "/favicon.ico",
    "/en/getting-started.mdx",
  ];

  for (const pathname of excludedPaths) {
    assert.equal(
      matchesProxy(pathname),
      false,
      `Expected static or internal path "${pathname}" to bypass proxy middleware`,
    );
  }
});

test("proxy.ts matcher excludes every language defined in lib/i18n.ts", () => {
  const languages = loadSupportedLanguages();

  for (const lang of languages) {
    for (const pathname of [`/${lang}`, `/${lang}/`, `/${lang}/getting-started`]) {
      assert.equal(
        matchesProxy(pathname),
        false,
        `Expected language "${lang}" path "${pathname}" from lib/i18n.ts to be excluded by proxy.ts matcher`,
      );
    }
  }
});
