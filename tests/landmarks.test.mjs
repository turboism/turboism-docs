import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function readRepoFile(relPath) {
  return readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function countMatches(source, pattern) {
  return [...source.matchAll(pattern)].length;
}

test("LanguageLayout stays a non-landmark div so HomeLayout and NotFound do not nest main landmarks", () => {
  const layout = readRepoFile("app/[lang]/layout.tsx");
  assert.equal(countMatches(layout, /<main\b/g), 0);
  assert.match(layout, /title:\s*\{\s*default:\s*"Turboism Docs",\s*template:\s*"%s · Turboism Docs"\s*\}/);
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

test("documentation article route uses DocsArticlePage, DocsTitle (h1), and route-specific metadata", () => {
  const page = readRepoFile("app/[lang]/[...slug]/page.tsx");
  assert.match(page, /<DocsArticlePage\b/);
  assert.doesNotMatch(page, /<DocsPage\b/);
  assert.equal(countMatches(page, /<main\b/g), 0);
  assert.match(page, /<DocsTitle\b/);
  assert.match(page, /export async function generateMetadata/);
  assert.match(page, /title:\s*page\.data\.title/);
});

test("docs home layout and 404 route each own a single top-level main landmark and h1", () => {
  const homeLayout = readRepoFile("app/[lang]/(home)/layout.tsx");
  const homePage = readRepoFile("app/[lang]/(home)/page.tsx");
  const notFound = readRepoFile("app/not-found.tsx");

  assert.match(homeLayout, /<HomeLayout\b/);
  assert.equal(countMatches(homeLayout, /<main\b/g), 0);
  assert.equal(countMatches(homePage, /<main\b/g), 0);
  assert.equal(countMatches(homePage, /<h1\b/g), 1);

  assert.equal(countMatches(notFound, /<main\b/g), 1);
  assert.equal(countMatches(notFound, /<h1\b/g), 1);
});
