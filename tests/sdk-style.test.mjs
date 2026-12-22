import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const site = path.resolve(import.meta.dirname, '..');
const script = path.join(site, 'scripts/style-sdk-api.mjs');
test('SDK styling is repeatable and preserves nested API links, anchors and text', () => {
 assert.ok(existsSync(script), 'SDK styling entry point is missing');
 const fixture = mkdtempSync(path.join(tmpdir(), 'turboism-sdk-'));
 try {
  mkdirSync(path.join(fixture, 'nested'), {recursive:true});
  const body='<a id="member" href="../index.html#type">Actual API description &amp; signature()</a>';
  const file=path.join(fixture,'nested/Type.html');
  writeFileSync(file,`<html><head><title>Type</title></head><body><div class="flex-box">${body}</div></body></html>`);
  const run=()=>spawnSync(process.execPath,[script, fixture], {cwd:site,encoding:'utf8'});
  assert.equal(run().status,0); const first=readFileSync(file,'utf8');
  assert.ok(first.includes(body)); assert.ok(first.includes('../turboism-brand.css'));
  assert.equal(run().status,0); assert.equal(readFileSync(file,'utf8'),first);
  assert.equal((first.match(/data-turboism-nav/g)||[]).length,1);
 } finally {rmSync(fixture,{recursive:true,force:true});}
});
test('SDK styling removes only the Javadoc search autofocus, repeatably', () => {
 const fixture = mkdtempSync(path.join(tmpdir(), 'turboism-sdk-search-'));
 try {
  const search = path.join(fixture, 'search.js');
  const source = "$(function() {\n    reset.click(function() {\n        search.val('').focus();\n    });\n    search.focus()[0].setSelectionRange(0, 0);\n});\n";
  writeFileSync(search, source);
  const run = () => spawnSync(process.execPath, [script, fixture], {cwd:site,encoding:'utf8'});
  assert.equal(run().status, 0);
  const styled = readFileSync(search, 'utf8');
  assert.equal(styled, source.replace("    search.focus()[0].setSelectionRange(0, 0);\n", ''));
  assert.ok(styled.includes("search.val('').focus();"));
  assert.equal(run().status, 0); assert.equal(readFileSync(search, 'utf8'), styled);
 } finally {rmSync(fixture,{recursive:true,force:true});}
});
test('SDK styling includes QQ trigger after Discord and attaches QQ behavior in turboism-nav.js', () => {
 const fixture = mkdtempSync(path.join(tmpdir(), 'turboism-sdk-qq-'));
 try {
  const file = path.join(fixture, 'index.html');
  writeFileSync(file, '<html><head><title>SDK</title></head><body><div class="flex-box"><main>API</main></div></body></html>');
  const run = () => spawnSync(process.execPath, [script, fixture], {cwd:site,encoding:'utf8'});
  assert.equal(run().status, 0);
  const styled = readFileSync(file, 'utf8');
  const socials = styled.match(/<div class="tb-socials">[\s\S]*?<\/div>/)?.[0] ?? '';
  assert.match(socials, /<a\b[^>]*title="Discord"[^>]*>[\s\S]*?<\/a><span\b[^>]*data-tb-qq\b[^>]*>[\s\S]*?data-qq-trigger/);
  assert.equal((styled.match(/data-tb-qq/g) || []).length, 1);
  assert.equal((styled.match(/data-qq-trigger/g) || []).length, 1);
  const navScript = readFileSync(path.join(fixture, 'turboism-nav.js'), 'utf8');
  assert.ok(navScript.includes('attachQQ'), 'turboism-nav.js must include attachQQ');
  assert.equal(run().status, 0);
  assert.equal(readFileSync(file, 'utf8'), styled);
 } finally {rmSync(fixture,{recursive:true,force:true});}
});
