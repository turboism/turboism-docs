import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { codeToHtml } from "shiki";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function readRepoFile(relPath) {
  return readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function parseHex(hex) {
  const clean = hex.replace(/^#/, "");
  return [
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHex(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("source.config.ts remaps github-dark comment tokens to #94a3b8 for WCAG AA contrast on #0f172a", async () => {
  const sourceConfig = readRepoFile("source.config.ts");
  assert.match(
    sourceConfig,
    /colorReplacements:\s*\{\s*"github-dark":\s*\{\s*"#6a737d":\s*"#94a3b8",?\s*\},?\s*\}/,
  );

  const html = await codeToHtml("# comment line\nvalue = 1", {
    lang: "python",
    themes: {
      light: "github-light",
      dark: "github-dark",
    },
    colorReplacements: {
      "github-dark": {
        "#6a737d": "#94a3b8",
      },
    },
  });

  assert.match(html, /--shiki-dark:#94a3b8/i);
  assert.doesNotMatch(html, /--shiki-dark:#6a737d/i);
  assert.ok(contrastRatio("#94a3b8", "#0f172a") >= 4.5);
});

test("brand/brand.css maps --color-fd-primary to --tb-deep (#5848B5) with WCAG AA sidebar contrast", () => {
  const brandCss = readRepoFile("brand/brand.css");
  assert.ok(brandCss.includes("--tb-deep:#5848B5"));
  assert.ok(brandCss.includes("--color-fd-primary:var(--tb-deep)"));
  assert.ok(!brandCss.includes("--color-fd-primary:var(--tb-violet)"));

  for (const bg of ["#edebf3", "#ece9f0", "#eeedf8", "#e4e2ee"]) {
    assert.ok(
      contrastRatio("#5848B5", bg) >= 4.5,
      `Expected #5848B5 on ${bg} to meet WCAG AA (>= 4.5:1)`,
    );
  }
  assert.ok(contrastRatio("#ffffff", "#5848B5") >= 4.5);
});

test("docs layouts use bg-white/95 on mobile and bg-white/60 on desktop for sidebar contrast", () => {
  for (const relPath of ["components/docs-channel-layout.tsx", "app/[lang]/docs/layout.tsx"]) {
    const layout = readRepoFile(relPath);
    assert.ok(
      layout.includes("bg-white/95 lg:bg-white/60 backdrop-blur-md"),
      `Expected ${relPath} sidebar to use bg-white/95 lg:bg-white/60 backdrop-blur-md`,
    );
  }
});

test("scripts/style-sdk-api.mjs overrides pdoc --muted, --def, and .pdoc-code .bp for WCAG AA contrast on --tb-soft", () => {
  const brandCss = readRepoFile("brand/brand.css");
  const styleScript = readRepoFile("scripts/style-sdk-api.mjs");

  assert.ok(brandCss.includes("--tb-soft:#F1EEF9"));
  assert.ok(brandCss.includes("--tb-paper:#FCFBF7"));
  assert.ok(brandCss.includes("--tb-yellow:#EEE8AA"));
  assert.ok(brandCss.includes("--tb-muted-on-soft:#605674"));

  assert.ok(styleScript.includes("--muted:var(--tb-muted-on-soft)"));
  assert.ok(!styleScript.includes("--muted:var(--tb-muted);"));
  assert.ok(styleScript.includes("--def:#007020"));
  assert.ok(
    styleScript.includes(
      ".pdoc .pdoc-code .bp,.pdoc .pdoc-code .k,.pdoc .pdoc-code .kc,.pdoc .pdoc-code .kd,.pdoc .pdoc-code .kn,.pdoc .pdoc-code .kp,.pdoc .pdoc-code .kr,.pdoc .pdoc-code .nb,.pdoc .pdoc-code .nt,.pdoc .pdoc-code .sx{color:#007020}",
    ),
  );

  assert.ok(contrastRatio("#605674", "#F1EEF9") >= 4.5);
  assert.ok(contrastRatio("#605674", "#FCFBF7") >= 4.5);
  assert.ok(contrastRatio("#007020", "#F1EEF9") >= 4.5);
  assert.ok(contrastRatio("#007020", "#FCFBF7") >= 4.5);
  assert.ok(contrastRatio("#007020", "#EEE8AA") >= 4.5);
});
