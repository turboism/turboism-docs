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
