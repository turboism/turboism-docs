import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import { copyMarkdownText, fetchAndCopyMarkdown } from "../lib/copy-markdown.mjs";
import {
  DOCS_GITHUB_REPO,
  DOCS_ISSUE_LABEL,
  DOCS_ISSUE_TEMPLATE,
  buildDocIssueUrl,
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

    const betaFallback = resolveTrackedDocSourcePath({
      channel: CHANNEL_BETA,
      pagePath: "build-a-plugin/manifest.mdx",
      repoRoot: dir,
    });
    assert.equal(betaFallback, "content/docs/beta/build-a-plugin/manifest.mdx");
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

test("pageActionLabels provides all four locales with error recovery copy and new-tab hints, DocsPageHeader renders stabilized actions in the title row and error panel below description, and is omitted on CrossChannelRecovery", () => {
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");
  assert.match(layoutShared, /export const pageActionLabels: Record<Language, PageActionLabels>/);

  const requiredLabelKeys = [
    "toolbarLabel",
    "copyMarkdown",
    "copyingMarkdown",
    "copiedMarkdown",
    "copyMarkdownError",
    "copyMarkdownErrorHint",
    "openRawMarkdown",
    "retryCopyMarkdown",
    "dismissError",
    "reportIssue",
    "opensInNewTab",
  ];

  const labelsBlockMatch = layoutShared.match(
    /export const pageActionLabels: Record<Language, PageActionLabels> = \{([\s\S]*?)\n\};/,
  );
  assert.ok(labelsBlockMatch, "Expected pageActionLabels definition in lib/layout.shared.tsx");
  const labelsBlock = labelsBlockMatch[1];

  for (const locale of ["en", "zh", "ja", "ko"]) {
    const localeMatch = labelsBlock.match(
      new RegExp(`\\b${locale}:\\s*\\{([\\s\\S]*?)\\n\\s*\\},`),
    );
    assert.ok(localeMatch, `Expected locale "${locale}" block in pageActionLabels`);
    const localeBody = localeMatch[1];
    for (const key of requiredLabelKeys) {
      assert.match(
        localeBody,
        new RegExp(`\\b${key}:\\s*"[^"]+"`),
        `Expected non-empty "${key}" label for locale "${locale}"`,
      );
    }
  }

  const actionsComponent = readFileSync(
    path.join(REPO_ROOT, "components", "docs-page-actions.tsx"),
    "utf8",
  );
  assert.match(actionsComponent, /data-copy-markdown=""/);
  assert.match(actionsComponent, /data-report-docs-issue=""/);
  assert.doesNotMatch(actionsComponent, /data-view-markdown=""/);
  assert.doesNotMatch(actionsComponent, /data-copy-llms-url=""/);
  assert.doesNotMatch(actionsComponent, /data-open-llms-index=""/);
  assert.doesNotMatch(actionsComponent, /data-edit-on-github=""/);
  assert.doesNotMatch(actionsComponent, /llmsUrl|editUrl/);
  assert.match(actionsComponent, /text-\[var\(--tb-violet\)\]/);
  assert.match(actionsComponent, /ACTION_ERROR_LINK_CLASS/);
  assert.match(actionsComponent, /text-red-700 hover:text-red-900/);
  assert.doesNotMatch(actionsComponent, /ACTION_ITEM_CLASS/);
  assert.match(actionsComponent, /data-copy-error-panel=""/);
  assert.match(actionsComponent, /data-copy-error-open-markdown=""/);
  assert.match(actionsComponent, /data-copy-error-retry=""/);
  assert.match(actionsComponent, /data-copy-error-dismiss=""/);
  assert.match(actionsComponent, /aria-live="polite"/);
  assert.match(actionsComponent, /min-h-11/);
  assert.doesNotMatch(actionsComponent, /\sdisabled=\{copyState === "copying"\}/);
  assert.doesNotMatch(actionsComponent, /\sdisabled=/);
  assert.match(actionsComponent, /aria-disabled=/);
  assert.match(actionsComponent, /aria-busy=/);
  assert.match(actionsComponent, /aria-disabled:cursor-wait/);
  assert.match(actionsComponent, /aria-disabled:opacity-70/);
  assert.match(actionsComponent, /copyButtonRef\s*=\s*useRef<HTMLButtonElement \| null>\(null\)/);
  assert.match(actionsComponent, /ref=\{copyButtonRef\}/);
  assert.match(actionsComponent, /copyButtonRef\.current\?\.focus\(\)/);

  // Copy button uses CSS Grid stacking to reserve stable width across all 4 states
  assert.match(actionsComponent, /inline-grid max-w-full items-center justify-items-end/);
  assert.match(actionsComponent, /col-start-1 row-start-1/);
  assert.match(actionsComponent, /invisible select-none pointer-events-none/);
  assert.match(
    actionsComponent,
    /copyState === "error" \? ACTION_ERROR_LINK_CLASS : ACTION_LINK_CLASS/,
  );

  // Report docs issue link has ExternalLink icon and sr-only new-tab hint
  const reportLinkMatch = actionsComponent.match(
    /<a[\s\S]*?data-report-docs-issue=""[\s\S]*?<\/a>/,
  );
  assert.ok(reportLinkMatch, "Expected data-report-docs-issue anchor");
  assert.match(reportLinkMatch[0], /gap-1/);
  assert.match(reportLinkMatch[0], /<ExternalLink\b/);
  assert.match(
    reportLinkMatch[0],
    /<span className="sr-only">[^<]*\{labels\.opensInNewTab\}[^<]*<\/span>/,
  );

  // Open raw Markdown recovery link also has ExternalLink icon and sr-only new-tab hint
  const openMarkdownMatch = actionsComponent.match(
    /<a[\s\S]*?data-copy-error-open-markdown=""[\s\S]*?<\/a>/,
  );
  assert.ok(openMarkdownMatch, "Expected data-copy-error-open-markdown anchor");
  assert.match(openMarkdownMatch[0], /<ExternalLink\b/);
  assert.match(
    openMarkdownMatch[0],
    /<span className="sr-only">[^<]*\{labels\.opensInNewTab\}[^<]*<\/span>/,
  );

  // Title row contains {title} and actions group; {description} follows; error panel renders after {description}
  const titleRowIndex = actionsComponent.indexOf("flex flex-wrap items-baseline justify-between");
  const titleSlotIndex = actionsComponent.indexOf("{title}", titleRowIndex);
  const actionsGroupIndex = actionsComponent.indexOf('data-docs-page-actions=""', titleRowIndex);
  const descriptionSlotIndex = actionsComponent.indexOf("{description}", titleRowIndex);
  const errorPanelIndex = actionsComponent.indexOf('data-copy-error-panel=""', titleRowIndex);
  assert.ok(
    titleRowIndex > 0 &&
      titleSlotIndex > titleRowIndex &&
      actionsGroupIndex > titleSlotIndex &&
      descriptionSlotIndex > actionsGroupIndex &&
      errorPanelIndex > descriptionSlotIndex,
    "DocsPageHeader must render {title} and actions in the title row, followed by {description}, followed by data-copy-error-panel",
  );

  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const recoveryIndex = docsPage.indexOf("<CrossChannelRecovery");
  const headerIndex = docsPage.indexOf("<DocsPageHeader");
  assert.ok(
    recoveryIndex > 0 && headerIndex > recoveryIndex,
    "DocsPageHeader must only render on standard docs pages after CrossChannelRecovery",
  );
  assert.doesNotMatch(docsPage, /<DocsPageActions\b/);
  const headerBlock = docsPage.slice(headerIndex, docsPage.indexOf("/>", headerIndex) + 2);
  assert.match(headerBlock, /title=\{<DocsTitle\b/);
  assert.match(headerBlock, /description=\{<DocsDescription\b/);
});

test("copyMarkdownText uses navigator.clipboard.writeText when available and reports clipboard failure on rejection", async () => {
  const written = [];
  const okResult = await copyMarkdownText("# Hello", {
    navigator: {
      clipboard: {
        writeText: async (text) => {
          written.push(text);
        },
      },
    },
  });
  assert.deepEqual(okResult, { ok: true, method: "clipboard" });
  assert.deepEqual(written, ["# Hello"]);

  const failedResult = await copyMarkdownText("# Denied", {
    navigator: {
      clipboard: {
        writeText: async () => {
          throw new Error("Permission denied");
        },
      },
    },
  });
  assert.deepEqual(failedResult, { ok: false, method: "clipboard", reason: "clipboard" });
});

test("copyMarkdownText falls back to off-screen textarea execCommand when Clipboard API is unavailable", async () => {
  let appendedNode = null;
  let removed = false;
  let selected = false;
  let execCommandCalls = 0;

  const mockDocument = {
    activeElement: { focus: () => {} },
    body: {
      appendChild(node) {
        appendedNode = node;
      },
    },
    createElement(tag) {
      assert.equal(tag, "textarea");
      return {
        value: "",
        style: {},
        setAttribute() {},
        focus() {},
        select() {
          selected = true;
        },
        setSelectionRange() {},
        remove() {
          removed = true;
        },
      };
    },
    execCommand(cmd) {
      execCommandCalls++;
      assert.equal(cmd, "copy");
      return true;
    },
  };

  const fallbackOk = await copyMarkdownText("# Fallback", {
    navigator: {},
    document: mockDocument,
  });
  assert.deepEqual(fallbackOk, { ok: true, method: "execCommand" });
  assert.equal(appendedNode?.value, "# Fallback");
  assert.equal(selected, true);
  assert.equal(removed, true);
  assert.equal(execCommandCalls, 1);

  const fallbackFail = await copyMarkdownText("# Fails", {
    navigator: {},
    document: {
      ...mockDocument,
      execCommand: () => false,
    },
  });
  assert.deepEqual(fallbackFail, { ok: false, method: "execCommand", reason: "clipboard" });
});

test("fetchAndCopyMarkdown handles HTTP errors, caches successful fetches, and recovers on retry", async () => {
  const cache = new Map();
  let fetchCount = 0;

  const failedFetch = await fetchAndCopyMarkdown({
    markdownUrl: "/docs/en/use/compatibility.mdx",
    cache,
    fetchImpl: async () => {
      fetchCount++;
      return { ok: false, status: 503, text: async () => "" };
    },
    copyImpl: async () => ({ ok: true, method: "clipboard" }),
  });
  assert.deepEqual(failedFetch, { ok: false, reason: "fetch" });
  assert.equal(cache.size, 0);

  const failedClipboard = await fetchAndCopyMarkdown({
    markdownUrl: "/docs/en/use/compatibility.mdx",
    cache,
    fetchImpl: async () => {
      fetchCount++;
      return { ok: true, status: 200, text: async () => "# Compatibility\n" };
    },
    copyImpl: async () => ({ ok: false, method: "clipboard", reason: "clipboard" }),
  });
  assert.deepEqual(failedClipboard, { ok: false, reason: "clipboard" });
  assert.equal(cache.get("/docs/en/use/compatibility.mdx"), "# Compatibility\n");

  const copiedText = [];
  const retrySuccess = await fetchAndCopyMarkdown({
    markdownUrl: "/docs/en/use/compatibility.mdx",
    cache,
    fetchImpl: async () => {
      fetchCount++;
      throw new Error("Should reuse cached Markdown instead of refetching");
    },
    copyImpl: async (text) => {
      copiedText.push(text);
      return { ok: true, method: "clipboard" };
    },
  });
  assert.deepEqual(retrySuccess, { ok: true, method: "clipboard" });
  assert.deepEqual(copiedText, ["# Compatibility\n"]);
  assert.equal(fetchCount, 2);
});
