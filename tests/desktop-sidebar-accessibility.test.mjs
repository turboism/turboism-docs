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
        if (child.matches(selector)) {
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
  if (sel === "[inert]") {
    return el.inert || el.hasAttribute("inert");
  }
  if (sel === "[data-sidebar-panel]") {
    return el.hasAttribute("data-sidebar-panel");
  }
  if (sel === "button[data-collapsed]") {
    return el.tagName === "BUTTON" && el.hasAttribute("data-collapsed");
  }
  return false;
}

function createDesktopSidebarFixture() {
  const doc = {
    activeElement: null,
    body: null,
  };
  doc.body = new MockElement("body", doc);

  const layout = doc.body.appendChild(new MockElement("div", doc, { id: "nd-docs-layout" }));
  const sidebar = layout.appendChild(
    new MockElement("aside", doc, {
      id: "nd-sidebar",
      "data-collapsed": "false",
      "data-hovered": "false",
    }),
  );
  const sidebarCollapseBtn = sidebar.appendChild(
    new MockElement("button", doc, {
      type: "button",
      "data-collapsed": "false",
      "aria-label": "Collapse Sidebar",
    }),
  );
  const sidebarNavLink = sidebar.appendChild(
    new MockElement("a", doc, { href: "/docs/en/introduction" }),
  );

  const panel = layout.appendChild(
    new MockElement("div", doc, {
      "data-sidebar-panel": "",
    }),
  );
  const panelExpandBtn = panel.appendChild(
    new MockElement("button", doc, {
      type: "button",
      "data-collapsed": "false",
      "aria-label": "Collapse Sidebar",
    }),
  );
  const panelSearchBtn = panel.appendChild(
    new MockElement("button", doc, {
      type: "button",
      "aria-label": "Search documentation",
    }),
  );

  const main = layout.appendChild(new MockElement("main", doc, { id: "main-content" }));
  const mainLink = main.appendChild(new MockElement("a", doc, { href: "#section" }));

  return {
    doc,
    sidebar,
    sidebarCollapseBtn,
    sidebarNavLink,
    panel,
    panelExpandBtn,
    panelSearchBtn,
    main,
    mainLink,
  };
}

test("layout.shared and DocsChannelLayout provide localized collapse/expand sidebar labels for en, zh, ja, ko", () => {
  const layoutShared = readRepoFile("lib/layout.shared.tsx");
  const channelLayout = readRepoFile("components/docs-channel-layout.tsx");
  const accessibleLayout = readRepoFile("components/accessible-docs-layout.tsx");

  assert.match(
    layoutShared,
    /export const sidebarCollapseLabels:\s*Record<Language,\s*\{\s*collapse:\s*string;\s*expand:\s*string\s*\}>\s*=/,
  );

  for (const locale of ["en", "zh", "ja", "ko"]) {
    assert.match(
      layoutShared,
      new RegExp(
        `sidebarCollapseLabels[\\s\\S]*?\\b${locale}:\\s*\\{[\\s\\S]*?collapse:\\s*"[^"]+"[\\s\\S]*?expand:\\s*"[^"]+"`,
      ),
      `missing sidebarCollapseLabels entry for ${locale}`,
    );
    assert.match(
      layoutShared,
      new RegExp(
        `\\b${locale}:\\s*\\{[\\s\\S]*?"Collapse Sidebar\\(sidebar\\)\\(aria-label\\)":\\s*sidebarCollapseLabels\\.${locale}\\.collapse`,
      ),
      `missing Collapse Sidebar translation for ${locale}`,
    );
  }

  assert.match(channelLayout, /collapseSidebarLabel=\{sidebarCollapseLabels\[lang\]\.collapse\}/);
  assert.match(channelLayout, /expandSidebarLabel=\{sidebarCollapseLabels\[lang\]\.expand\}/);
  assert.match(accessibleLayout, /<DesktopSidebarAccessibilityController\s*\/>/);
});

test("syncDesktopSidebarAccessibility isolates hidden panel with inert in expanded state and sets ARIA attributes", () => {
  const { syncDesktopSidebarAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = createDesktopSidebarFixture();

  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: false,
    hovered: false,
    collapseLabel: "收起导航侧边栏",
    expandLabel: "展开导航侧边栏",
  });

  assert.equal(fixture.sidebar.inert, false);
  assert.equal(fixture.sidebar.hasAttribute("inert"), false);
  assert.equal(fixture.panel.inert, true);
  assert.equal(fixture.panel.hasAttribute("inert"), true);

  for (const btn of [fixture.sidebarCollapseBtn, fixture.panelExpandBtn]) {
    assert.equal(btn.getAttribute("aria-controls"), "nd-sidebar");
    assert.equal(btn.getAttribute("aria-expanded"), "true");
    assert.equal(btn.getAttribute("aria-label"), "收起导航侧边栏");
  }
});

test("syncDesktopSidebarAccessibility isolates off-screen sidebar when collapsed and transfers focus to visible panel trigger", () => {
  const { syncDesktopSidebarAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = createDesktopSidebarFixture();

  // Start expanded with focus on the sidebar's collapse trigger
  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: false,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });
  fixture.sidebarCollapseBtn.focus();
  assert.equal(fixture.doc.activeElement, fixture.sidebarCollapseBtn);

  // Collapse sidebar via keyboard
  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: true,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });

  assert.equal(fixture.sidebar.inert, true);
  assert.equal(fixture.sidebar.hasAttribute("inert"), true);
  assert.equal(fixture.panel.inert, false);
  assert.equal(fixture.panel.hasAttribute("inert"), false);
  assert.equal(fixture.doc.activeElement, fixture.panelExpandBtn);

  for (const btn of [fixture.sidebarCollapseBtn, fixture.panelExpandBtn]) {
    assert.equal(btn.getAttribute("aria-controls"), "nd-sidebar");
    assert.equal(btn.getAttribute("aria-expanded"), "false");
    assert.equal(btn.getAttribute("aria-label"), "Expand navigation sidebar");
  }

  // Expand sidebar back via keyboard from panel trigger
  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: false,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });

  assert.equal(fixture.sidebar.inert, false);
  assert.equal(fixture.panel.inert, true);
  assert.equal(fixture.doc.activeElement, fixture.sidebarCollapseBtn);
  assert.equal(fixture.sidebarCollapseBtn.getAttribute("aria-expanded"), "true");
  assert.equal(
    fixture.sidebarCollapseBtn.getAttribute("aria-label"),
    "Collapse navigation sidebar",
  );
});

test("syncDesktopSidebarAccessibility restores sidebar interactivity on hover preview without stealing main content focus", () => {
  const { syncDesktopSidebarAccessibility } = loadAccessibleDocsLayoutModule();
  const fixture = createDesktopSidebarFixture();

  // Collapsed and not hovered, focus in main content
  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: true,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });
  fixture.mainLink.focus();
  assert.equal(fixture.doc.activeElement, fixture.mainLink);

  // Hover preview opens collapsed sidebar
  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: true,
    hovered: true,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });

  assert.equal(fixture.sidebar.inert, false);
  assert.equal(fixture.panel.inert, true);
  // Focus in main content must not be stolen
  assert.equal(fixture.doc.activeElement, fixture.mainLink);
  assert.equal(fixture.sidebarCollapseBtn.getAttribute("aria-expanded"), "false");
  assert.equal(fixture.sidebarCollapseBtn.getAttribute("aria-label"), "Expand navigation sidebar");

  // Hover ends while focus is inside the previewed sidebar: move focus to panel trigger
  fixture.sidebarNavLink.focus();
  assert.equal(fixture.doc.activeElement, fixture.sidebarNavLink);

  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: true,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });

  assert.equal(fixture.sidebar.inert, true);
  assert.equal(fixture.panel.inert, false);
  assert.equal(fixture.doc.activeElement, fixture.panelExpandBtn);
});

test("clearDesktopSidebarAccessibility removes inert and temporary ARIA attributes on unmount or breakpoint switch", () => {
  const { syncDesktopSidebarAccessibility, clearDesktopSidebarAccessibility } =
    loadAccessibleDocsLayoutModule();
  const fixture = createDesktopSidebarFixture();

  syncDesktopSidebarAccessibility({
    sidebar: fixture.sidebar,
    panel: fixture.panel,
    doc: fixture.doc,
    collapsed: true,
    hovered: false,
    collapseLabel: "Collapse navigation sidebar",
    expandLabel: "Expand navigation sidebar",
  });

  assert.equal(fixture.sidebar.inert, true);
  assert.equal(fixture.panelExpandBtn.getAttribute("aria-controls"), "nd-sidebar");
  assert.equal(fixture.panelExpandBtn.getAttribute("aria-expanded"), "false");

  clearDesktopSidebarAccessibility(fixture.sidebar, fixture.panel);

  assert.equal(fixture.sidebar.inert, false);
  assert.equal(fixture.sidebar.hasAttribute("inert"), false);
  assert.equal(fixture.panel.inert, false);
  assert.equal(fixture.panel.hasAttribute("inert"), false);
  for (const btn of [fixture.sidebarCollapseBtn, fixture.panelExpandBtn]) {
    assert.equal(btn.getAttribute("aria-controls"), null);
    assert.equal(btn.getAttribute("aria-expanded"), null);
  }
});
