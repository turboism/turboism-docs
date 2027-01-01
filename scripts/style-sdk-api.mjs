import { readFile, writeFile, readdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderStaticHeader, staticHeaderScript } from "../brand/static-header.mjs";
import { externalizePdocSearchScript } from "./sync-python-sdk-api.mjs";
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetRoots =
  process.argv.length > 2
    ? process.argv.slice(2).map((arg) => path.resolve(arg))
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

const encodeRelativePath = (relativePath) =>
  relativePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

async function collectHtmlManifest(root) {
  const paths = new Set();
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
      const rel = path.relative(root, fullPath).split(path.sep).join("/");
      paths.add(rel);
    }
  }
  await walk(root);
  return paths;
}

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
    fallbackToStableRoot: "Beta-only page — Stable Java opens the Stable SDK home.",
    fallbackToBetaRoot: "Stable-only page — Beta Java opens the Beta SDK home.",
    fallbackBannerFromBeta:
      "That API page is only available in Beta Java SDK, so you were redirected to the Stable SDK home.",
    fallbackBannerFromStable:
      "That API page is only available in Stable Java SDK, so you were redirected to the Beta SDK home.",
    fallbackDismiss: "Dismiss notice",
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
    fallbackToStableRoot: "此页面仅存在于 Beta 通道，切换至 Stable Java 将打开稳定版 SDK 首页。",
    fallbackToBetaRoot: "此页面仅存在于稳定版通道，切换至 Beta Java 将打开 Beta SDK 首页。",
    fallbackBannerFromBeta: "原 API 页面仅存在于 Beta Java SDK，已为您跳转至稳定版 SDK 首页。",
    fallbackBannerFromStable: "原 API 页面仅存在于稳定版 Java SDK，已为您跳转至 Beta SDK 首页。",
    fallbackDismiss: "关闭提示",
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
    fallbackToStableRoot:
      "このページは Beta 専用です。Stable Java に切り替えると安定版 SDK トップへ移動します。",
    fallbackToBetaRoot:
      "このページは安定版専用です。Beta Java に切り替えると Beta SDK トップへ移動します。",
    fallbackBannerFromBeta:
      "元の API ページは Beta Java SDK 専用のため、安定版 SDK トップへ移動しました。",
    fallbackBannerFromStable:
      "元の API ページは安定版 Java SDK 専用のため、Beta SDK トップへ移動しました。",
    fallbackDismiss: "通知を閉じる",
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
    fallbackToStableRoot:
      "이 페이지는 Beta 전용입니다. Stable Java로 전환하면 안정판 SDK 홈으로 이동합니다.",
    fallbackToBetaRoot:
      "이 페이지는 안정판 전용입니다. Beta Java로 전환하면 Beta SDK 홈으로 이동합니다.",
    fallbackBannerFromBeta:
      "이전 API 페이지는 Beta Java SDK 전용이므로 안정판 SDK 홈으로 이동했습니다.",
    fallbackBannerFromStable:
      "이전 API 페이지는 안정판 Java SDK 전용이므로 Beta SDK 홈으로 이동했습니다.",
    fallbackDismiss: "알림 닫기",
  },
};

function resolveJavaCounterpartSwitch(targetChannel, relativePath, counterpartManifest) {
  const basePrefix = targetChannel === "beta" ? "/docs/sdk-beta" : "/docs/sdk";
  const defaultHref = `${basePrefix}/index.html`;
  if (!counterpartManifest || !relativePath) {
    return { href: defaultHref, samePage: false, isFallback: false, fallbackKey: null };
  }
  if (counterpartManifest.has(relativePath)) {
    return {
      href: `${basePrefix}/${encodeRelativePath(relativePath)}`,
      samePage: true,
      isFallback: false,
      fallbackKey: null,
    };
  }
  const sourceParam = targetChannel === "beta" ? "from-stable" : "from-beta";
  return {
    href: `${defaultHref}?tb_sdk_fallback=${sourceParam}`,
    samePage: false,
    isFallback: true,
    fallbackKey: targetChannel === "beta" ? "fallbackToBetaRoot" : "fallbackToStableRoot",
  };
}

function renderSdkContextBar(ctx, relativePath = "", counterpartManifest = null) {
  const isBeta = ctx.channel === "beta";
  const isJava = ctx.sdkKind === "java";
  const kindKey = ctx.sdkKind === "python" ? "kindPython" : "kindJava";
  const backKey = isBeta ? "backToBetaDocs" : "backToStableDocs";
  const currentJavaHref =
    isJava && relativePath
      ? `${isBeta ? "/docs/sdk-beta" : "/docs/sdk"}/${encodeRelativePath(relativePath)}`
      : isBeta
        ? "/docs/sdk-beta/index.html"
        : "/docs/sdk/index.html";
  const counterpartTarget = isJava
    ? resolveJavaCounterpartSwitch(isBeta ? "stable" : "beta", relativePath, counterpartManifest)
    : null;
  const switchItems = isBeta
    ? [
        {
          href: isJava ? currentJavaHref : "/docs/sdk-beta/index.html",
          key: "switchBetaJava",
          current: ctx.sdkKind === "java",
          samePage: false,
          isFallback: false,
          fallbackKey: null,
        },
        {
          href: "/docs/python-sdk/index.html",
          key: "switchBetaPython",
          current: ctx.sdkKind === "python",
          samePage: false,
          isFallback: false,
          fallbackKey: null,
        },
        {
          href: counterpartTarget ? counterpartTarget.href : "/docs/sdk/index.html",
          key: "switchStableJava",
          current: false,
          samePage: Boolean(counterpartTarget?.samePage),
          isFallback: Boolean(counterpartTarget?.isFallback),
          fallbackKey: counterpartTarget?.fallbackKey || null,
        },
      ]
    : [
        {
          href: currentJavaHref,
          key: "switchStableJava",
          current: true,
          samePage: false,
          isFallback: false,
          fallbackKey: null,
        },
        {
          href: counterpartTarget ? counterpartTarget.href : "/docs/sdk-beta/index.html",
          key: "switchBetaJava",
          current: false,
          samePage: Boolean(counterpartTarget?.samePage),
          isFallback: Boolean(counterpartTarget?.isFallback),
          fallbackKey: counterpartTarget?.fallbackKey || null,
        },
        {
          href: "/docs/python-sdk/index.html",
          key: "switchBetaPython",
          current: false,
          samePage: false,
          isFallback: false,
          fallbackKey: null,
        },
      ];
  const fallbackItem = switchItems.find((item) => item.isFallback && item.fallbackKey);
  const switches = switchItems
    .map((item) => {
      const attrs = [
        `class="tb-sdk-switch"`,
        `href="${escapeHtml(item.href)}"`,
        `data-tb-sdk-text="${item.key}"`,
      ];
      if (item.current) attrs.push('aria-current="page"');
      if (item.samePage) attrs.push('data-tb-sdk-same-page="true"');
      if (item.isFallback && item.fallbackKey) {
        attrs.push('data-tb-sdk-fallback="true"');
        attrs.push(`data-tb-sdk-fallback-key="${item.fallbackKey}"`);
        attrs.push(`title="${escapeHtml(SDK_COPY.en[item.fallbackKey])}"`);
        attrs.push('aria-describedby="tb-sdk-fallback-note"');
      }
      return `<a ${attrs.join(" ")}>${escapeHtml(SDK_COPY.en[item.key])}</a>`;
    })
    .join("");
  const fallbackNote = fallbackItem
    ? `<span id="tb-sdk-fallback-note" class="tb-sdk-fallback-note" data-tb-sdk-fallback-note data-tb-sdk-text="${fallbackItem.fallbackKey}">${escapeHtml(SDK_COPY.en[fallbackItem.fallbackKey])}</span>`
    : "";
  const backHref = `/docs/en${ctx.docsSuffix}`;
  return `<div data-turboism-sdk-context data-sdk-channel="${ctx.channel}" data-sdk-kind="${ctx.sdkKind}" data-sdk-version="${escapeHtml(ctx.version)}" class="tb-sdk-context" role="region" aria-label="${escapeHtml(SDK_COPY.en.contextLabel)}"><span class="tb-sdk-context-meta"><span class="tb-sdk-badge" data-sdk-channel-badge="${ctx.channel}">${escapeHtml(ctx.channelLabel)}</span><span class="tb-sdk-kind" data-tb-sdk-text="${kindKey}">${escapeHtml(SDK_COPY.en[kindKey])}</span></span><span class="tb-sdk-context-links">${switches}<a class="tb-sdk-back" data-tb-sdk-docs-link data-sdk-docs-base="/docs" data-sdk-docs-suffix="${escapeHtml(ctx.docsSuffix)}" href="${escapeHtml(backHref)}" data-tb-sdk-text="${backKey}">${escapeHtml(SDK_COPY.en[backKey])}</a></span>${fallbackNote}</div>`;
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
  document.querySelectorAll('[data-tb-sdk-fallback-key]').forEach(node=>{
   const key=node.getAttribute('data-tb-sdk-fallback-key');
   if(key&&copy[key])node.setAttribute('title',copy[key]);
  });
  document.querySelectorAll('[data-tb-sdk-fallback-dismiss]').forEach(node=>{
   node.setAttribute('aria-label',copy.fallbackDismiss);
  });
  updatePdocToggleLabel(safe);
 };
 const syncSwitchHashes=()=>{
  const hash=typeof window!=='undefined'&&window.location&&typeof window.location.hash==='string'?window.location.hash:'';
  document.querySelectorAll('.tb-sdk-switch[data-tb-sdk-same-page="true"]').forEach(link=>{
   if(link.getAttribute('data-tb-sdk-fallback')==='true')return;
   const existingBase=link.getAttribute('data-tb-sdk-base-href');
   const baseHref=existingBase||(link.getAttribute('href')||'').split('#')[0];
   if(!existingBase&&baseHref)link.setAttribute('data-tb-sdk-base-href',baseHref);
   if(baseHref)link.setAttribute('href',hash?baseHref+hash:baseHref);
  });
 };
 const initFallbackBanner=()=>{
  if(!contextBar||typeof document.createElement!=='function')return;
  if(document.querySelector('[data-tb-sdk-fallback-banner]'))return;
  const search=typeof window!=='undefined'&&window.location&&typeof window.location.search==='string'?window.location.search:'';
  if(!search||typeof URLSearchParams!=='function')return;
  const params=new URLSearchParams(search);
  const source=params.get('tb_sdk_fallback');
  const textKey=source==='from-beta'?'fallbackBannerFromBeta':source==='from-stable'?'fallbackBannerFromStable':null;
  if(!textKey)return;
  const copy=SDK_COPY[getLocale()]||SDK_COPY.en;
  const banner=document.createElement('div');
  banner.className='tb-sdk-fallback-banner';
  banner.setAttribute('data-tb-sdk-fallback-banner','true');
  banner.setAttribute('role','status');
  banner.setAttribute('aria-live','polite');
  const textNode=document.createElement('span');
  textNode.className='tb-sdk-fallback-banner-text';
  textNode.setAttribute('data-tb-sdk-text',textKey);
  textNode.textContent=copy[textKey];
  const dismissBtn=document.createElement('button');
  dismissBtn.type='button';
  dismissBtn.className='tb-sdk-fallback-dismiss';
  dismissBtn.setAttribute('data-tb-sdk-fallback-dismiss','true');
  dismissBtn.setAttribute('aria-label',copy.fallbackDismiss);
  dismissBtn.textContent='\u00d7';
  dismissBtn.addEventListener('click',()=>{
   banner.remove?.();
   if(typeof window!=='undefined'&&window.history&&typeof window.history.replaceState==='function'){
    try{
     const nextParams=new URLSearchParams(window.location.search||'');
     nextParams.delete('tb_sdk_fallback');
     const nextSearch=nextParams.toString();
     const nextUrl=(window.location.pathname||'')+(nextSearch?'?'+nextSearch:'')+(window.location.hash||'');
     window.history.replaceState(null,'',nextUrl);
    }catch{}
   }
  });
  banner.appendChild(textNode);
  banner.appendChild(dismissBtn);
  if(typeof contextBar.insertAdjacentElement==='function'){
   contextBar.insertAdjacentElement('afterend',banner);
  }else if(contextBar.parentNode&&typeof contextBar.parentNode.insertBefore==='function'){
   contextBar.parentNode.insertBefore(banner,contextBar.nextSibling||null);
  }
 };
 initFallbackBanner();
 applySdkLocale(getLocale());
 syncSwitchHashes();
 document.querySelectorAll('.tb-sdk-switch[data-tb-sdk-same-page="true"]').forEach(link=>{
  if(typeof link.addEventListener==='function'){
   link.addEventListener('click',syncSwitchHashes);
  }
 });
 if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
  window.addEventListener('hashchange',syncSwitchHashes);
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
 const initJavadocLazySearch=()=>{
  if(typeof document.getElementById!=='function')return;
  const searchInput=document.getElementById('search-input');
  if(!searchInput)return;
  const resetButton=document.getElementById('reset-button');
  const watermark='Search';
  searchInput.disabled=false;
  searchInput.removeAttribute?.('disabled');
  if(resetButton){
   resetButton.disabled=false;
   resetButton.removeAttribute?.('disabled');
  }
  if(searchInput.value===''||searchInput.value==='search'||searchInput.value===watermark){
   searchInput.value=watermark;
   searchInput.classList?.add('watermark');
  }
  let loadStarted=false;
  let searchReady=false;
  let pendingQuery='';
  let hadUserFocus=false;
  const clearWatermark=()=>{
   if(searchReady)return;
   if(searchInput.value===watermark||searchInput.value==='search'){
    searchInput.value='';
    searchInput.classList?.remove('watermark');
   }
  };
  const onPreloadBlur=()=>{
   if(searchReady)return;
   hadUserFocus=false;
   if(searchInput.value.length===0){
    searchInput.value=watermark;
    searchInput.classList?.add('watermark');
   }
  };
  const onPreloadInput=()=>{
   if(searchReady)return;
   if(searchInput.classList?.contains('watermark')){
    searchInput.classList.remove('watermark');
   }
   pendingQuery=searchInput.value;
   loadSearchAssets();
  };
  const onPreloadReset=(event)=>{
   if(searchReady)return;
   event?.preventDefault?.();
   pendingQuery='';
   searchInput.value='';
   searchInput.classList?.remove('watermark');
   searchInput.focus?.();
  };
  const loadScript=(src)=>{
   const existing=document.querySelector?.('script[data-tb-lazy-search="'+src+'"]');
   if(existing){
    return existing.getAttribute?.('data-tb-loaded')==='true'
     ?Promise.resolve()
     :new Promise((resolve,reject)=>{
      existing.addEventListener('load',()=>resolve(),{once:true});
      existing.addEventListener('error',(err)=>reject(err),{once:true});
     });
   }
   return new Promise((resolve,reject)=>{
    const scriptEl=document.createElement('script');
    scriptEl.type='text/javascript';
    scriptEl.src=src;
    scriptEl.async=true;
    scriptEl.setAttribute('data-tb-lazy-search',src);
    scriptEl.addEventListener('load',()=>{
     scriptEl.setAttribute('data-tb-loaded','true');
     resolve();
    },{once:true});
    scriptEl.addEventListener('error',(err)=>{
     scriptEl.remove?.();
     reject(err);
    },{once:true});
    const target=document.head||document.getElementsByTagName?.('head')?.[0]||document.body;
    target?.appendChild(scriptEl);
   });
  };
  const finalizeSearchReady=()=>{
   searchReady=true;
   searchInput.removeEventListener?.('blur',onPreloadBlur);
   searchInput.removeEventListener?.('input',onPreloadInput);
   resetButton?.removeEventListener?.('click',onPreloadReset);
   const $=typeof window!=='undefined'?window.jQuery:null;
   if(typeof $!=='function')return;
   const $search=$('#search-input');
   const liveVal=typeof searchInput.value==='string'?searchInput.value:'';
   const currentQuery=liveVal&&liveVal!==watermark&&liveVal!=='search'?liveVal:pendingQuery;
   if(currentQuery&&currentQuery!==watermark&&currentQuery!=='search'){
    $search.val(currentQuery).removeClass('watermark');
    if(hadUserFocus||document.activeElement===searchInput){
     $search.trigger?.('focus');
     const len=currentQuery.length;
     if(typeof searchInput.setSelectionRange==='function'){
      try{searchInput.setSelectionRange(len,len);}catch{}
     }
    }
    if(typeof $search.catcomplete==='function'){
     $search.catcomplete('search',currentQuery);
    }
   }else if(hadUserFocus||document.activeElement===searchInput){
    $search.val('').removeClass('watermark');
   }
  };
  const loadSearchAssets=()=>{
   if(loadStarted)return;
   loadStarted=true;
   const rootPrefix=typeof window!=='undefined'&&typeof window.pathtoroot==='string'?window.pathtoroot:'./';
   const indexFiles=[
    'module-search-index.js',
    'package-search-index.js',
    'type-search-index.js',
    'member-search-index.js',
    'tag-search-index.js',
   ];
   for(const file of indexFiles){
    loadScript(rootPrefix+file).catch(()=>{});
   }
   Promise.resolve()
    .then(()=>(typeof window!=='undefined'&&window.jQuery?undefined:loadScript(rootPrefix+'script-dir/jquery-3.7.1.min.js')))
    .then(()=>(typeof window!=='undefined'&&window.jQuery?.ui?.autocomplete?undefined:loadScript(rootPrefix+'script-dir/jquery-ui.min.js')))
    .then(()=>loadScript(rootPrefix+'search.js'))
    .then(()=>{
     if(typeof window!=='undefined'&&typeof window.jQuery==='function'){
      window.jQuery(finalizeSearchReady);
     }else{
      finalizeSearchReady();
     }
    })
    .catch(()=>{
     loadStarted=false;
     bindFirstInteract();
    });
  };
  const onFirstInteract=(event)=>{
   if(event?.type==='focus'||event?.type==='pointerdown'){
    hadUserFocus=true;
   }
   clearWatermark();
   loadSearchAssets();
  };
  const bindFirstInteract=()=>{
   searchInput.addEventListener('focus',onFirstInteract,{once:true});
   searchInput.addEventListener('pointerdown',onFirstInteract,{once:true});
   searchInput.addEventListener('keydown',onFirstInteract,{once:true});
  };
  searchInput.addEventListener('blur',onPreloadBlur);
  searchInput.addEventListener('input',onPreloadInput);
  resetButton?.addEventListener('click',onPreloadReset);
  bindFirstInteract();
 };
 if(document.readyState==='loading'&&typeof document.addEventListener==='function'){
  document.addEventListener('DOMContentLoaded',initJavadocLazySearch,{once:true});
 }else{
  initJavadocLazySearch();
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
.tb-header a:link,.tb-header a:visited{color:var(--tb-muted)}.tb-header .tb-logo:link,.tb-header .tb-logo:visited{color:var(--tb-violet)}.tb-header a[aria-current=page]{color:var(--tb-deep)}
.tb-sdk-context{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px 20px;background:var(--tb-soft);border-bottom:1px solid var(--tb-border);color:var(--tb-ink);font:500 13px/1.4 var(--tb-sans);box-sizing:border-box}
.tb-sdk-context-meta,.tb-sdk-context-links{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.tb-sdk-badge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.01em;background:var(--tb-violet);color:#fff}
.tb-sdk-badge[data-sdk-channel-badge=beta]{background:var(--tb-yellow);color:var(--tb-ink)}
.tb-sdk-kind{color:var(--tb-muted-on-soft);font-weight:600}
.tb-sdk-context a:link,.tb-sdk-context a:visited{text-decoration:none}
.tb-sdk-switch{display:inline-flex;align-items:center;padding:3px 9px;border-radius:6px;border:1px solid transparent;color:var(--tb-muted-on-soft)}
.tb-sdk-switch:hover{color:var(--tb-violet);border-color:var(--tb-border);background:var(--tb-paper)}
.tb-sdk-switch[aria-current=page]{background:var(--tb-paper);color:var(--tb-ink);border-color:var(--tb-border);font-weight:700}
.tb-sdk-switch[data-tb-sdk-fallback=true]{border-style:dashed;border-color:var(--tb-border)}
.tb-sdk-fallback-note{flex:1 0 100%;display:flex;align-items:center;gap:8px;padding:5px 10px;border-radius:6px;background:var(--tb-paper);border:1px solid var(--tb-border);color:var(--tb-ink);font-size:12px;line-height:1.4;box-sizing:border-box}
.tb-sdk-fallback-note::before{content:"";width:7px;height:7px;border-radius:999px;background:var(--tb-yellow);border:1px solid var(--tb-ink);flex:0 0 auto}
.tb-sdk-fallback-banner{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 20px;background:var(--tb-paper);border-bottom:1px solid var(--tb-border);border-left:4px solid var(--tb-yellow);color:var(--tb-ink);font:500 13px/1.4 var(--tb-sans);box-sizing:border-box}
.tb-sdk-fallback-banner-text{min-width:0}
.tb-sdk-fallback-dismiss{display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:28px;padding:0 8px;border:1px solid var(--tb-border);border-radius:6px;background:var(--tb-soft);color:var(--tb-ink);font:700 16px/1 var(--tb-sans);cursor:pointer;flex:0 0 auto}
.tb-sdk-fallback-dismiss:hover{border-color:var(--tb-violet);color:var(--tb-violet);background:var(--tb-paper)}
.tb-sdk-fallback-dismiss:focus-visible{outline:2px solid var(--tb-violet);outline-offset:2px}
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
ul.ui-autocomplete li.result-item{min-height:28px;box-sizing:border-box}
ul.ui-autocomplete li.result-item .ui-menu-item-wrapper{display:flex;align-items:center;min-height:28px;padding:4px 1em 4px .4em;box-sizing:border-box}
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
const searchWatermarkReset =
  /([ \t]*)search\.val\(''\);\r?\n\1search\.prop\("disabled", false\);\r?\n\1reset\.prop\("disabled", false\);\r?\n\1search\.val\(watermark\)\.addClass\('watermark'\);/;
const scrollThrottleBug =
  /([ \t]*)contentDiv\.addEventListener\("scroll",\s*function\(e\)\s*\{\r?\n[ \t]*var timeoutID;\r?\n([\s\S]*?)\r?\n\1\}\);/;
const javadocScriptTag =
  /<script\b(?![^>]*\b(?:defer|async)\b)([^>]*\bsrc="(?:[^"]*\/)?script\.js"[^>]*)><\/script>/gi;
const javadocJqueryScriptTags =
  /[ \t]*<script\b[^>]*\bsrc="(?:[^"]*\/)?script-dir\/jquery(?:-[0-9.]+)?(?:-ui)?\.min\.js"[^>]*><\/script>\r?\n?/gi;
const javadocEagerLoadScripts =
  /\r?\n?[ \t]*loadScripts\(\s*document\s*,\s*['"]script['"]\s*\)\s*;?/g;
let totalCount = 0;

async function styleSdkRoot(root, javaManifests) {
  const ctx = resolveSdkContext(root);
  const header = renderStaticHeader(ctx.activeNav, "en", {
    skipHref: null,
    docsSuffix: ctx.docsSuffix,
  });
  const counterpartManifest =
    ctx.sdkKind === "java"
      ? ctx.channel === "beta"
        ? javaManifests.stable
        : javaManifests.beta
      : null;

  await writeFile(path.join(root, "turboism-nav.js"), staticHeaderScript + "\n" + sdkRuntimeScript);
  await writeFile(path.join(root, "turboism-brand.css"), brand + adapter);
  const pdocThemeCssPath = path.join(root, "pdoc-theme.css");
  let pdocThemeCssContent = await readFile(pdocThemeCssPath, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  let hasPdocThemeCss = pdocThemeCssContent !== null;
  const pdocSearchUiPath = path.join(root, "pdoc-search-ui.js");
  let pdocSearchUiContent = await readFile(pdocSearchUiPath, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  // Javadoc focuses the search box as soon as the page is ready. That steals focus from whatever the visitor has just
  // opened (the QQ panel closes on focusout), so drop only this autofocus call; the reset button still focuses it.
  const searchScript = path.join(root, "search.js");
  const searchOriginal = await readFile(searchScript, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (searchOriginal !== null) {
    const searchStyled = searchOriginal
      .replace(searchAutofocus, "")
      .replace(
        searchWatermarkReset,
        "$1var existingVal = search.val();\n$1var hasUserInput = existingVal && existingVal !== 'search' && existingVal !== watermark;\n$1search.prop(\"disabled\", false);\n$1reset.prop(\"disabled\", false);\n$1if (!hasUserInput && document.activeElement !== search[0]) {\n$1    search.val(watermark).addClass('watermark');\n$1} else if (!hasUserInput) {\n$1    search.val('').removeClass('watermark');\n$1}",
      );
    if (searchStyled !== searchOriginal) await writeFile(searchScript, searchStyled);
  }
  // Javadoc declares `var timeoutID;` inside the scroll listener callback, defeating the 100 ms throttle and calling
  // history.replaceState on every scroll tick. Hoist it into the outer closure and mark the listener passive.
  const javadocScript = path.join(root, "script.js");
  const javadocScriptOriginal = await readFile(javadocScript, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (javadocScriptOriginal !== null) {
    const javadocScriptStyled = javadocScriptOriginal.replace(
      scrollThrottleBug,
      '$1var timeoutID;\n$1contentDiv.addEventListener("scroll", function(e) {\n$2\n$1}, { passive: true });',
    );
    if (javadocScriptStyled !== javadocScriptOriginal) {
      await writeFile(javadocScript, javadocScriptStyled);
    }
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
      const relativePath = path.relative(root, file).split(path.sep).join("/");
      const contextBar = renderSdkContextBar(ctx, relativePath, counterpartManifest);
      let content = original
        .replace(/<link\b[^>]*data-turboism-pdoc-style[^>]*>\s*/g, "")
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
      const pdocStyleHref = href.replace("turboism-brand.css", "pdoc-theme.css");
      const scriptHref = href.replace("turboism-brand.css", "turboism-nav.js");
      const isPdocPage = /<nav\b[^>]*\bclass="[^"]*\bpdoc\b[^"]*"/i.test(content);
      if (ctx.sdkKind === "java") {
        content = content
          .replace(javadocScriptTag, "<script$1 defer></script>")
          .replace(javadocJqueryScriptTags, "")
          .replace(javadocEagerLoadScripts, "");
      }
      if (isPdocPage) {
        const extractedStyles = [];
        content = content.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, (headBlock) =>
          headBlock.replace(/[ \t]*<style\b[^>]*>([\s\S]*?)<\/style>[ \t]*\r?\n?/gi, (_, css) => {
            const trimmed = css.trim();
            if (trimmed) extractedStyles.push(trimmed);
            return "";
          }),
        );
        if (extractedStyles.length > 0) {
          const nextPdocCss = `${extractedStyles.join("\n")}\n`;
          if (pdocThemeCssContent !== nextPdocCss) {
            await writeFile(pdocThemeCssPath, nextPdocCss);
            pdocThemeCssContent = nextPdocCss;
          }
          hasPdocThemeCss = true;
        }
        const relDir = path.relative(path.dirname(file), root).split(path.sep).join("/");
        const pdocRootPrefix = relDir ? `${relDir}/` : "";
        const {
          html: searchExternalizedHtml,
          searchUiScript,
          externalized,
        } = externalizePdocSearchScript(content, pdocRootPrefix);
        content = searchExternalizedHtml;
        if (externalized && searchUiScript && pdocSearchUiContent !== searchUiScript) {
          await writeFile(pdocSearchUiPath, searchUiScript);
          pdocSearchUiContent = searchUiScript;
        }
      }
      const pdocStyleTag =
        isPdocPage && hasPdocThemeCss
          ? `<link data-turboism-pdoc-style rel="stylesheet" href="${pdocStyleHref}">`
          : "";
      content = content.replace(
        /<\/head>/i,
        `${pdocStyleTag}<link data-turboism-style rel="stylesheet" href="${fontHref}"><link data-turboism-style rel="stylesheet" href="${href}"><script data-turboism-script src="${scriptHref}" defer></script>\n</head>`,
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

const javaManifests = { stable: null, beta: null };
for (const root of existingRoots) {
  const ctx = resolveSdkContext(root);
  if (ctx.sdkKind === "java") {
    javaManifests[ctx.channel] = await collectHtmlManifest(root);
  }
}

for (const root of existingRoots) {
  await styleSdkRoot(root, javaManifests);
}
console.log(`Styled ${totalCount} SDK HTML pages; API content and reference URLs preserved.`);
