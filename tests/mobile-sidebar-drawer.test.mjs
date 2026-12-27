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

function loadAccessibleDocsLayoutModule() {
  const source = readRepoFile("components/accessible-docs-layout.tsx");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const customRequire = (id) => {
    if (id === "next/navigation") {
      return { usePathname: () => "/en/introduction" };
    }
    if (id === "fumadocs-ui/layouts/docs") {
      return { DocsLayout: () => null };
    }
    if (id === "fumadocs-ui/layouts/docs/slots/sidebar") {
      return {
        Sidebar: () => null,
        SidebarProvider: ({ children }) => children,
        SidebarTrigger: () => null,
        useSidebar: () => ({ open: false, setOpen: () => {}, mode: "full", collapsed: false }),
      };
    }
    return require(id);
  };

  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", transpiled);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

class MockElement {
  constructor(tagName, ownerDocument, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.attributes = new Map();
    this.children = [];
    this.parentElement = null;
    this.hidden = false;
    this.inert = false;
    this.isConnected = true;

    for (const [key, value] of Object.entries(attrs)) {
      if (key === "hidden") {
        this.hidden = Boolean(value);
      } else if (key === "inert") {
        this.inert = Boolean(value);
        if (value) this.attributes.set("inert", "");
      } else {
        this.attributes.set(key, String(value));
      }
    }
  }

  appendChild(child) {
    child.parentElement = this;
    child.ownerDocument = this.ownerDocument;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parentElement = null;
      child.isConnected = false;
    }
    return child;
  }

  get previousElementSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx > 0 ? this.parentElement.children[idx - 1] : null;
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "inert") this.inert = true;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === "inert") this.inert = false;
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  contains(node) {
    if (!node) return false;
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matches(selector) {
    return selector.split(",").some((part) => matchesSimpleSelector(this, part.trim()));
  }

  closest(selector) {
    if (this.matches(selector)) return this;
    let cur = this.parentElement;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const results = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (matchesComplexSelector(child, selector)) {
          results.push(child);
        }
        visit(child);
      }
    };
    visit(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  focus() {
    if (this.inert || this.closest("[inert]")) {
      return;
    }
    this.ownerDocument.activeElement = this;
  }
}

function matchesSimpleSelector(el, sel) {
  if (!sel) return false;
  if (sel === "[data-radix-popper-content-wrapper]") {
    return el.hasAttribute("data-radix-popper-content-wrapper");
  }
  if (sel === "[data-channel-menu]") {
    return el.hasAttribute("data-channel-menu");
  }
  if (sel === '[data-state="open"]') {
    return el.getAttribute("data-state") === "open";
  }
  if (sel === "[hidden]") {
    return el.hidden || el.hasAttribute("hidden");
  }
  if (sel === "[inert]") {
    return el.inert || el.hasAttribute("inert");
  }
  if (sel === "a[href]" || sel === "area[href]") {
    return el.tagName === sel.split("[")[0].toUpperCase() && el.hasAttribute("href");
  }
  if (sel === "button:not([disabled])") {
    return el.tagName === "BUTTON" && !el.hasAttribute("disabled");
  }
  if (sel === "input:not([disabled]):not([type='hidden'])") {
    return (
      el.tagName === "INPUT" && !el.hasAttribute("disabled") && el.getAttribute("type") !== "hidden"
    );
  }
  if (sel === "select:not([disabled])") {
    return el.tagName === "SELECT" && !el.hasAttribute("disabled");
  }
  if (sel === "textarea:not([disabled])") {
    return el.tagName === "TEXTAREA" && !el.hasAttribute("disabled");
  }
  if (sel === "summary" || sel === "iframe") {
    return el.tagName === sel.toUpperCase();
  }
  if (sel === "[contenteditable]:not([contenteditable='false'])") {
    return el.hasAttribute("contenteditable") && el.getAttribute("contenteditable") !== "false";
  }
  if (sel === "[tabindex]:not([tabindex='-1'])") {
    return el.hasAttribute("tabindex") && el.getAttribute("tabindex") !== "-1";
  }
  return false;
}

function matchesComplexSelector(el, selector) {
  return selector.split(",").some((rawPart) => {
    const part = rawPart.trim();
    if (part.includes(" ")) {
      const [ancestorSel, targetSel] = part.split(/\s+/);
      if (!matchesSimpleSelector(el, targetSel)) return false;
      let cur = el.parentElement;
      while (cur) {
        if (matchesSimpleSelector(cur, ancestorSel)) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    return matchesSimpleSelector(el, part);
  });
}

function createMockDocument() {
  const listeners = new Map();
  const doc = {
    activeElement: null,
    defaultView: null,
    body: null,
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      listeners.get(type)?.delete(handler);
    },
    dispatchKeyDown(key, { shiftKey = false, defaultPrevented = false } = {}) {
      let prevented = defaultPrevented;
      const event = {
        key,
        shiftKey,
        get defaultPrevented() {
          return prevented;
        },
        preventDefault() {
          prevented = true;
        },
      };
      for (const handler of [...(listeners.get("keydown") ?? [])]) {
        handler(event);
      }
      return event;
    },
    querySelector(selector) {
      return this.body.querySelector(selector);
    },
    querySelectorAll(selector) {
      return this.body.querySelectorAll(selector);
    },
  };
  doc.body = new MockElement("body", doc);
  return doc;
}

function buildDocsDomFixture() {
  const doc = createMockDocument();
  const header = doc.body.appendChild(new MockElement("header", doc, { class: "tb-header" }));
  const announcement = doc.body.appendChild(
    new MockElement("div", doc, { class: "tb-announcement" }),
  );
  const preInertRegion = doc.body.appendChild(new MockElement("div", doc, { inert: true }));
  const wrapper = doc.body.appendChild(new MockElement("div", doc, { class: "pt-20 flex-1" }));
  const layout = wrapper.appendChild(new MockElement("div", doc, { id: "nd-docs-layout" }));
  const overlay = layout.appendChild(new MockElement("div", doc, { "data-state": "open" }));
  const drawer = layout.appendChild(
    new MockElement("aside", doc, { id: "nd-sidebar-mobile", "data-state": "open" }),
  );
  const githubLink = drawer.appendChild(
    new MockElement("a", doc, { href: "https://github.com/turboism/turboism-docs" }),
  );
  const langButton = drawer.appendChild(new MockElement("button", doc, { type: "button" }));
  const closeButton = drawer.appendChild(new MockElement("button", doc, { type: "button" }));

  const main = layout.appendChild(new MockElement("main", doc, { id: "main-content" }));
  const trigger = main.appendChild(
    new MockElement("button", doc, { type: "button", "aria-label": "Open navigation sidebar" }),
  );
  const footer = doc.body.appendChild(new MockElement("footer", doc, { class: "tb-footer" }));
  const script = doc.body.appendChild(new MockElement("script", doc));

  trigger.focus();

  return {
    doc,
    header,
    announcement,
    preInertRegion,
    wrapper,
    layout,
    overlay,
    drawer,
    githubLink,
    langButton,
    closeButton,
    main,
    trigger,
    footer,
    script,
  };
}

test("both docs layouts use AccessibleDocsLayout with localized sidebarDialogLabels and preserve brand/brand.css", () => {
  const channelLayout = readRepoFile("components/docs-channel-layout.tsx");
  const docsLayout = readRepoFile("app/[lang]/docs/layout.tsx");
  const layoutShared = readRepoFile("lib/layout.shared.tsx");
  const globalsCss = readRepoFile("app/globals.css");
  const brandCss = readRepoFile("brand/brand.css");

  assert.match(channelLayout, /<AccessibleDocsLayout\b/);
  assert.doesNotMatch(channelLayout, /<DocsLayout\b/);
  assert.match(channelLayout, /dialogLabel=\{sidebarDialogLabels\[lang\]\}/);

  assert.match(docsLayout, /<AccessibleDocsLayout\b/);
  assert.doesNotMatch(docsLayout, /<DocsLayout\b/);
  assert.match(docsLayout, /dialogLabel=\{sidebarDialogLabels\[lang\]\}/);

  assert.match(layoutShared, /export const sidebarDialogLabels:\s*Record<Language,\s*string>\s*=/);
  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.match(
      layoutShared,
      new RegExp(`sidebarDialogLabels[\\s\\S]*?\\b${locale}:\\s*"[^"]+"`),
      `missing sidebarDialogLabels entry for ${locale}`,
    );
  }

  assert.match(
    globalsCss,
    /#nd-sidebar-mobile,\s*div\[data-state\]:has\(\+\s*#nd-sidebar-mobile\)\s*\{\s*z-index:\s*70;\s*\}/,
  );
  assert.match(
    globalsCss,
    /\[data-radix-popper-content-wrapper\]\s*\{\s*z-index:\s*80\s*!important;\s*\}/,
  );
  assert.match(brandCss, /\.tb-header\{[^}]*z-index:60/);
});

test("attachMobileDrawerAccessibility sets dialog semantics, moves focus in, traps Tab/Shift+Tab, isolates background with inert, and restores focus on close", () => {
  const { attachMobileDrawerAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = buildDocsDomFixture();
  let closeCalls = 0;

  const cleanup = attachMobileDrawerAccessibility({
    drawer: fixture.drawer,
    doc: fixture.doc,
    dialogLabel: "Navigation sidebar",
    onClose: () => {
      closeCalls++;
    },
  });

  // Dialog semantics on mobile drawer
  assert.equal(fixture.drawer.getAttribute("role"), "dialog");
  assert.equal(fixture.drawer.getAttribute("aria-modal"), "true");
  assert.equal(fixture.drawer.getAttribute("aria-label"), "Navigation sidebar");

  // Initial focus enters first focusable element inside drawer
  assert.equal(fixture.doc.activeElement, fixture.githubLink);

  // Background regions are inert while drawer, overlay, and script are not
  assert.equal(fixture.header.inert, true);
  assert.equal(fixture.announcement.inert, true);
  assert.equal(fixture.main.inert, true);
  assert.equal(fixture.footer.inert, true);
  assert.equal(fixture.preInertRegion.inert, true);
  assert.equal(fixture.drawer.inert, false);
  assert.equal(fixture.overlay.inert, false);
  assert.equal(fixture.script.inert, false);

  // Shift+Tab on first focusable wraps to last
  const shiftTabEvent = fixture.doc.dispatchKeyDown("Tab", { shiftKey: true });
  assert.equal(shiftTabEvent.defaultPrevented, true);
  assert.equal(fixture.doc.activeElement, fixture.closeButton);

  // Tab on last focusable wraps to first
  const tabEvent = fixture.doc.dispatchKeyDown("Tab");
  assert.equal(tabEvent.defaultPrevented, true);
  assert.equal(fixture.doc.activeElement, fixture.githubLink);

  // Escape closes drawer when no nested popover is open
  const escEvent = fixture.doc.dispatchKeyDown("Escape");
  assert.equal(escEvent.defaultPrevented, true);
  assert.equal(closeCalls, 1);

  // Cleanup removes dialog attributes, restores background inert (preserving pre-existing inert), and returns focus to trigger
  cleanup();
  assert.equal(fixture.drawer.getAttribute("role"), null);
  assert.equal(fixture.drawer.getAttribute("aria-modal"), null);
  assert.equal(fixture.drawer.getAttribute("aria-label"), null);
  assert.equal(fixture.header.inert, false);
  assert.equal(fixture.announcement.inert, false);
  assert.equal(fixture.main.inert, false);
  assert.equal(fixture.footer.inert, false);
  assert.equal(fixture.preInertRegion.inert, true);
  assert.equal(fixture.doc.activeElement, fixture.trigger);
});

test("attachMobileDrawerAccessibility defers Escape to nested ChannelSwitcher and Radix popovers before closing drawer", () => {
  const { attachMobileDrawerAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = buildDocsDomFixture();
  let closeCalls = 0;

  const cleanup = attachMobileDrawerAccessibility({
    drawer: fixture.drawer,
    doc: fixture.doc,
    dialogLabel: "导航侧边栏",
    onClose: () => {
      closeCalls++;
    },
  });

  // 1. Nested ChannelSwitcher menu open inside drawer
  const channelMenu = fixture.drawer.appendChild(
    new MockElement("div", fixture.doc, { "data-channel-menu": "" }),
  );
  const escChannel = fixture.doc.dispatchKeyDown("Escape");
  assert.equal(escChannel.defaultPrevented, false);
  assert.equal(closeCalls, 0);
  fixture.drawer.removeChild(channelMenu);

  // 2. Nested Radix Popover (LanguageSelect) open in document.body portal
  const popperWrapper = fixture.doc.body.appendChild(
    new MockElement("div", fixture.doc, { "data-radix-popper-content-wrapper": "" }),
  );
  const popperContent = popperWrapper.appendChild(
    new MockElement("div", fixture.doc, { "data-state": "open" }),
  );
  const popperOption = popperContent.appendChild(
    new MockElement("button", fixture.doc, { type: "button" }),
  );
  popperOption.focus();

  // Tab inside Radix popper is not hijacked back to drawer
  const tabInsidePopper = fixture.doc.dispatchKeyDown("Tab");
  assert.equal(tabInsidePopper.defaultPrevented, false);

  // Escape while Radix popper is open does not close drawer
  const escPopper = fixture.doc.dispatchKeyDown("Escape");
  assert.equal(escPopper.defaultPrevented, false);
  assert.equal(closeCalls, 0);
  fixture.doc.body.removeChild(popperWrapper);

  // 3. Pre-prevented Escape event does not close drawer
  const preventedEsc = fixture.doc.dispatchKeyDown("Escape", { defaultPrevented: true });
  assert.equal(preventedEsc.defaultPrevented, true);
  assert.equal(closeCalls, 0);

  // 4. Subsequent Escape closes drawer
  fixture.langButton.focus();
  const escDrawer = fixture.doc.dispatchKeyDown("Escape");
  assert.equal(escDrawer.defaultPrevented, true);
  assert.equal(closeCalls, 1);

  cleanup();
});

test("attachMobileDrawerAccessibility falls back to focusing drawer container when empty and skips focus restoration on route change or desktop switch", () => {
  const { attachMobileDrawerAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = buildDocsDomFixture();

  // Remove focusable children to verify container fallback
  fixture.drawer.removeChild(fixture.githubLink);
  fixture.drawer.removeChild(fixture.langButton);
  fixture.drawer.removeChild(fixture.closeButton);

  let shouldRestore = false;
  const cleanup = attachMobileDrawerAccessibility({
    drawer: fixture.drawer,
    doc: fixture.doc,
    dialogLabel: "Navigation sidebar",
    onClose: () => {},
    shouldRestoreFocus: () => shouldRestore,
  });

  assert.equal(fixture.drawer.getAttribute("tabindex"), "-1");
  assert.equal(fixture.doc.activeElement, fixture.drawer);

  // Tab keeps focus on drawer container
  const tabEvent = fixture.doc.dispatchKeyDown("Tab");
  assert.equal(tabEvent.defaultPrevented, true);
  assert.equal(fixture.doc.activeElement, fixture.drawer);

  // Simulate route navigation or desktop resize (shouldRestoreFocus() === false)
  cleanup();
  assert.equal(fixture.drawer.getAttribute("tabindex"), null);
  assert.equal(fixture.header.inert, false);
  assert.notEqual(fixture.doc.activeElement, fixture.trigger);
});
