import { readFile, writeFile, readdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderStaticHeader, staticHeaderScript } from "../brand/static-header.mjs";
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetRoots = process.argv[2]
  ? [path.resolve(process.argv[2])]
  : [
      path.join(project, "public/api/sdk"),
      path.join(project, "public/api/sdk-beta"),
      path.join(project, "public/api/python-sdk"),
    ];
const existingRoots = [];
for (const candidate of targetRoots) {
  try {
    await access(candidate);
    existingRoots.push(candidate);
  } catch {
    // Skip optional SDK directories that have not been generated yet.
  }
}
if (existingRoots.length === 0) {
  console.log("No hosted SDK reference to style.");
  process.exit(0);
}
const brand =
  (await readFile(path.join(project, "brand/brand.css"), "utf8")) +
  "\n" +
  (await readFile(path.join(project, "brand/typography.css"), "utf8"));
const header = renderStaticHeader("sdk", "en", { skipHref: null });
const skipLink =
  '<a data-turboism-skip class="tb-skip-link" href="#sdk-main-content">Skip to main content</a>';
const adapter = `
body{margin:0}body>.flex-box{padding-top:var(--tb-header-height)}body:not(:has(>.flex-box)){padding-top:var(--tb-header-height)}
html{scroll-padding-top:calc(var(--tb-header-height) + 5rem)}
.tb-header a:link,.tb-header a:visited{color:var(--tb-muted)}.tb-header .tb-logo:link,.tb-header .tb-logo:visited,.tb-header a[aria-current=page]{color:var(--tb-violet)}
.top-nav{background:var(--tb-violet)}.sub-nav,.even-row-color{background:var(--tb-soft)}.odd-row-color{background:var(--tb-paper)}
.nav-bar-cell1-rev,.caption span,.table-tabs button.active-table-tab{background:var(--tb-yellow);color:var(--tb-ink)}
a:link,a:visited{color:var(--tb-violet)}.top-nav a:link,.top-nav a:visited{color:#fff}
a.tb-skip-link,a.tb-skip-link:link,a.tb-skip-link:visited{position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;overflow:hidden;white-space:nowrap;clip-path:inset(50%);color:#fff;background:var(--tb-ink);text-decoration:none}
a.tb-skip-link[href]:focus,a.tb-skip-link[href]:focus-visible{position:fixed;top:12px;left:12px;z-index:70;width:auto;height:auto;overflow:visible;clip-path:none;padding:10px 16px;border-radius:6px;background:var(--tb-ink);color:#fff;font:600 14px/1.2 var(--tb-sans);text-decoration:none;outline:3px solid var(--tb-violet);outline-offset:2px;box-shadow:0 4px 12px rgba(48,41,75,.28)}
.skip-nav:focus-within{position:fixed;top:12px;left:12px;z-index:70;overflow:visible}
.skip-nav:focus-within a[href],.skip-nav:focus-within a[href]:focus,.skip-nav:focus-within a[href]:focus-visible{display:inline-block;padding:10px 16px;border-radius:6px;background:var(--tb-ink);color:#fff;font:600 14px/1.2 var(--tb-sans);text-decoration:none;outline:3px solid var(--tb-violet);outline-offset:2px;box-shadow:0 4px 12px rgba(48,41,75,.28)}
:root{--pdoc-background:var(--tb-paper)}
body:has(>nav.pdoc){font-family:var(--tb-sans);background:var(--tb-paper);color:var(--tb-ink);padding-top:var(--tb-header-height)}
body:has(>nav.pdoc) header.tb-header{position:fixed;inset:0 0 auto;width:100%;max-width:none;padding:0;margin:0;z-index:60}
body:has(>nav.pdoc) header.tb-header nav.tb-nav{position:static;overflow:visible;height:auto;width:auto}
body:has(>nav.pdoc) header.tb-header+main,body:has(>nav.pdoc) header.tb-header+nav.pdoc+main{margin-top:0}
.pdoc{--text:var(--tb-ink);--muted:var(--tb-muted-on-soft);--link:var(--tb-violet);--link-hover:var(--tb-deep);--code:var(--tb-soft);--active:var(--tb-yellow);--accent:var(--tb-soft);--accent2:var(--tb-border);--def:#007020;font-family:var(--tb-sans)}
.pdoc .pdoc-code .bp,.pdoc .pdoc-code .k,.pdoc .pdoc-code .kc,.pdoc .pdoc-code .kd,.pdoc .pdoc-code .kn,.pdoc .pdoc-code .kp,.pdoc .pdoc-code .kr,.pdoc .pdoc-code .nb,.pdoc .pdoc-code .nt,.pdoc .pdoc-code .sx{color:#007020}
.pdoc .headerlink:focus,.pdoc .headerlink:focus-visible{opacity:1;outline:2px solid var(--tb-violet);outline-offset:2px}
.pdoc .attr:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}
.pdoc code,.pdoc pre,.pdoc kbd,.pdoc samp{font-family:var(--font-mono,SFMono-Regular,Menlo,Monaco,Consolas,monospace)}
.pdoc *{scroll-margin-top:calc(var(--tb-header-height) + 1.5rem)}
@media(min-width:770px){nav.pdoc{top:var(--tb-header-height);height:calc(100vh - var(--tb-header-height))}main.pdoc{padding-top:2rem}}
@media(max-width:769px){nav.pdoc{position:relative}nav.pdoc > #pdoc-nav-panel{display:none}nav.pdoc[data-pdoc-nav-open="true"] > #pdoc-nav-panel{display:block}nav.pdoc #navtoggle{top:.75rem;right:1rem;z-index:20;background:transparent;align-items:center;justify-content:center}nav.pdoc #navtoggle:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}}
`;
const pdocNavScript = `(() => {
 const nav=document.querySelector('nav.pdoc');
 const toggle=nav?.querySelector('#navtoggle');
 const panel=nav?.querySelector('#pdoc-nav-panel');
 if(!nav||!toggle||!panel)return;
 const isOpen=()=>nav.getAttribute('data-pdoc-nav-open')==='true';
 const setOpen=(open,restore=false)=>{
  if(open){
   nav.setAttribute('data-pdoc-nav-open','true');
   toggle.setAttribute('aria-expanded','true');
  }else{
   nav.removeAttribute('data-pdoc-nav-open');
   toggle.setAttribute('aria-expanded','false');
   if(restore)toggle.focus();
  }
 };
 toggle.addEventListener('click',()=>setOpen(!isOpen(),false));
 document.addEventListener('keydown',(event)=>{
  if(event.key!=='Escape'||!isOpen())return;
  event.preventDefault();
  setOpen(false,true);
 });
 panel.addEventListener('click',(event)=>{
  if(!isOpen())return;
  const link=event.target?.closest?.('a[href]');
  if(link&&panel.contains(link))setOpen(false,false);
 });
 const media=window.matchMedia?.('(min-width: 770px)');
 const onMediaChange=(event)=>{if(event.matches)setOpen(false,false);};
 if(media){
  if(media.matches)setOpen(false,false);
  if(typeof media.addEventListener==='function')media.addEventListener('change',onMediaChange);
  else if(typeof media.addListener==='function')media.addListener(onMediaChange);
 }
})();`;
const decodeHtmlEntities = (value) =>
  value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
const escapeHtmlAttr = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const formatPermalinkLabel = (href) => {
  const rawFragment = href.startsWith("#") ? href.slice(1) : "";
  const unescaped = decodeHtmlEntities(rawFragment);
  let decoded = unescaped;
  try {
    decoded = decodeURIComponent(unescaped);
  } catch {
    decoded = unescaped;
  }
  const symbol = decoded.trim();
  return symbol ? `Permalink to ${symbol}` : "Permalink";
};
const searchAutofocus = /^[ \t]*search\.focus\(\)\[0\]\.setSelectionRange\(0, 0\);\r?\n/m;
let totalCount = 0;

async function styleSdkRoot(root) {
  await writeFile(path.join(root, "turboism-nav.js"), staticHeaderScript + pdocNavScript);
  await writeFile(path.join(root, "turboism-brand.css"), brand + adapter);
  // Javadoc focuses the search box as soon as the page is ready. That steals focus from whatever the visitor has just
  // opened (the QQ panel closes on focusout), so drop only this autofocus call; the reset button still focuses it.
  const searchScript = path.join(root, "search.js");
  const searchOriginal = await readFile(searchScript, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (searchOriginal !== null) {
    const searchStyled = searchOriginal.replace(searchAutofocus, "");
    if (searchStyled !== searchOriginal) await writeFile(searchScript, searchStyled);
  }
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(file);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
      const original = await readFile(file, "utf8");
      if (!/<\/head>/i.test(original) || !/<body\b/i.test(original)) continue;
      let content = original
        .replace(/<link\b[^>]*data-turboism-style[^>]*>\s*/g, "")
        .replace(/<a\b[^>]*data-turboism-skip[^>]*>[\s\S]*?<\/a>\s*/g, "")
        .replace(/<nav\b[^>]*data-turboism-nav[\s\S]*?<\/nav>/g, "")
        .replace(/<header\b[^>]*data-turboism-nav[\s\S]*?<\/header>/g, "")
        .replace(/<script\b[^>]*data-turboism-script[^>]*>[\s\S]*?<\/script>\s*/g, "");
      const href = path
        .relative(path.dirname(file), path.join(root, "turboism-brand.css"))
        .split(path.sep)
        .join("/");
      const fontHref = href.replace("turboism-brand.css", "turboism-fonts.css");
      const scriptHref = href.replace("turboism-brand.css", "turboism-nav.js");
      content = content.replace(
        /<\/head>/i,
        `<link data-turboism-style rel="stylesheet" href="${fontHref}"><link data-turboism-style rel="stylesheet" href="${href}"><script data-turboism-script src="${scriptHref}" defer></script>\n</head>`,
      );
      if (/<div class="flex-box">/.test(content)) {
        content = content
          .replace('<div class="flex-box">', `<div class="flex-box">${skipLink}${header}`)
          .replace(
            /<header\b(?=[^>]*\bclass="[^"]*\bflex-header\b[^"]*")[^>]*>([\s\S]*?)<\/header>/i,
            '<div class="flex-header">$1</div>',
          )
          .replace(
            /<nav\b(?=[^>]*\brole="navigation")(?![^>]*\baria-label=)([^>]*)>/i,
            '<nav$1 aria-label="SDK API navigation">',
          )
          .replace(
            /<div class="skip-nav">\s*<a\b[^>]*href="#skip-navbar-top"[^>]*>[\s\S]*?<\/a>\s*<\/div>\s*/gi,
            "",
          )
          .replace(/<main\b([^>]*)>/i, (tag, attrs) => {
            let next = attrs;
            if (!/\bid=/i.test(next)) next += ' id="sdk-main-content"';
            if (!/\btabindex=/i.test(next)) next += ' tabindex="-1"';
            return `<main${next}>`;
          });
      } else if (/<nav\b[^>]*\bclass="[^"]*\bpdoc\b[^"]*"/i.test(content)) {
        content = content
          .replace(/<body\b[^>]*>/i, (value) => `${value}${skipLink}${header}`)
          .replace(
            /<nav\b(?=[^>]*\bclass="[^"]*\bpdoc\b[^"]*")(?![^>]*\baria-label=)([^>]*)>/i,
            '<nav$1 aria-label="Python SDK API navigation">',
          )
          .replace(
            /<label\b(?=[^>]*\bid="navtoggle")[^>]*>([\s\S]*?)<\/label>/i,
            (_match, inner) => {
              const icon = inner.replace(
                /<svg\b(?![^>]*\baria-hidden=)([^>]*)>/gi,
                '<svg aria-hidden="true"$1>',
              );
              return `<button id="navtoggle" type="button" class="pdoc-button" aria-label="Toggle module navigation" aria-expanded="false" aria-controls="pdoc-nav-panel">${icon}</button>`;
            },
          )
          .replace(
            /[ \t]*<input\b(?=[^>]*\bid="togglestate")[^>]*>\r?\n([ \t]*)<div\b([^>]*)>/i,
            (_match, indent, attrs) =>
              /\bid=/i.test(attrs)
                ? `${indent}<div${attrs}>`
                : `${indent}<div id="pdoc-nav-panel"${attrs}>`,
          )
          .replace(
            /<input\b(?=[^>]*\bid="togglestate")[^>]*>(\s*)<div\b([^>]*)>/i,
            (_match, space, attrs) =>
              /\bid=/i.test(attrs)
                ? `${space}<div${attrs}>`
                : `${space}<div id="pdoc-nav-panel"${attrs}>`,
          )
          .replace(/[ \t]*<input\b(?=[^>]*\bid="togglestate")[^>]*>\r?\n?/gi, "")
          .replace(
            /<a\b(?=[^>]*\bclass="[^"]*\bheaderlink\b[^"]*")(?![^>]*\baria-label=)([^>]*)><\/a>/gi,
            (_match, attrs) => {
              const href = attrs.match(/\bhref="([^"]*)"/i)?.[1] ?? "";
              const label = escapeHtmlAttr(formatPermalinkLabel(href));
              return `<a${attrs} aria-label="${label}"></a>`;
            },
          )
          .replace(
            /<div\b(?=[^>]*\bclass="[^"]*\battr\b[^"]*")(?![^>]*\btabindex=)([^>]*)>/gi,
            '<div$1 tabindex="0">',
          )
          .replace(/<main\b([^>]*)>/i, (tag, attrs) => {
            let next = attrs;
            if (!/\bid=/i.test(next)) next += ' id="sdk-main-content"';
            if (!/\btabindex=/i.test(next)) next += ' tabindex="-1"';
            return `<main${next}>`;
          });
      } else {
        content = content.replace(/<body\b[^>]*>/i, (value) => value + header);
      }
      if (content !== original) await writeFile(file, content);
      totalCount++;
    }
  }
  await visit(root);
}

for (const root of existingRoots) {
  await styleSdkRoot(root);
}
console.log(`Styled ${totalCount} SDK HTML pages; API content and reference URLs preserved.`);
