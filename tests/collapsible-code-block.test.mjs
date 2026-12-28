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
  let copyHandler = async () => ({ ok: true, method: "clipboard" });
  const copyCalls = [];
  const capturedActions = [];
  const capturedFigureProps = [];

  const StubCodeBlock = ({ Actions, children, viewportProps, allowCopy = true, ...rest }) => {
    capturedActions.push(Actions);
    capturedFigureProps.push({ allowCopy, ...rest });
    return React.createElement(
      "figure",
      rest,
      Actions
        ? Actions({
            className: "fd-actions",
            children: allowCopy
              ? React.createElement("button", { type: "button", "data-copy": "" }, "Copy")
              : false,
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
    if (id === "@/lib/copy-markdown.mjs") {
      return {
        copyMarkdownText: async (text) => {
          copyCalls.push(text);
          return copyHandler(text);
        },
      };
    }
    if (id === "lucide-react") {
      return {
        AlertCircle: (props) =>
          React.createElement("svg", { "data-icon": "alert-circle", ...props }),
        Check: (props) => React.createElement("svg", { "data-icon": "check", ...props }),
        ChevronDown: (props) =>
          React.createElement("svg", { "data-icon": "chevron-down", ...props }),
        Clipboard: (props) => React.createElement("svg", { "data-icon": "clipboard", ...props }),
      };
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
    copyCalls,
    capturedActions,
    capturedFigureProps,
    setLanguage(lang) {
      currentLanguage = lang;
    },
    setCopyHandler(handler) {
      copyHandler = handler;
    },
    reset() {
      counters.readTextCalls = 0;
      counters.readCodeMetadataCalls = 0;
      counters.describeCodeCalls = 0;
      copyCalls.length = 0;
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
  const match = html.match(/<span[^>]*class="code-block-summary"[^>]*>([\s\S]*?)<\/span>/);
  assert.ok(match, `Expected .code-block-summary in HTML: ${html}`);
  return match[1]
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'");
}

function extractLanguageNameFromHtml(html) {
  const match = html.match(
    /<span class="code-block-meta"><span>[\s\S]*?<\/span><span>([\s\S]*?)<\/span><\/span>/,
  );
  assert.ok(match, `Expected language label in .code-block-meta: ${html}`);
  return match[1];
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
      lang: "unknownlang",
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

test("maps python, powershell, properties, aliases, casing, tsx, and unknown fallback across all four locales", () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock } = harness;

  const expectedByLocale = {
    ko: {
      python: "Python 예제",
      powershell: "PowerShell 명령",
      properties: "Properties 설정",
      bash: "셸 명령",
      javascript: "JavaScript 예제",
      yaml: "YAML 설정",
      markdown: "Markdown 내용",
      typescript: "TypeScript 예제",
      fallback: "코드",
    },
    en: {
      python: "Python example",
      powershell: "PowerShell command",
      properties: "Properties configuration",
      bash: "Shell command",
      javascript: "JavaScript example",
      yaml: "YAML configuration",
      markdown: "Markdown context",
      typescript: "TypeScript example",
      fallback: "Code",
    },
    zh: {
      python: "Python 示例",
      powershell: "PowerShell 命令",
      properties: "Properties 配置",
      bash: "命令行示例",
      javascript: "JavaScript 示例",
      yaml: "YAML 配置",
      markdown: "Markdown 上下文",
      typescript: "TypeScript 示例",
      fallback: "代码",
    },
    ja: {
      python: "Python の例",
      powershell: "PowerShell コマンド",
      properties: "Properties 設定",
      bash: "コマンド例",
      javascript: "JavaScript の例",
      yaml: "YAML 設定",
      markdown: "Markdown コンテキスト",
      typescript: "TypeScript の例",
      fallback: "コード",
    },
  };

  const cases = [
    { inputLang: "python", expectedName: "Python", descKey: "python" },
    { inputLang: "Python", expectedName: "Python", descKey: "python" },
    { inputLang: "py", expectedName: "Python", descKey: "python" },
    { inputLang: "powershell", expectedName: "PowerShell", descKey: "powershell" },
    { inputLang: "PS1", expectedName: "PowerShell", descKey: "powershell" },
    { inputLang: "pwsh", expectedName: "PowerShell", descKey: "powershell" },
    { inputLang: "properties", expectedName: "Properties", descKey: "properties" },
    { inputLang: "sh", expectedName: "Bash", descKey: "bash" },
    { inputLang: "shell", expectedName: "Bash", descKey: "bash" },
    { inputLang: "js", expectedName: "JavaScript", descKey: "javascript" },
    { inputLang: "yml", expectedName: "YAML", descKey: "yaml" },
    { inputLang: "md", expectedName: "Markdown", descKey: "markdown" },
    { inputLang: "ts", expectedName: "TypeScript", descKey: "typescript" },
    { inputLang: "tsx", expectedName: "TSX", descKey: "typescript" },
    { inputLang: "TSX", expectedName: "TSX", descKey: "typescript" },
    { inputLang: "unknownlang", expectedName: "UNKNOWNLANG", descKey: "fallback" },
  ];

  for (const [locale, expected] of Object.entries(expectedByLocale)) {
    harness.setLanguage(locale);
    for (const c of cases) {
      const html = renderToStaticMarkup(
        React.createElement(
          CollapsibleCodeBlock,
          {
            "data-code-language": c.inputLang,
            "data-code-lines": 1,
            "data-code-comment": "",
          },
          makeHighlightedChildren("x = 1", c.inputLang),
        ),
      );

      assert.equal(
        extractLanguageNameFromHtml(html),
        c.expectedName,
        `Language name mismatch for locale=${locale}, inputLang=${c.inputLang}`,
      );
      assert.equal(
        extractSummaryFromHtml(html),
        expected[c.descKey],
        `Summary mismatch for locale=${locale}, inputLang=${c.inputLang}`,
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
    useId() {
      const idx = hookIndex++;
      if (!(idx in hooks)) {
        hooks[idx] = `:r${idx}:`;
      }
      return hooks[idx];
    },
    useRef(initial) {
      const idx = hookIndex++;
      if (!(idx in hooks)) {
        hooks[idx] = { current: initial };
      }
      return hooks[idx];
    },
    useEffect() {
      hookIndex++;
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

test("assigns unique viewport/summary IDs, links aria-labelledby and aria-controls, and respects viewportProps overrides", () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock, capturedFigureProps } = harness;

  const html = renderToStaticMarkup(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(
        CollapsibleCodeBlock,
        {
          "data-code-language": "java",
          "data-code-lines": 2,
          "data-code-comment": "First snippet",
        },
        makeHighlightedChildren("// First snippet\nint a = 1;", "java"),
      ),
      React.createElement(
        CollapsibleCodeBlock,
        {
          "data-code-language": "java",
          "data-code-lines": 2,
          "data-code-comment": "First snippet",
        },
        makeHighlightedChildren("// First snippet\nint b = 2;", "java"),
      ),
    ),
  );

  // Underlying fumadocs-ui CodeBlock receives allowCopy={false} so toolbar renders the localized copy button.
  assert.equal(capturedFigureProps.length, 2);
  assert.equal(capturedFigureProps[0].allowCopy, false);
  assert.equal(capturedFigureProps[1].allowCopy, false);

  const toggleControls = [
    ...html.matchAll(/class="code-block-toggle"[^>]*aria-controls="([^"]+)"/g),
  ].map((m) => m[1]);
  const summaryIds = [...html.matchAll(/<span id="([^"]+)" class="code-block-summary">/g)].map(
    (m) => m[1],
  );
  const regionMatches = [
    ...html.matchAll(/<div role="region" id="([^"]+)" aria-labelledby="([^"]+)"/g),
  ];
  const liveRegions = [
    ...html.matchAll(/<span role="status" aria-live="polite" class="sr-only"><\/span>/g),
  ];

  assert.equal(toggleControls.length, 2, `Expected 2 toggle aria-controls attributes: ${html}`);
  assert.equal(summaryIds.length, 2, `Expected 2 summary IDs: ${html}`);
  assert.equal(regionMatches.length, 2, `Expected 2 named region viewports: ${html}`);
  assert.equal(liveRegions.length, 2, `Expected 2 polite status live regions: ${html}`);

  assert.notEqual(toggleControls[0], toggleControls[1], "Viewport IDs must be unique per instance");
  assert.notEqual(summaryIds[0], summaryIds[1], "Summary IDs must be unique per instance");

  for (let i = 0; i < 2; i++) {
    assert.equal(regionMatches[i][1], toggleControls[i]);
    assert.equal(regionMatches[i][2], summaryIds[i]);
  }

  // Respects caller-provided viewportProps id and aria-labelledby / aria-label overrides.
  const customIdHtml = renderToStaticMarkup(
    React.createElement(
      CollapsibleCodeBlock,
      {
        "data-code-language": "json",
        "data-code-lines": 1,
        "data-code-comment": "",
        viewportProps: { id: "custom-viewport", "aria-labelledby": "custom-heading" },
      },
      makeHighlightedChildren("{}", "json"),
    ),
  );
  assert.match(customIdHtml, /aria-controls="custom-viewport"/);
  assert.match(
    customIdHtml,
    /<div role="region" id="custom-viewport" aria-labelledby="custom-heading"/,
  );

  const customLabelHtml = renderToStaticMarkup(
    React.createElement(
      CollapsibleCodeBlock,
      {
        "data-code-language": "json",
        "data-code-lines": 1,
        "data-code-comment": "",
        viewportProps: { "aria-label": "Custom code region" },
      },
      makeHighlightedChildren("{}", "json"),
    ),
  );
  assert.match(customLabelHtml, /<div role="region" id="[^"]+" aria-label="Custom code region"/);
  assert.doesNotMatch(customLabelHtml, /aria-labelledby=/);
});

test("renders localized copy button labels and announces copy success, failure, and consecutive copies across all four locales", async () => {
  const harness = loadInstrumentedCollapsibleCodeBlock();
  const { CollapsibleCodeBlock, copyCalls } = harness;

  const expectedCopyCopy = {
    ko: {
      copy: "코드 복사",
      copied: "코드가 복사되었습니다",
      error: "코드 복사에 실패했습니다",
    },
    en: {
      copy: "Copy code",
      copied: "Code copied",
      error: "Failed to copy code",
    },
    zh: {
      copy: "复制代码",
      copied: "已复制代码",
      error: "复制代码失败",
    },
    ja: {
      copy: "コードをコピー",
      copied: "コードをコピーしました",
      error: "コードのコピーに失敗しました",
    },
  };

  for (const [locale, expected] of Object.entries(expectedCopyCopy)) {
    harness.setLanguage(locale);
    const html = renderToStaticMarkup(
      React.createElement(
        CollapsibleCodeBlock,
        {
          "data-code-language": "bash",
          "data-code-lines": 1,
          "data-code-comment": "",
        },
        makeHighlightedChildren("npm run build", "bash"),
      ),
    );
    assert.ok(
      html.includes(`aria-label="${expected.copy}"`),
      `Expected localized copy button aria-label for locale=${locale}: ${html}`,
    );
    assert.ok(
      html.includes('<span role="status" aria-live="polite" class="sr-only"></span>'),
      `Expected empty polite status live region initially for locale=${locale}`,
    );
  }

  // Exercise stateful copy success, .nd-copy-ignore filtering, consecutive re-announcement, and rejection.
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  assert.ok(internals, "Expected React 19 internal dispatcher slot");

  const runStatefulLocaleCheck = async (locale, expected) => {
    harness.reset();
    harness.setLanguage(locale);
    const hooks = [];
    const stateHistory = [];
    let hookIndex = 0;

    const depsEqual = (prev, next) =>
      Array.isArray(prev) &&
      Array.isArray(next) &&
      prev.length === next.length &&
      prev.every((item, i) => Object.is(item, next[i]));

    const effectCleanups = [];
    const dispatcher = {
      useContext(ctx) {
        return ctx._currentValue;
      },
      useId() {
        const idx = hookIndex++;
        if (!(idx in hooks)) hooks[idx] = `:copy-${locale}-${idx}:`;
        return hooks[idx];
      },
      useRef(initial) {
        const idx = hookIndex++;
        if (!(idx in hooks)) hooks[idx] = { current: initial };
        return hooks[idx];
      },
      useEffect(effect) {
        const idx = hookIndex++;
        if (!(idx in hooks)) {
          hooks[idx] = true;
          const cleanup = effect();
          if (typeof cleanup === "function") effectCleanups.push(cleanup);
        }
      },
      useState(initial) {
        const idx = hookIndex++;
        if (!(idx in hooks)) {
          hooks[idx] = typeof initial === "function" ? initial() : initial;
        }
        const setState = (updater) => {
          const next = typeof updater === "function" ? updater(hooks[idx]) : updater;
          hooks[idx] = next;
          stateHistory.push({ idx, value: next });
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
      "data-code-language": "bash",
      "data-code-lines": 2,
      "data-code-comment": "Run tests",
      children: makeHighlightedChildren("# Run tests\nnpm test", "bash"),
    };

    const renderOnce = () => {
      hookIndex = 0;
      const prev = internals.H;
      internals.H = dispatcher;
      try {
        const providerEl = CollapsibleCodeBlock(props);
        return {
          contextValue: providerEl.props.value,
          codeBlockEl: providerEl.props.children,
        };
      } finally {
        internals.H = prev;
      }
    };

    const initial = renderOnce();
    assert.equal(initial.contextValue.copyLabel, expected.copy);
    assert.equal(initial.contextValue.copyAnnouncement, "");

    // Attach a mock <figure> with a <pre> containing a .nd-copy-ignore node.
    let replacedWith = null;
    const mockPre = {
      cloneNode() {
        return {
          querySelectorAll(selector) {
            assert.equal(selector, ".nd-copy-ignore");
            return [
              {
                replaceWith(value) {
                  replacedWith = value;
                },
              },
            ];
          },
          get textContent() {
            return replacedWith === "\n" ? "line1\nline2" : "line1IGNOREDline2";
          },
        };
      },
    };
    const mockFigure = {
      getElementsByTagName(tag) {
        assert.equal(tag, "pre");
        return { item: (i) => (i === 0 ? mockPre : null) };
      },
    };
    initial.codeBlockEl.props.ref(mockFigure);

    const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 0));

    try {
      // 1. Successful copy
      harness.setCopyHandler(async () => ({ ok: true, method: "clipboard" }));
      initial.contextValue.onCopy();
      await flushAsync();

      assert.equal(copyCalls.at(-1), "line1\nline2");
      const afterSuccess = renderOnce();
      assert.equal(afterSuccess.contextValue.copyStatus, "copied");
      assert.equal(afterSuccess.contextValue.copyLabel, expected.copied);
      assert.equal(afterSuccess.contextValue.copyAnnouncement, expected.copied);

      // 2. Consecutive copy clears live region first before re-announcing
      stateHistory.length = 0;
      afterSuccess.contextValue.onCopy();
      await flushAsync();

      const announcementUpdates = stateHistory
        .filter((entry) => entry.value === "" || entry.value === expected.copied)
        .map((entry) => entry.value);
      assert.deepEqual(
        announcementUpdates,
        ["", expected.copied],
        `Consecutive copy must clear and re-write announcement for locale=${locale}`,
      );

      // 3. Clipboard rejection announces localized failure
      harness.setCopyHandler(async () => ({
        ok: false,
        method: "clipboard",
        reason: "clipboard",
      }));
      const beforeError = renderOnce();
      beforeError.contextValue.onCopy();
      await flushAsync();

      const afterError = renderOnce();
      assert.equal(afterError.contextValue.copyStatus, "error");
      assert.equal(afterError.contextValue.copyLabel, expected.error);
      assert.equal(afterError.contextValue.copyAnnouncement, expected.error);
    } finally {
      for (const cleanup of effectCleanups) {
        cleanup();
      }
    }
  };

  for (const [locale, expected] of Object.entries(expectedCopyCopy)) {
    await runStatefulLocaleCheck(locale, expected);
  }
});
