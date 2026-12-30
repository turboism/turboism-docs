import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(REPO_ROOT, "package.json"));
const ts = require("typescript");

function readRepoFile(relPath) {
  return readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function loadMobileTocPopoverModule() {
  const source = readRepoFile("components/docs-mobile-toc-popover.tsx");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const customRequire = (id) => {
    if (id === "@fuma-translate/react") {
      return { useTranslations: () => (key) => key };
    }
    if (id === "fumadocs-ui/components/toc") {
      return { TOCScrollArea: () => null, useItems: () => [], useTOCItems: () => [] };
    }
    if (id === "fumadocs-ui/components/toc/clerk" || id === "fumadocs-ui/components/toc/default") {
      return { TOCItems: () => null, TOCItem: () => null, TOCEmpty: () => null };
    }
    if (id === "fumadocs-ui/components/ui/collapsible") {
      return {
        Collapsible: () => null,
        CollapsibleContent: () => null,
        CollapsibleTrigger: () => null,
      };
    }
    if (id === "fumadocs-ui/contexts/tree") {
      return { useTreePath: () => [] };
    }
    if (id === "fumadocs-ui/layouts/docs") {
      return { useDocsLayout: () => ({ isNavTransparent: false }) };
    }
    if (id === "lucide-react") {
      return { ChevronDown: () => null };
    }
    return require(id);
  };

  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", transpiled);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

function createEventTargetMock() {
  const listeners = new Map();
  return {
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      listeners.get(type)?.delete(handler);
    },
    dispatch(type, event) {
      for (const handler of [...(listeners.get(type) ?? [])]) {
        handler(event);
      }
      return event;
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

test("DocsArticlePage replaces default TOCPopover with DocsMobileTocPopover while preserving TOCProvider and TOC", () => {
  const articlePage = readRepoFile("components/docs-article-page.tsx");
  assert.match(
    articlePage,
    /import\s*\{\s*TOC,\s*TOCProvider\s*\}\s*from\s*"fumadocs-ui\/layouts\/docs\/page\/slots\/toc"/,
  );
  assert.match(
    articlePage,
    /import\s*\{\s*DocsMobileTocPopover\s*\}\s*from\s*"@\/components\/docs-mobile-toc-popover"/,
  );
  assert.match(articlePage, /provider:\s*TOCProvider/);
  assert.match(articlePage, /main:\s*TOC/);
  assert.match(articlePage, /popover:\s*DocsMobileTocPopover/);
});

test("DocsMobileTocPopover renders a localized nav landmark without header, keeps visible focus ring, and hides decorative icons", () => {
  const source = readRepoFile("components/docs-mobile-toc-popover.tsx");
  assert.doesNotMatch(source, /<header\b/);
  assert.match(source, /<nav\b/);
  assert.match(source, /useTranslations\(\{\s*note:\s*"table of contents"\s*\}\)/);
  assert.match(source, /aria-label=\{t\("On this page"\)\}/);
  assert.match(source, /data-toc-popover=""/);
  assert.match(source, /\[grid-area:toc-popover\]/);
  assert.match(source, /sticky top-\(--fd-docs-row-2\) z-10/);
  assert.doesNotMatch(source, /focus-visible:outline-none/);
  assert.match(source, /focus-visible:outline-2/);
  assert.doesNotMatch(source, /role="progressbar"/);
  assert.match(source, /<svg[\s\S]*?aria-hidden="true"/);
  assert.match(source, /<ChevronDown[\s\S]*?aria-hidden="true"/);

  const layoutShared = readRepoFile("lib/layout.shared.tsx");
  assert.match(layoutShared, /"On this page\(table of contents\)":\s*"이 페이지의 목차"/);
  assert.match(layoutShared, /"On this page\(table of contents\)":\s*"本页目录"/);
  assert.match(layoutShared, /"On this page\(table of contents\)":\s*"このページ"/);
});

test("globals.css syncs --fd-banner-height and --tb-sticky-offset with --tb-announcement-offset", () => {
  const globalsCss = readRepoFile("app/globals.css");
  const brandCss = readRepoFile("brand/brand.css");

  assert.match(
    globalsCss,
    /--fd-banner-height:\s*calc\(var\(--tb-header-height,\s*5rem\)\s*\+\s*var\(--tb-announcement-offset,\s*0px\)\);/,
  );
  assert.match(
    globalsCss,
    /--tb-sticky-offset:\s*calc\(\s*var\(--tb-header-height,\s*5rem\)\s*\+\s*var\(--tb-announcement-offset,\s*0px\)\s*\+\s*1rem\s*\);/,
  );
  assert.match(
    globalsCss,
    /@media\s*\(width\s*<\s*80rem\)\s*\{[\s\S]*?html:has\(\[data-toc-popover\]\)/,
  );
  assert.match(
    globalsCss,
    /--tb-sticky-offset:\s*calc\(\s*var\(--tb-header-height,\s*5rem\)\s*\+\s*var\(--tb-announcement-offset,\s*0px\)\s*\+\s*var\(--tb-toc-popover-height,\s*2\.5625rem\)\s*\+\s*1rem\s*\);/,
  );
  assert.match(globalsCss, /scroll-padding-top:\s*var\(--tb-sticky-offset\);/);
  assert.match(globalsCss, /scroll-margin-top:\s*var\(--tb-sticky-offset\);/);
  assert.match(
    brandCss,
    /html\{scroll-padding-top:calc\(var\(--tb-header-height\) \+ var\(--tb-announcement-offset,0px\) \+ 1rem\)\}/,
  );
});

test("attachTocPopoverDismissHandlers closes on Escape, stops propagation, restores trigger focus, and closes on outside click", () => {
  const { attachTocPopoverDismissHandlers } = loadMobileTocPopoverModule();
  const win = createEventTargetMock();
  const doc = createEventTargetMock();

  const insideNode = { id: "toc-link" };
  const outsideNode = { id: "article-body" };
  const container = {
    contains(node) {
      return node === insideNode;
    },
  };

  let focusCalls = 0;
  const trigger = {
    focus() {
      focusCalls += 1;
    },
  };

  let closeCalls = 0;
  const cleanup = attachTocPopoverDismissHandlers({
    container,
    trigger,
    win,
    doc,
    onClose: () => {
      closeCalls += 1;
    },
  });

  // Non-Escape keys do nothing
  let prevented = false;
  let stopped = false;
  doc.dispatch("keydown", {
    key: "Enter",
    defaultPrevented: false,
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {
      stopped = true;
    },
  });
  assert.equal(closeCalls, 0);
  assert.equal(focusCalls, 0);
  assert.equal(prevented, false);
  assert.equal(stopped, false);

  // Pre-prevented Escape is ignored
  doc.dispatch("keydown", {
    key: "Escape",
    defaultPrevented: true,
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {
      stopped = true;
    },
  });
  assert.equal(closeCalls, 0);
  assert.equal(focusCalls, 0);

  // Escape closes popover, prevents default, stops propagation, and restores focus to trigger
  doc.dispatch("keydown", {
    key: "Escape",
    defaultPrevented: false,
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {
      stopped = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(closeCalls, 1);
  assert.equal(focusCalls, 1);

  // Clicking inside container does not close
  win.dispatch("click", { target: insideNode });
  assert.equal(closeCalls, 1);

  // Clicking outside container closes without forcing focus
  win.dispatch("click", { target: outsideNode });
  assert.equal(closeCalls, 2);
  assert.equal(focusCalls, 1);

  cleanup();
  assert.equal(win.listenerCount("click"), 0);
  assert.equal(doc.listenerCount("keydown"), 0);
});
