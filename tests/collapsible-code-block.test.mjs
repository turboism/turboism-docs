import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { extractLeadingCommentSummary } from "../lib/code-summary.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(REPO_ROOT, "package.json"));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

function loadInstrumentedCollapsibleCodeBlock() {
  const source = readFileSync(
    path.join(REPO_ROOT, "components", "collapsible-code-block.tsx"),
    "utf8",
  );

  const counters = {
    readTextCalls: 0,
    readCodeMetadataCalls: 0,
    describeCodeCalls: 0,
  };

  let instrumented = source
    .replace(
      /function readText\(([^)]*)\): string \{/,
      "function readText($1): string { __COUNTERS__.readTextCalls++;",
    )
    .replace(
      /function readCodeMetadata\(([\s\S]*?)\): CodeMetadata \{/,
      "function readCodeMetadata($1): CodeMetadata { __COUNTERS__.readCodeMetadataCalls++;",
    )
    .replace(
      /function describeCode\(([\s\S]*?)\): string \{/,
      "function describeCode($1): string { __COUNTERS__.describeCodeCalls++;",
    );

  const transpiled = ts.transpileModule(instrumented, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  let currentLanguage = "en";
  const capturedActions = [];
  const capturedFigureProps = [];

  const StubCodeBlock = ({ Actions, children, viewportProps, ...rest }) => {
    capturedActions.push(Actions);
    capturedFigureProps.push(rest);
    return React.createElement(
      "figure",
      rest,
      Actions
        ? Actions({
            className: "fd-actions",
            children: React.createElement("button", { type: "button", "data-copy": "" }, "Copy"),
          })
        : null,
      React.createElement("div", { role: "region", ...viewportProps }, children),
    );
  };

  const StubPre = (props) => React.createElement("pre", props);

  const customRequire = (id) => {
    if (id === "fumadocs-ui/components/codeblock") {
      return { CodeBlock: StubCodeBlock, Pre: StubPre };
    }
    if (id === "@/components/language-provider") {
      return { useLanguage: () => ({ language: currentLanguage }) };
    }
    if (id === "@/lib/code-summary.mjs") {
      return { extractLeadingCommentSummary };
    }
    if (id === "lucide-react") {
      return { ChevronDown: (props) => React.createElement("svg", props) };
    }
    return require(id);
  };

  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", "__COUNTERS__", transpiled);
  fn(customRequire, mod, mod.exports, counters);

  return {
    CollapsibleCodeBlock: mod.exports.CollapsibleCodeBlock,
    CollapsiblePre: mod.exports.CollapsiblePre,
    counters,
    capturedActions,
    capturedFigureProps,
    setLanguage(lang) {
      currentLanguage = lang;
    },
    reset() {
      counters.readTextCalls = 0;
      counters.readCodeMetadataCalls = 0;
      counters.describeCodeCalls = 0;
      capturedActions.length = 0;
      capturedFigureProps.length = 0;
    },
  };
}

function makeHighlightedChildren(code, lang) {
  const lines = code.split("\n");
  const lineElements = lines.map((line, index) =>
    React.createElement(
      "span",
      { key: index, className: "line" },
      React.createElement("span", null, line),
      index < lines.length - 1 ? "\n" : null,
    ),
  );
  return React.createElement(
    "pre",
    null,
    React.createElement("code", { className: `language-${lang}` }, ...lineElements),
  );
}

function extractSummaryFromHtml(html) {
  const match = html.match(/<span class="code-block-summary">([\s\S]*?)<\/span>/);
  assert.ok(match, `Expected .code-block-summary in HTML: ${html}`);
  return match[1]
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'");
}

test("source.config.ts attaches data-code-comment and components/mdx.tsx forwards it", () => {
  const sourceConfig = readFileSync(path.join(REPO_ROOT, "source.config.ts"), "utf8");
  const mdx = readFileSync(path.join(REPO_ROOT, "components", "mdx.tsx"), "utf8");

  assert.match(sourceConfig, /extractLeadingCommentSummary/);
  assert.match(
    sourceConfig,
    /node\.properties\["data-code-comment"\]\s*=\s*extractLeadingCommentSummary\(this\.source\)/,
  );
  assert.match(mdx, /"data-code-comment"\?:\s*string/);
  assert.match(mdx, /data-code-comment=\{sourceComment\}/);
});

test("extractLeadingCommentSummary parses all comment styles and 72-char truncation", () => {
  assert.equal(
    extractLeadingCommentSummary("// Initialize plugin context\nconst x = 1;"),
    "Initialize plugin context",
  );
  assert.equal(
    extractLeadingCommentSummary("# Install dependencies\nnpm ci"),
    "Install dependencies",
  );
  assert.equal(
    extractLeadingCommentSummary("<!-- Configure layout -->\n<div />"),
    "Configure layout",
  );
  assert.equal(
    extractLeadingCommentSummary("/* Block comment summary */\nint a = 1;"),
    "Block comment summary",
  );
  assert.equal(
    extractLeadingCommentSummary("/** Doc comment summary */\nclass A {}"),
    "Doc comment summary",
  );
  assert.equal(
    extractLeadingCommentSummary("  * Bullet comment line\nvoid run() {}"),
    "Bullet comment line",
  );
  assert.equal(
    extractLeadingCommentSummary("\n\n  // After blank lines\nconst y = 2;"),
    "After blank lines",
  );
  assert.equal(extractLeadingCommentSummary("const noComment = true;"), "");
  assert.equal(extractLeadingCommentSummary("//   \nconst emptyComment = true;"), "");
  assert.equal(extractLeadingCommentSummary(""), "");

  const exact72 = "a".repeat(72);
  assert.equal(extractLeadingCommentSummary(`// ${exact72}\ncode()`), exact72);

  const over72 = "b".repeat(73);
  assert.equal(extractLeadingCommentSummary(`// ${over72}\ncode()`), `${"b".repeat(69)}…`);
});

test("CollapsibleCodeBlock skips readText and readCodeMetadata when build-time metadata is supplied", () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock, counters, capturedFigureProps } = harness;

  const code = "// Register plugin action\nexport function init() {\n  return true;\n}";
  const children = makeHighlightedChildren(code, "typescript");

  // Case 1: Precomputed non-empty comment
  harness.reset();
  const htmlWithComment = renderToStaticMarkup(
    React.createElement(
      CollapsibleCodeBlock,
      {
        "data-code-language": "typescript",
        "data-code-lines": 4,
        "data-code-comment": extractLeadingCommentSummary(code),
      },
      children,
    ),
  );
  assert.equal(counters.readTextCalls, 0);
  assert.equal(counters.readCodeMetadataCalls, 0);
  assert.equal(extractSummaryFromHtml(htmlWithComment), "Register plugin action");
  assert.equal(
    "data-code-comment" in capturedFigureProps[0],
    false,
    "data-code-comment must not be emitted onto the outer <figure> element",
  );

  // Case 2: Precomputed empty comment (no leading comment)
  harness.reset();
  const htmlEmptyComment = renderToStaticMarkup(
    React.createElement(
      CollapsibleCodeBlock,
      {
        "data-code-language": "json",
        "data-code-lines": 3,
        "data-code-comment": "",
      },
      makeHighlightedChildren('{\n  "ok": true\n}', "json"),
    ),
  );
  assert.equal(counters.readTextCalls, 0);
  assert.equal(counters.readCodeMetadataCalls, 0);
  assert.equal(extractSummaryFromHtml(htmlEmptyComment), "JSON configuration");
  assert.equal("data-code-comment" in capturedFigureProps[0], false);

  // Case 3: Title present without data-code-comment
  harness.reset();
  const htmlTitled = renderToStaticMarkup(
    React.createElement(
      CollapsibleCodeBlock,
      {
        title: "ParameterPeekPlugin.java",
        "data-code-language": "java",
        "data-code-lines": 116,
      },
      makeHighlightedChildren("package com.example;\nclass Plugin {}", "java"),
    ),
  );
  assert.equal(counters.readTextCalls, 0);
  assert.equal(counters.readCodeMetadataCalls, 0);
  assert.equal(extractSummaryFromHtml(htmlTitled), "ParameterPeekPlugin.java");

  // Case 4: Fallback when build-time attributes are omitted
  harness.reset();
  const htmlFallback = renderToStaticMarkup(
    React.createElement(CollapsibleCodeBlock, {}, children),
  );
  assert.ok(counters.readTextCalls > 0, "Expected fallback readText when metadata is omitted");
  assert.ok(
    counters.readCodeMetadataCalls > 0,
    "Expected fallback readCodeMetadata when metadata is omitted",
  );
  assert.equal(extractSummaryFromHtml(htmlFallback), "Register plugin action");
});

test("parity between build-time precomputed metadata and runtime fallback across all four locales", () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock } = harness;
  const locales = ["ko", "en", "zh", "ja"];

  const cases = [
    {
      name: "titled block",
      title: "plugin.json",
      lang: "json",
      code: '{\n  "id": "demo"\n}',
    },
    {
      name: "double-slash comment",
      lang: "java",
      code: "// at the end of report()\nshowNotice();",
    },
    {
      name: "hash comment",
      lang: "bash",
      code: "# Run the build\nnpm run build",
    },
    {
      name: "html comment",
      lang: "xml",
      code: "<!-- Plugin descriptor -->\n<plugin />",
    },
    {
      name: "block comment",
      lang: "javascript",
      code: "/* Export handler */\nexport default function () {}",
    },
    {
      name: "star comment",
      lang: "java",
      code: "* Compute summary\nreturn value;",
    },
    {
      name: "over 72 chars comment",
      lang: "typescript",
      code: `// ${"x".repeat(85)}\nconst x = 1;`,
    },
    {
      name: "untitled known language without comment",
      lang: "yaml",
      code: "name: turboism\nversion: 1",
    },
    {
      name: "untitled unknown language without comment",
      lang: "properties",
      code: "key=value",
    },
  ];

  for (const locale of locales) {
    harness.setLanguage(locale);
    for (const c of cases) {
      const children = makeHighlightedChildren(c.code, c.lang);
      const lineCount = c.code.length === 0 ? 0 : c.code.split("\n").length;

      const precomputedHtml = renderToStaticMarkup(
        React.createElement(
          CollapsibleCodeBlock,
          {
            title: c.title,
            "data-code-language": c.lang,
            "data-code-lines": lineCount,
            "data-code-comment": extractLeadingCommentSummary(c.code),
          },
          children,
        ),
      );

      const fallbackHtml = renderToStaticMarkup(
        React.createElement(
          CollapsibleCodeBlock,
          {
            title: c.title,
          },
          children,
        ),
      );

      assert.equal(
        extractSummaryFromHtml(precomputedHtml),
        extractSummaryFromHtml(fallbackHtml),
        `Summary mismatch for locale=${locale}, case=${c.name}`,
      );
    }
  }
});

test("toggling open preserves Actions/toolbar identity and runs 0 summary recomputations", () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock, counters } = harness;

  // Minimal React-compatible stateful hook runner to exercise CollapsibleCodeBlock across toggles
  // without introducing external test dependencies.
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  assert.ok(internals, "Expected React 19 internal dispatcher slot");

  const hooks = [];
  let hookIndex = 0;

  const depsEqual = (prev, next) =>
    Array.isArray(prev) &&
    Array.isArray(next) &&
    prev.length === next.length &&
    prev.every((item, i) => Object.is(item, next[i]));

  const dispatcher = {
    useContext(ctx) {
      return ctx._currentValue;
    },
    useState(initial) {
      const idx = hookIndex++;
      if (!(idx in hooks)) {
        hooks[idx] = typeof initial === "function" ? initial() : initial;
      }
      const setState = (updater) => {
        hooks[idx] = typeof updater === "function" ? updater(hooks[idx]) : updater;
      };
      return [hooks[idx], setState];
    },
    useMemo(factory, deps) {
      const idx = hookIndex++;
      const entry = hooks[idx];
      if (!entry || !depsEqual(entry.deps, deps)) {
        const value = factory();
        hooks[idx] = { value, deps };
        return value;
      }
      return entry.value;
    },
    useCallback(fn, deps) {
      const idx = hookIndex++;
      const entry = hooks[idx];
      if (!entry || !depsEqual(entry.deps, deps)) {
        hooks[idx] = { value: fn, deps };
        return fn;
      }
      return entry.value;
    },
  };

  const props = {
    "data-code-language": "java",
    "data-code-lines": 5,
    "data-code-comment": "Initialize plugin",
    children: makeHighlightedChildren("// Initialize plugin\nvoid init() {}", "java"),
  };

  const copyButton = React.createElement("button", { type: "button" }, "Copy");

  const renderOnce = () => {
    hookIndex = 0;
    const prev = internals.H;
    internals.H = dispatcher;
    try {
      const providerEl = CollapsibleCodeBlock(props);
      const contextValue = providerEl.props.value;
      const codeBlockEl = providerEl.props.children;
      const toolbarEl = codeBlockEl.props.Actions({
        className: "fd-actions",
        children: copyButton,
      });
      return { contextValue, codeBlockEl, toolbarEl };
    } finally {
      internals.H = prev;
    }
  };

  harness.reset();
  const first = renderOnce();
  assert.equal(first.codeBlockEl.props["data-state"], "open");
  assert.equal(first.contextValue.open, true);
  assert.equal(counters.readTextCalls, 0);
  assert.equal(counters.readCodeMetadataCalls, 0);
  assert.equal(counters.describeCodeCalls, 1);

  // Toggle closed
  first.contextValue.onToggle();
  const second = renderOnce();
  assert.equal(second.codeBlockEl.props["data-state"], "closed");
  assert.equal(second.contextValue.open, false);
  assert.equal(
    second.codeBlockEl.props.Actions,
    first.codeBlockEl.props.Actions,
    "Actions prop reference must stay stable across toggles",
  );
  assert.notEqual(
    second.contextValue,
    first.contextValue,
    "Toolbar context value must be rebuilt when the open state changes",
  );
  assert.equal(
    second.contextValue.onToggle,
    first.contextValue.onToggle,
    "onToggle must keep its identity across toggles",
  );
  assert.ok(
    Object.is(second.contextValue.summary, first.contextValue.summary),
    "Summary must be the cached summary memo result across a toggle",
  );
  assert.equal(
    second.contextValue.lineCount,
    first.contextValue.lineCount,
    "Toolbar line count must not change when the block is toggled",
  );
  assert.equal(
    second.toolbarEl.props.children,
    copyButton,
    "Copy button element must reach the toolbar unchanged",
  );
  assert.equal(counters.describeCodeCalls, 1, "Toggling open must not recompute summary");
  assert.equal(counters.readTextCalls, 0);
  assert.equal(counters.readCodeMetadataCalls, 0);

  // Toggle open again
  second.contextValue.onToggle();
  const third = renderOnce();
  assert.equal(third.codeBlockEl.props["data-state"], "open");
  assert.equal(third.contextValue.open, true);
  assert.equal(third.codeBlockEl.props.Actions, first.codeBlockEl.props.Actions);
  assert.notEqual(
    third.contextValue,
    second.contextValue,
    "Toolbar context value must be rebuilt when the open state changes",
  );
  assert.equal(counters.describeCodeCalls, 1);

  // Re-render with no state change: every memo input is identical, so the toolbar subtree
  // must be handed the very same context and viewport objects rather than fresh ones.
  const unchanged = renderOnce();
  assert.equal(unchanged.codeBlockEl.props["data-state"], "open");
  assert.equal(
    unchanged.contextValue,
    third.contextValue,
    "Toolbar context value must be reused when its deps are unchanged",
  );
  assert.equal(
    unchanged.codeBlockEl.props.viewportProps,
    third.codeBlockEl.props.viewportProps,
    "Viewport props must be reused when the open state is unchanged",
  );
  assert.equal(unchanged.codeBlockEl.props.Actions, first.codeBlockEl.props.Actions);
  assert.equal(unchanged.toolbarEl.props.children, copyButton);
  assert.equal(counters.describeCodeCalls, 1);
});
