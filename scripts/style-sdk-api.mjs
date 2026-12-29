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

async function readJsonOptional(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

const [channelManifest, sdkMetadata, sdkBetaMetadata, pythonSdkMetadata] = await Promise.all([
  readJsonOptional(path.join(project, "docs-channels.json")),
  readJsonOptional(path.join(project, "sdk-metadata.json")),
  readJsonOptional(path.join(project, "sdk-beta-metadata.json")),
  readJsonOptional(path.join(project, "python-sdk-metadata.json")),
]);

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function resolveSdkContext(root) {
  const base = path.basename(root).toLowerCase();
  const stableChannel = channelManifest?.channels?.stable ?? {};
  const betaChannel = channelManifest?.channels?.beta ?? {};

  if (base === "sdk-beta" || base.includes("sdk-beta")) {
    const version = sdkBetaMetadata?.version || betaChannel.sdkVersion || betaChannel.version || "";
    return {
      channel: "beta",
      sdkKind: "java",
      version,
      channelLabel: version ? `Beta ${version}` : "Beta",
      docsSuffix: betaChannel.basePath || "/beta",
      activeNav: null,
    };
  }

  if (base === "python-sdk" || base.includes("python-sdk") || base.includes("pdoc")) {
    const version =
      pythonSdkMetadata?.version || betaChannel.sdkVersion || betaChannel.version || "";
    return {
      channel: "beta",
      sdkKind: "python",
      version,
      channelLabel: version ? `Beta ${version}` : "Beta",
      docsSuffix: betaChannel.basePath || "/beta",
      activeNav: null,
    };
  }

  const version = stableChannel.sdkVersion || sdkMetadata?.version || stableChannel.version || "";
  return {
    channel: "stable",
    sdkKind: "java",
    version,
    channelLabel: stableChannel.label || (version ? `Stable ${version}` : "Stable"),
    docsSuffix: stableChannel.basePath || "",
    activeNav: "sdk",
  };
}

const SDK_COPY = {
  en: {
    contextLabel: "SDK channel context",
    kindJava: "Java Javadoc",
    kindPython: "Python SDK",
    switchBetaJava: "Beta Java",
    switchBetaPython: "Beta Python",
    switchStableJava: "Stable Java",
    backToBetaDocs: "Back to Beta Docs",
    backToStableDocs: "Back to Docs",
    pdocNavToggleLabel: "Modules & API",
    pdocNavOpen: "Open module navigation",
    pdocNavClose: "Close module navigation",
  },
  zh: {
    contextLabel: "SDK 通道上下文",
    kindJava: "Java Javadoc",
    kindPython: "Python SDK",
    switchBetaJava: "Beta Java",
    switchBetaPython: "Beta Python",
    switchStableJava: "Stable Java",
    backToBetaDocs: "返回 Beta 文档",
    backToStableDocs: "返回文档",
    pdocNavToggleLabel: "模块与 API",
    pdocNavOpen: "展开模块导航",
    pdocNavClose: "收起模块导航",
  },
  ja: {
    contextLabel: "SDK チャンネルコンテキスト",
    kindJava: "Java Javadoc",
    kindPython: "Python SDK",
    switchBetaJava: "Beta Java",
    switchBetaPython: "Beta Python",
    switchStableJava: "Stable Java",
    backToBetaDocs: "Beta ドキュメントに戻る",
    backToStableDocs: "ドキュメントに戻る",
    pdocNavToggleLabel: "モジュールと API",
    pdocNavOpen: "モジュールナビゲーションを開く",
    pdocNavClose: "モジュールナビゲーションを閉じる",
  },
  ko: {
    contextLabel: "SDK 채널 컨텍스트",
    kindJava: "Java Javadoc",
    kindPython: "Python SDK",
    switchBetaJava: "Beta Java",
    switchBetaPython: "Beta Python",
    switchStableJava: "Stable Java",
    backToBetaDocs: "Beta 문서로 돌아가기",
    backToStableDocs: "문서로 돌아가기",
    pdocNavToggleLabel: "모듈 및 API",
    pdocNavOpen: "모듈 탐색 열기",
    pdocNavClose: "모듈 탐색 닫기",
  },
};

function renderSdkContextBar(ctx) {
  const isBeta = ctx.channel === "beta";
  const kindKey = ctx.sdkKind === "python" ? "kindPython" : "kindJava";
  const backKey = isBeta ? "backToBetaDocs" : "backToStableDocs";
  const switchItems = isBeta
    ? [
        {
          href: "/docs/sdk-beta/index.html",
          key: "switchBetaJava",
          current: ctx.sdkKind === "java",
        },
        {
          href: "/docs/python-sdk/index.html",
          key: "switchBetaPython",
          current: ctx.sdkKind === "python",
        },
        { href: "/docs/sdk/index.html", key: "switchStableJava", current: false },
      ]
    : [
        { href: "/docs/sdk/index.html", key: "switchStableJava", current: true },
        { href: "/docs/sdk-beta/index.html", key: "switchBetaJava", current: false },
        { href: "/docs/python-sdk/index.html", key: "switchBetaPython", current: false },
      ];
  const switches = switchItems
    .map(
      (item) =>
        `<a class="tb-sdk-switch" href="${item.href}" data-tb-sdk-text="${item.key}"${item.current ? ' aria-current="page"' : ""}>${escapeHtml(SDK_COPY.en[item.key])}</a>`,
    )
    .join("");
  const backHref = `/docs/en${ctx.docsSuffix}`;
  return `<div data-turboism-sdk-context data-sdk-channel="${ctx.channel}" data-sdk-kind="${ctx.sdkKind}" data-sdk-version="${escapeHtml(ctx.version)}" class="tb-sdk-context" role="region" aria-label="${escapeHtml(SDK_COPY.en.contextLabel)}"><span class="tb-sdk-context-meta"><span class="tb-sdk-badge" data-sdk-channel-badge="${ctx.channel}">${escapeHtml(ctx.channelLabel)}</span><span class="tb-sdk-kind" data-tb-sdk-text="${kindKey}">${escapeHtml(SDK_COPY.en[kindKey])}</span></span><span class="tb-sdk-context-links">${switches}<a class="tb-sdk-back" data-tb-sdk-docs-link data-sdk-docs-base="/docs" data-sdk-docs-suffix="${escapeHtml(ctx.docsSuffix)}" href="${escapeHtml(backHref)}" data-tb-sdk-text="${backKey}">${escapeHtml(SDK_COPY.en[backKey])}</a></span></div>`;
}

const pdocToolbar = `<div data-turboism-pdoc-toolbar class="tb-pdoc-toolbar"><button type="button" id="tb-pdoc-nav-toggle" class="pdoc-button tb-pdoc-nav-toggle" data-tb-pdoc-nav-toggle aria-controls="tb-pdoc-nav-panel" aria-expanded="false" aria-label="${escapeHtml(SDK_COPY.en.pdocNavOpen)}"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30" aria-hidden="true"><path stroke-linecap="round" stroke="currentColor" stroke-miterlimit="10" stroke-width="2" d="M4 7h22M4 15h22M4 23h22"/></svg><span data-tb-sdk-text="pdocNavToggleLabel">${escapeHtml(SDK_COPY.en.pdocNavToggleLabel)}</span></button></div>`;

function applyBetaTitleMarkers(content, file, ctx) {
  if (ctx.channel !== "beta" || ctx.sdkKind !== "java" || !ctx.version) return content;
  const version = ctx.version;
  const baseVersion = version.replace(/-.+$/, "");
  const versionRe = new RegExp(escapeRegExp(version), "i");
  const baseApiRe = new RegExp(`\\bsdk\\s+${escapeRegExp(baseVersion)}\\s+API\\b`, "i");
  const betaApiText = `sdk ${version} Beta API`;

  let next = content.replace(/<title>([\s\S]*?)<\/title>/i, (match, inner) => {
    if (versionRe.test(inner) && /\bbeta\b/i.test(inner)) return match;
    if (baseApiRe.test(inner)) {
      return `<title>${inner.replace(baseApiRe, betaApiText)}</title>`;
    }
    return `<title>${inner} — Beta ${escapeHtml(version)}</title>`;
  });

  if (path.basename(file).toLowerCase() === "index.html") {
    next = next.replace(
      /<h1\b([^>]*\bclass="[^"]*\btitle\b[^"]*"[^>]*)>([\s\S]*?)<\/h1>/i,
      (match, attrs, inner) => {
        if (versionRe.test(inner) && /\bbeta\b/i.test(inner)) return match;
        if (baseApiRe.test(inner)) {
          return `<h1${attrs}>${inner.replace(baseApiRe, betaApiText)}</h1>`;
        }
        return `<h1${attrs}>${inner} (Beta ${escapeHtml(version)})</h1>`;
      },
    );
  }

  return next;
}

function transformPdocMobileNav(content) {
  const rawToggleRe =
    /<label\b[^>]*\bid="navtoggle"[^>]*>[\s\S]*?<\/label>\s*<input\b[^>]*\bid="togglestate"[^>]*>\s*<div\b([^>]*)>/i;
  if (rawToggleRe.test(content)) {
    return content.replace(
      rawToggleRe,
      `${pdocToolbar}<div id="tb-pdoc-nav-panel" data-tb-pdoc-nav-panel$1>`,
    );
  }
  const panelRe = /<div\b(?=[^>]*\bdata-tb-pdoc-nav-panel\b)([^>]*)>/i;
  if (panelRe.test(content)) {
    return content.replace(panelRe, `${pdocToolbar}<div$1>`);
  }
  return content;
}

const sdkRuntimeScript = `(() => {
 const SDK_COPY=${JSON.stringify(SDK_COPY)};
 const header=document.querySelector('[data-turboism-nav]');
 const contextBar=document.querySelector('[data-turboism-sdk-context]');
 const pdocNav=document.querySelector('nav.pdoc');
 const pdocToggle=pdocNav?pdocNav.querySelector('[data-tb-pdoc-nav-toggle]'):null;
 const pdocPanel=pdocNav?pdocNav.querySelector('[data-tb-pdoc-nav-panel]'):null;
 const getLocale=()=>{
  const raw=header?.getAttribute('data-tb-locale')||'en';
  return SDK_COPY[raw]?raw:'en';
 };
 const updatePdocToggleLabel=(locale)=>{
  if(!pdocToggle)return;
  const copy=SDK_COPY[locale]||SDK_COPY.en;
  const expanded=pdocToggle.getAttribute('aria-expanded')==='true';
  pdocToggle.setAttribute('aria-label',expanded?copy.pdocNavClose:copy.pdocNavOpen);
 };
 const applySdkLocale=(locale)=>{
  const safe=SDK_COPY[locale]?locale:'en';
  const copy=SDK_COPY[safe];
  if(contextBar){
   contextBar.lang=safe==='zh'?'zh-CN':safe;
   contextBar.setAttribute('aria-label',copy.contextLabel);
  }
  document.querySelectorAll('[data-tb-sdk-docs-link]').forEach(link=>{
   const base=(link.getAttribute('data-sdk-docs-base')||'/docs').replace(/\\/+$/,'');
   const suffix=link.getAttribute('data-sdk-docs-suffix')||'';
   link.setAttribute('href',base+'/'+safe+suffix);
  });
  document.querySelectorAll('[data-tb-sdk-text]').forEach(node=>{
   const key=node.getAttribute('data-tb-sdk-text');
   if(key&&copy[key])node.textContent=copy[key];
  });
  updatePdocToggleLabel(safe);
 };
 applySdkLocale(getLocale());
 if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
  window.addEventListener('turboism:locale-change',(event)=>{
   applySdkLocale(event?.detail?.locale||getLocale());
  });
 }
 if(pdocNav&&pdocToggle){
  let open=false;
  const setOpen=(next)=>{
   open=Boolean(next);
   pdocToggle.setAttribute('aria-expanded',String(open));
   if(open)pdocNav.setAttribute('data-pdoc-nav-open','true');
   else pdocNav.removeAttribute('data-pdoc-nav-open');
   updatePdocToggleLabel(getLocale());
  };
  setOpen(false);
  pdocToggle.addEventListener('click',()=>setOpen(!open));
  if(typeof document.addEventListener==='function'){
   document.addEventListener('keydown',(event)=>{
    if(event.key==='Escape'&&open){
     event.preventDefault?.();
     setOpen(false);
     pdocToggle.focus?.();
    }
   });
  }
  if(pdocPanel&&typeof pdocPanel.addEventListener==='function'){
   pdocPanel.addEventListener('click',(event)=>{
    const target=event?.target;
    if(open&&target&&typeof target.closest==='function'&&target.closest('a[href]')){
     setOpen(false);
    }
   });
  }
  const desktopMedia=typeof window!=='undefined'&&typeof window.matchMedia==='function'?window.matchMedia('(min-width: 770px)'):null;
  if(desktopMedia&&typeof desktopMedia.addEventListener==='function'){
   desktopMedia.addEventListener('change',(event)=>{if(event.matches&&open)setOpen(false);});
  }
 }
 const ensurePdocMainAnchor=()=>{
  const main=document.querySelector('main.pdoc');
  if(!main)return;
  if(main.id!=='sdk-main-content')main.id='sdk-main-content';
  if(!main.hasAttribute('tabindex'))main.setAttribute('tabindex','-1');
 };
 if(pdocNav||document.querySelector('main.pdoc')){
  ensurePdocMainAnchor();
  if(typeof MutationObserver==='function'&&document.body){
   const observer=new MutationObserver(()=>{ensurePdocMainAnchor();});
   observer.observe(document.body,{childList:true});
  }
 }
})();`;

const brand =
  (await readFile(path.join(project, "brand/brand.css"), "utf8")) +
  "\n" +
  (await readFile(path.join(project, "brand/typography.css"), "utf8"));
const skipLink =
  '<a data-turboism-skip class="tb-skip-link" href="#sdk-main-content">Skip to main content</a>';
const adapter = `
body{margin:0}body>.flex-box{padding-top:var(--tb-header-height)}body:not(:has(>.flex-box)){padding-top:var(--tb-header-height)}
html{scroll-padding-top:calc(var(--tb-header-height) + 5rem)}
.tb-header a:link,.tb-header a:visited{color:var(--tb-muted)}.tb-header .tb-logo:link,.tb-header .tb-logo:visited,.tb-header a[aria-current=page]{color:var(--tb-violet)}
.tb-sdk-context{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px 20px;background:var(--tb-soft);border-bottom:1px solid var(--tb-border);color:var(--tb-ink);font:500 13px/1.4 var(--tb-sans);box-sizing:border-box}
.tb-sdk-context-meta,.tb-sdk-context-links{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.tb-sdk-badge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.01em;background:var(--tb-violet);color:#fff}
.tb-sdk-badge[data-sdk-channel-badge=beta]{background:var(--tb-yellow);color:var(--tb-ink)}
.tb-sdk-kind{color:var(--tb-muted-on-soft);font-weight:600}
.tb-sdk-context a:link,.tb-sdk-context a:visited{text-decoration:none}
.tb-sdk-switch{display:inline-flex;align-items:center;padding:3px 9px;border-radius:6px;border:1px solid transparent;color:var(--tb-muted-on-soft)}
.tb-sdk-switch:hover{color:var(--tb-violet);border-color:var(--tb-border);background:var(--tb-paper)}
.tb-sdk-switch[aria-current=page]{background:var(--tb-paper);color:var(--tb-ink);border-color:var(--tb-border);font-weight:700}
.tb-sdk-back{display:inline-flex;align-items:center;padding:3px 2px;font-weight:600;color:var(--tb-deep)}
.tb-sdk-back:hover{text-decoration:underline}
.top-nav{background:var(--tb-violet);padding:6px 10px;box-sizing:border-box}.sub-nav,.even-row-color{background:var(--tb-soft)}.odd-row-color{background:var(--tb-paper)}
.nav-bar-cell1-rev,.caption span,.table-tabs button.active-table-tab{background:var(--tb-yellow);color:var(--tb-ink)}
a:link,a:visited{color:var(--tb-violet)}.top-nav a:link,.top-nav a:visited{color:#fff}
.flex-content a[href]:hover,.flex-content a[href]:focus,.flex-content .caption a[href]:active,.sub-nav a[href]:hover,.sub-nav a[href]:focus{color:var(--tb-deep);text-decoration:underline}
.top-nav a[href]:hover,.top-nav a[href]:focus{color:#fff;text-decoration:underline}
.top-nav a:focus-visible{outline:2px solid #fff;outline-offset:2px}
.top-nav ul.nav-list{display:flex;flex-wrap:wrap;align-items:center;gap:2px 4px;margin:0;padding:0}
.top-nav ul.nav-list li{float:none;display:inline-flex;align-items:center;min-height:24px;padding:0 6px;box-sizing:border-box}
.top-nav ul.nav-list li:has(>a){padding:0}
.top-nav ul.nav-list a{display:inline-flex;align-items:center;justify-content:center;min-height:24px;min-width:24px;padding:0 6px;box-sizing:border-box}
.sub-nav ul.sub-nav-list{display:flex;flex-wrap:wrap;align-items:center}
.sub-nav ul.sub-nav-list li{float:none;display:inline-flex;align-items:center;min-height:24px;padding-top:4px;padding-bottom:2px;box-sizing:border-box}
.sub-nav ul.sub-nav-list a{display:inline-flex;align-items:center;min-height:24px;min-width:24px;padding:0 4px;box-sizing:border-box}
.sub-nav .nav-list-search{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;max-width:100%;box-sizing:border-box}
.sub-nav .nav-list-search label{position:static;right:auto}
.sub-nav .nav-list-search #search-input{position:static;right:auto;min-height:28px;max-width:100%;padding:2px 8px 2px 24px;background-position:6px center;border:1px solid var(--tb-muted);border-radius:4px;background-color:#fff;box-sizing:border-box}
.sub-nav .nav-list-search #search-input:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}
.sub-nav .nav-list-search #reset-button{position:static;left:auto;top:auto;min-width:24px;min-height:24px;width:28px;height:28px;flex:0 0 auto;border:1px solid var(--tb-muted);border-radius:4px;background-color:#fff;background-position:center;background-repeat:no-repeat;background-size:12px;cursor:pointer;box-sizing:border-box}
.sub-nav .nav-list-search #reset-button:hover:not(:disabled){border-color:var(--tb-violet);background-color:var(--tb-paper)}
.sub-nav .nav-list-search #reset-button:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}
.sub-nav .nav-list-search #reset-button:disabled{cursor:default;opacity:.5}
a.tb-skip-link,a.tb-skip-link:link,a.tb-skip-link:visited{position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;overflow:hidden;white-space:nowrap;clip-path:inset(50%);color:#fff;background:var(--tb-ink);text-decoration:none}
a.tb-skip-link[href]:focus,a.tb-skip-link[href]:focus-visible{position:fixed;top:12px;left:12px;z-index:70;width:auto;height:auto;overflow:visible;clip-path:none;padding:10px 16px;border-radius:6px;background:var(--tb-ink);color:#fff;font:600 14px/1.2 var(--tb-sans);text-decoration:none;outline:3px solid var(--tb-violet);outline-offset:2px;box-shadow:0 4px 12px rgba(48,41,75,.28)}
.skip-nav:focus-within{position:fixed;top:12px;left:12px;z-index:70;overflow:visible}
.skip-nav:focus-within a[href],.skip-nav:focus-within a[href]:focus,.skip-nav:focus-within a[href]:focus-visible{display:inline-block;padding:10px 16px;border-radius:6px;background:var(--tb-ink);color:#fff;font:600 14px/1.2 var(--tb-sans);text-decoration:none;outline:3px solid var(--tb-violet);outline-offset:2px;box-shadow:0 4px 12px rgba(48,41,75,.28)}
:root{--pdoc-background:var(--tb-paper)}
body:has(>nav.pdoc){font-family:var(--tb-sans);background:var(--tb-paper);color:var(--tb-ink);padding-top:var(--tb-header-height)}
body:has(>nav.pdoc) header.tb-header{position:fixed;inset:0 0 auto;width:100%;max-width:none;padding:0;margin:0;z-index:60}
body:has(>nav.pdoc) header.tb-header nav.tb-nav{position:static;overflow:visible;height:auto;width:auto}
body:has(>nav.pdoc) header.tb-header+main,body:has(>nav.pdoc) header.tb-header+nav.pdoc+main,body:has(>nav.pdoc) .tb-sdk-context+nav.pdoc+main{margin-top:0}
.pdoc{--text:var(--tb-ink);--muted:var(--tb-muted);--link:var(--tb-violet);--link-hover:var(--tb-deep);--code:var(--tb-soft);--active:var(--tb-yellow);--accent:var(--tb-soft);--accent2:var(--tb-border);font-family:var(--tb-sans)}
.pdoc code,.pdoc pre,.pdoc kbd,.pdoc samp{font-family:var(--font-mono,SFMono-Regular,Menlo,Monaco,Consolas,monospace)}
.pdoc *{scroll-margin-top:calc(var(--tb-header-height) + 1.5rem)}
@media(min-width:770px){nav.pdoc{top:var(--tb-header-height);height:calc(100vh - var(--tb-header-height))}body:has(>nav.pdoc)>.tb-sdk-context{margin-left:var(--sidebar-width)}nav.pdoc>.tb-pdoc-toolbar{display:none}nav.pdoc>[data-tb-pdoc-nav-panel]{display:block}main.pdoc{padding-top:2rem}}
@media(max-width:769px){nav.pdoc{position:relative;padding:0;border-right:0;border-bottom:1px solid var(--tb-border);box-shadow:none}nav.pdoc>.tb-pdoc-toolbar{display:flex;align-items:center;padding:.625rem 3vw;background:var(--tb-soft)}nav.pdoc .tb-pdoc-nav-toggle{position:static;display:inline-flex;align-items:center;gap:.5rem;min-height:40px;padding:.375rem .75rem;border:1px solid var(--tb-border);border-radius:6px;background:var(--tb-paper);color:var(--tb-ink);font:600 13px/1.2 var(--tb-sans);cursor:pointer}nav.pdoc .tb-pdoc-nav-toggle:hover{border-color:var(--tb-violet);color:var(--tb-violet)}nav.pdoc .tb-pdoc-nav-toggle:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}nav.pdoc .tb-pdoc-nav-toggle svg{width:18px;height:18px;flex-shrink:0}nav.pdoc>[data-tb-pdoc-nav-panel]{display:none;padding:var(--pad) 3vw;border-top:1px solid var(--tb-border)}nav.pdoc[data-pdoc-nav-open=true]>[data-tb-pdoc-nav-panel]{display:block}nav.pdoc>[data-tb-pdoc-nav-panel]>ul{margin-left:0}nav.pdoc>[data-tb-pdoc-nav-panel]>ul>li>a{padding-left:.25rem}nav.pdoc>[data-tb-pdoc-nav-panel] input[type=search]{max-width:100%;width:100%}}
`;
const searchAutofocus = /^[ \t]*search\.focus\(\)\[0\]\.setSelectionRange\(0, 0\);\r?\n/m;
let totalCount = 0;

async function styleSdkRoot(root) {
  const ctx = resolveSdkContext(root);
  const header = renderStaticHeader(ctx.activeNav, "en", {
    skipHref: null,
    docsSuffix: ctx.docsSuffix,
  });
  const contextBar = renderSdkContextBar(ctx);

  await writeFile(path.join(root, "turboism-nav.js"), staticHeaderScript + "\n" + sdkRuntimeScript);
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
        .replace(/<div\b[^>]*data-turboism-sdk-context[\s\S]*?<\/div>/g, "")
        .replace(/<div\b[^>]*data-turboism-pdoc-toolbar[^>]*>[\s\S]*?<\/div>/g, "")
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
      content = applyBetaTitleMarkers(content, file, ctx);
      if (/<div class="flex-box">/.test(content)) {
        content = content
          .replace(
            '<div class="flex-box">',
            `<div class="flex-box">${skipLink}${header}${contextBar}`,
          )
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
          .replace(/<body\b[^>]*>/i, (value) => `${value}${skipLink}${header}${contextBar}`)
          .replace(
            /<nav\b(?=[^>]*\bclass="[^"]*\bpdoc\b[^"]*")(?![^>]*\baria-label=)([^>]*)>/i,
            '<nav$1 aria-label="Python SDK API navigation">',
          )
          .replace(/<main\b([^>]*)>/i, (tag, attrs) => {
            let next = attrs;
            if (!/\bid=/i.test(next)) next += ' id="sdk-main-content"';
            if (!/\btabindex=/i.test(next)) next += ' tabindex="-1"';
            return `<main${next}>`;
          });
        content = transformPdocMobileNav(content);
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
