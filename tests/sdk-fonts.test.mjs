import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { execFileSync } from "node:child_process";
test("SDK extraction uses actual webfont variables rather than earlier Tailwind defaults", async () => {
  const root = await mkdtemp(join(tmpdir(), "sdk-fonts-"));
  try {
    const assets = join(root, "assets"),
      out = join(root, "out.css");
    await mkdir(assets);
    await writeFile(
      join(assets, "all.css"),
      '@layer theme{:root{--font-sans:system-ui;--font-mono:monospace}}@font-face{font-family:Geist;src:url(../media/geist.woff2)}.geist__variable{--font-sans:Geist,"Geist Fallback"}.mono__variable{--font-mono:"Geist Mono"}.tinos__variable{--font-violet-latin:Tinos}.sc__variable{--font-violet-zh:"Noto Serif SC"}.jp__variable{--font-violet-ja:"Noto Serif JP"}',
    );
    execFileSync(process.execPath, ["scripts/style-sdk-fonts.mjs", assets, out]);
    const result = await readFile(out, "utf8");
    assert.match(result, /--font-sans:Geist/);
    assert.match(result, /--font-mono:"Geist Mono"/);
    assert.match(result, /--font-violet-latin:Tinos/);
    assert.doesNotMatch(result, /--font-violet-zh/);
    assert.doesNotMatch(result, /--font-violet-ja/);
    assert.match(result, /\/docs\/_next\/static\/media\/geist.woff2/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("SDK extraction keeps only Geist, Geist Mono, and Tinos faces and strips Noto Serif CJK rules and variables", async () => {
  const root = await mkdtemp(join(tmpdir(), "sdk-fonts-cjk-"));
  try {
    const assets = join(root, "assets"),
      out = join(root, "out.css");
    await mkdir(assets);
    await writeFile(
      join(assets, "all.css"),
      [
        '@font-face{font-family:Geist;src:url(../media/geist.woff2)format("woff2")}',
        '@font-face{font-family:"Geist Fallback";src:local("Arial")}',
        '@font-face{font-family:"Geist Mono";src:url(../media/geist-mono.woff2)format("woff2")}',
        "@font-face{font-family:'Geist Mono Fallback';src:local(\"Courier New\")}",
        '@font-face{font-family:Tinos;src:url(../media/tinos.woff2)format("woff2")}',
        '@font-face{font-family:Tinos Fallback;src:local("Times New Roman")}',
        '@font-face{font-family:Noto Serif SC;src:url(../media/noto-sc.woff2)format("woff2");unicode-range:U+4E00-9FFF}',
        '@font-face{font-family:"Noto Serif SC Fallback";src:local("Times New Roman")}',
        '@font-face{font-family:"Noto Serif JP";src:url(../media/noto-jp.woff2)format("woff2");unicode-range:U+3040-30FF}',
        '@font-face{font-family:Noto Serif JP Fallback;src:local("Times New Roman")}',
        '.geist__variable{--font-sans:"Geist", "Geist Fallback"}',
        '.mono__variable{--font-mono:"Geist Mono", "Geist Mono Fallback"}',
        '.tinos__variable{--font-violet-latin:"Tinos", "Tinos Fallback"}',
        '.sc__variable{--font-violet-zh:"Noto Serif SC", "Noto Serif SC Fallback"}',
        '.jp__variable{--font-violet-ja:"Noto Serif JP", "Noto Serif JP Fallback"}',
      ].join("\n"),
    );
    execFileSync(process.execPath, ["scripts/style-sdk-fonts.mjs", assets, out]);
    const result = await readFile(out, "utf8");
    const faces = result.match(/@font-face\s*\{[^{}]*\}/g) || [];
    assert.equal(faces.length, 6);
    assert.match(result, /font-family:Geist;/);
    assert.match(result, /font-family:"Geist Fallback";/);
    assert.match(result, /font-family:"Geist Mono";/);
    assert.match(result, /font-family:'Geist Mono Fallback';/);
    assert.match(result, /font-family:Tinos;/);
    assert.match(result, /font-family:Tinos Fallback;/);
    assert.doesNotMatch(result, /Noto Serif SC/i);
    assert.doesNotMatch(result, /Noto Serif JP/i);
    assert.doesNotMatch(result, /noto-sc\.woff2/i);
    assert.doesNotMatch(result, /noto-jp\.woff2/i);
    assert.match(result, /--font-sans:"Geist", "Geist Fallback"/);
    assert.match(result, /--font-mono:"Geist Mono", "Geist Mono Fallback"/);
    assert.match(result, /--font-violet-latin:"Tinos", "Tinos Fallback"/);
    assert.doesNotMatch(result, /--font-violet-zh/);
    assert.doesNotMatch(result, /--font-violet-ja/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("SDK extraction succeeds without CJK font variables in source CSS", async () => {
  const root = await mkdtemp(join(tmpdir(), "sdk-fonts-latin-only-"));
  try {
    const assets = join(root, "assets"),
      out = join(root, "out.css");
    await mkdir(assets);
    await writeFile(
      join(assets, "all.css"),
      '@font-face{font-family:Geist;src:url(../media/geist.woff2)}.a{--font-sans:Geist}.b{--font-mono:"Geist Mono"}.c{--font-violet-latin:Tinos}',
    );
    execFileSync(process.execPath, ["scripts/style-sdk-fonts.mjs", assets, out]);
    const result = await readFile(out, "utf8");
    assert.match(
      result,
      /:root\{--font-sans:Geist;--font-mono:"Geist Mono";--font-violet-latin:Tinos\}/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("next.config.ts configures bounded Cache-Control headers for static SDK CSS/JS assets and preserves noindex", async () => {
  const nextConfig = await readFile("next.config.ts", "utf8");
  assert.match(
    nextConfig,
    /Cache-Control[\s\S]*public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800/,
  );
  assert.doesNotMatch(nextConfig, /immutable/);
  for (const prefix of [
    "/sdk/",
    "/api/sdk/",
    "/sdk-beta/",
    "/api/sdk-beta/",
    "/python-sdk/",
    "/api/python-sdk/",
  ]) {
    assert.ok(
      nextConfig.includes(`source: "${prefix}:path+.:ext(css|js)"`),
      `Missing static SDK asset Cache-Control header rule for ${prefix}`,
    );
  }
  assert.match(nextConfig, /X-Robots-Tag[\s\S]*noindex, nofollow/);
});

test("locale layouts isolate CJK next/font imports and anchor Latin fonts in root layout", async () => {
  const rootLayout = await readFile("app/layout.tsx", "utf8");
  const langLayout = await readFile("app/[lang]/layout.tsx", "utf8");
  const zhLayout = await readFile("app/zh/layout.tsx", "utf8");
  const jaLayout = await readFile("app/ja/layout.tsx", "utf8");
  const standaloneShell = await readFile("components/standalone-docs-shell.tsx", "utf8");

  assert.match(rootLayout, /@\/brand\/fonts-latin/);
  assert.doesNotMatch(rootLayout, /fonts-zh|fonts-ja|Noto_Serif/);

  assert.match(langLayout, /@\/brand\/fonts-latin/);
  assert.doesNotMatch(langLayout, /fonts-zh|fonts-ja|Noto_Serif/);

  assert.match(zhLayout, /@\/brand\/fonts-latin/);
  assert.match(zhLayout, /@\/brand\/fonts-zh/);
  assert.doesNotMatch(zhLayout, /fonts-ja|Noto_Serif_JP/);

  assert.match(jaLayout, /@\/brand\/fonts-latin/);
  assert.match(jaLayout, /@\/brand\/fonts-ja/);
  assert.doesNotMatch(jaLayout, /fonts-zh|Noto_Serif_SC/);

  assert.match(standaloneShell, /@\/brand\/fonts-latin/);
  assert.doesNotMatch(standaloneShell, /fonts-zh|fonts-ja|Noto_Serif/);
});

test("Next.js build output isolates Noto Serif SC/JP @font-face rules strictly to zh and ja pages", async (t) => {
  const htmlTargets = [
    { path: ".next/server/app/en.html", expectSC: false, expectJP: false },
    { path: ".next/server/app/ko.html", expectSC: false, expectJP: false },
    { path: ".next/server/app/zh.html", expectSC: true, expectJP: false },
    { path: ".next/server/app/ja.html", expectSC: false, expectJP: true },
    { path: ".next/server/app/_not-found.html", expectSC: false, expectJP: false },
    { path: ".next/server/app/_global-error.html", expectSC: false, expectJP: false },
  ];
  if (!htmlTargets.every((entry) => existsSync(entry.path))) {
    t.skip("Run `npm run build` first to verify production CSS chunks");
    return;
  }

  const resolveCssChunk = (href) => {
    const clean = href.split("?")[0];
    const name = basename(clean);
    for (const dir of [".next/static/chunks", ".next/static/css"]) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) return candidate;
    }
    return null;
  };

  for (const target of htmlTargets) {
    const html = await readFile(target.path, "utf8");
    const links = [...html.matchAll(/href="([^"]*\.css[^"]*)"/g)].map((m) => m[1]);
    assert.ok(links.length > 0, `${target.path}: expected at least one linked stylesheet`);
    let scCount = 0;
    let jpCount = 0;
    for (const href of links) {
      const cssFile = resolveCssChunk(href);
      assert.ok(cssFile, `${target.path}: missing built CSS asset for ${href}`);
      const css = await readFile(cssFile, "utf8");
      const faces = css.match(/@font-face\s*\{[^{}]*\}/g) || [];
      for (const face of faces) {
        if (/font-family\s*:\s*['"]?Noto Serif SC/i.test(face)) scCount++;
        if (/font-family\s*:\s*['"]?Noto Serif JP/i.test(face)) jpCount++;
      }
    }
    if (target.expectSC) {
      assert.ok(scCount > 0, `${target.path}: expected Noto Serif SC @font-face rules`);
    } else {
      assert.equal(scCount, 0, `${target.path}: expected 0 Noto Serif SC @font-face rules`);
    }
    if (target.expectJP) {
      assert.ok(jpCount > 0, `${target.path}: expected Noto Serif JP @font-face rules`);
    } else {
      assert.equal(jpCount, 0, `${target.path}: expected 0 Noto Serif JP @font-face rules`);
    }
  }
});
