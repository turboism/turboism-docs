import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { attachMenu } from "./menu.mjs";
import {
  STAR_CACHE_STORAGE_KEY,
  STAR_CACHE_TTL_MS,
  applyGitHubStarsToLink,
  formatGitHubStarCopy,
  formatGitHubStars,
  loadGitHubStars,
  resolveStarEndpoints,
} from "./github-stars.mjs";
import { resolveBrandDocsHref, resolveBrandNavHref } from "./navigation.mjs";
import { renderStaticHeader, staticHeaderScript } from "./static-header.mjs";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
test("approved palette, shared fonts, and identical site navigation", () => {
  const css = read("brand.css"),
    shell = read("shell.tsx"),
    fontsLatin = read("fonts-latin.ts"),
    fontsZh = read("fonts-zh.ts"),
    fontsJa = read("fonts-ja.ts"),
    nav = JSON.parse(read("navigation.json"));
  for (const color of ["#6A5ACD", "#EEE8AA", "#FCFBF7", "#30294B", "#756D89", "#E5E1EE"])
    assert.ok(css.includes(color));
  assert.doesNotMatch(css, /--color-(red|amber|green)-\d+\s*:/);
  assert.ok(css.includes("prefers-reduced-motion"));
  assert.ok(css.includes(".tb-sr-only{"));
  assert.ok(css.includes("--tb-announcement-offset:0px"));
  assert.ok(css.includes(":root:has(.tb-announcement){--tb-announcement-offset:28px}"));
  assert.ok(
    css.includes(
      "html{scroll-padding-top:calc(var(--tb-header-height) + var(--tb-announcement-offset,0px) + 1rem)}",
    ),
  );
  assert.ok(css.includes(".tb-skip-link{"));
  assert.ok(css.includes("z-index:70"));
  assert.ok(css.includes(".tb-footer-legal{"));
  assert.deepEqual(
    nav.links.map(([key]) => key),
    [
      "home",
      "features",
      "docs",
      "sdk",
      "plugins",
      "sponsor",
      "thanks",
      "download",
      "changelog",
      "about",
    ],
  );
  assert.equal(
    nav.links.find(([key]) => key === "changelog")?.[1],
    "https://turboism.dev/changelog",
  );
  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.ok(nav.labels[locale].skipToMain, `missing skipToMain label for ${locale}`);
    assert.ok(nav.labels[locale].language, `missing language label for ${locale}`);
    for (const [key] of nav.links) assert.ok(nav.labels[locale][key]);
    for (const key of [
      "legal",
      "privacy",
      "terms",
      "githubLabel",
      "githubTitle",
      "githubStarSingular",
      "githubStarPlural",
      "githubStarsTitle",
    ]) {
      assert.ok(nav.labels[locale][key], `missing ${key} label for ${locale}`);
    }
    assert.equal(resolveBrandDocsHref(locale), `https://turboism.dev/docs/${locale}`);
    assert.equal(
      resolveBrandNavHref("docs", "https://turboism.dev/docs", locale),
      `https://turboism.dev/docs/${locale}`,
    );
    assert.equal(
      resolveBrandNavHref("changelog", "https://turboism.dev/changelog", locale),
      "https://turboism.dev/changelog",
    );
  }
  assert.equal(resolveBrandDocsHref("invalid"), "https://turboism.dev/docs/en");
  assert.equal(
    resolveBrandDocsHref("ja", "https://turboism.dev/docs/"),
    "https://turboism.dev/docs/ja",
  );
  assert.equal(
    existsSync(new URL("fonts.ts", import.meta.url)),
    false,
    "monolithic brand/fonts.ts must stay split into locale modules",
  );
  for (const token of ["Geist", "Geist_Mono", "Tinos", "latinFontVariables"])
    assert.ok(fontsLatin.includes(token), `fonts-latin.ts must include ${token}`);
  assert.doesNotMatch(fontsLatin, /Noto_Serif_SC|Noto_Serif_JP/);
  for (const token of ["Noto_Serif_SC", "--font-violet-zh", "zhFontVariable"])
    assert.ok(fontsZh.includes(token), `fonts-zh.ts must include ${token}`);
  assert.doesNotMatch(fontsZh, /Noto_Serif_JP|Geist|Tinos/);
  for (const token of ["Noto_Serif_JP", "--font-violet-ja", "jaFontVariable"])
    assert.ok(fontsJa.includes(token), `fonts-ja.ts must include ${token}`);
  assert.doesNotMatch(fontsJa, /Noto_Serif_SC|Geist|Tinos/);
  assert.match(shell, /data-turboism-brand/);
  assert.match(shell, /skipHref = "#main-content"/);
  assert.match(shell, /className="tb-skip-link"/);
  assert.match(shell, /<details/);
  assert.match(shell, /aria-current/);
  assert.match(shell, /attachMenu/);
  assert.match(shell, /contact@turboism\.dev/);
  assert.match(shell, /mailto:/);
  assert.match(shell, /https:\/\/turboism\.dev\/privacy/);
  assert.match(shell, /https:\/\/turboism\.dev\/terms/);
  assert.match(shell, /tb-footer-legal/);
  assert.doesNotMatch(
    shell,
    /tb-tools|非 Live2D 官方出品|给想法一点活动空间|首页设计预览|为创作者而做/,
  );
  assert.ok(read("../app/layout.tsx").includes("@/brand/brand.css"));
});

test("brand footer links meet WCAG 2.2 minimum target size and alignment", () => {
  const css = read("brand.css");
  const footerLinkRule = css.match(/(?:^|\})\.tb-footer a\{([^}]+)\}/)?.[1] ?? "";
  assert.ok(footerLinkRule.includes("display:inline-flex"), "footer links must use inline-flex");
  assert.ok(footerLinkRule.includes("align-items:center"), "footer links must center-align text");
  assert.ok(footerLinkRule.includes("min-height:24px"), "footer links must have min-height:24px");
  assert.ok(footerLinkRule.includes("min-width:24px"), "footer links must have min-width:24px");
  const footerSpanRule = css.match(/(?:^|\})\.tb-footer>div>span\{([^}]+)\}/)?.[1] ?? "";
  assert.ok(
    footerSpanRule.includes("display:inline-flex"),
    "footer copyright span must use inline-flex",
  );
  assert.ok(
    footerSpanRule.includes("align-items:center"),
    "footer copyright span must center-align text",
  );
});

function createMenuFixture({ hasTools = false } = {}) {
  const emitter = () => {
    const map = new Map();
    return {
      addEventListener(type, fn) {
        (map.get(type) ?? map.set(type, new Set()).get(type)).add(fn);
      },
      removeEventListener(type, fn) {
        map.get(type)?.delete(fn);
      },
      dispatch(type, event = {}) {
        for (const fn of [...(map.get(type) ?? [])]) fn(event);
      },
    };
  };
  const media = { ...emitter(), matches: false, query: "" };
  const doc = {
    ...emitter(),
    activeElement: null,
    defaultView: {
      matchMedia(query) {
        media.query = query;
        return media;
      },
    },
  };
  const summary = {
    focused: 0,
    focus() {
      this.focused++;
      doc.activeElement = summary;
    },
    closest() {
      return null;
    },
  };
  const link = {
    closest(sel) {
      return sel === "a[href]" ? link : null;
    },
  };
  const button = {
    closest() {
      return null;
    },
  };
  const outside = {
    closest() {
      return null;
    },
  };
  const panel = {
    contains(node) {
      return node === panel || node === link || node === button;
    },
  };
  const row = {
    querySelector(sel) {
      return sel === ":scope > .tb-tools" && hasTools ? {} : null;
    },
  };
  const details = {
    ...emitter(),
    open: false,
    ownerDocument: doc,
    matches(sel) {
      return sel === "details.tb-menu";
    },
    querySelector(sel) {
      if (sel === ":scope > summary" || sel === "summary") return summary;
      if (sel === ".tb-menu-panel") return panel;
      return null;
    },
    closest(sel) {
      return sel === ".tb-header-row" ? row : null;
    },
    contains(node) {
      return node === details || node === summary || panel.contains(node);
    },
  };
  return { doc, media, details, summary, panel, link, button, outside };
}

test("attachMenu dismisses on Escape with focus restoration, focusout, outside pointerdown, panel link click, and desktop breakpoint", () => {
  const f = createMenuFixture();
  const cleanup = attachMenu(f.details);
  assert.equal(f.media.query, "(min-width: 1200px)");

  // Escape closes and focuses <summary> when focus is inside details.tb-menu
  f.details.open = true;
  f.doc.activeElement = f.link;
  let prevented = false;
  f.doc.dispatch("keydown", {
    key: "Escape",
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(f.details.open, false);
  assert.equal(prevented, true);
  assert.equal(f.summary.focused, 1);

  // Escape closes without moving focus when focus was outside details.tb-menu
  f.details.open = true;
  f.doc.activeElement = f.outside;
  f.doc.dispatch("keydown", { key: "Escape", preventDefault() {} });
  assert.equal(f.details.open, false);
  assert.equal(f.summary.focused, 1);

  // focusout closes only when relatedTarget is non-null and outside details.tb-menu
  f.details.open = true;
  f.details.dispatch("focusout", { relatedTarget: null });
  assert.equal(f.details.open, true);
  f.details.dispatch("focusout", { relatedTarget: f.button });
  assert.equal(f.details.open, true);
  f.details.dispatch("focusout", { relatedTarget: f.outside });
  assert.equal(f.details.open, false);

  // pointerdown closes only when target is outside details.tb-menu
  f.details.open = true;
  f.doc.dispatch("pointerdown", { target: f.summary });
  assert.equal(f.details.open, true);
  f.doc.dispatch("pointerdown", { target: f.outside });
  assert.equal(f.details.open, false);

  // click inside panel closes on navigation link, keeps open on language button
  f.details.open = true;
  f.details.dispatch("click", { target: f.button });
  assert.equal(f.details.open, true);
  f.details.dispatch("click", { target: f.link });
  assert.equal(f.details.open, false);

  // crossing desktop breakpoint closes menu
  f.details.open = true;
  f.media.dispatch("change", { matches: false });
  assert.equal(f.details.open, true);
  f.media.dispatch("change", { matches: true });
  assert.equal(f.details.open, false);

  // cleanup removes all listeners
  cleanup();
  f.details.open = true;
  f.doc.dispatch("keydown", { key: "Escape", preventDefault() {} });
  f.details.dispatch("focusout", { relatedTarget: f.outside });
  f.doc.dispatch("pointerdown", { target: f.outside });
  f.details.dispatch("click", { target: f.link });
  f.media.dispatch("change", { matches: true });
  assert.equal(f.details.open, true);
});

test("staticHeaderScript compiles cleanly and wires attachMenu, localized docs/labels, and GitHub stars", () => {
  const nav = JSON.parse(read("navigation.json"));
  assert.match(staticHeaderScript, /attachMenu/);
  assert.match(staticHeaderScript, /attachGitHubStars/);
  const staticHtml = renderStaticHeader("sdk");
  const skipIdx = staticHtml.indexOf(
    '<a class="tb-skip-link" data-tb-label="skipToMain" href="#main-content">Skip to main content</a>',
  );
  const logoIdx = staticHtml.indexOf('class="tb-logo"');
  assert.ok(skipIdx !== -1, "static header should render localized skip link");
  assert.ok(logoIdx !== -1 && skipIdx < logoIdx, "skip link must precede logo in static header");
  assert.match(
    renderStaticHeader("sdk", "zh"),
    /<a class="tb-skip-link" data-tb-label="skipToMain" href="#main-content">跳至正文内容<\/a>/,
  );
  assert.doesNotMatch(renderStaticHeader("sdk", "en", { skipHref: null }), /tb-skip-link/);
  for (const locale of ["en", "zh", "ja", "ko"]) {
    const html = renderStaticHeader("changelog", locale);
    const text = nav.labels[locale];
    assert.ok(
      html.includes(`data-tb-locale="${locale}"`),
      `${locale}: static header should expose data-tb-locale`,
    );
    assert.ok(
      html.includes(`href="https://turboism.dev/docs/${locale}" data-tb-label="docs"`),
      `${locale}: static header docs link should resolve to /docs/${locale}`,
    );
    assert.ok(
      html.includes(
        `href="https://turboism.dev/changelog" data-tb-label="changelog" aria-current="page">${text.changelog}</a>`,
      ),
      `${locale}: static header should render active changelog link`,
    );
    assert.ok(
      html.includes(`<div class="tb-locale" role="group" aria-label="${text.language}">`),
      `${locale}: static header language group should localize aria-label`,
    );
    assert.ok(
      html.includes(`title="${text.githubTitle}"`),
      `${locale}: static header GitHub link should localize default title`,
    );
    assert.ok(
      html.includes(`<span class="tb-sr-only" data-tb-github-label>${text.githubLabel}</span>`),
      `${locale}: static header GitHub link should localize sr-only label`,
    );
  }
  // The skip link is relabelled by the generic [data-tb-label] loop; a dedicated
  // selector for an attribute the markup never renders is dead code.
  assert.match(staticHeaderScript, /querySelectorAll\('\[data-tb-label\]'\)/);
  assert.doesNotMatch(staticHeaderScript, /data-turboism-skip/);
  const githubLinkMatch = staticHtml.match(/<a\b[^>]*data-tb-github[^>]*>[\s\S]*?<\/a>/);
  assert.ok(githubLinkMatch, "static header should render GitHub link");
  const githubLink = githubLinkMatch[0];
  assert.doesNotMatch(githubLink, /\baria-label=/);
  assert.match(githubLink, /<span class="tb-sr-only" data-tb-github-label>Turboism GitHub<\/span>/);
  assert.match(githubLink, /<span class="tb-github-stars" data-tb-github-stars><\/span>/);
  assert.doesNotMatch(githubLink, /data-tb-github-stars[^>]*aria-hidden/);
  assert.match(githubLink, /<span class="tb-sr-only" data-tb-github-stars-suffix><\/span>/);
  new Function(staticHeaderScript);

  // Verify staticHeaderScript updates docs href, language aria-label, and GitHub star copy on locale switch
  const docsLink = {
    dataset: { tbLabel: "docs" },
    textContent: "Docs",
    attrs: new Map([["href", "https://turboism.dev/docs/en"]]),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const changelogLink = {
    dataset: { tbLabel: "changelog" },
    textContent: "Changelog",
    attrs: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const navNode = {
    attrs: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const localeGroup = {
    attrs: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const summaryNode = {
    attrs: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const ghLabelNode = { textContent: "Turboism GitHub" };
  const ghBadgeNode = { textContent: "28.7k" };
  const ghSuffixNode = { textContent: " stars" };
  const ghLink = {
    attrs: new Map([["data-tb-github-stars-count", "28700"]]),
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    },
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
    querySelector(sel) {
      if (sel === "[data-tb-github-label]") return ghLabelNode;
      if (sel === "[data-tb-github-stars]") return ghBadgeNode;
      if (sel === "[data-tb-github-stars-suffix]") return ghSuffixNode;
      return null;
    },
    closest() {
      return headerNode;
    },
  };
  const langButtons = ["en", "zh", "ja", "ko"].map((value) => {
    const handlers = new Map();
    return {
      dataset: { tbLang: value },
      attrs: new Map(),
      setAttribute(k, v) {
        this.attrs.set(k, v);
      },
      addEventListener(type, fn) {
        handlers.set(type, fn);
      },
      click() {
        handlers.get("click")?.();
      },
    };
  });
  const headerNode = {
    lang: "en",
    attrs: new Map([["data-tb-locale", "en"]]),
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    },
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
    matches() {
      return false;
    },
    querySelector(sel) {
      if (sel === "summary") return summaryNode;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === "[data-tb-label]") return [docsLink, changelogLink];
      if (sel === '[data-tb-label="docs"]') return [docsLink];
      if (sel === "nav") return [navNode];
      if (sel === ".tb-locale") return [localeGroup];
      if (sel === "[data-tb-github]") return [ghLink];
      if (sel === "[data-tb-lang]") return langButtons;
      return [];
    },
  };
  const mockDocument = {
    cookie: "",
    querySelector(sel) {
      return sel === "[data-turboism-nav]" ? headerNode : null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
  };
  const mockWindow = {
    location: { hostname: "turboism.dev", protocol: "https:", pathname: "/sdk/index.html" },
    dispatchEvent() {},
  };
  new Function("document", "window", "localStorage", "fetch", staticHeaderScript)(
    mockDocument,
    mockWindow,
    null,
    undefined,
  );
  for (const [idx, locale] of ["en", "zh", "ja", "ko"].entries()) {
    langButtons[idx].click();
    const expected = nav.labels[locale];
    assert.equal(headerNode.getAttribute("data-tb-locale"), locale);
    assert.equal(docsLink.attrs.get("href"), `https://turboism.dev/docs/${locale}`);
    assert.equal(changelogLink.textContent, expected.changelog);
    assert.equal(localeGroup.attrs.get("aria-label"), expected.language);
    assert.equal(ghLabelNode.textContent, expected.githubLabel);
    assert.equal(ghSuffixNode.textContent, ` ${expected.githubStarPlural}`);
    assert.equal(ghLink.attrs.get("title"), formatGitHubStarCopy(28700, expected, locale).title);
  }

  const shell = read("shell.tsx");
  const reactGitHubMatch = shell.match(
    /function BrandGitHubLink[\s\S]*?\r?\n\}(?=\r?\nexport function BrandSocials)/,
  );
  assert.ok(reactGitHubMatch, "shell.tsx should define BrandGitHubLink");
  const reactGitHub = reactGitHubMatch[0];
  assert.doesNotMatch(reactGitHub, /\baria-label=/);
  assert.match(reactGitHub, /data-tb-github-label=""/);
  assert.match(reactGitHub, /\{text\.githubLabel\}/);
  assert.match(reactGitHub, /data-tb-github-stars-suffix=""/);
  assert.doesNotMatch(reactGitHub, /tb-github-stars[^>]*aria-hidden/);
  assert.doesNotMatch(shell, /aria-label="Language"/);
});

test("renderStaticHeader supports channel overrides without mutating navigation.json and preserves docsSuffix in staticHeaderScript", () => {
  const betaHtml = renderStaticHeader(null, "en", {
    skipHref: null,
    docsSuffix: "/beta",
  });
  assert.doesNotMatch(betaHtml, /aria-current="page"/);
  assert.ok(
    betaHtml.includes('data-tb-docs-suffix="/beta"'),
    "beta header should expose data-tb-docs-suffix",
  );
  assert.ok(
    betaHtml.includes('href="https://turboism.dev/docs/en/beta" data-tb-label="docs"'),
    "beta header docs link should include /beta suffix",
  );
  assert.ok(
    betaHtml.includes('href="https://turboism.dev/sdk/index.html" data-tb-label="sdk">SDK</a>'),
    "beta header sdk link should not carry aria-current=page",
  );

  const overriddenHtml = renderStaticHeader("sdk", "zh", {
    skipHref: null,
    linkOverrides: {
      docs: "https://turboism.dev/docs/zh/beta",
      sdk: "https://turboism.dev/docs/sdk-beta/index.html",
    },
  });
  assert.ok(
    overriddenHtml.includes('href="https://turboism.dev/docs/zh/beta" data-tb-label="docs"'),
  );
  assert.ok(
    overriddenHtml.includes(
      'href="https://turboism.dev/docs/sdk-beta/index.html" data-tb-label="sdk" aria-current="page"',
    ),
  );

  // staticHeaderScript should preserve data-tb-docs-suffix when switching locales
  const docsLink = {
    dataset: { tbLabel: "docs" },
    textContent: "Docs",
    attrs: new Map([["href", "https://turboism.dev/docs/en/beta"]]),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };
  const langButtons = ["en", "zh", "ja", "ko"].map((value) => {
    const handlers = new Map();
    return {
      dataset: { tbLang: value },
      attrs: new Map(),
      setAttribute(k, v) {
        this.attrs.set(k, v);
      },
      addEventListener(type, fn) {
        handlers.set(type, fn);
      },
      click() {
        handlers.get("click")?.();
      },
    };
  });
  const headerNode = {
    lang: "en",
    attrs: new Map([
      ["data-tb-locale", "en"],
      ["data-tb-docs-suffix", "/beta"],
    ]),
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    },
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
    matches() {
      return false;
    },
    querySelector() {
      return null;
    },
    querySelectorAll(sel) {
      if (sel === "[data-tb-label]") return [docsLink];
      if (sel === '[data-tb-label="docs"]') return [docsLink];
      if (sel === "[data-tb-lang]") return langButtons;
      return [];
    },
  };
  const dispatched = [];
  new Function("document", "window", "localStorage", "fetch", staticHeaderScript)(
    {
      cookie: "",
      querySelector: (sel) => (sel === "[data-turboism-nav]" ? headerNode : null),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    {
      location: {
        hostname: "turboism.dev",
        protocol: "https:",
        pathname: "/docs/sdk-beta/index.html",
      },
      dispatchEvent(ev) {
        dispatched.push(ev);
      },
    },
    null,
    undefined,
  );
  for (const [idx, locale] of ["en", "zh", "ja", "ko"].entries()) {
    langButtons[idx].click();
    assert.equal(docsLink.attrs.get("href"), `https://turboism.dev/docs/${locale}/beta`);
  }
  assert.ok(
    dispatched.some((ev) => ev?.type === "turboism:locale-change" && ev?.detail?.locale === "ko"),
    "staticHeaderScript should dispatch turboism:locale-change event",
  );
});

test("formatGitHubStars formats exact and compact star counts", () => {
  assert.equal(formatGitHubStars(0), "0");
  assert.equal(formatGitHubStars(20), "20");
  assert.equal(formatGitHubStars(999), "999");
  assert.equal(formatGitHubStars(1000), "1k");
  assert.equal(formatGitHubStars(1250), "1.3k");
  assert.equal(formatGitHubStars(28700), "28.7k");
  assert.equal(formatGitHubStars(105000), "105k");
  assert.equal(formatGitHubStars(1200000), "1.2m");
  assert.equal(formatGitHubStars(-1), "");
});

test("loadGitHubStars uses fresh cache, falls back across endpoints, and updates DOM links", async () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
  const calls = [];
  const updates = [];
  let canceled = 0;
  const now = 1_700_000_000_000;
  const fetcher = async (url) => {
    calls.push(url);
    if (url.includes("turboism.dev")) {
      return {
        ok: false,
        status: 503,
        body: {
          cancel() {
            canceled++;
            return Promise.resolve();
          },
        },
      };
    }
    return Response.json({ stargazers_count: 28700 });
  };

  const first = await loadGitHubStars({
    storage,
    fetcher,
    locationOrigin: "https://docs.turboism.dev",
    nowMs: now,
    onUpdate: (count) => updates.push(count),
  });
  assert.equal(first, 28700);
  assert.equal(canceled, 1);
  assert.deepEqual(calls, resolveStarEndpoints("https://docs.turboism.dev"));
  assert.deepEqual(updates, [28700]);
  assert.ok(store.has(STAR_CACHE_STORAGE_KEY));

  // Fresh cache avoids network requests.
  const second = await loadGitHubStars({
    storage,
    fetcher: async () => {
      throw new Error("should not fetch while fresh");
    },
    nowMs: now + 60_000,
  });
  assert.equal(second, 28700);

  // Stale cache emits cached value immediately and refreshes in the background.
  const staleUpdates = [];
  const refreshed = await loadGitHubStars({
    storage,
    fetcher: async () => Response.json({ stars: 28900 }),
    endpoints: ["/api/github-stars"],
    nowMs: now + STAR_CACHE_TTL_MS + 1000,
    onUpdate: (count) => staleUpdates.push(count),
  });
  assert.equal(refreshed, 28900);
  assert.deepEqual(staleUpdates, [28700, 28900]);

  const attrs = new Map();
  const badge = { textContent: "" };
  const suffix = { textContent: "" };
  const link = {
    querySelector: (sel) => {
      if (sel === "[data-tb-github-stars]") return badge;
      if (sel === "[data-tb-github-stars-suffix]") return suffix;
      return null;
    },
    setAttribute: (k, v) => attrs.set(k, v),
  };
  applyGitHubStarsToLink(link, 28700);
  assert.equal(badge.textContent, "28.7k");
  assert.equal(suffix.textContent, " stars");
  assert.equal(attrs.get("data-tb-github-stars-count"), "28700");
  assert.equal(attrs.get("data-stars-loaded"), "true");
  assert.equal(attrs.has("aria-label"), false);
  assert.equal(attrs.get("title"), "GitHub (28,700 stars)");

  applyGitHubStarsToLink(link, 1);
  assert.equal(badge.textContent, "1");
  assert.equal(suffix.textContent, " star");
  assert.equal(attrs.has("aria-label"), false);
  assert.equal(attrs.get("title"), "GitHub (1 star)");

  const nav = JSON.parse(read("navigation.json"));
  applyGitHubStarsToLink(link, 28700, nav.labels.zh, "zh");
  assert.equal(suffix.textContent, " 个星标");
  assert.equal(attrs.get("title"), "GitHub（28,700 个星标）");

  applyGitHubStarsToLink(link, 28700, nav.labels.ja, "ja");
  assert.equal(suffix.textContent, " スター");
  assert.equal(attrs.get("title"), "GitHub（28,700 スター）");

  applyGitHubStarsToLink(link, 28700, nav.labels.ko, "ko");
  assert.equal(suffix.textContent, " 스타");
  assert.equal(attrs.get("title"), "GitHub (28,700 스타)");
});

test("AnnouncementBanner keeps clear button semantics, static fixed-overlay styles, and zero-CLS layout", () => {
  const banner = read("announcement-banner.tsx");
  const css = read("brand.css");
  const sharedLayout = read("../components/docs-language-layout.tsx");
  const langLayout = read("../app/[lang]/layout.tsx");

  // Action button uses dynamic localized pause/resume labels without conflicting aria-pressed state.
  assert.match(banner, /type="button"/);
  assert.doesNotMatch(banner, /aria-pressed/);
  assert.match(banner, /aria-label=\{toggleLabel\}/);
  assert.match(banner, /title=\{toggleLabel\}/);
  assert.match(banner, /data-paused=\{paused\}/);

  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.match(
      banner,
      new RegExp(
        `${locale}:\\s*\\{\\s*pause:\\s*["'][^"']+["'],\\s*resume:\\s*["'][^"']+["']\\s*\\}`,
      ),
    );
  }

  // Button must live outside the role="status" container so toggling does not re-announce the banner text.
  const statusIdx = banner.indexOf('className="tb-announcement-viewport" role="status"');
  const statusCloseIdx = banner.indexOf("</div>", statusIdx);
  const buttonIdx = banner.indexOf("<button", statusIdx);
  assert.ok(statusIdx > -1, 'role="status" must be on the viewport container');
  assert.ok(
    statusCloseIdx > statusIdx && buttonIdx > statusCloseIdx,
    'pause button must be outside the role="status" live region',
  );

  // Styles are migrated out of the component into brand/brand.css as a fixed overlay without body:has() CLS.
  assert.doesNotMatch(banner, /<style>/);
  assert.doesNotMatch(banner, /body:has\(\.tb-announcement\)/);
  assert.doesNotMatch(banner, /--tb-announcement-height/);
  assert.doesNotMatch(banner, /getBoundingClientRect/);
  assert.doesNotMatch(css, /body:has\(\.tb-announcement\)/);
  assert.match(banner, /--tb-announcement-offset/);
  assert.ok(css.includes("--tb-announcement-offset:0px"));
  assert.ok(css.includes(":root:has(.tb-announcement){--tb-announcement-offset:28px}"));

  assert.match(
    css,
    /\.tb-announcement\{position:fixed;top:var\(--tb-header-height,5rem\);left:0;right:0;z-index:55;/,
  );
  assert.match(css, /\.tb-announcement\[data-paused=true\] \.tb-announcement-toggle/);
  assert.match(css, /\.tb-announcement\[data-paused=true\] \.tb-announcement-track/);
  assert.match(css, /animation-play-state:paused/);
  assert.match(css, /\.tb-announcement-toggle:focus-visible\{outline:/);

  // Reduced-motion mode wraps text cleanly without unfocusable horizontal overflow.
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.tb-announcement,/);
  assert.doesNotMatch(css, /overflow-x:\s*auto/);
  assert.match(css, /height:auto;min-height:28px;padding:6px 16px/);
  assert.match(css, /white-space:normal;overflow-wrap:anywhere/);
  assert.match(css, /padding:6px 12px/);
  assert.match(css, /animation:none/);
  assert.match(css, /\.tb-announcement-toggle\{display:none\}/);

  // Docs shared language layout passes locale explicitly so AnnouncementBanner skips MutationObserver.
  assert.match(sharedLayout, /<AnnouncementBanner\s+locale=\{lang\}\s*\/>/);
  assert.match(langLayout, /<DocsLanguageLayout\b/);
});

function loadAnnouncementBannerModule(reactMock = {}) {
  const require = createRequire(new URL("../package.json", import.meta.url));
  const ts = require("typescript");
  const source = read("announcement-banner.tsx");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  const customRequire = (id) => {
    if (id === "react") return reactMock;
    if (id === "react/jsx-runtime") {
      return {
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
        Fragment: Symbol.for("react.fragment"),
      };
    }
    return require(id);
  };
  new Function("require", "module", "exports", transpiled)(customRequire, mod, mod.exports);
  return mod.exports;
}

test("AnnouncementBanner caches non-empty and empty responses with TTL, refreshes stale cache, deduplicates concurrent fetches, and tolerates restricted storage", async () => {
  const mod = loadAnnouncementBannerModule();
  const {
    ANNOUNCEMENT_CACHE_STORAGE_KEY,
    ANNOUNCEMENT_CACHE_TTL_MS,
    loadAnnouncement,
    resetAnnouncementCache,
  } = mod;

  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
  const now = 1_700_000_000_000;
  let fetchCalls = 0;

  // First load fetches and writes localStorage + memory cache.
  resetAnnouncementCache();
  const first = await loadAnnouncement({
    storage,
    fetcher: async () => {
      fetchCalls++;
      return new Response("en: Scheduled maintenance\nzh: 计划维护", {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    },
    nowMs: now,
  });
  assert.equal(first, "en: Scheduled maintenance\nzh: 计划维护");
  assert.equal(fetchCalls, 1);
  assert.ok(store.has(ANNOUNCEMENT_CACHE_STORAGE_KEY));

  // Fresh cache hit (both memory and localStorage after memory reset) avoids network fetch.
  const second = await loadAnnouncement({
    storage,
    fetcher: async () => {
      throw new Error("should not fetch while memory cache is fresh");
    },
    nowMs: now + 60_000,
  });
  assert.equal(second, first);

  resetAnnouncementCache();
  const third = await loadAnnouncement({
    storage,
    fetcher: async () => {
      throw new Error("should not fetch while localStorage cache is fresh");
    },
    nowMs: now + 60_000,
  });
  assert.equal(third, first);

  // Stale cache emits cached text immediately and refreshes in background.
  const staleUpdates = [];
  const refreshed = await loadAnnouncement({
    storage,
    fetcher: async () => {
      fetchCalls++;
      return new Response("en: Updated notice", {
        status: 200,
        headers: { "content-type": "text/plain" },
      });
    },
    nowMs: now + ANNOUNCEMENT_CACHE_TTL_MS + 1000,
    onUpdate: (value) => staleUpdates.push(value),
  });
  assert.equal(refreshed, "en: Updated notice");
  assert.deepEqual(staleUpdates, [first, "en: Updated notice"]);
  assert.equal(fetchCalls, 2);

  // Empty announcement response is also cached with timestamp so subsequent mounts skip fetch.
  resetAnnouncementCache();
  store.clear();
  const emptyFirst = await loadAnnouncement({
    storage,
    fetcher: async () => {
      fetchCalls++;
      return new Response("", {
        status: 200,
        headers: { "content-type": "text/plain" },
      });
    },
    nowMs: now,
  });
  assert.equal(emptyFirst, "");
  assert.equal(fetchCalls, 3);
  resetAnnouncementCache();
  const emptySecond = await loadAnnouncement({
    storage,
    fetcher: async () => {
      throw new Error("should not refetch cached empty announcement");
    },
    nowMs: now + 60_000,
  });
  assert.equal(emptySecond, "");

  // Concurrent loads deduplicate into a single in-flight fetch.
  resetAnnouncementCache();
  store.clear();
  const originalFetch = globalThis.fetch;
  let concurrentFetches = 0;
  let resolveFetch;
  globalThis.fetch = () => {
    concurrentFetches++;
    return new Promise((resolve) => {
      resolveFetch = resolve;
    });
  };
  try {
    const p1 = loadAnnouncement({ storage, nowMs: now });
    const p2 = loadAnnouncement({ storage, nowMs: now });
    const p3 = loadAnnouncement({ storage, nowMs: now });
    assert.equal(concurrentFetches, 1, "concurrent calls must share one in-flight fetch");
    resolveFetch(
      new Response("en: Shared response", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );
    const results = await Promise.all([p1, p2, p3]);
    assert.deepEqual(results, [
      "en: Shared response",
      "en: Shared response",
      "en: Shared response",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Restricted storage throwing SecurityError falls back safely to module memory cache.
  resetAnnouncementCache();
  const throwingStorage = {
    getItem() {
      throw new Error("SecurityError: storage disabled");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
  };
  let restrictedFetches = 0;
  const r1 = await loadAnnouncement({
    storage: throwingStorage,
    fetcher: async () => {
      restrictedFetches++;
      return new Response("en: Memory fallback", {
        status: 200,
        headers: { "content-type": "text/plain" },
      });
    },
    nowMs: now,
  });
  const r2 = await loadAnnouncement({
    storage: throwingStorage,
    fetcher: async () => {
      throw new Error("should hit module memory cache when localStorage is unavailable");
    },
    nowMs: now + 1000,
  });
  assert.equal(r1, "en: Memory fallback");
  assert.equal(r2, "en: Memory fallback");
  assert.equal(restrictedFetches, 1);
});

test("AnnouncementBanner skips MutationObserver when locale prop is provided and coalesces ResizeObserver measurements with requestAnimationFrame", () => {
  let stateIndex = 0;
  const states = [];
  const effects = [];
  const refs = [];
  let refIndex = 0;

  const reactMock = {
    useState(initial) {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
        },
      ];
    },
    useEffect(fn) {
      effects.push(fn);
    },
    useRef(initial) {
      const idx = refIndex++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
  };

  const { AnnouncementBanner, resetAnnouncementCache } = loadAnnouncementBannerModule(reactMock);
  resetAnnouncementCache();

  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origMutationObserver = globalThis.MutationObserver;
  const origResizeObserver = globalThis.ResizeObserver;
  const origLocalStorage = globalThis.localStorage;

  let mutationObserverCount = 0;
  let resizeCallback = null;
  let rafQueue = [];
  let nextRafId = 1;
  let canceledRafIds = [];

  globalThis.document = { documentElement: { lang: "en" } };
  globalThis.window = {
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame(id) {
      canceledRafIds.push(id);
      rafQueue = rafQueue.filter((item) => item.id !== id);
    },
  };
  globalThis.MutationObserver = class {
    constructor() {
      mutationObserverCount++;
    }
    observe() {}
    disconnect() {}
  };
  globalThis.ResizeObserver = class {
    constructor(cb) {
      resizeCallback = cb;
    }
    observe(target) {
      resizeCallback?.([{ target, borderBoxSize: [{ blockSize: target?.offsetHeight ?? 28 }] }]);
    }
    disconnect() {}
  };
  globalThis.localStorage = {
    getItem: () =>
      JSON.stringify({
        raw: "en: Long banner announcement text\nzh: 中文公告内容",
        fetchedAt: Date.now(),
      }),
    setItem() {},
  };

  try {
    // Render with explicit locale="zh": MutationObserver must NOT be created.
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    AnnouncementBanner({ locale: "zh" });
    const cleanups1 = effects.map((fn) => fn());
    assert.equal(mutationObserverCount, 0, "explicit locale prop must skip MutationObserver");

    // Re-render now that raw state was populated synchronously from fresh localStorage cache.
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    refs[0] = { current: { clientWidth: 100, dataset: { scroll: "false" } } };
    refs[1] = { current: { offsetWidth: 300 } };
    const tree = AnnouncementBanner({ locale: "zh" });
    assert.ok(tree, "banner should render when cached text is available");
    const cleanups2 = effects.map((fn) => fn());
    assert.equal(mutationObserverCount, 0, "explicit locale prop must still skip MutationObserver");
    assert.equal(rafQueue.length, 1, "initial measurement should schedule one rAF");

    // Burst of ResizeObserver callbacks before frame runs must coalesce into the pending rAF.
    resizeCallback();
    resizeCallback();
    resizeCallback();
    assert.equal(rafQueue.length, 1, "ResizeObserver burst must coalesce into one rAF");

    // Flush the rAF and verify scroll state updated.
    const { cb } = rafQueue.shift();
    cb();
    assert.equal(states[2], true, "scroll state should become true when item overflows container");

    // Schedule another frame and verify cleanup cancels it.
    resizeCallback();
    assert.equal(rafQueue.length, 1);
    for (const cleanup of [...cleanups2, ...cleanups1]) cleanup?.();
    assert.equal(canceledRafIds.length, 1, "effect cleanup must cancel pending rAF");

    // Render without locale prop: MutationObserver fallback must be attached.
    states.length = 0;
    refs.length = 0;
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    AnnouncementBanner();
    const cleanups3 = effects.map((fn) => fn());
    assert.equal(
      mutationObserverCount,
      1,
      "omitting locale prop must retain MutationObserver fallback",
    );
    for (const cleanup of cleanups3) cleanup?.();
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.MutationObserver = origMutationObserver;
    globalThis.ResizeObserver = origResizeObserver;
    globalThis.localStorage = origLocalStorage;
  }
});

test("AnnouncementBanner syncs --tb-announcement-offset across motion modes, deduplicates writes, and cleans up on unmount or empty text", () => {
  let stateIndex = 0;
  const states = [];
  const effects = [];
  const refs = [];
  let refIndex = 0;

  const reactMock = {
    useState(initial) {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
        },
      ];
    },
    useEffect(fn) {
      effects.push(fn);
    },
    useRef(initial) {
      const idx = refIndex++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
  };

  const { AnnouncementBanner, resetAnnouncementCache } = loadAnnouncementBannerModule(reactMock);
  resetAnnouncementCache();

  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origResizeObserver = globalThis.ResizeObserver;
  const origLocalStorage = globalThis.localStorage;

  const setCalls = [];
  const removeCalls = [];
  let resizeCallback = null;
  let motionChangeCallback = null;
  let reducedMotion = false;
  let rafQueue = [];
  let nextRafId = 1;

  globalThis.document = {
    documentElement: {
      lang: "en",
      style: {
        setProperty(name, value) {
          setCalls.push([name, value]);
        },
        removeProperty(name) {
          removeCalls.push(name);
        },
      },
    },
  };
  globalThis.window = {
    matchMedia: () => ({
      get matches() {
        return reducedMotion;
      },
      addEventListener(event, cb) {
        if (event === "change") motionChangeCallback = cb;
      },
      removeEventListener(event, cb) {
        if (event === "change" && motionChangeCallback === cb) motionChangeCallback = null;
      },
    }),
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    },
  };
  globalThis.ResizeObserver = class {
    constructor(cb) {
      resizeCallback = cb;
    }
    observe(target) {
      resizeCallback?.([{ target, borderBoxSize: [{ blockSize: target?.offsetHeight ?? 28 }] }]);
    }
    disconnect() {}
  };
  globalThis.localStorage = {
    getItem: () =>
      JSON.stringify({
        raw: "en: Scheduled maintenance across all regions this weekend",
        fetchedAt: Date.now(),
      }),
    setItem() {},
  };

  const flushRaf = () => {
    while (rafQueue.length > 0) {
      const { cb } = rafQueue.shift();
      cb();
    }
  };

  try {
    // First render with empty raw removes any stale inline offset.
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    AnnouncementBanner({ locale: "en" });
    const cleanups1 = effects.map((fn) => fn());
    assert.deepEqual(removeCalls, ["--tb-announcement-offset"]);

    // Second render with cached announcement text syncs single-line offset (28px).
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    const rootEl = { clientWidth: 360, offsetHeight: 28, dataset: { scroll: "false" } };
    refs[0] = { current: rootEl };
    refs[1] = { current: { offsetWidth: 500 } };
    AnnouncementBanner({ locale: "en" });
    const cleanups2 = effects.map((fn) => fn());
    flushRaf();
    assert.deepEqual(setCalls, [["--tb-announcement-offset", "28px"]]);

    // Repeating same borderBoxSize height does not trigger redundant style writes.
    resizeCallback([{ borderBoxSize: [{ blockSize: 28 }] }]);
    flushRaf();
    assert.equal(setCalls.length, 1, "identical offset height should not rewrite CSS variable");

    // Reduced-motion wrapping expands banner height to 65px and still syncs --tb-announcement-offset.
    reducedMotion = true;
    rootEl.offsetHeight = 65;
    motionChangeCallback({});
    flushRaf();
    assert.deepEqual(setCalls, [
      ["--tb-announcement-offset", "28px"],
      ["--tb-announcement-offset", "65px"],
    ]);
    assert.equal(states[2], false, "reduced motion should disable marquee scroll");

    // ResizeObserver fractional borderBoxSize rounds up via Math.ceil.
    resizeCallback([{ borderBoxSize: [{ blockSize: 64.2 }] }]);
    flushRaf();
    assert.equal(setCalls.length, 2, "64.2 rounds to 65px so write is deduplicated");

    resizeCallback([{ borderBoxSize: [{ blockSize: 72.1 }] }]);
    flushRaf();
    assert.deepEqual(setCalls[2], ["--tb-announcement-offset", "73px"]);

    // Cleanup removes inline --tb-announcement-offset.
    const removesBeforeCleanup = removeCalls.length;
    for (const cleanup of [...cleanups2, ...cleanups1]) cleanup?.();
    assert.equal(removeCalls.length, removesBeforeCleanup + 1);
    assert.equal(removeCalls[removeCalls.length - 1], "--tb-announcement-offset");
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.ResizeObserver = origResizeObserver;
    globalThis.localStorage = origLocalStorage;
  }
});

test("AnnouncementBanner reads all layout geometry before writing --tb-announcement-offset and avoids duplicate mount measurement", () => {
  let stateIndex = 0;
  const states = [];
  const effects = [];
  const refs = [];
  let refIndex = 0;

  const reactMock = {
    useState(initial) {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
        },
      ];
    },
    useEffect(fn) {
      effects.push(fn);
    },
    useRef(initial) {
      const idx = refIndex++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
  };

  const { AnnouncementBanner, resetAnnouncementCache } = loadAnnouncementBannerModule(reactMock);
  resetAnnouncementCache();

  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origResizeObserver = globalThis.ResizeObserver;
  const origLocalStorage = globalThis.localStorage;

  const ops = [];
  let resizeCallback = null;
  let motionChangeCallback = null;
  let reducedMotion = false;
  let observeCalls = 0;
  let rafScheduledCount = 0;
  let rafQueue = [];
  let nextRafId = 1;
  let currentHeight = 28;

  globalThis.document = {
    documentElement: {
      lang: "en",
      style: {
        setProperty(name, value) {
          ops.push(`write:${name}=${value}`);
        },
        removeProperty(name) {
          ops.push(`remove:${name}`);
        },
      },
    },
  };
  globalThis.window = {
    matchMedia: () => ({
      get matches() {
        return reducedMotion;
      },
      addEventListener(event, cb) {
        if (event === "change") motionChangeCallback = cb;
      },
      removeEventListener(event, cb) {
        if (event === "change" && motionChangeCallback === cb) motionChangeCallback = null;
      },
    }),
    requestAnimationFrame(cb) {
      rafScheduledCount++;
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    },
  };
  globalThis.ResizeObserver = class {
    constructor(cb) {
      resizeCallback = cb;
    }
    observe(target) {
      observeCalls++;
      resizeCallback?.([{ target, borderBoxSize: [{ blockSize: currentHeight }] }]);
    }
    disconnect() {}
  };
  globalThis.localStorage = {
    getItem: () =>
      JSON.stringify({
        raw: "en: Scheduled maintenance across all regions this weekend",
        fetchedAt: Date.now(),
      }),
    setItem() {},
  };

  const flushRaf = () => {
    while (rafQueue.length > 0) {
      const { cb } = rafQueue.shift();
      cb();
    }
  };

  try {
    // Initial render hydrates cached announcement text.
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    AnnouncementBanner({ locale: "en" });
    const cleanups1 = effects.map((fn) => fn());

    // Mount with cached text: ResizeObserver should drive a single initial measurement.
    ops.length = 0;
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    const rootEl = {
      dataset: { scroll: "false" },
      get offsetHeight() {
        ops.push("read:offsetHeight");
        return currentHeight;
      },
      get clientWidth() {
        ops.push("read:clientWidth");
        return 320;
      },
    };
    const itemEl = {
      get offsetWidth() {
        ops.push("read:offsetWidth");
        return 480;
      },
    };
    refs[0] = { current: rootEl };
    refs[1] = { current: itemEl };

    AnnouncementBanner({ locale: "en" });
    const cleanups2 = effects.map((fn) => fn());
    assert.equal(observeCalls, 1, "ResizeObserver.observe must be called once on mount");
    assert.equal(
      rafScheduledCount,
      1,
      "mount with ResizeObserver must schedule only one initial rAF",
    );

    flushRaf();
    assert.deepEqual(
      ops,
      ["read:offsetWidth", "read:clientWidth", "write:--tb-announcement-offset=28px"],
      "borderBoxSize measurement must read widths before writing --tb-announcement-offset and skip el.offsetHeight",
    );

    // Fallback path when ResizeObserver entry lacks borderBoxSize: el.offsetHeight + widths must all precede write.
    ops.length = 0;
    currentHeight = 40;
    resizeCallback([{}]);
    flushRaf();
    assert.deepEqual(
      ops,
      [
        "read:offsetHeight",
        "read:offsetWidth",
        "read:clientWidth",
        "write:--tb-announcement-offset=40px",
      ],
      "fallback height measurement must complete all DOM reads before writing --tb-announcement-offset",
    );

    // Dynamic prefers-reduced-motion toggle reads fallback el.offsetHeight before writing and skips width reads.
    ops.length = 0;
    reducedMotion = true;
    currentHeight = 64;
    motionChangeCallback({});
    flushRaf();
    assert.deepEqual(
      ops,
      ["read:offsetHeight", "write:--tb-announcement-offset=64px"],
      "reduced-motion change must read el.offsetHeight before writing --tb-announcement-offset",
    );
    assert.equal(states[2], false, "reduced motion should disable marquee scroll");

    for (const cleanup of [...cleanups2, ...cleanups1]) cleanup?.();
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.ResizeObserver = origResizeObserver;
    globalThis.localStorage = origLocalStorage;
  }
});

test("AnnouncementBanner falls back to scheduleMeasure when ResizeObserver is unavailable", () => {
  let stateIndex = 0;
  const states = [];
  const effects = [];
  const refs = [];
  let refIndex = 0;

  const reactMock = {
    useState(initial) {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
        },
      ];
    },
    useEffect(fn) {
      effects.push(fn);
    },
    useRef(initial) {
      const idx = refIndex++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
  };

  const { AnnouncementBanner, resetAnnouncementCache } = loadAnnouncementBannerModule(reactMock);
  resetAnnouncementCache();

  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origResizeObserver = globalThis.ResizeObserver;
  const origLocalStorage = globalThis.localStorage;

  const ops = [];
  let rafQueue = [];
  let nextRafId = 1;

  globalThis.document = {
    documentElement: {
      lang: "en",
      style: {
        setProperty(name, value) {
          ops.push(`write:${name}=${value}`);
        },
        removeProperty(name) {
          ops.push(`remove:${name}`);
        },
      },
    },
  };
  globalThis.window = {
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    },
  };
  globalThis.ResizeObserver = undefined;
  globalThis.localStorage = {
    getItem: () =>
      JSON.stringify({
        raw: "en: Scheduled maintenance across all regions this weekend",
        fetchedAt: Date.now(),
      }),
    setItem() {},
  };

  try {
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    AnnouncementBanner({ locale: "en" });
    const cleanups1 = effects.map((fn) => fn());

    ops.length = 0;
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    refs[0] = {
      current: {
        dataset: { scroll: "false" },
        get offsetHeight() {
          ops.push("read:offsetHeight");
          return 30;
        },
        get clientWidth() {
          ops.push("read:clientWidth");
          return 240;
        },
      },
    };
    refs[1] = {
      current: {
        get offsetWidth() {
          ops.push("read:offsetWidth");
          return 420;
        },
      },
    };

    AnnouncementBanner({ locale: "en" });
    const cleanups2 = effects.map((fn) => fn());
    assert.equal(
      rafQueue.length,
      1,
      "environment without ResizeObserver must fall back to scheduleMeasure()",
    );

    while (rafQueue.length > 0) {
      const { cb } = rafQueue.shift();
      cb();
    }
    assert.deepEqual(
      ops,
      [
        "read:offsetHeight",
        "read:offsetWidth",
        "read:clientWidth",
        "write:--tb-announcement-offset=30px",
      ],
      "ResizeObserver fallback must read all layout properties before writing --tb-announcement-offset",
    );
    assert.equal(
      states[2],
      true,
      "scroll state should still compute accurately without ResizeObserver",
    );

    for (const cleanup of [...cleanups2, ...cleanups1]) cleanup?.();
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.ResizeObserver = origResizeObserver;
    globalThis.localStorage = origLocalStorage;
  }
});
