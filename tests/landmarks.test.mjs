import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function readRepoFile(relPath) {
  return readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function countMatches(source, pattern) {
  return [...source.matchAll(pattern)].length;
}

test("LanguageLayout stays a non-landmark div so DocsLayout and NotFound do not nest main landmarks", () => {
  const sharedLayout = readRepoFile("components/docs-language-layout.tsx");
  const langLayout = readRepoFile("app/[lang]/layout.tsx");
  const zhLayout = readRepoFile("app/zh/layout.tsx");
  const jaLayout = readRepoFile("app/ja/layout.tsx");
  const seo = readRepoFile("lib/seo.ts");

  assert.equal(countMatches(sharedLayout, /<main\b/g), 0);
  assert.match(sharedLayout, /<div\s+className="pt-20 flex-1">\{children\}<\/div>/);
  assert.match(
    sharedLayout,
    /export const docsLanguageMetadata:\s*Metadata\s*=\s*\{[\s\S]*title:\s*\{\s*default:\s*SITE_NAME,\s*template:\s*TITLE_TEMPLATE\s*\}/,
  );
  for (const layout of [langLayout, zhLayout, jaLayout]) {
    assert.equal(countMatches(layout, /<main\b/g), 0);
    assert.match(layout, /export const metadata:\s*Metadata\s*=\s*docsLanguageMetadata;/);
    assert.match(layout, /<DocsLanguageLayout\b/);
  }
  assert.match(seo, /export const SITE_NAME = ["']Turboism Docs["'];/);
  assert.match(seo, /export const TITLE_TEMPLATE = ["']%s · Turboism Docs["'];/);
});

test("DocsArticlePage provides a single native main landmark wrapping the article and preserving Fumadocs grid-area:main", () => {
  const wrapper = readRepoFile("components/docs-article-page.tsx");
  assert.equal(countMatches(wrapper, /<main\b/g), 1);
  assert.equal(countMatches(wrapper, /<\/main>/g), 1);
  assert.equal(countMatches(wrapper, /<article\b/g), 1);
  assert.equal(countMatches(wrapper, /<\/article>/g), 1);
  assert.match(wrapper, /<article\s+id="nd-page"/);
  assert.match(wrapper, /\[grid-area:main\]/);
  assert.match(wrapper, /container:\s*DocsMainContainer/);
});

test("split channel optional catch-all documentation routes handle locale roots and articles with DocsArticlePage and DocsTitle", () => {
  assert.equal(existsSync(path.join(REPO_ROOT, "app/[lang]/(home)")), false);
  assert.equal(existsSync(path.join(REPO_ROOT, "app/[lang]/[[...slug]]")), false);

  for (const routeFile of [
    "app/[lang]/(stable)/[[...slug]]/page.tsx",
    "app/[lang]/beta/[[...slug]]/page.tsx",
  ]) {
    const route = readRepoFile(routeFile);
    assert.match(route, /export function generateStaticParams/);
    assert.match(route, /export async function generateMetadata/);
    assert.match(route, /<DocsChannelPage\b/);
  }

  const page = readRepoFile("lib/docs-page.tsx");
  assert.match(page, /<DocsArticlePage\b/);
  assert.doesNotMatch(page, /<DocsPage\b/);
  assert.equal(countMatches(page, /<main\b/g), 0);
  assert.match(page, /<DocsTitle\b/);
  assert.match(page, /title:\s*page\.data\.title/);
});

test("StandaloneDocsShell owns the shared Violet V4 standalone document shell, single main landmark, and language preference sync", () => {
  const shell = readRepoFile("components/standalone-docs-shell.tsx");
  assert.match(shell, /^\s*["']use client["'];/m);
  assert.equal(countMatches(shell, /<main\b/g), 1);
  assert.match(shell, /<main\b[^>]*id="main-content"[^>]*tabIndex=\{-1\}/s);
  assert.match(shell, /<html\b/);
  assert.match(shell, /<body\b/);
  assert.match(shell, /latinFontVariables/);
  assert.doesNotMatch(shell, /brandFontVariables|fonts-zh|fonts-ja|Noto_Serif/);
  assert.match(shell, /<BrandHeader\b/);
  assert.match(shell, /<BrandFooter\b/);
  assert.match(shell, /readLanguagePreference\(/);
  assert.match(shell, /persistLanguagePreference\(/);
});

test("404 routes own a single top-level main landmark, h1, and localized Violet V4 shell", () => {
  const notFound = readRepoFile("app/not-found.tsx");
  assert.match(notFound, /<StandaloneDocsShell\b/);
  assert.equal(countMatches(notFound, /<h1\b/g), 1);
  assert.equal(countMatches(notFound, /<main\b/g), 0);
  assert.doesNotMatch(notFound, /<html\b|<body\b/);
  assert.match(notFound, /text-\[var\(--tb-muted-on-soft\)\]/);
  assert.match(notFound, /data-not-found-home-action=""/);
  assert.match(notFound, /data-not-found-switch-channel-action=""/);
  assert.match(notFound, /min-h-11/);
  assert.match(notFound, /focus-visible:outline-2/);

  const localeNotFound = readRepoFile("app/[lang]/not-found.tsx");
  assert.equal(countMatches(localeNotFound, /<main\b/g), 1);
  assert.equal(countMatches(localeNotFound, /<h1\b/g), 1);
  assert.doesNotMatch(localeNotFound, /<html\b|<body\b/);

  const footer = readRepoFile("components/site-footer.tsx");
  assert.match(footer, /<BrandFooter\s+locale=\{language\}\s*\/>/);
});

test("error boundaries own a single top-level main landmark, h1, localized Violet V4 shell, and safe error handling", () => {
  const globalError = readRepoFile("app/global-error.tsx");
  assert.match(globalError, /^\s*["']use client["'];/m);
  assert.match(globalError, /<StandaloneDocsShell\b/);
  assert.equal(countMatches(globalError, /<h1\b/g), 1);
  assert.equal(countMatches(globalError, /<main\b/g), 0);
  assert.doesNotMatch(globalError, /<html\b|<body\b/);
  assert.match(globalError, /console\.error\(error\)/);
  assert.match(globalError, /reset\(\)/);
  assert.match(globalError, /min-h-11/);
  assert.match(globalError, /focus-visible:outline-2/);
  assert.doesNotMatch(globalError, /error\.stack|error\.message/);

  const localeError = readRepoFile("app/[lang]/error.tsx");
  assert.match(localeError, /^\s*["']use client["'];/m);
  assert.equal(countMatches(localeError, /<main\b/g), 1);
  assert.equal(countMatches(localeError, /<h1\b/g), 1);
  assert.match(localeError, /<main\b[^>]*id="main-content"[^>]*tabIndex=\{-1\}/s);
  assert.doesNotMatch(localeError, /<html\b|<body\b/);
  assert.match(localeError, /useLanguage\(\)/);
  assert.match(localeError, /getChannelFromPathname\(pathname\)/);
  assert.match(localeError, /<OpenSearchButton\b/);
  assert.match(localeError, /console\.error\(error\)/);
  assert.match(localeError, /reset\(\)/);
  assert.match(localeError, /min-h-11/);
  assert.match(localeError, /focus-visible:outline-2/);
  assert.doesNotMatch(localeError, /error\.stack|error\.message/);

  const errorCopy = readRepoFile("components/docs-error-copy.ts");
  assert.doesNotMatch(errorCopy, /@\/lib\/layout\.shared/);
  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.match(
      errorCopy,
      new RegExp(`^\\s*${locale}:\\s*\\{`, "m"),
      `components/docs-error-copy.ts must define localized copy for ${locale}`,
    );
  }
  for (const field of [
    "eyebrow",
    "title",
    "description",
    "retryAction",
    "homeAction",
    "stableHomeAction",
    "betaHomeAction",
    "searchAction",
    "digestLabel",
  ]) {
    assert.equal(
      countMatches(errorCopy, new RegExp(`\\b${field}:\\s*(?:["'\`]|\\n)`, "g")),
      4,
      `components/docs-error-copy.ts must define ${field} for all four locales`,
    );
  }
});

test("MDX table override wraps Markdown tables in a keyboard-focusable, focus-visible scroll container with localized label", () => {
  const mdx = readRepoFile("components/mdx.tsx");
  assert.match(mdx, /SCROLLABLE_TABLE_LABELS\s*:\s*Record<Language,\s*string>/);
  assert.match(mdx, /\ben:\s*["'][^"']+["']/);
  assert.match(mdx, /\bzh:\s*["'][^"']+["']/);
  assert.match(mdx, /\bja:\s*["'][^"']+["']/);
  assert.match(mdx, /\bko:\s*["'][^"']+["']/);
  assert.match(mdx, /overflow-auto/);
  assert.match(mdx, /focus-visible:outline-2\s+focus-visible:outline-offset-2/);
  assert.match(mdx, /table:\s*\(props:\s*ComponentProps<"table">\)\s*=>\s*\(/);
  assert.match(mdx, /role="group"/);
  assert.match(mdx, /aria-label=\{tableLabel\}/);
  assert.match(mdx, /tabIndex=\{0\}/);
  assert.ok(
    mdx.indexOf('table: (props: ComponentProps<"table">)') < mdx.indexOf("...components,"),
    "table override must appear before ...components so caller overrides still take precedence",
  );
});

test("MDX input override replaces disabled GFM task-list checkboxes with accessible status indicators", () => {
  const mdx = readRepoFile("components/mdx.tsx");
  const css = readRepoFile("app/globals.css");
  const labelsMatch = mdx.match(
    /TASK_LIST_COMPLETED_LABELS\s*:\s*Record<Language,\s*string>\s*=\s*\{[\s\S]*?\};/,
  );
  assert.ok(labelsMatch, "components/mdx.tsx must define TASK_LIST_COMPLETED_LABELS");
  assert.match(labelsMatch[0], /\ben:\s*["'][^"']+["']/);
  assert.match(labelsMatch[0], /\bzh:\s*["'][^"']+["']/);
  assert.match(labelsMatch[0], /\bja:\s*["'][^"']+["']/);
  assert.match(labelsMatch[0], /\bko:\s*["'][^"']+["']/);
  assert.match(mdx, /input:\s*\(props:\s*ComponentProps<"input">\)\s*=>\s*\{/);
  assert.match(mdx, /props\.type\s*===\s*["']checkbox["']\s*&&\s*props\.disabled/);
  assert.match(mdx, /props\.checked\s*\?\?\s*props\.defaultChecked/);
  assert.match(mdx, /aria-hidden="true"/);
  assert.match(mdx, /<span className="sr-only">\{taskCompletedLabel\}<\/span>/);
  assert.match(mdx, /return <input \{\.\.\.props\} \/>;/);
  assert.ok(
    mdx.indexOf('input: (props: ComponentProps<"input">)') < mdx.indexOf("...components,"),
    "input override must appear before ...components so caller overrides still take precedence",
  );
  assert.match(css, /ul\.contains-task-list\s*\{[\s\S]*list-style-type:\s*none;/);
});
