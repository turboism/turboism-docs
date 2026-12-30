import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const site = path.resolve(import.meta.dirname, "..");
const script = path.join(site, "scripts/style-sdk-api.mjs");
test("SDK styling is repeatable and preserves nested API links, anchors and text", () => {
  assert.ok(existsSync(script), "SDK styling entry point is missing");
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-"));
  try {
    mkdirSync(path.join(fixture, "nested"), { recursive: true });
    const body =
      '<a id="member" href="../index.html#type">Actual API description &amp; signature()</a>';
    const file = path.join(fixture, "nested/Type.html");
    writeFileSync(
      file,
      `<html><head><title>Type</title></head><body><div class="flex-box">${body}</div></body></html>`,
    );
    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);
    const first = readFileSync(file, "utf8");
    assert.ok(first.includes(body));
    assert.ok(first.includes("../turboism-brand.css"));
    assert.equal(run().status, 0);
    assert.equal(readFileSync(file, "utf8"), first);
    assert.equal((first.match(/data-turboism-nav/g) || []).length, 1);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
test("SDK styling removes only the Javadoc search autofocus, repeatably", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-search-"));
  try {
    const search = path.join(fixture, "search.js");
    const source =
      "$(function() {\n    reset.click(function() {\n        search.val('').focus();\n    });\n    search.focus()[0].setSelectionRange(0, 0);\n});\n";
    writeFileSync(search, source);
    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);
    const styled = readFileSync(search, "utf8");
    assert.equal(styled, source.replace("    search.focus()[0].setSelectionRange(0, 0);\n", ""));
    assert.ok(styled.includes("search.val('').focus();"));
    assert.equal(run().status, 0);
    assert.equal(readFileSync(search, "utf8"), styled);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
test("SDK styling guards search.js watermark reset against clobbering pre-typed input, repeatably", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-search-wm-"));
  try {
    const search = path.join(fixture, "search.js");
    const source = [
      "$(function() {",
      '    var search = $("#search-input");',
      '    var reset = $("#reset-button");',
      "    search.val('');",
      '    search.prop("disabled", false);',
      '    reset.prop("disabled", false);',
      "    search.val(watermark).addClass('watermark');",
      "    search.focus()[0].setSelectionRange(0, 0);",
      "});",
      "",
    ].join("\n");
    writeFileSync(search, source);
    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);
    const styled = readFileSync(search, "utf8");
    assert.ok(styled.includes("var hasUserInput = existingVal"));
    assert.ok(styled.includes("if (!hasUserInput && document.activeElement !== search[0])"));
    assert.doesNotMatch(styled, /setSelectionRange\(0, 0\)/);
    assert.equal(run().status, 0);
    assert.equal(readFileSync(search, "utf8"), styled);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
test("SDK styling injects a visible skip link, normalizes Javadoc landmarks, and preserves redirect pages", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-a11y-"));
  try {
    const pageFile = path.join(fixture, "index.html");
    const redirectFile = path.join(fixture, "overview-summary.html");
    writeFileSync(
      pageFile,
      [
        '<!DOCTYPE HTML><html lang="en"><head><title>Overview</title></head><body>',
        '<div class="flex-box">',
        '<header role="banner" class="flex-header">',
        '<nav role="navigation">',
        '<div class="top-nav" id="navbar-top">',
        '<div class="skip-nav"><a href="#skip-navbar-top" title="Skip navigation links">Skip navigation links</a></div>',
        '<ul class="nav-list"><li>Overview</li></ul>',
        "</div>",
        '<span class="skip-nav" id="skip-navbar-top"></span></nav>',
        "</header>",
        '<div class="flex-content"><main role="main"><h1>API</h1></main></div>',
        "</div></body></html>",
      ].join("\n"),
    );
    writeFileSync(
      redirectFile,
      [
        '<!DOCTYPE HTML><html lang="en"><head><title>Redirect</title></head><body class="index-redirect-page">',
        '<main role="main"><p><a href="index.html">index.html</a></p></main>',
        "</body></html>",
      ].join("\n"),
    );
    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);
    const firstPage = readFileSync(pageFile, "utf8");
    const firstRedirect = readFileSync(redirectFile, "utf8");
    const css = readFileSync(path.join(fixture, "turboism-brand.css"), "utf8");

    const skipIdx = firstPage.indexOf(
      '<a data-turboism-skip class="tb-skip-link" href="#sdk-main-content">Skip to main content</a>',
    );
    const headerIdx = firstPage.indexOf("<header data-turboism-nav");
    assert.ok(skipIdx !== -1, "skip link must be injected");
    assert.ok(headerIdx !== -1 && skipIdx < headerIdx, "skip link must appear before brand header");
    assert.equal((firstPage.match(/data-turboism-skip/g) || []).length, 1);
    assert.ok(firstPage.includes('<main role="main" id="sdk-main-content" tabindex="-1">'));
    assert.doesNotMatch(firstPage, /<div class="skip-nav">\s*<a\b[^>]*href="#skip-navbar-top"/i);
    assert.equal(
      (firstPage.match(/<header\b/g) || []).length,
      1,
      "only the brand header should remain a <header> banner",
    );
    assert.doesNotMatch(firstPage, /<header\b[^>]*class="[^"]*\bflex-header\b/i);
    assert.ok(firstPage.includes('<div class="flex-header">'));
    assert.ok(firstPage.includes('<nav role="navigation" aria-label="SDK API navigation">'));

    assert.doesNotMatch(firstRedirect, /data-turboism-skip/);
    assert.ok(firstRedirect.includes('<main role="main">'));
    assert.equal((firstRedirect.match(/<header\b/g) || []).length, 1);

    assert.ok(css.includes("a.tb-skip-link[href]:focus,a.tb-skip-link[href]:focus-visible"));
    assert.ok(css.includes("z-index:70"));
    assert.ok(css.includes(".skip-nav:focus-within"));

    assert.equal(run().status, 0);
    assert.equal(readFileSync(pageFile, "utf8"), firstPage);
    assert.equal(readFileSync(redirectFile, "utf8"), firstRedirect);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
test("SDK styling includes QQ trigger after Discord and attaches QQ behavior in turboism-nav.js", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-qq-"));
  try {
    const file = path.join(fixture, "index.html");
    writeFileSync(
      file,
      '<html><head><title>SDK</title></head><body><div class="flex-box"><main>API</main></div></body></html>',
    );
    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);
    const styled = readFileSync(file, "utf8");
    const socials = styled.match(/<div class="tb-socials">[\s\S]*?<\/div>/)?.[0] ?? "";
    assert.match(
      socials,
      /<a\b[^>]*title="Discord"[^>]*>[\s\S]*?<\/a><span\b[^>]*data-tb-qq\b[^>]*>[\s\S]*?data-qq-trigger/,
    );
    assert.equal((styled.match(/data-tb-qq/g) || []).length, 1);
    assert.equal((styled.match(/data-qq-trigger/g) || []).length, 1);
    const navScript = readFileSync(path.join(fixture, "turboism-nav.js"), "utf8");
    assert.ok(navScript.includes("attachQQ"), "turboism-nav.js must include attachQQ");
    assert.equal(run().status, 0);
    assert.equal(readFileSync(file, "utf8"), styled);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
test("SDK styling handles pdoc structure idempotently with skip link, aria-label, CSS offsets, and preserved anchors", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-pdoc-style-"));
  try {
    mkdirSync(path.join(fixture, "turboism"), { recursive: true });
    const indexRedirect = path.join(fixture, "index.html");
    const moduleFile = path.join(fixture, "turboism", "action.html");
    const redirectMarkup =
      '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./turboism.html"/></head></html>';
    const anchorMarkup =
      '<section id="ActionRegistry"><a href="#ActionRegistry">ActionRegistry</a></section>';
    writeFileSync(indexRedirect, redirectMarkup);
    writeFileSync(
      moduleFile,
      [
        '<!doctype html><html lang="en"><head><title>turboism.action</title></head><body>',
        '<nav class="pdoc"><div><input type="search" role="searchbox"></div></nav>',
        `<main class="pdoc">${anchorMarkup}</main>`,
        "</body></html>",
      ].join("\n"),
    );

    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);

    const firstStyled = readFileSync(moduleFile, "utf8");
    const css = readFileSync(path.join(fixture, "turboism-brand.css"), "utf8");

    assert.equal(readFileSync(indexRedirect, "utf8"), redirectMarkup);
    assert.ok(firstStyled.includes(anchorMarkup));
    assert.ok(firstStyled.includes("../turboism-brand.css"));
    assert.ok(firstStyled.includes("../turboism-fonts.css"));
    assert.ok(firstStyled.includes("../turboism-nav.js"));
    const skipIdx = firstStyled.indexOf(
      '<a data-turboism-skip class="tb-skip-link" href="#sdk-main-content">Skip to main content</a>',
    );
    const headerIdx = firstStyled.indexOf("<header data-turboism-nav");
    assert.ok(skipIdx !== -1 && headerIdx !== -1 && skipIdx < headerIdx);
    assert.ok(firstStyled.includes('<nav class="pdoc" aria-label="Python SDK API navigation">'));
    assert.ok(firstStyled.includes('<main class="pdoc" id="sdk-main-content" tabindex="-1">'));
    assert.equal((firstStyled.match(/data-turboism-nav/g) || []).length, 1);
    assert.equal((firstStyled.match(/data-turboism-style/g) || []).length, 2);
    assert.ok(css.includes("nav.pdoc{top:var(--tb-header-height)"));
    assert.ok(css.includes("body:has(>nav.pdoc) header.tb-header nav.tb-nav"));

    assert.equal(run().status, 0);
    assert.equal(readFileSync(moduleFile, "utf8"), firstStyled);
    assert.equal(readFileSync(indexRedirect, "utf8"), redirectMarkup);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("SDK styling injects isolated channel context bars and Beta title markers across sdk, sdk-beta, and python-sdk idempotently", () => {
  const channels = JSON.parse(readFileSync(path.join(site, "docs-channels.json"), "utf8"));
  const betaMeta = JSON.parse(readFileSync(path.join(site, "sdk-beta-metadata.json"), "utf8"));
  const pythonMeta = JSON.parse(readFileSync(path.join(site, "python-sdk-metadata.json"), "utf8"));
  const stableVersion = channels.channels.stable.sdkVersion;
  const betaVersion = betaMeta.version;
  const pythonVersion = pythonMeta.version;
  const baseBetaVersion = betaVersion.replace(/-.+$/, "");

  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-sdk-channels-"));
  try {
    const stableDir = path.join(workspace, "sdk");
    const betaDir = path.join(workspace, "sdk-beta");
    const pythonDir = path.join(workspace, "python-sdk");
    mkdirSync(path.join(betaDir, "dev/turboism/sdk"), { recursive: true });
    mkdirSync(stableDir, { recursive: true });
    mkdirSync(pythonDir, { recursive: true });

    const stableIndex = path.join(stableDir, "index.html");
    writeFileSync(
      stableIndex,
      `<!DOCTYPE HTML><html lang="en"><head><title>Overview (sdk ${stableVersion} API)</title></head><body><div class="flex-box"><div class="flex-content"><main role="main"><h1 class="title">sdk ${stableVersion} API</h1></main></div></div></body></html>`,
    );

    const betaIndex = path.join(betaDir, "index.html");
    const betaClass = path.join(betaDir, "dev/turboism/sdk/CubismEditor.html");
    writeFileSync(
      betaIndex,
      `<!DOCTYPE HTML><html lang="en"><head><title>Overview (sdk ${baseBetaVersion} API)</title></head><body><div class="flex-box"><div class="flex-content"><main role="main"><h1 class="title">sdk ${baseBetaVersion} API</h1></main></div></div></body></html>`,
    );
    writeFileSync(
      betaClass,
      `<!DOCTYPE HTML><html lang="en"><head><title>CubismEditor (sdk ${baseBetaVersion} API)</title></head><body><div class="flex-box"><div class="flex-content"><main role="main"><h1 title="Interface CubismEditor" class="title">Interface CubismEditor</h1></main></div></div></body></html>`,
    );

    const pythonModule = path.join(pythonDir, "turboism.html");
    writeFileSync(
      pythonModule,
      [
        '<!doctype html><html lang="en"><head><title>turboism API documentation</title></head><body>',
        '<nav class="pdoc">',
        `<label id="navtoggle" for="togglestate" class="pdoc-button"><svg viewBox="0 0 30 30"><path d="M4 7h22"/></svg></label>`,
        '<input id="togglestate" type="checkbox" aria-hidden="true" tabindex="-1">',
        '<div><input type="search" role="searchbox"><ul><li><a href="#sec">sec</a></li></ul></div>',
        "</nav>",
        '<main class="pdoc"><section class="module-info"><h1 class="modulename">turboism</h1></section></main>',
        "</body></html>",
      ].join("\n"),
    );

    const runDir = (dir) =>
      spawnSync(process.execPath, [script, dir], { cwd: site, encoding: "utf8" });

    for (const dir of [stableDir, betaDir, pythonDir]) {
      assert.equal(runDir(dir).status, 0);
    }

    const stableHtml = readFileSync(stableIndex, "utf8");
    const betaIndexHtml = readFileSync(betaIndex, "utf8");
    const betaClassHtml = readFileSync(betaClass, "utf8");
    const pythonHtml = readFileSync(pythonModule, "utf8");
    const pythonCss = readFileSync(path.join(pythonDir, "turboism-brand.css"), "utf8");
    const pythonNavJs = readFileSync(path.join(pythonDir, "turboism-nav.js"), "utf8");

    // Stable Java: top nav SDK is active, context bar shows Stable version and /docs/en back link
    assert.ok(
      stableHtml.includes(
        'href="https://turboism.dev/sdk/index.html" data-tb-label="sdk" aria-current="page"',
      ),
    );
    assert.ok(stableHtml.includes(`data-sdk-channel="stable"`));
    assert.ok(stableHtml.includes(`Stable ${stableVersion}`));
    assert.ok(
      stableHtml.includes(
        'data-tb-sdk-docs-link data-sdk-docs-base="/docs" data-sdk-docs-suffix="" href="/docs/en"',
      ),
    );

    // Beta Java: top nav SDK is NOT aria-current="page", docs points to /beta, title & index h1 include Beta version
    assert.doesNotMatch(
      betaIndexHtml,
      /data-tb-label="sdk"[^>]*aria-current="page"/,
      "Beta Java page must not mark Stable SDK link as aria-current=page",
    );
    assert.ok(betaIndexHtml.includes('data-tb-docs-suffix="/beta"'));
    assert.ok(
      betaIndexHtml.includes('href="https://turboism.dev/docs/en/beta" data-tb-label="docs"'),
    );
    assert.ok(betaIndexHtml.includes(`Beta ${betaVersion}`));
    assert.ok(
      betaIndexHtml.includes('href="/docs/python-sdk/index.html"'),
      "Beta Java context bar should offer quick switch to Beta Python",
    );
    assert.ok(
      betaIndexHtml.includes('href="/docs/sdk/index.html"'),
      "Beta Java context bar should offer quick switch to Stable Java",
    );
    assert.ok(
      betaIndexHtml.includes(
        'data-tb-sdk-docs-link data-sdk-docs-base="/docs" data-sdk-docs-suffix="/beta" href="/docs/en/beta"',
      ),
    );
    assert.ok(
      betaIndexHtml.includes(`<title>Overview (sdk ${betaVersion} Beta API)</title>`),
      "Beta Java index title should include Beta prerelease version",
    );
    assert.ok(
      betaIndexHtml.includes(`<h1 class="title">sdk ${betaVersion} Beta API</h1>`),
      "Beta Java index h1 should include Beta prerelease version",
    );
    assert.ok(
      betaClassHtml.includes(`<title>CubismEditor (sdk ${betaVersion} Beta API)</title>`),
      "Beta Java class title should include Beta prerelease version",
    );
    assert.ok(
      betaClassHtml.includes(
        '<h1 title="Interface CubismEditor" class="title">Interface CubismEditor</h1>',
      ),
      "Beta Java class h1 should not be altered",
    );

    // Beta Python pdoc: top nav SDK not current, context bar shows Beta version, mobile nav replaced with accessible button
    assert.doesNotMatch(
      pythonHtml,
      /data-tb-label="sdk"[^>]*aria-current="page"/,
      "Beta Python page must not mark Stable SDK link as aria-current=page",
    );
    assert.ok(pythonHtml.includes(`Beta ${pythonVersion}`));
    assert.ok(pythonHtml.includes('href="/docs/sdk-beta/index.html"'));
    assert.ok(pythonHtml.includes('href="/docs/sdk/index.html"'));
    assert.doesNotMatch(pythonHtml, /id="navtoggle"/);
    assert.doesNotMatch(pythonHtml, /id="togglestate"/);
    assert.ok(pythonHtml.includes('data-turboism-pdoc-toolbar class="tb-pdoc-toolbar"'));
    assert.ok(
      pythonHtml.includes(
        '<button type="button" id="tb-pdoc-nav-toggle" class="pdoc-button tb-pdoc-nav-toggle" data-tb-pdoc-nav-toggle aria-controls="tb-pdoc-nav-panel" aria-expanded="false"',
      ),
    );
    assert.ok(pythonHtml.includes('<div id="tb-pdoc-nav-panel" data-tb-pdoc-nav-panel>'));
    assert.doesNotMatch(pythonCss, /nav\.pdoc #navtoggle/);
    assert.doesNotMatch(pythonNavJs, /\bsetInterval\b/, "turboism-nav.js must not use setInterval");
    assert.match(pythonNavJs, /MutationObserver/);

    // Repeatability / idempotency on second run
    for (const dir of [stableDir, betaDir, pythonDir]) {
      assert.equal(runDir(dir).status, 0);
    }
    assert.equal(readFileSync(stableIndex, "utf8"), stableHtml);
    assert.equal(readFileSync(betaIndex, "utf8"), betaIndexHtml);
    assert.equal(readFileSync(betaClass, "utf8"), betaClassHtml);
    assert.equal(readFileSync(pythonModule, "utf8"), pythonHtml);
    assert.equal((betaIndexHtml.match(/data-turboism-sdk-context/g) || []).length, 1);
    assert.equal((pythonHtml.match(/data-turboism-pdoc-toolbar/g) || []).length, 1);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("turboism-nav.js syncs locale links/labels, manages pdoc mobile nav with Escape focus restore, and preserves sdk-main-content via MutationObserver", () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-pdoc-runtime-"));
  try {
    const pythonDir = path.join(workspace, "python-sdk");
    mkdirSync(pythonDir, { recursive: true });
    writeFileSync(
      path.join(pythonDir, "turboism.html"),
      '<!doctype html><html><head><title>turboism</title></head><body><nav class="pdoc"><label id="navtoggle" for="togglestate"></label><input id="togglestate" type="checkbox" aria-hidden="true" tabindex="-1"><div></div></nav><main class="pdoc"></main></body></html>',
    );
    const res = spawnSync(process.execPath, [script, pythonDir], { cwd: site, encoding: "utf8" });
    assert.equal(res.status, 0);
    const navJs = readFileSync(path.join(pythonDir, "turboism-nav.js"), "utf8");

    const makeEmitter = () => {
      const listeners = new Map();
      return {
        addEventListener(type, fn) {
          (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn);
        },
        dispatch(type, ev = {}) {
          for (const fn of [...(listeners.get(type) ?? [])]) fn(ev);
        },
      };
    };

    const windowEmitter = makeEmitter();
    const docEmitter = makeEmitter();
    const toggleEmitter = makeEmitter();
    const panelEmitter = makeEmitter();

    const makeEl = (initialAttrs = {}) => {
      const attrs = new Map(Object.entries(initialAttrs));
      return {
        attrs,
        textContent: "",
        id: initialAttrs.id || "",
        getAttribute(k) {
          return attrs.has(k) ? attrs.get(k) : null;
        },
        setAttribute(k, v) {
          attrs.set(k, String(v));
          if (k === "id") this.id = String(v);
        },
        removeAttribute(k) {
          attrs.delete(k);
        },
        hasAttribute(k) {
          return attrs.has(k);
        },
      };
    };

    const docsTopLink = {
      ...makeEl({ href: "https://turboism.dev/docs/en/beta" }),
      dataset: { tbLabel: "docs" },
    };
    const backDocsLink = makeEl({
      "data-sdk-docs-base": "/docs",
      "data-sdk-docs-suffix": "/beta",
      "data-tb-sdk-text": "backToBetaDocs",
      href: "/docs/en/beta",
    });
    const toggleTextNode = makeEl({ "data-tb-sdk-text": "pdocNavToggleLabel" });
    const contextBar = makeEl({ "aria-label": "SDK channel context" });
    let toggleFocused = 0;
    const pdocToggle = {
      ...makeEl({ "aria-expanded": "false", "aria-label": "Open module navigation" }),
      ...toggleEmitter,
      focus() {
        toggleFocused++;
      },
    };
    const pdocPanel = { ...makeEl(), ...panelEmitter };
    const pdocNav = {
      ...makeEl(),
      querySelector(sel) {
        if (sel === "[data-tb-pdoc-nav-toggle]") return pdocToggle;
        if (sel === "[data-tb-pdoc-nav-panel]") return pdocPanel;
        return null;
      },
    };
    let currentMain = makeEl({ id: "sdk-main-content", tabindex: "-1" });

    const langButtons = ["en", "zh", "ja", "ko"].map((value) => {
      const em = makeEmitter();
      return {
        ...makeEl(),
        dataset: { tbLang: value },
        addEventListener: em.addEventListener,
        click() {
          em.dispatch("click");
        },
      };
    });

    const headerNode = {
      ...makeEl({ "data-tb-locale": "en", "data-tb-docs-suffix": "/beta" }),
      lang: "en",
      matches: () => false,
      querySelector: () => null,
      querySelectorAll(sel) {
        if (sel === "[data-tb-label]") return [docsTopLink];
        if (sel === '[data-tb-label="docs"]') return [docsTopLink];
        if (sel === "[data-tb-lang]") return langButtons;
        return [];
      },
    };

    let observedCallback = null;
    let observedTarget = null;
    let observedOptions = null;
    class MockMutationObserver {
      constructor(cb) {
        observedCallback = cb;
      }
      observe(target, options) {
        observedTarget = target;
        observedOptions = options;
      }
    }

    const mockBody = {};
    const mockDocument = {
      cookie: "",
      body: mockBody,
      addEventListener: docEmitter.addEventListener,
      querySelector(sel) {
        if (sel === "[data-turboism-nav]") return headerNode;
        if (sel === "[data-turboism-sdk-context]") return contextBar;
        if (sel === "nav.pdoc") return pdocNav;
        if (sel === "main.pdoc") return currentMain;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === "[data-tb-sdk-docs-link]") return [backDocsLink];
        if (sel === "[data-tb-sdk-text]") return [backDocsLink, toggleTextNode];
        return [];
      },
    };
    const mockWindow = {
      location: {
        hostname: "turboism.dev",
        protocol: "https:",
        pathname: "/docs/python-sdk/turboism.html",
      },
      addEventListener: windowEmitter.addEventListener,
      dispatchEvent(ev) {
        windowEmitter.dispatch(ev.type, ev);
      },
    };

    new Function("document", "window", "localStorage", "fetch", "MutationObserver", navJs)(
      mockDocument,
      mockWindow,
      null,
      undefined,
      MockMutationObserver,
    );

    // 1. Locale switching updates top docs link, back-to-beta-docs link, and pdoc toggle aria-label
    langButtons[1].click(); // zh
    assert.equal(docsTopLink.getAttribute("href"), "https://turboism.dev/docs/zh/beta");
    assert.equal(backDocsLink.getAttribute("href"), "/docs/zh/beta");
    assert.equal(backDocsLink.textContent, "返回 Beta 文档");
    assert.equal(pdocToggle.getAttribute("aria-label"), "展开模块导航");

    langButtons[2].click(); // ja
    assert.equal(backDocsLink.getAttribute("href"), "/docs/ja/beta");
    assert.equal(pdocToggle.getAttribute("aria-label"), "モジュールナビゲーションを開く");

    langButtons[3].click(); // ko
    assert.equal(backDocsLink.getAttribute("href"), "/docs/ko/beta");
    assert.equal(pdocToggle.getAttribute("aria-label"), "모듈 탐색 열기");

    // 2. Toggle click opens panel & updates aria-expanded + aria-label; Escape closes & restores focus
    toggleEmitter.dispatch("click");
    assert.equal(pdocToggle.getAttribute("aria-expanded"), "true");
    assert.equal(pdocNav.getAttribute("data-pdoc-nav-open"), "true");
    assert.equal(pdocToggle.getAttribute("aria-label"), "모듈 탐색 닫기");

    let escaped = false;
    docEmitter.dispatch("keydown", {
      key: "Escape",
      preventDefault() {
        escaped = true;
      },
    });
    assert.equal(escaped, true);
    assert.equal(pdocToggle.getAttribute("aria-expanded"), "false");
    assert.equal(pdocNav.getAttribute("data-pdoc-nav-open"), null);
    assert.equal(toggleFocused, 1);

    // 3. MutationObserver restores id="sdk-main-content" and tabindex="-1" after setContent() replaces <main class="pdoc">
    assert.equal(observedTarget, mockBody);
    assert.deepEqual(observedOptions, { childList: true });
    currentMain = makeEl();
    assert.equal(currentMain.id, "");
    assert.equal(currentMain.hasAttribute("tabindex"), false);
    observedCallback([]);
    assert.equal(currentMain.id, "sdk-main-content");
    assert.equal(currentMain.getAttribute("tabindex"), "-1");
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("SDK styling emits Java Javadoc hover/focus contrast overrides and >=24px nav link targets without altering pdoc selectors", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-javadoc-a11y-"));
  try {
    const file = path.join(fixture, "index.html");
    writeFileSync(
      file,
      '<!DOCTYPE HTML><html lang="en"><head><title>Overview</title></head><body><div class="flex-box"><div class="flex-content"><main role="main"><h1>API</h1></main></div></div></body></html>',
    );
    const res = spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(res.status, 0);
    const css = readFileSync(path.join(fixture, "turboism-brand.css"), "utf8");

    assert.ok(
      css.includes(
        ".flex-content a[href]:hover,.flex-content a[href]:focus,.flex-content .caption a[href]:active,.sub-nav a[href]:hover,.sub-nav a[href]:focus{color:var(--tb-deep);text-decoration:underline}",
      ),
      "Expected Java Javadoc content and sub-nav hover/focus links to use --tb-deep with underline",
    );
    assert.ok(
      css.includes(
        ".top-nav a[href]:hover,.top-nav a[href]:focus{color:#fff;text-decoration:underline}",
      ),
      "Expected .top-nav hover/focus links to remain #fff with underline",
    );
    assert.ok(
      css.includes(".top-nav a:focus-visible{outline:2px solid #fff;outline-offset:2px}"),
      "Expected .top-nav links to define a high-contrast :focus-visible outline",
    );
    assert.match(
      css,
      /\.top-nav ul\.nav-list a\{[^}]*min-height:24px[^}]*min-width:24px/,
      "Expected .top-nav nav-list links to enforce >=24x24px target size",
    );
    assert.match(
      css,
      /\.sub-nav ul\.sub-nav-list a\{[^}]*min-height:24px[^}]*min-width:24px/,
      "Expected .sub-nav sub-nav-list links to enforce >=24x24px target size",
    );
    assert.match(
      css,
      /\.sub-nav \.nav-list-search\{[^}]*display:inline-flex[^}]*align-items:center[^}]*gap:6px/,
      "Expected .sub-nav .nav-list-search to use non-overlapping inline-flex layout with gap",
    );
    assert.match(
      css,
      /\.sub-nav \.nav-list-search label\{[^}]*position:static[^}]*right:auto/,
      "Expected .sub-nav .nav-list-search label to reset negative right offset",
    );
    assert.match(
      css,
      /\.sub-nav \.nav-list-search #search-input\{[^}]*position:static[^}]*right:auto[^}]*min-height:28px/,
      "Expected #search-input to reset positioning and enforce >=24px minimum height",
    );
    assert.ok(
      css.includes(
        ".sub-nav .nav-list-search #search-input:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}",
      ),
      "Expected #search-input to define a visible :focus-visible outline",
    );
    assert.match(
      css,
      /\.sub-nav \.nav-list-search #reset-button\{[^}]*position:static[^}]*left:auto[^}]*top:auto[^}]*min-width:24px[^}]*min-height:24px[^}]*width:28px[^}]*height:28px/,
      "Expected #reset-button to reset overlapping offsets and enforce >=24x24px target size",
    );
    assert.ok(
      css.includes(
        ".sub-nav .nav-list-search #reset-button:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}",
      ),
      "Expected #reset-button to define a visible :focus-visible outline",
    );
    assert.match(
      css,
      /\.sub-nav \.nav-list-search #reset-button:disabled\{[^}]*cursor:default/,
      "Expected disabled #reset-button not to show a pointer cursor",
    );
    assert.match(
      css,
      /ul\.ui-autocomplete li\.result-item\{[^}]*min-height:28px[^}]*box-sizing:border-box/,
      "Expected ul.ui-autocomplete li.result-item to enforce >=24px minimum height with border-box sizing",
    );
    assert.match(
      css,
      /ul\.ui-autocomplete li\.result-item \.ui-menu-item-wrapper\{[^}]*display:flex[^}]*align-items:center[^}]*min-height:28px[^}]*box-sizing:border-box/,
      "Expected ul.ui-autocomplete li.result-item .ui-menu-item-wrapper to vertically center content with >=24px minimum height",
    );
    assert.ok(
      css.includes(
        ".pdoc{--text:var(--tb-ink);--muted:var(--tb-muted);--link:var(--tb-violet);--link-hover:var(--tb-deep)",
      ),
      "Expected Python pdoc CSS variables to remain intact",
    );
    assert.doesNotMatch(
      css,
      /\.pdoc[^}]*min-height:24px/,
      "Java Javadoc target-size rules must not leak into .pdoc selectors",
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("SDK styling builds dual-channel HTML manifests for bidirectional same-page links, channel-only fallback markers, idempotency, and single-dir compatibility", () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-sdk-dual-"));
  try {
    const stableDir = path.join(workspace, "sdk");
    const betaDir = path.join(workspace, "sdk-beta");
    const pythonDir = path.join(workspace, "python-sdk");

    const sharedRel = "dev/turboism/sdk/cubism/CubismFacade.html";
    const betaOnlyRel = "dev/turboism/sdk/cubism/command/EditorBlendShapeRequest.html";
    const stableOnlyRel = "dev/turboism/sdk/LegacyOnly.html";

    mkdirSync(path.join(stableDir, path.dirname(sharedRel)), { recursive: true });
    mkdirSync(path.join(stableDir, path.dirname(stableOnlyRel)), { recursive: true });
    mkdirSync(path.join(betaDir, path.dirname(sharedRel)), { recursive: true });
    mkdirSync(path.join(betaDir, path.dirname(betaOnlyRel)), { recursive: true });
    mkdirSync(pythonDir, { recursive: true });

    const javadocPage = (title) =>
      `<!DOCTYPE HTML><html lang="en"><head><title>${title}</title></head><body><div class="flex-box"><div class="flex-content"><main role="main"><h1 class="title">${title}</h1></main></div></div></body></html>`;

    const stableSharedFile = path.join(stableDir, sharedRel);
    const stableOnlyFile = path.join(stableDir, stableOnlyRel);
    const betaSharedFile = path.join(betaDir, sharedRel);
    const betaOnlyFile = path.join(betaDir, betaOnlyRel);
    const pythonFile = path.join(pythonDir, "turboism.html");

    writeFileSync(path.join(stableDir, "index.html"), javadocPage("Overview"));
    writeFileSync(stableSharedFile, javadocPage("CubismFacade"));
    writeFileSync(stableOnlyFile, javadocPage("LegacyOnly"));

    writeFileSync(path.join(betaDir, "index.html"), javadocPage("Overview"));
    writeFileSync(betaSharedFile, javadocPage("CubismFacade"));
    writeFileSync(betaOnlyFile, javadocPage("EditorBlendShapeRequest"));

    writeFileSync(
      pythonFile,
      '<!doctype html><html lang="en"><head><title>turboism</title></head><body><nav class="pdoc"><div></div></nav><main class="pdoc"></main></body></html>',
    );

    const runDual = () =>
      spawnSync(process.execPath, [script, stableDir, betaDir, pythonDir], {
        cwd: site,
        encoding: "utf8",
      });

    assert.equal(runDual().status, 0);

    const stableSharedHtml = readFileSync(stableSharedFile, "utf8");
    const betaSharedHtml = readFileSync(betaSharedFile, "utf8");
    const betaOnlyHtml = readFileSync(betaOnlyFile, "utf8");
    const stableOnlyHtml = readFileSync(stableOnlyFile, "utf8");
    const pythonHtml = readFileSync(pythonFile, "utf8");

    // 1. Shared page links directly to counterpart same path in both directions
    assert.ok(
      stableSharedHtml.includes(
        `href="/docs/sdk-beta/${sharedRel}" data-tb-sdk-text="switchBetaJava" data-tb-sdk-same-page="true"`,
      ),
      "Stable shared page must link directly to Beta same-path page",
    );
    assert.doesNotMatch(stableSharedHtml, /data-tb-sdk-fallback="true"/);
    assert.ok(
      stableSharedHtml.includes('href="/docs/python-sdk/index.html"'),
      "Stable page must preserve Beta Python index link",
    );

    assert.ok(
      betaSharedHtml.includes(
        `href="/docs/sdk/${sharedRel}" data-tb-sdk-text="switchStableJava" data-tb-sdk-same-page="true"`,
      ),
      "Beta shared page must link directly to Stable same-path page",
    );
    assert.doesNotMatch(betaSharedHtml, /data-tb-sdk-fallback="true"/);
    assert.ok(
      betaSharedHtml.includes('href="/docs/python-sdk/index.html"'),
      "Beta page must preserve Beta Python index link",
    );

    // 2. Beta-only page falls back to Stable index with query param and accessible fallback note
    assert.ok(
      betaOnlyHtml.includes(
        'href="/docs/sdk/index.html?tb_sdk_fallback=from-beta" data-tb-sdk-text="switchStableJava" data-tb-sdk-fallback="true" data-tb-sdk-fallback-key="fallbackToStableRoot"',
      ),
      "Beta-only page must emit fallback href and attributes for Stable Java switch",
    );
    assert.ok(
      betaOnlyHtml.includes('aria-describedby="tb-sdk-fallback-note"'),
      "Beta-only fallback switch must reference fallback note via aria-describedby",
    );
    assert.ok(
      betaOnlyHtml.includes(
        'id="tb-sdk-fallback-note" class="tb-sdk-fallback-note" data-tb-sdk-fallback-note data-tb-sdk-text="fallbackToStableRoot"',
      ),
      "Beta-only page must render localized fallback note element",
    );
    assert.doesNotMatch(
      betaOnlyHtml,
      /data-tb-sdk-same-page="true"/,
      "Beta-only page must not mark Stable switch as same-page",
    );

    // 3. Stable-only page falls back symmetrically to Beta index
    assert.ok(
      stableOnlyHtml.includes(
        'href="/docs/sdk-beta/index.html?tb_sdk_fallback=from-stable" data-tb-sdk-text="switchBetaJava" data-tb-sdk-fallback="true" data-tb-sdk-fallback-key="fallbackToBetaRoot"',
      ),
      "Stable-only page must emit fallback href and attributes for Beta Java switch",
    );
    assert.ok(
      stableOnlyHtml.includes('data-tb-sdk-text="fallbackToBetaRoot"'),
      "Stable-only page must render fallbackToBetaRoot note",
    );

    // 4. Python SDK links remain unchanged
    assert.ok(pythonHtml.includes('href="/docs/sdk-beta/index.html"'));
    assert.ok(pythonHtml.includes('href="/docs/sdk/index.html"'));
    assert.ok(pythonHtml.includes('href="/docs/python-sdk/index.html"'));
    assert.doesNotMatch(pythonHtml, /data-tb-sdk-fallback="true"/);
    assert.doesNotMatch(pythonHtml, /data-tb-sdk-same-page="true"/);

    // 5. Repeatability / idempotency on second dual-channel run
    assert.equal(runDual().status, 0);
    assert.equal(readFileSync(stableSharedFile, "utf8"), stableSharedHtml);
    assert.equal(readFileSync(betaSharedFile, "utf8"), betaSharedHtml);
    assert.equal(readFileSync(betaOnlyFile, "utf8"), betaOnlyHtml);
    assert.equal(readFileSync(stableOnlyFile, "utf8"), stableOnlyHtml);
    assert.equal(readFileSync(pythonFile, "utf8"), pythonHtml);
    assert.equal((betaOnlyHtml.match(/data-turboism-sdk-context/g) || []).length, 1);
    assert.equal((betaOnlyHtml.match(/id="tb-sdk-fallback-note"/g) || []).length, 1);

    // 6. Single-directory CLI mode falls back smoothly to index.html without counterpart dir
    const singleRun = spawnSync(process.execPath, [script, betaDir], {
      cwd: site,
      encoding: "utf8",
    });
    assert.equal(singleRun.status, 0);
    const singleBetaOnlyHtml = readFileSync(betaOnlyFile, "utf8");
    assert.ok(
      singleBetaOnlyHtml.includes(
        'href="/docs/sdk/index.html" data-tb-sdk-text="switchStableJava"',
      ),
    );
    assert.doesNotMatch(singleBetaOnlyHtml, /data-tb-sdk-fallback="true"/);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("turboism-nav.js preserves window.location.hash on same-page switches, localizes fallback copy in 4 locales, and renders a dismissible fallback banner", () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-sdk-switch-runtime-"));
  try {
    const stableDir = path.join(workspace, "sdk");
    mkdirSync(stableDir, { recursive: true });
    writeFileSync(
      path.join(stableDir, "index.html"),
      '<!DOCTYPE HTML><html><head><title>SDK</title></head><body><div class="flex-box"><main>API</main></div></body></html>',
    );
    const res = spawnSync(process.execPath, [script, stableDir], { cwd: site, encoding: "utf8" });
    assert.equal(res.status, 0);
    const navJs = readFileSync(path.join(stableDir, "turboism-nav.js"), "utf8");
    assert.doesNotMatch(navJs, /\bsetInterval\b/, "turboism-nav.js must not use setInterval");

    const makeEmitter = () => {
      const listeners = new Map();
      return {
        addEventListener(type, fn) {
          (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn);
        },
        dispatch(type, ev = {}) {
          for (const fn of [...(listeners.get(type) ?? [])]) fn(ev);
        },
      };
    };

    const makeEl = (tag = "div", initialAttrs = {}) => {
      const attrs = new Map(Object.entries(initialAttrs));
      const em = makeEmitter();
      const el = {
        tagName: tag.toUpperCase(),
        className: "",
        attrs,
        children: [],
        textContent: "",
        removed: false,
        getAttribute(k) {
          return attrs.has(k) ? attrs.get(k) : null;
        },
        setAttribute(k, v) {
          attrs.set(k, String(v));
        },
        removeAttribute(k) {
          attrs.delete(k);
        },
        hasAttribute(k) {
          return attrs.has(k);
        },
        appendChild(child) {
          this.children.push(child);
          return child;
        },
        remove() {
          this.removed = true;
        },
        addEventListener: em.addEventListener,
        dispatch: em.dispatch,
      };
      return el;
    };

    const windowEmitter = makeEmitter();
    const samePageSwitch = makeEl("a", {
      href: "/docs/sdk-beta/dev/turboism/sdk/cubism/CubismFacade.html",
      "data-tb-sdk-same-page": "true",
      "data-tb-sdk-text": "switchBetaJava",
    });
    const fallbackSwitch = makeEl("a", {
      href: "/docs/sdk/index.html?tb_sdk_fallback=from-beta",
      "data-tb-sdk-fallback": "true",
      "data-tb-sdk-fallback-key": "fallbackToStableRoot",
      "data-tb-sdk-text": "switchStableJava",
      title: "Beta-only page — Stable Java opens the Stable SDK home.",
    });
    const fallbackNote = makeEl("span", {
      id: "tb-sdk-fallback-note",
      "data-tb-sdk-text": "fallbackToStableRoot",
    });

    let insertedBanner = null;
    const contextBar = {
      ...makeEl("div", { "aria-label": "SDK channel context" }),
      insertAdjacentElement(position, node) {
        if (position === "afterend") insertedBanner = node;
      },
    };

    const langButtons = ["en", "zh", "ja", "ko"].map((value) => {
      const btn = makeEl("button");
      btn.dataset = { tbLang: value };
      btn.click = () => btn.dispatch("click");
      return btn;
    });

    const headerNode = {
      ...makeEl("header", { "data-tb-locale": "en" }),
      lang: "en",
      matches: () => false,
      querySelector: () => null,
      querySelectorAll(sel) {
        if (sel === "[data-tb-lang]") return langButtons;
        return [];
      },
    };

    const replacedUrls = [];
    const mockWindow = {
      location: {
        hostname: "turboism.dev",
        protocol: "https:",
        pathname: "/docs/sdk/index.html",
        search: "?tb_sdk_fallback=from-beta",
        hash: "#getModel()",
      },
      history: {
        replaceState(_state, _title, url) {
          replacedUrls.push(url);
        },
      },
      addEventListener: windowEmitter.addEventListener,
      dispatchEvent(ev) {
        windowEmitter.dispatch(ev.type, ev);
      },
    };

    const allDynamicNodes = () => {
      const nodes = [samePageSwitch, fallbackSwitch, fallbackNote];
      if (insertedBanner && !insertedBanner.removed) {
        nodes.push(insertedBanner, ...insertedBanner.children);
      }
      return nodes;
    };

    const mockDocument = {
      cookie: "",
      body: {},
      createElement: (tag) => makeEl(tag),
      addEventListener() {},
      querySelector(sel) {
        if (sel === "[data-turboism-nav]") return headerNode;
        if (sel === "[data-turboism-sdk-context]") return contextBar;
        if (sel === "[data-tb-sdk-fallback-banner]") {
          return insertedBanner && !insertedBanner.removed ? insertedBanner : null;
        }
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '.tb-sdk-switch[data-tb-sdk-same-page="true"]') return [samePageSwitch];
        if (sel === "[data-tb-sdk-text]") {
          return allDynamicNodes().filter((n) => n.hasAttribute("data-tb-sdk-text"));
        }
        if (sel === "[data-tb-sdk-fallback-key]") {
          return allDynamicNodes().filter((n) => n.hasAttribute("data-tb-sdk-fallback-key"));
        }
        if (sel === "[data-tb-sdk-fallback-dismiss]") {
          return allDynamicNodes().filter((n) => n.hasAttribute("data-tb-sdk-fallback-dismiss"));
        }
        return [];
      },
    };

    new Function("document", "window", "localStorage", "fetch", navJs)(
      mockDocument,
      mockWindow,
      null,
      undefined,
    );

    // 1. Initial hash is appended to same-page switch, while fallback switch stays untouched
    assert.equal(
      samePageSwitch.getAttribute("href"),
      "/docs/sdk-beta/dev/turboism/sdk/cubism/CubismFacade.html#getModel()",
    );
    assert.equal(
      fallbackSwitch.getAttribute("href"),
      "/docs/sdk/index.html?tb_sdk_fallback=from-beta",
    );

    // 2. hashchange updates the same-page switch href without losing base path
    mockWindow.location.hash = "#setExpression(java.lang.String)";
    windowEmitter.dispatch("hashchange");
    assert.equal(
      samePageSwitch.getAttribute("href"),
      "/docs/sdk-beta/dev/turboism/sdk/cubism/CubismFacade.html#setExpression(java.lang.String)",
    );

    // 3. click updates hash even if location.hash changed without hashchange
    mockWindow.location.hash = "#close()";
    samePageSwitch.dispatch("click");
    assert.equal(
      samePageSwitch.getAttribute("href"),
      "/docs/sdk-beta/dev/turboism/sdk/cubism/CubismFacade.html#close()",
    );

    // 4. Fallback banner is rendered with role="status" and localized across all 4 locales
    assert.ok(insertedBanner, "Expected fallback banner to be inserted after contextBar");
    assert.equal(insertedBanner.getAttribute("role"), "status");
    assert.equal(insertedBanner.getAttribute("aria-live"), "polite");
    const [bannerText, dismissBtn] = insertedBanner.children;
    assert.match(bannerText.textContent, /Beta Java SDK/);
    assert.equal(dismissBtn.getAttribute("aria-label"), "Dismiss notice");

    langButtons[1].click(); // zh
    assert.match(fallbackNote.textContent, /稳定版 SDK 首页/);
    assert.match(fallbackSwitch.getAttribute("title"), /稳定版 SDK 首页/);
    assert.match(bannerText.textContent, /已为您跳转至稳定版 SDK 首页/);
    assert.equal(dismissBtn.getAttribute("aria-label"), "关闭提示");

    langButtons[2].click(); // ja
    assert.match(fallbackNote.textContent, /安定版 SDK トップ/);
    assert.match(bannerText.textContent, /安定版 SDK トップへ移動しました/);
    assert.equal(dismissBtn.getAttribute("aria-label"), "通知を閉じる");

    langButtons[3].click(); // ko
    assert.match(fallbackNote.textContent, /안정판 SDK 홈/);
    assert.match(bannerText.textContent, /안정판 SDK 홈으로 이동했습니다/);
    assert.equal(dismissBtn.getAttribute("aria-label"), "알림 닫기");

    // 5. Clicking dismiss removes the banner and strips tb_sdk_fallback from URL
    dismissBtn.dispatch("click");
    assert.equal(insertedBanner.removed, true);
    assert.equal(replacedUrls.length, 1);
    assert.equal(replacedUrls[0], "/docs/sdk/index.html#close()");
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("SDK styling defers script.js, strips synchronous jQuery and eager loadScripts while preserving pathtoroot and redirect pages idempotently", () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-sdk-defer-"));
  try {
    const stableDir = path.join(workspace, "sdk");
    const betaDir = path.join(workspace, "sdk-beta");
    mkdirSync(path.join(stableDir, "dev/turboism/sdk"), { recursive: true });
    mkdirSync(betaDir, { recursive: true });

    const rootIndex = path.join(stableDir, "index.html");
    const nestedClass = path.join(stableDir, "dev/turboism/sdk/CubismFacade.html");
    const redirectPage = path.join(stableDir, "overview-summary.html");
    const betaIndex = path.join(betaDir, "index.html");

    writeFileSync(
      rootIndex,
      [
        '<!DOCTYPE HTML><html lang="en"><head>',
        "<title>Overview</title>",
        '<link rel="stylesheet" type="text/css" href="script-dir/jquery-ui.min.css" title="Style">',
        '<script type="text/javascript" src="script.js"></script>',
        '<script type="text/javascript" src="script-dir/jquery-3.7.1.min.js"></script>',
        '<script type="text/javascript" src="script-dir/jquery-ui.min.js"></script>',
        "</head><body>",
        '<script type="text/javascript">var pathtoroot = "./";',
        "loadScripts(document, 'script');</script>",
        '<div class="flex-box"><div class="flex-content"><main role="main"><h1>API</h1></main></div></div>',
        "</body></html>",
      ].join("\n"),
    );

    writeFileSync(
      nestedClass,
      [
        '<!DOCTYPE HTML><html lang="en"><head>',
        "<title>CubismFacade</title>",
        '<script type="text/javascript" src="../../../script.js"></script>',
        '<script type="text/javascript" src="../../../script-dir/jquery-3.7.1.min.js"></script>',
        '<script type="text/javascript" src="../../../script-dir/jquery-ui.min.js"></script>',
        "</head><body>",
        '<script type="text/javascript">var evenRowColor = "even-row-color";',
        'var oddRowColor = "odd-row-color";',
        'var tableTab = "table-tab";',
        'var activeTableTab = "active-table-tab";',
        'var pathtoroot = "../../../";',
        "loadScripts(document, 'script');</script>",
        '<div class="flex-box"><div class="flex-content"><main role="main"><h1>CubismFacade</h1></main></div></div>',
        "</body></html>",
      ].join("\n"),
    );

    writeFileSync(
      redirectPage,
      [
        '<!DOCTYPE HTML><html lang="en"><head>',
        "<title>Redirect</title>",
        "<script type=\"text/javascript\">window.location.replace('index.html')</script>",
        '</head><body class="index-redirect-page">',
        '<main role="main"><p><a href="index.html">index.html</a></p></main>',
        "</body></html>",
      ].join("\n"),
    );

    writeFileSync(
      betaIndex,
      [
        '<!DOCTYPE HTML><html lang="en"><head>',
        "<title>Beta Overview</title>",
        '<script type="text/javascript" src="script.js"></script>',
        '<script type="text/javascript" src="script-dir/jquery-3.7.1.min.js"></script>',
        '<script type="text/javascript" src="script-dir/jquery-ui.min.js"></script>',
        "</head><body>",
        '<script type="text/javascript">var pathtoroot = "./";',
        "loadScripts(document, 'script');</script>",
        '<div class="flex-box"><div class="flex-content"><main role="main"><h1>Beta</h1></main></div></div>',
        "</body></html>",
      ].join("\n"),
    );

    const run = () =>
      spawnSync(process.execPath, [script, stableDir, betaDir], {
        cwd: site,
        encoding: "utf8",
      });

    assert.equal(run().status, 0);

    const rootHtml = readFileSync(rootIndex, "utf8");
    const nestedHtml = readFileSync(nestedClass, "utf8");
    const redirectHtml = readFileSync(redirectPage, "utf8");
    const betaHtml = readFileSync(betaIndex, "utf8");

    for (const [label, html, expectedScriptSrc, expectedPathToRoot] of [
      ["root", rootHtml, "script.js", 'var pathtoroot = "./";'],
      ["nested", nestedHtml, "../../../script.js", 'var pathtoroot = "../../../";'],
      ["beta", betaHtml, "script.js", 'var pathtoroot = "./";'],
    ]) {
      assert.ok(
        html.includes(`<script type="text/javascript" src="${expectedScriptSrc}" defer></script>`),
        `${label} page must add defer to script.js`,
      );
      assert.doesNotMatch(
        html,
        /<script\b[^>]*jquery-3\.7\.1\.min\.js/i,
        `${label} page must remove synchronous jquery script tag`,
      );
      assert.doesNotMatch(
        html,
        /<script\b[^>]*jquery-ui\.min\.js/i,
        `${label} page must remove synchronous jquery-ui script tag`,
      );
      assert.doesNotMatch(
        html,
        /loadScripts\(/,
        `${label} page must remove eager loadScripts() call`,
      );
      assert.ok(
        html.includes(expectedPathToRoot),
        `${label} page must preserve pathtoroot definition`,
      );
    }

    assert.ok(
      rootHtml.includes('href="script-dir/jquery-ui.min.css"'),
      "jquery-ui stylesheet link must be preserved",
    );
    assert.ok(
      nestedHtml.includes('var evenRowColor = "even-row-color";'),
      "table-tab color variables must be preserved",
    );
    assert.ok(
      redirectHtml.includes("window.location.replace('index.html')"),
      "redirect page script must be preserved",
    );

    // Idempotency check on second run
    assert.equal(run().status, 0);
    assert.equal(readFileSync(rootIndex, "utf8"), rootHtml);
    assert.equal(readFileSync(nestedClass, "utf8"), nestedHtml);
    assert.equal(readFileSync(redirectPage, "utf8"), redirectHtml);
    assert.equal(readFileSync(betaIndex, "utf8"), betaHtml);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("SDK styling patches script.js scroll throttle idempotently and throttles history.replaceState to 100ms", () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "turboism-sdk-scroll-"));
  try {
    const scriptFile = path.join(fixture, "script.js");
    const rawScript = [
      'document.addEventListener("DOMContentLoaded", function(e) {',
      '    var contentDiv = document.querySelector("div.flex-content");',
      '    contentDiv.addEventListener("scroll", function(e) {',
      "        var timeoutID;",
      "        if (!timeoutID) {",
      "            timeoutID = setTimeout(function() {",
      "                history.replaceState(contentDiv.scrollTop, document.title);",
      "                timeoutID = null;",
      "            }, 100);",
      "        }",
      "    });",
      "    if (!location.hash) {",
      "        history.replaceState(contentDiv.scrollTop, document.title);",
      "    }",
      "});",
      "",
    ].join("\n");
    writeFileSync(scriptFile, rawScript);

    const run = () =>
      spawnSync(process.execPath, [script, fixture], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);

    const patched = readFileSync(scriptFile, "utf8");
    assert.match(
      patched,
      /var timeoutID;\r?\n\s*contentDiv\.addEventListener\("scroll",\s*function\(e\)\s*\{\r?\n\s*if \(!timeoutID\)/,
      "var timeoutID must be hoisted outside the scroll listener callback",
    );
    assert.match(
      patched,
      /\}, \{ passive: true \}\);/,
      "scroll listener must pass { passive: true }",
    );

    // Repeatability / idempotency
    assert.equal(run().status, 0);
    assert.equal(readFileSync(scriptFile, "utf8"), patched);

    // Runtime throttle verification using fake timers
    let domReadyHandler = null;
    let scrollHandler = null;
    let scrollOptions = null;
    const contentDiv = {
      scrollTop: 0,
      addEventListener(type, fn, opts) {
        if (type === "scroll") {
          scrollHandler = fn;
          scrollOptions = opts;
        }
      },
    };
    const replaceStateCalls = [];
    const scheduledTimers = [];
    let nextTimerId = 1;
    const mockDocument = {
      title: "API",
      addEventListener(type, fn) {
        if (type === "DOMContentLoaded") domReadyHandler = fn;
      },
      querySelector(sel) {
        return sel === "div.flex-content" ? contentDiv : null;
      },
    };
    const mockHistory = {
      replaceState(state, title) {
        replaceStateCalls.push({ state, title });
      },
    };
    const mockSetTimeout = (fn, ms) => {
      const id = nextTimerId++;
      scheduledTimers.push({ id, fn, ms });
      return id;
    };

    new Function("document", "window", "history", "location", "setTimeout", patched)(
      mockDocument,
      { addEventListener() {} },
      mockHistory,
      { hash: "#top" },
      mockSetTimeout,
    );

    assert.ok(domReadyHandler, "DOMContentLoaded listener must be registered");
    domReadyHandler();
    assert.deepEqual(scrollOptions, { passive: true });
    assert.ok(scrollHandler, "scroll listener must be registered");

    // 5 rapid scroll events before 100ms timer fires should schedule only 1 timer
    for (let i = 1; i <= 5; i++) {
      contentDiv.scrollTop = i * 50;
      scrollHandler();
    }
    assert.equal(scheduledTimers.length, 1);
    assert.equal(scheduledTimers[0].ms, 100);
    assert.equal(replaceStateCalls.length, 0);

    // Timer fires once with latest scrollTop and resets timeoutID
    scheduledTimers[0].fn();
    assert.equal(replaceStateCalls.length, 1);
    assert.equal(replaceStateCalls[0].state, 250);

    // Subsequent scroll after timer completes schedules a second timer
    contentDiv.scrollTop = 400;
    scrollHandler();
    assert.equal(scheduledTimers.length, 2);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("turboism-nav.js lazily loads Javadoc search dependencies on first interaction and replays pre-typed input", async () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-sdk-lazy-search-"));
  try {
    const stableDir = path.join(workspace, "sdk");
    mkdirSync(stableDir, { recursive: true });
    writeFileSync(
      path.join(stableDir, "index.html"),
      '<!DOCTYPE HTML><html><head><title>SDK</title></head><body><div class="flex-box"><main>API</main></div></body></html>',
    );
    const res = spawnSync(process.execPath, [script, stableDir], { cwd: site, encoding: "utf8" });
    assert.equal(res.status, 0);
    const navJs = readFileSync(path.join(stableDir, "turboism-nav.js"), "utf8");

    const makeEmitter = () => {
      const listeners = new Map();
      return {
        addEventListener(type, fn, opts) {
          const list = listeners.get(type) ?? listeners.set(type, []).get(type);
          list.push({ fn, once: Boolean(opts && typeof opts === "object" && opts.once) });
        },
        removeEventListener(type, fn) {
          const list = listeners.get(type);
          if (!list) return;
          listeners.set(
            type,
            list.filter((entry) => entry.fn !== fn),
          );
        },
        dispatch(type, ev = {}) {
          const list = [...(listeners.get(type) ?? [])];
          for (const entry of list) {
            if (entry.once) this.removeEventListener(type, entry.fn);
            entry.fn(ev);
          }
        },
      };
    };

    const makeClassList = () => {
      const set = new Set();
      return {
        add: (c) => set.add(c),
        remove: (c) => set.delete(c),
        contains: (c) => set.has(c),
      };
    };

    const searchEmitter = makeEmitter();
    let focusCalls = 0;
    let selectionRange = null;
    const searchInput = {
      id: "search-input",
      value: "search",
      disabled: true,
      classList: makeClassList(),
      removedAttrs: [],
      removeAttribute(attr) {
        this.removedAttrs.push(attr);
        if (attr === "disabled") this.disabled = false;
      },
      focus() {
        focusCalls++;
        mockDocument.activeElement = searchInput;
      },
      setSelectionRange(start, end) {
        selectionRange = [start, end];
      },
      ...searchEmitter,
    };

    const resetEmitter = makeEmitter();
    const resetButton = {
      id: "reset-button",
      value: "reset",
      disabled: true,
      removeAttribute(attr) {
        if (attr === "disabled") this.disabled = false;
      },
      ...resetEmitter,
    };

    const injectedScripts = [];
    const mockHead = {
      appendChild(el) {
        injectedScripts.push(el);
        return el;
      },
    };

    const mockDocument = {
      readyState: "interactive",
      cookie: "",
      body: mockHead,
      head: mockHead,
      activeElement: null,
      addEventListener() {},
      getElementById(id) {
        if (id === "search-input") return searchInput;
        if (id === "reset-button") return resetButton;
        return null;
      },
      querySelector(sel) {
        const match = sel.match(/^script\[data-tb-lazy-search="(.+)"\]$/);
        if (match) {
          return (
            injectedScripts.find((s) => s.attrs.get("data-tb-lazy-search") === match[1]) ?? null
          );
        }
        return null;
      },
      querySelectorAll() {
        return [];
      },
      createElement(tag) {
        const em = makeEmitter();
        const attrs = new Map();
        return {
          tagName: tag.toUpperCase(),
          src: "",
          type: "",
          async: false,
          attrs,
          setAttribute(k, v) {
            attrs.set(k, String(v));
          },
          getAttribute(k) {
            return attrs.has(k) ? attrs.get(k) : null;
          },
          remove() {},
          ...em,
        };
      },
    };

    const catcompleteCalls = [];
    const mockWindow = {
      pathtoroot: "../../../",
      location: {
        hostname: "turboism.dev",
        protocol: "https:",
        pathname: "/docs/sdk/dev/turboism/sdk/CubismFacade.html",
      },
      addEventListener() {},
      dispatchEvent() {},
    };

    new Function("document", "window", "localStorage", "fetch", navJs)(
      mockDocument,
      mockWindow,
      null,
      undefined,
    );

    // 1. Before any interaction: inputs are enabled with watermark, NO autofocus, ZERO scripts injected
    assert.equal(searchInput.disabled, false);
    assert.equal(resetButton.disabled, false);
    assert.equal(searchInput.value, "Search");
    assert.equal(searchInput.classList.contains("watermark"), true);
    assert.equal(focusCalls, 0, "must not autofocus #search-input on load");
    assert.equal(injectedScripts.length, 0, "must not load search scripts before interaction");

    // 2. User focuses and starts typing before scripts finish loading
    mockDocument.activeElement = searchInput;
    searchInput.dispatch("focus", { type: "focus" });
    assert.equal(searchInput.value, "", "focus must clear watermark");
    assert.equal(searchInput.classList.contains("watermark"), false);

    searchInput.value = "Cubism";
    searchInput.dispatch("input", { type: "input" });
    searchInput.dispatch("keydown", { type: "keydown", key: "m" });

    // Wait a microtask so the first sequential Promise step runs
    await new Promise((resolve) => setTimeout(resolve, 0));

    // All 5 index files + jquery-3.7.1.min.js should be requested immediately (and only once!)
    const initialSrcs = injectedScripts.map((s) => s.src);
    assert.deepEqual(initialSrcs, [
      "../../../module-search-index.js",
      "../../../package-search-index.js",
      "../../../type-search-index.js",
      "../../../member-search-index.js",
      "../../../tag-search-index.js",
      "../../../script-dir/jquery-3.7.1.min.js",
    ]);

    // 3. Simulate jquery-3.7.1.min.js finishing -> triggers jquery-ui.min.js
    const readyQueue = [];
    const mock$ = (arg) => {
      if (typeof arg === "function") {
        readyQueue.push(arg);
        return;
      }
      return {
        val(next) {
          if (arguments.length > 0) searchInput.value = next;
          return this;
        },
        removeClass(cls) {
          searchInput.classList.remove(cls);
          return this;
        },
        trigger() {
          return this;
        },
        catcomplete(cmd, term) {
          catcompleteCalls.push({ cmd, term });
          return this;
        },
      };
    };
    mockWindow.jQuery = mock$;
    injectedScripts[5].dispatch("load");
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(injectedScripts.length, 7);
    assert.equal(injectedScripts[6].src, "../../../script-dir/jquery-ui.min.js");

    // 4. Simulate jquery-ui.min.js finishing -> triggers search.js
    mockWindow.jQuery.ui = { autocomplete: {} };
    injectedScripts[6].dispatch("load");
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(injectedScripts.length, 8);
    assert.equal(injectedScripts[7].src, "../../../search.js");

    // 5. Simulate search.js loading (which queues its own ready callback that resets value to watermark)
    mock$(() => {
      searchInput.value = "Search";
      searchInput.classList.add("watermark");
    });
    injectedScripts[7].dispatch("load");
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Flush jQuery ready queue in FIFO order (search.js ready first, then our replay callback)
    while (readyQueue.length > 0) {
      readyQueue.shift()();
    }

    assert.equal(
      searchInput.value,
      "Cubism",
      "pre-typed query must be restored after search.js init",
    );
    assert.equal(searchInput.classList.contains("watermark"), false);
    assert.deepEqual(selectionRange, [6, 6]);
    assert.deepEqual(catcompleteCalls, [{ cmd: "search", term: "Cubism" }]);

    // 6. Additional interactions must not inject duplicate scripts
    searchInput.dispatch("pointerdown", { type: "pointerdown" });
    searchInput.dispatch("focus", { type: "focus" });
    assert.equal(injectedScripts.length, 8);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("SDK styling externalizes pdoc head styles to pdoc-theme.css before brand CSS and unifies pdoc-search-ui.js across depths idempotently", async () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "turboism-pdoc-externalize-"));
  try {
    const pythonDir = path.join(workspace, "python-sdk");
    mkdirSync(path.join(pythonDir, "turboism", "cubism", "service"), { recursive: true });

    const redirectFile = path.join(pythonDir, "index.html");
    const redirectMarkup =
      '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./turboism.html"/></head></html>';
    writeFileSync(redirectFile, redirectMarkup);

    const makePdocPage = (title, prefix) =>
      [
        '<!doctype html><html lang="en"><head>',
        '    <meta charset="utf-8">',
        `    <title>${title}</title>`,
        "    <style>/*! * Bootstrap Reboot v5.0.0 */body{margin:0}</style>",
        "    <style>/*! syntax-highlighting.css */pre{line-height:125%;}</style>",
        "    <style>/*! theme.css */:root{--pdoc-background:#fff;}.pdoc{--text:#212529;}</style>",
        "    <style>/*! layout.css */nav.pdoc{z-index:1}</style>",
        "    <style>/*! content.css */.pdoc{color:var(--text);}</style>",
        "    <style>/*! custom.css */</style>",
        "</head><body>",
        '<nav class="pdoc"><div><input type="search" role="searchbox"></div></nav>',
        `<main class="pdoc"><section id="${title}"><h1>${title}</h1></section></main>`,
        "<script>",
        "    function escapeHTML(html) { return html; }",
        '    const originalContent = document.querySelector("main.pdoc");',
        "    let currentContent = originalContent;",
        "    function setContent(innerHTML) {",
        "        let elem;",
        "        if (innerHTML) {",
        '            elem = document.createElement("main");',
        '            elem.classList.add("pdoc");',
        "            elem.innerHTML = innerHTML;",
        "        } else {",
        "            elem = originalContent;",
        "        }",
        "        if (currentContent !== elem) {",
        "            currentContent.replaceWith(elem);",
        "            currentContent = elem;",
        "        }",
        "    }",
        "    function getSearchTerm() {",
        '        return (new URL(window.location)).searchParams.get("search");',
        "    }",
        '    const searchBox = document.querySelector(".pdoc input[type=search]");',
        '    searchBox.addEventListener("input", function () {',
        "        let url = new URL(window.location);",
        "        if (searchBox.value.trim()) {",
        '            url.hash = "";',
        '            url.searchParams.set("search", searchBox.value);',
        "        } else {",
        '            url.searchParams.delete("search");',
        "        }",
        '        history.replaceState("", "", url.toString());',
        "        onInput();",
        "    });",
        '    window.addEventListener("popstate", onInput);',
        "    let search, searchErr;",
        "    async function initialize() {",
        "        try {",
        "            search = await new Promise((resolve, reject) => {",
        '                const script = document.createElement("script");',
        '                script.type = "text/javascript";',
        "                script.async = true;",
        "                script.onload = () => resolve(window.pdocSearch);",
        "                script.onerror = (e) => reject(e);",
        `                script.src = "${prefix}search.js";`,
        '                document.getElementsByTagName("head")[0].appendChild(script);',
        "            });",
        "        } catch (e) {",
        '            searchErr = "Cannot fetch search index.";',
        "        }",
        "        onInput();",
        "    }",
        "    function onInput() {",
        "        setContent((() => {",
        "            const term = getSearchTerm();",
        "            if (!term) { return null }",
        "            if (searchErr) { return `<h3>Error: ${searchErr}</h3>` }",
        '            if (!search) { return "<h3>Searching...</h3>" }',
        "            const results = search(term);",
        "",
        "            let html;",
        "            if (results.length === 0) {",
        "                html = `No search results for '${escapeHTML(term)}'.`",
        "            } else {",
        '                html = `<h4>${results.length} search result${results.length > 1 ? "s" : ""} for \'${escapeHTML(term)}\'.</h4>`;',
        "            }",
        "            for (let result of results.slice(0, 10)) {",
        "                let doc = result.doc;",
        `                let url = \`${prefix}\${doc.modulename.replaceAll(".", "/")}.html\`;`,
        "                if (doc.qualname) { url += `#${doc.qualname}`; }",
        '                html += `<section class="search-result"><a href="${url}">${doc.fullname}</a></section>`;',
        "            }",
        "            return html;",
        "        })());",
        "    }",
        "    if (getSearchTerm()) {",
        "        initialize();",
        "        searchBox.value = getSearchTerm();",
        "        onInput();",
        "    } else {",
        '        searchBox.addEventListener("focus", initialize, {once: true});',
        "    }",
        '    searchBox.addEventListener("keydown", e => {',
        '        if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {',
        '            let focused = currentContent.querySelector(".search-result.focused");',
        "            if (!focused) {",
        '                currentContent.querySelector(".search-result").classList.add("focused");',
        "            } else if (false) {}",
        "        }",
        "    });",
        "</script></body></html>",
      ].join("\n");

    const pages = [
      { file: path.join(pythonDir, "turboism.html"), prefix: "" },
      { file: path.join(pythonDir, "turboism", "theme.html"), prefix: "../" },
      { file: path.join(pythonDir, "turboism", "cubism", "service.html"), prefix: "../../" },
      {
        file: path.join(pythonDir, "turboism", "cubism", "service", "query.html"),
        prefix: "../../../",
      },
    ];
    for (const { file, prefix } of pages) {
      writeFileSync(file, makePdocPage(path.basename(file, ".html"), prefix));
    }

    const run = () =>
      spawnSync(process.execPath, [script, pythonDir], { cwd: site, encoding: "utf8" });
    assert.equal(run().status, 0);

    const pdocCssPath = path.join(pythonDir, "pdoc-theme.css");
    const pdocSearchPath = path.join(pythonDir, "pdoc-search-ui.js");
    assert.ok(existsSync(pdocCssPath), "pdoc-theme.css must be created");
    assert.ok(existsSync(pdocSearchPath), "pdoc-search-ui.js must be created");

    const pdocCss = readFileSync(pdocCssPath, "utf8");
    const pdocSearchJs = readFileSync(pdocSearchPath, "utf8");
    assert.ok(pdocCss.includes("Bootstrap Reboot"));
    assert.ok(pdocCss.includes("syntax-highlighting.css"));
    assert.ok(pdocCss.includes("theme.css"));
    assert.ok(pdocCss.includes("layout.css"));
    assert.ok(pdocCss.includes("content.css"));
    assert.ok(pdocCss.includes("custom.css"));
    assert.ok(pdocSearchJs.includes("const SEARCH_DEBOUNCE_MS = 80;"));
    assert.ok(pdocSearchJs.includes("const results = search(term, 10);"));
    assert.ok(pdocSearchJs.includes("script.src = `${pdocRoot}search.js`;"));
    assert.ok(
      pdocSearchJs.includes('let url = `${pdocRoot}${doc.modulename.replaceAll(".", "/")}.html`;'),
    );

    const firstSnapshots = new Map();
    for (const { file, prefix } of pages) {
      const html = readFileSync(file, "utf8");
      firstSnapshots.set(file, html);
      const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0] ?? "";
      assert.doesNotMatch(head, /<style\b/i, `<head> in ${file} must not retain inline <style>`);
      assert.ok(
        html.includes("<style>.tb-qq-host,.tb-qq"),
        `Header inline .tb-qq <style> must be preserved in ${file}`,
      );

      const pdocStyleIdx = head.indexOf(
        `<link data-turboism-pdoc-style rel="stylesheet" href="${prefix}pdoc-theme.css">`,
      );
      const fontsIdx = head.indexOf(
        `<link data-turboism-style rel="stylesheet" href="${prefix}turboism-fonts.css">`,
      );
      const brandIdx = head.indexOf(
        `<link data-turboism-style rel="stylesheet" href="${prefix}turboism-brand.css">`,
      );
      assert.ok(pdocStyleIdx !== -1, `Missing pdoc-theme.css link in ${file}`);
      assert.ok(
        pdocStyleIdx < fontsIdx && fontsIdx < brandIdx,
        `pdoc-theme.css must load before turboism-fonts.css and turboism-brand.css in ${file}`,
      );

      assert.ok(
        html.includes(
          `<script data-turboism-pdoc-search src="${prefix}pdoc-search-ui.js" data-pdoc-root="${prefix}" defer></script>`,
        ),
        `Missing externalized pdoc-search-ui.js tag in ${file}`,
      );
      assert.doesNotMatch(
        html,
        /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?window\.pdocSearch[\s\S]*?<\/script>/i,
      );
      assert.equal((html.match(/data-turboism-pdoc-style/g) || []).length, 1);
      assert.equal((html.match(/data-turboism-pdoc-search/g) || []).length, 1);
    }

    assert.equal(readFileSync(redirectFile, "utf8"), redirectMarkup);

    // Second run must be strictly byte-for-byte idempotent
    assert.equal(run().status, 0);
    assert.equal(readFileSync(pdocCssPath, "utf8"), pdocCss);
    assert.equal(readFileSync(pdocSearchPath, "utf8"), pdocSearchJs);
    assert.equal(readFileSync(redirectFile, "utf8"), redirectMarkup);
    for (const { file } of pages) {
      assert.equal(readFileSync(file, "utf8"), firstSnapshots.get(file));
    }

    // Runtime verification: lazy-load search.js on focus and resolve nested result hrefs via data-pdoc-root
    const listeners = new Map();
    const makeEmitter = () => {
      const map = new Map();
      return {
        addEventListener(type, fn) {
          (map.get(type) ?? map.set(type, new Set()).get(type)).add(fn);
        },
        dispatch(type, ev = {}) {
          for (const fn of [...(map.get(type) ?? [])]) fn(ev);
        },
      };
    };
    const searchBoxEmitter = makeEmitter();
    const searchBox = { value: "", ...searchBoxEmitter };
    let renderedMain = {
      innerHTML: "",
      replaceWith(next) {
        renderedMain = next;
      },
      querySelector() {
        return null;
      },
    };
    const appendedScripts = [];
    const currentScript = {
      getAttribute(name) {
        return name === "data-pdoc-root" ? "../../" : null;
      },
    };
    const mockWindow = {
      location: "https://turboism.dev/docs/python-sdk/turboism/cubism/service.html",
      addEventListener(type, fn) {
        (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn);
      },
      scrollTo() {},
      pdocSearch(term, limit) {
        const res = [
          {
            doc: {
              modulename: "turboism.theme",
              qualname: "ThemeService",
              fullname: "turboism.theme.ThemeService",
              kind: "class",
              doc: "Theme docs",
            },
          },
        ];
        res.totalMatches = 12;
        assert.equal(term, "theme");
        assert.equal(limit, 10);
        return res;
      },
    };
    const mockHistory = {
      replaceState(_s, _t, nextUrl) {
        mockWindow.location = nextUrl;
      },
    };
    const mockDocument = {
      currentScript,
      querySelector(sel) {
        if (sel === "main.pdoc") return renderedMain;
        if (sel === ".pdoc input[type=search]") return searchBox;
        if (sel === "nav.pdoc") return { addEventListener() {} };
        return null;
      },
      getElementsByTagName(tag) {
        if (tag === "head") {
          return [
            {
              appendChild(el) {
                appendedScripts.push(el);
                el.onload?.();
              },
            },
          ];
        }
        return [];
      },
      createElement(tag) {
        return {
          tagName: tag.toUpperCase(),
          classList: { add() {} },
          innerHTML: "",
          replaceWith(next) {
            renderedMain = next;
          },
          querySelector() {
            return null;
          },
        };
      },
    };

    new Function(
      "document",
      "window",
      "history",
      "URL",
      "setTimeout",
      "clearTimeout",
      pdocSearchJs,
    )(
      mockDocument,
      mockWindow,
      mockHistory,
      URL,
      (fn) => {
        fn();
        return 1;
      },
      () => {},
    );

    assert.equal(appendedScripts.length, 0, "search.js must not be fetched before search focus");
    searchBox.dispatch("focus");
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(appendedScripts.length, 1);
    assert.equal(appendedScripts[0].src, "../../search.js");

    searchBox.value = "theme";
    searchBox.dispatch("input");
    assert.ok(renderedMain.innerHTML.includes("12 search results for 'theme'."));
    assert.ok(renderedMain.innerHTML.includes('href="../../turboism/theme.html#ThemeService"'));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("next.config.ts configures Cache-Control headers for static SDK HTML pages while preserving asset cache and noindex rules", () => {
  const nextConfig = readFileSync(path.join(site, "next.config.ts"), "utf8");
  assert.match(
    nextConfig,
    /sdkHtmlCacheHeaders[\s\S]*Cache-Control[\s\S]*public, max-age=300, s-maxage=3600, stale-while-revalidate=86400/,
  );
  for (const source of [
    "/sdk/:path*.html",
    "/api/sdk/:path*.html",
    "/sdk-beta/:path*.html",
    "/api/sdk-beta/:path*.html",
    "/python-sdk/:path*.html",
    "/api/python-sdk/:path*.html",
  ]) {
    assert.ok(
      nextConfig.includes(`source: "${source}"`),
      `Missing static SDK HTML Cache-Control header rule for ${source}`,
    );
  }
  assert.match(
    nextConfig,
    /sdkAssetCacheHeaders[\s\S]*public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800/,
  );
  assert.match(nextConfig, /X-Robots-Tag[\s\S]*noindex, nofollow/);
});
