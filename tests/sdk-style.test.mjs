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
