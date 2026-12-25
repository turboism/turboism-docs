import { readFile, writeFile, readdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderStaticHeader, staticHeaderScript } from "../brand/static-header.mjs";
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetRoots = process.argv[2]
  ? [path.resolve(process.argv[2])]
  : [path.join(project, "public/api/sdk"), path.join(project, "public/api/sdk-beta")];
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
`;
const searchAutofocus = /^[ \t]*search\.focus\(\)\[0\]\.setSelectionRange\(0, 0\);\r?\n/m;
let totalCount = 0;

async function styleSdkRoot(root) {
  await writeFile(path.join(root, "turboism-nav.js"), staticHeaderScript);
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
