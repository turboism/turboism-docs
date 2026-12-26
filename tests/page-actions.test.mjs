import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import {
  DOCS_GITHUB_REPO,
  DOCS_ISSUE_LABEL,
  DOCS_ISSUE_TEMPLATE,
  buildDocIssueUrl,
  buildEditOnGithubUrl,
  buildPageMarkdownPath,
  normalizeDocPagePath,
  resolveTrackedDocSourcePath,
} from "../lib/page-actions.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function withTempDir(callback) {
  const dir = mkdtempSync(path.join(tmpdir(), "turboism-page-actions-"));
  try {
    return callback(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function writeFixture(root, relPath, content = "---\ntitle: Test\n---\n") {
  const fullPath = path.join(root, relPath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf8");
}

test("resolveTrackedDocSourcePath maps Stable pages to content/docs/stable and distinguishes Beta overlay vs inherited pages", () => {
  withTempDir((dir) => {
    writeFixture(dir, "content/docs/stable/use/overview.mdx");
    writeFixture(dir, "content/docs/stable/build-a-plugin/manifest.mdx");
    writeFixture(dir, "content/docs/beta/build-a-plugin/manifest.mdx");

    assert.equal(
      resolveTrackedDocSourcePath({
        channel: CHANNEL_STABLE,
        pagePath: "use/overview.mdx",
        repoRoot: dir,
      }),
      "content/docs/stable/use/overview.mdx",
    );

    assert.equal(
      resolveTrackedDocSourcePath({
        channel: CHANNEL_BETA,
        pagePath: "build-a-plugin/manifest.mdx",
        repoRoot: dir,
      }),
      "content/docs/beta/build-a-plugin/manifest.mdx",
    );

    assert.equal(
      resolveTrackedDocSourcePath({
        channel: CHANNEL_BETA,
        pagePath: "use/overview.mdx",
        repoRoot: dir,
      }),
      "content/docs/stable/use/overview.mdx",
    );
  });
});

test("resolveTrackedDocSourcePath maps real repository Beta overlay and inherited files without ever pointing to .channels/beta", () => {
  const betaOverride = resolveTrackedDocSourcePath({
    channel: CHANNEL_BETA,
    pagePath: "build-a-plugin/manifest.mdx",
    repoRoot: REPO_ROOT,
  });
  assert.equal(betaOverride, "content/docs/beta/build-a-plugin/manifest.mdx");
  assert.ok(!betaOverride.includes(".channels"));

  const betaInherited = resolveTrackedDocSourcePath({
    channel: CHANNEL_BETA,
    pagePath: "build-a-plugin/designing-plugins.mdx",
    repoRoot: REPO_ROOT,
  });
  assert.equal(betaInherited, "content/docs/stable/build-a-plugin/designing-plugins.mdx");
  assert.ok(!betaInherited.includes(".channels"));
});

test("resolveTrackedDocSourcePath preserves English fallback source file when non-English page falls back to English .mdx", () => {
  withTempDir((dir) => {
    writeFixture(dir, "content/docs/stable/use/overview.mdx");
    writeFixture(dir, "content/docs/beta/build-a-plugin/manifest.mdx");

    const stableFallback = resolveTrackedDocSourcePath({
      channel: CHANNEL_STABLE,
      pagePath: "use/overview.mdx",
      repoRoot: dir,
    });
    assert.equal(stableFallback, "content/docs/stable/use/overview.mdx");
    assert.equal(
      buildEditOnGithubUrl(stableFallback),
      `https://github.com/${DOCS_GITHUB_REPO}/edit/main/content/docs/stable/use/overview.mdx`,
    );

    const betaFallback = resolveTrackedDocSourcePath({
      channel: CHANNEL_BETA,
      pagePath: "build-a-plugin/manifest.mdx",
      repoRoot: dir,
    });
    assert.equal(betaFallback, "content/docs/beta/build-a-plugin/manifest.mdx");
    assert.equal(
      buildEditOnGithubUrl(betaFallback),
      `https://github.com/${DOCS_GITHUB_REPO}/edit/main/content/docs/beta/build-a-plugin/manifest.mdx`,
    );
  });
});

test("normalizeDocPagePath rejects empty paths and directory traversal", () => {
  assert.equal(normalizeDocPagePath("/use\\overview.mdx"), "use/overview.mdx");
  assert.throws(() => normalizeDocPagePath(""));
  assert.throws(() => normalizeDocPagePath("../secret.mdx"));
  assert.throws(() => normalizeDocPagePath("use/../secret.mdx"));
});

test("buildDocIssueUrl prefills GitHub issue form with canonical URL, channel label, language, and source path", () => {
  const issueUrl = buildDocIssueUrl({
    title: "Developing with LLMs",
    canonicalUrl: "https://turboism.dev/docs/zh/beta/build-a-plugin/llm-coding-context",
    channelLabel: "Beta 0.70.19-beta.1",
    language: "zh",
    sourcePath: "content/docs/beta/build-a-plugin/llm-coding-context.mdx",
    fallbackLanguage: "zh",
  });

  const parsed = new URL(issueUrl);
  assert.equal(parsed.origin, "https://github.com");
  assert.equal(parsed.pathname, `/${DOCS_GITHUB_REPO}/issues/new`);
  assert.equal(parsed.searchParams.get("template"), DOCS_ISSUE_TEMPLATE);
  assert.equal(parsed.searchParams.get("labels"), DOCS_ISSUE_LABEL);
  assert.equal(parsed.searchParams.get("title"), "Docs: Developing with LLMs");

  const body = parsed.searchParams.get("body") ?? "";
  assert.match(body, /Title: Developing with LLMs/);
  assert.match(
    body,
    /URL: https:\/\/turboism\.dev\/docs\/zh\/beta\/build-a-plugin\/llm-coding-context/,
  );
  assert.match(body, /Channel: Beta 0\.70\.19-beta\.1/);
  assert.match(body, /Language: zh \(rendered from English fallback\)/);
  assert.match(body, /Source file: `content\/docs\/beta\/build-a-plugin\/llm-coding-context\.mdx`/);
});

test("buildPageMarkdownPath formats Stable and Beta root and nested .mdx routes", () => {
  assert.equal(
    buildPageMarkdownPath({ language: "en", channel: CHANNEL_STABLE, docSlug: [] }),
    "/en/index.mdx",
  );
  assert.equal(
    buildPageMarkdownPath({
      language: "zh",
      channel: CHANNEL_STABLE,
      docSlug: ["use", "overview"],
    }),
    "/zh/use/overview.mdx",
  );
  assert.equal(
    buildPageMarkdownPath({ language: "ja", channel: CHANNEL_BETA, docSlug: [] }),
    "/ja/beta/index.mdx",
  );
  assert.equal(
    buildPageMarkdownPath({
      language: "ko",
      channel: CHANNEL_BETA,
      docSlug: ["build-a-plugin", "manifest"],
    }),
    "/ko/beta/build-a-plugin/manifest.mdx",
  );
});

test("pageActionLabels provides all four locales and DocsPageActions is omitted on CrossChannelRecovery", () => {
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");
  assert.match(layoutShared, /export const pageActionLabels: Record<Language, PageActionLabels>/);
  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.match(layoutShared, new RegExp(`\\b${locale}:\\s*\\{[\\s\\S]*?copyMarkdown:`));
  }

  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const recoveryIndex = docsPage.indexOf("<CrossChannelRecovery");
  const actionsIndex = docsPage.indexOf("<DocsPageActions");
  assert.ok(recoveryIndex > 0 && actionsIndex > recoveryIndex);
});
