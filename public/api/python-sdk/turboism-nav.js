(() => {
 const BRAND_LOCALES=["en","zh","ja","ko"];
 const DEFAULT_BRAND_DOCS_HREF="https://turboism.dev/docs";
 const DOCS_BASE_HREF="https://turboism.dev/docs";
 const THOUSAND_THRESHOLD=1000;
 const COMPACT_HUNDRED_THOUSAND=100000;
 const MILLION_THRESHOLD=1000000;
 const MILLION_ROUNDING_BOUNDARY=999950;
 const DEFAULT_GITHUB_STAR_LABELS={"githubLabel":"Turboism GitHub","githubTitle":"GitHub","githubStarSingular":"star","githubStarPlural":"stars","githubStarsTitle":"GitHub ({count} {unit})"};
 const persistLanguagePreference=function persistLanguagePreference(language) {
  if (typeof window === "undefined" || !["en", "zh", "ja", "ko"].includes(language)) return;
  const name = "turboism-language";
  const host = window.location.hostname;
  const shared = host === "turboism.dev" || host.endsWith(".turboism.dev");
  const domain = shared ? "; Domain=.turboism.dev" : "";
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const paths = new Set([
    "/",
    "/docs",
    "/learn",
    "/plugins",
    "/thanks",
    "/sdk",
    "/download",
    "/sponsor",
  ]);
  const segments = window.location.pathname.split("/").filter(Boolean);
  for (let i = 1; i <= segments.length; i++) {
    const path = "/" + segments.slice(0, i).join("/");
    paths.add(path);
    paths.add(path + "/");
  }
  // Cookies with identical names but different host/path scopes otherwise shadow
  // the new shared value. Retire those legacy variants before writing the value.
  const scopes = shared ? ["", "; Domain=" + host, "; Domain=.turboism.dev"] : [""];
  for (const path of paths)
    for (const scope of new Set(scopes)) {
      document.cookie = `${name}=; Path=${path}; Max-Age=0; SameSite=Lax${scope}${secure}`;
    }
  document.cookie = `${name}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${domain}${secure}`;
  try {
    for (const key of [name, "turboism-interface-language", "turboism.learn.locale"])
      window.localStorage.setItem(key, language);
  } catch {
    /* The shared cookie remains sufficient when storage is unavailable. */
  }
  window.dispatchEvent(new CustomEvent("turboism:language", { detail: language }));
};
 const readLanguagePreference=function readLanguagePreference() {
  if (typeof window === "undefined") return null;
  const valid = (value) => ["en", "zh", "ja", "ko"].includes(value);
  const values = document.cookie
    .split(/;\s*/)
    .filter((row) => row.startsWith("turboism-language="))
    .map((row) => row.slice("turboism-language=".length));
  const cookie = values.find(valid);
  if (cookie) return cookie;
  try {
    for (const key of [
      "turboism-language",
      "turboism-interface-language",
      "turboism.learn.locale",
    ]) {
      const value = window.localStorage.getItem(key);
      if (valid(value)) return value;
    }
  } catch {
    /* Browser language remains available without local storage. */
  }
  const language = window.navigator?.language?.split("-")[0]?.toLowerCase();
  return valid(language) ? language : null;
};
 const attachMenu=function attachMenu(root) {
  const details = root.matches?.("details.tb-menu") ? root : root.querySelector("details.tb-menu");
  if (!details) return () => {};
  const doc = details.ownerDocument,
    win = doc.defaultView;
  const summary = details.querySelector(":scope > summary") || details.querySelector("summary");
  const panel = details.querySelector(".tb-menu-panel");
  const close = (restore = false) => {
    if (!details.open) return;
    details.open = false;
    if (restore && summary) summary.focus();
  };
  const onKeyDown = (event) => {
    if (event.key !== "Escape" || !details.open) return;
    event.preventDefault();
    const active = doc.activeElement;
    close(Boolean(active && details.contains(active)));
  };
  const onFocusOut = (event) => {
    if (details.open && event.relatedTarget && !details.contains(event.relatedTarget)) close();
  };
  const onPointerDown = (event) => {
    if (details.open && !details.contains(event.target)) close();
  };
  const onClick = (event) => {
    if (!details.open) return;
    const link = event.target?.closest?.("a[href]");
    if (link && panel?.contains(link)) close();
  };
  const hasTools = Boolean(
    details.closest?.(".tb-header-row")?.querySelector?.(":scope > .tb-tools"),
  );
  const media = win?.matchMedia?.(hasTools ? "(min-width: 1500px)" : "(min-width: 1200px)");
  const onMediaChange = (event) => {
    if (event.matches) close();
  };
  doc.addEventListener("keydown", onKeyDown);
  doc.addEventListener("pointerdown", onPointerDown);
  details.addEventListener("focusout", onFocusOut);
  details.addEventListener("click", onClick);
  if (media) {
    if (media.matches) close();
    if (typeof media.addEventListener === "function")
      media.addEventListener("change", onMediaChange);
    else if (typeof media.addListener === "function") media.addListener(onMediaChange);
  }
  return () => {
    doc.removeEventListener("keydown", onKeyDown);
    doc.removeEventListener("pointerdown", onPointerDown);
    details.removeEventListener("focusout", onFocusOut);
    details.removeEventListener("click", onClick);
    if (media) {
      if (typeof media.removeEventListener === "function")
        media.removeEventListener("change", onMediaChange);
      else if (typeof media.removeListener === "function") media.removeListener(onMediaChange);
    }
  };
};
 const normalizeBrandLocale=function normalizeBrandLocale(locale) {
  return BRAND_LOCALES.includes(locale) ? locale : "en";
};
 const resolveBrandDocsHref=function resolveBrandDocsHref(locale = "en", baseHref = DEFAULT_BRAND_DOCS_HREF) {
  const safeLocale = normalizeBrandLocale(locale);
  const cleanBase = String(baseHref || DEFAULT_BRAND_DOCS_HREF).replace(/\/+$/, "");
  return `${cleanBase}/${safeLocale}`;
};
 const isValidStarCount=function isValidStarCount(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
};
 const formatGitHubStars=function formatGitHubStars(count) {
  if (!isValidStarCount(count)) return "";
  if (count < THOUSAND_THRESHOLD) return String(count);
  if (count < MILLION_ROUNDING_BOUNDARY) {
    if (count >= COMPACT_HUNDRED_THOUSAND) {
      return `${Math.round(count / THOUSAND_THRESHOLD)}k`;
    }
    const scaled = (count / THOUSAND_THRESHOLD).toFixed(1);
    return `${scaled.endsWith(".0") ? scaled.slice(0, -2) : scaled}k`;
  }
  const scaled = (count / MILLION_THRESHOLD).toFixed(1);
  return `${scaled.endsWith(".0") ? scaled.slice(0, -2) : scaled}m`;
};
 const formatGitHubStarCopy=function formatGitHubStarCopy(count, labels = DEFAULT_GITHUB_STAR_LABELS, locale = "en") {
  const copy = { ...DEFAULT_GITHUB_STAR_LABELS, ...(labels ?? {}) };
  if (!isValidStarCount(count)) {
    return {
      formatted: "",
      exact: "",
      suffix: "",
      title: copy.githubTitle,
    };
  }
  const formatted = formatGitHubStars(count);
  const numberLocale = locale === "zh" ? "zh-CN" : locale || "en-US";
  const exact = count.toLocaleString(numberLocale);
  const unit = count === 1 ? copy.githubStarSingular : copy.githubStarPlural;
  return {
    formatted,
    exact,
    suffix: ` ${unit}`,
    title: copy.githubStarsTitle.replace("{count}", exact).replace("{unit}", unit),
  };
};
 const applyGitHubStarsToLink=function applyGitHubStarsToLink(
  link,
  count,
  labels = DEFAULT_GITHUB_STAR_LABELS,
  locale = "en",
) {
  if (!link || !isValidStarCount(count)) return;
  const { formatted, suffix, title } = formatGitHubStarCopy(count, labels, locale);
  const badge = link.querySelector?.("[data-tb-github-stars]");
  if (badge) badge.textContent = formatted;
  const suffixNode = link.querySelector?.("[data-tb-github-stars-suffix]");
  if (suffixNode) suffixNode.textContent = suffix;
  link.setAttribute?.("data-tb-github-stars-count", String(count));
  link.setAttribute?.("data-stars-loaded", "true");
  link.setAttribute?.("title", title);
};
 const labels={"en":{"home":"Home","features":"Features","docs":"Docs","sdk":"SDK","plugins":"Plugins","thanks":"Thanks","download":"Download","changelog":"Changelog","menu":"Navigation and language","nav":"Turboism sites","language":"Language","skipToMain":"Skip to main content","sponsor":"Sponsor","about":"About","legal":"Legal","privacy":"Privacy","terms":"Terms","githubLabel":"Turboism GitHub","githubTitle":"GitHub","githubStarSingular":"star","githubStarPlural":"stars","githubStarsTitle":"GitHub ({count} {unit})"},"zh":{"home":"首页","features":"功能演示","docs":"文档","sdk":"SDK","plugins":"插件","thanks":"致谢","download":"下载","changelog":"更新日志","menu":"导航与语言","nav":"Turboism 站点","language":"语言","skipToMain":"跳至正文内容","sponsor":"赞助","about":"关于","legal":"法律条款","privacy":"隐私权政策","terms":"服务条款","githubLabel":"Turboism GitHub 仓库","githubTitle":"GitHub 仓库","githubStarSingular":"个星标","githubStarPlural":"个星标","githubStarsTitle":"GitHub（{count} {unit}）"},"ko":{"home":"홈","features":"기능 데모","docs":"문서","sdk":"SDK","plugins":"플러그인","thanks":"감사의 말","download":"다운로드","changelog":"변경 기록","menu":"탐색 및 언어","nav":"Turboism 사이트","language":"언어","skipToMain":"본문으로 바로가기","sponsor":"후원","about":"소개","legal":"법적 고지","privacy":"개인정보 처리방침","terms":"이용약관","githubLabel":"Turboism GitHub 저장소","githubTitle":"GitHub 저장소","githubStarSingular":"스타","githubStarPlural":"스타","githubStarsTitle":"GitHub ({count} {unit})"},"ja":{"home":"ホーム","features":"機能デモ","docs":"ドキュメント","sdk":"SDK","plugins":"プラグイン","thanks":"謝辞","download":"ダウンロード","changelog":"変更履歴","menu":"ナビゲーションと言語","nav":"Turboism サイト","language":"言語","skipToMain":"メインコンテンツへスキップ","sponsor":"支援","about":"概要","legal":"法的情報","privacy":"プライバシーポリシー","terms":"利用規約","githubLabel":"Turboism GitHub リポジトリ","githubTitle":"GitHub リポジトリ","githubStarSingular":"スター","githubStarPlural":"スター","githubStarsTitle":"GitHub（{count} {unit}）"}};
 const header=document.querySelector('[data-turboism-nav]'); if(!header)return;
 attachMenu(header);
 const docsSuffix=header.getAttribute('data-tb-docs-suffix')||'';
 const docsOverride=header.getAttribute('data-tb-docs-override')||'';
 const change=(locale,persist)=>{if(!labels[locale])return;header.lang=locale==='zh'?'zh-CN':locale;
  header.setAttribute('data-tb-locale',locale);
  const text=labels[locale];
  header.querySelectorAll('[data-tb-label]').forEach(link=>link.textContent=text[link.dataset.tbLabel]);
  const docsHref=docsOverride||resolveBrandDocsHref(locale,DOCS_BASE_HREF)+docsSuffix;
  header.querySelectorAll('[data-tb-label="docs"]').forEach(link=>link.setAttribute('href',docsHref));
  header.querySelectorAll('nav').forEach(nav=>nav.setAttribute('aria-label',text.nav));
  header.querySelectorAll('.tb-locale').forEach(group=>group.setAttribute('aria-label',text.language));
  header.querySelector('summary')?.setAttribute('aria-label',text.menu);
  header.querySelectorAll('[data-tb-github]').forEach(link=>{
   const labelNode=link.querySelector('[data-tb-github-label]');
   if(labelNode)labelNode.textContent=text.githubLabel;
   const rawCount=link.getAttribute('data-tb-github-stars-count');
   const parsed=rawCount!==null?Number(rawCount):NaN;
   if(isValidStarCount(parsed))applyGitHubStarsToLink(link,parsed,text,locale);
   else link.setAttribute('title',text.githubTitle);
  });
  header.querySelectorAll('[data-tb-lang]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tbLang===locale)));
  if(persist)persistLanguagePreference(locale);
  if(typeof CustomEvent==='function'&&typeof window!=='undefined'&&typeof window.dispatchEvent==='function'){
   window.dispatchEvent(new CustomEvent('turboism:locale-change',{detail:{locale}}));
  }
 };
 const saved=readLanguagePreference();change(saved||'en',false);
 header.querySelectorAll('[data-tb-lang]').forEach(button=>button.addEventListener('click',()=>change(button.dataset.tbLang,true)));
})();(()=>{const QQ_GROUP="726739398";const QQ_TEXT={"ko":{"label":"Turboism QQ 그룹 참여","subtitle":"Turboism QQ 커뮤니티","copy":"그룹 번호 복사","copied":"그룹 번호를 복사했습니다","failed":"그룹 번호를 선택하여 직접 복사해 주세요"},"zh":{"label":"加入 Turboism QQ 群","subtitle":"Turboism QQ 交流群","copy":"复制群号","copied":"群号已复制","failed":"请选中群号，手动复制"},"en":{"label":"Join the Turboism QQ group","subtitle":"Turboism community on QQ","copy":"Copy ID","copied":"Group ID copied","failed":"Select the group ID and copy it manually"},"ja":{"label":"Turboism の QQ グループに参加","subtitle":"Turboism QQ コミュニティ","copy":"番号をコピー","copied":"グループ番号をコピーしました","failed":"番号を選択して手動でコピーしてください"}};const qqLink=function qqLink(userAgent = "", now) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent))
    return `mqqapi://card/show_pslcard?src_type=internal&version=1&uin=${QQ_GROUP}&card_type=group&source=qrcode`;
  const timeStamp = Math.floor((now ?? Date.now()) / 1000);
  const payload = JSON.stringify({ groupUin: Number(QQ_GROUP), timeStamp, authKey: "", auth: "" });
  const hex = Array.from(payload, (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  return `tencent://groupwpa/?subcmd=all&param=${hex}`;
};const attachQQ=function attachQQ(root) {
  const node = root.matches?.("[data-tb-qq]") ? root : root.querySelector("[data-tb-qq]");
  if (!node) return () => {};
  const doc = node.ownerDocument,
    win = doc.defaultView;
  const trigger = node.querySelector("[data-qq-trigger]"),
    panel = node.querySelector("[role=dialog]");
  const copy = node.querySelector("[data-qq-copy]");
  const status = node.querySelector("[data-qq-status]");
  let t = QQ_TEXT[node.dataset.qqLocale] || QQ_TEXT.en,
    disposed = false;
  const localize = () => {
    const language = (
      node.closest("header")?.lang ||
      doc.documentElement.lang ||
      node.dataset.qqLocale
    ).split("-")[0];
    t = QQ_TEXT[language] || QQ_TEXT.en;
    node.querySelectorAll("[data-qq-text]").forEach((el) => {
      el.textContent = t[el.dataset.qqText];
    });
    trigger.setAttribute("aria-label", t.label);
    trigger.title = t.label;
    panel.setAttribute("aria-label", t.subtitle);
    status.textContent = "";
  };
  const hide = (restore = false) => {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restore) trigger.focus();
  };
  const click = (event) => {
    event.preventDefault();
    if (event.button > 0) return;
    if (!panel.hidden) {
      event.preventDefault();
      hide(true);
      return;
    }
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    status.textContent = "";
    panel.focus({ preventScroll: true });
    // Opening the panel never requests a native URI; only the separate link can.
  };
  const outside = (event) => {
    if (!node.contains(event.target)) hide();
  };
  const key = (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      hide(true);
    }
  };
  const onCopy = async () => {
    try {
      await win.navigator.clipboard.writeText(QQ_GROUP);
      if (!disposed) status.textContent = t.copied;
    } catch {
      if (!disposed) {
        const range = doc.createRange();
        range.selectNodeContents(node.querySelector("[data-qq-number]"));
        const selection = win.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = t.failed;
      }
    }
  };
  const focusOut = (event) => {
    if (event.relatedTarget && !node.contains(event.relatedTarget)) hide();
  };
  trigger.addEventListener("click", click);
  copy.addEventListener("click", onCopy);
  doc.addEventListener("pointerdown", outside);
  doc.addEventListener("keydown", key);
  node.addEventListener("focusout", focusOut);
  const observer = new win.MutationObserver(localize);
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ["lang"] });
  const header = node.closest("header");
  if (header) observer.observe(header, { attributes: true, attributeFilter: ["lang"] });
  localize();
  trigger.disabled = false;
  return () => {
    disposed = true;
    trigger.disabled = true;
    observer.disconnect();
    trigger.removeEventListener("click", click);
    copy.removeEventListener("click", onCopy);
    doc.removeEventListener("pointerdown", outside);
    doc.removeEventListener("keydown", key);
    node.removeEventListener("focusout", focusOut);
  };
};document.querySelectorAll('[data-tb-qq]').forEach(node=>attachQQ(node));})();(()=>{const GITHUB_STARS_ENDPOINT="https://turboism.dev/api/github-stars";const GITHUB_STARS_LOCAL_PATH="/api/github-stars";const GITHUB_REPO_API_URL="https://api.github.com/repos/turboism/Turboism";const STAR_CACHE_STORAGE_KEY="turboism-github-stars-v1";const STAR_CACHE_TTL_MS=900000;const STAR_FETCH_TIMEOUT_MS=5000;const APEX_ORIGINS=["https://turboism.dev","https://www.turboism.dev"];const THOUSAND_THRESHOLD=1000;const COMPACT_HUNDRED_THOUSAND=100000;const MILLION_THRESHOLD=1000000;const MILLION_ROUNDING_BOUNDARY=999950;const LOCALHOST_ORIGIN_PATTERN=/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;const DEFAULT_GITHUB_STAR_LABELS={"githubLabel":"Turboism GitHub","githubTitle":"GitHub","githubStarSingular":"star","githubStarPlural":"stars","githubStarsTitle":"GitHub ({count} {unit})"};const LABELS_BY_LOCALE={"en":{"home":"Home","features":"Features","docs":"Docs","sdk":"SDK","plugins":"Plugins","thanks":"Thanks","download":"Download","changelog":"Changelog","menu":"Navigation and language","nav":"Turboism sites","language":"Language","skipToMain":"Skip to main content","sponsor":"Sponsor","about":"About","legal":"Legal","privacy":"Privacy","terms":"Terms","githubLabel":"Turboism GitHub","githubTitle":"GitHub","githubStarSingular":"star","githubStarPlural":"stars","githubStarsTitle":"GitHub ({count} {unit})"},"zh":{"home":"首页","features":"功能演示","docs":"文档","sdk":"SDK","plugins":"插件","thanks":"致谢","download":"下载","changelog":"更新日志","menu":"导航与语言","nav":"Turboism 站点","language":"语言","skipToMain":"跳至正文内容","sponsor":"赞助","about":"关于","legal":"法律条款","privacy":"隐私权政策","terms":"服务条款","githubLabel":"Turboism GitHub 仓库","githubTitle":"GitHub 仓库","githubStarSingular":"个星标","githubStarPlural":"个星标","githubStarsTitle":"GitHub（{count} {unit}）"},"ko":{"home":"홈","features":"기능 데모","docs":"문서","sdk":"SDK","plugins":"플러그인","thanks":"감사의 말","download":"다운로드","changelog":"변경 기록","menu":"탐색 및 언어","nav":"Turboism 사이트","language":"언어","skipToMain":"본문으로 바로가기","sponsor":"후원","about":"소개","legal":"법적 고지","privacy":"개인정보 처리방침","terms":"이용약관","githubLabel":"Turboism GitHub 저장소","githubTitle":"GitHub 저장소","githubStarSingular":"스타","githubStarPlural":"스타","githubStarsTitle":"GitHub ({count} {unit})"},"ja":{"home":"ホーム","features":"機能デモ","docs":"ドキュメント","sdk":"SDK","plugins":"プラグイン","thanks":"謝辞","download":"ダウンロード","changelog":"変更履歴","menu":"ナビゲーションと言語","nav":"Turboism サイト","language":"言語","skipToMain":"メインコンテンツへスキップ","sponsor":"支援","about":"概要","legal":"法的情報","privacy":"プライバシーポリシー","terms":"利用規約","githubLabel":"Turboism GitHub リポジトリ","githubTitle":"GitHub リポジトリ","githubStarSingular":"スター","githubStarPlural":"スター","githubStarsTitle":"GitHub（{count} {unit}）"}};let inFlightStarsPromise=null;const isValidStarCount=function isValidStarCount(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
};const formatGitHubStars=function formatGitHubStars(count) {
  if (!isValidStarCount(count)) return "";
  if (count < THOUSAND_THRESHOLD) return String(count);
  if (count < MILLION_ROUNDING_BOUNDARY) {
    if (count >= COMPACT_HUNDRED_THOUSAND) {
      return `${Math.round(count / THOUSAND_THRESHOLD)}k`;
    }
    const scaled = (count / THOUSAND_THRESHOLD).toFixed(1);
    return `${scaled.endsWith(".0") ? scaled.slice(0, -2) : scaled}k`;
  }
  const scaled = (count / MILLION_THRESHOLD).toFixed(1);
  return `${scaled.endsWith(".0") ? scaled.slice(0, -2) : scaled}m`;
};const extractStarCount=function extractStarCount(payload) {
  if (!payload || typeof payload !== "object") return null;
  if (isValidStarCount(payload.stars)) return payload.stars;
  if (isValidStarCount(payload.stargazers_count)) return payload.stargazers_count;
  return null;
};const resolveStarEndpoints=function resolveStarEndpoints(locationOrigin = "") {
  if (APEX_ORIGINS.includes(locationOrigin)) {
    return [GITHUB_STARS_LOCAL_PATH, GITHUB_REPO_API_URL];
  }
  if (LOCALHOST_ORIGIN_PATTERN.test(locationOrigin)) {
    return [GITHUB_STARS_LOCAL_PATH, GITHUB_STARS_ENDPOINT, GITHUB_REPO_API_URL];
  }
  return [GITHUB_STARS_ENDPOINT, GITHUB_REPO_API_URL];
};const readCachedGitHubStars=function readCachedGitHubStars(storage, nowMs = Date.now()) {
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(STAR_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !isValidStarCount(parsed.stars)) return null;
    if (typeof parsed.fetchedAt !== "number" || !Number.isFinite(parsed.fetchedAt)) return null;
    const age = nowMs - parsed.fetchedAt;
    return {
      stars: parsed.stars,
      fresh: age >= -STAR_CACHE_TTL_MS && age < STAR_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
};const writeCachedGitHubStars=function writeCachedGitHubStars(storage, stars, nowMs = Date.now()) {
  if (!storage || typeof storage.setItem !== "function" || !isValidStarCount(stars)) return;
  try {
    storage.setItem(STAR_CACHE_STORAGE_KEY, JSON.stringify({ stars, fetchedAt: nowMs }));
  } catch {
    // Ignore restricted storage environments such as private browsing quotas.
  }
};const fetchEndpointStarCount=async function fetchEndpointStarCount(url, fetcher, timeoutMs) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetcher(url, {
      headers: { Accept: "application/json" },
      signal: controller?.signal,
    });
    if (!response || !response.ok) {
      // Release an unused body; otherwise the request stays open until the page is closed.
      void response?.body?.cancel?.()?.catch?.(() => {});
      return null;
    }
    return extractStarCount(await response.json());
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
};const fetchGitHubStars=async function fetchGitHubStars({
  fetcher = globalThis.fetch,
  locationOrigin = globalThis.location?.origin ?? "",
  endpoints,
  timeoutMs = STAR_FETCH_TIMEOUT_MS,
} = {}) {
  if (typeof fetcher !== "function") return null;
  const useSharedDedupe =
    fetcher === globalThis.fetch && !endpoints && timeoutMs === STAR_FETCH_TIMEOUT_MS;
  if (useSharedDedupe && inFlightStarsPromise) return inFlightStarsPromise;

  const targetEndpoints = endpoints ?? resolveStarEndpoints(locationOrigin);
  const task = (async () => {
    for (const url of targetEndpoints) {
      const count = await fetchEndpointStarCount(url, fetcher, timeoutMs);
      if (count !== null) return count;
    }
    return null;
  })();

  if (!useSharedDedupe) return task;
  inFlightStarsPromise = task;
  try {
    return await task;
  } finally {
    if (inFlightStarsPromise === task) inFlightStarsPromise = null;
  }
};const getDefaultStorage=function getDefaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};const loadGitHubStars=async function loadGitHubStars({
  storage = getDefaultStorage(),
  fetcher = globalThis.fetch,
  locationOrigin = globalThis.location?.origin ?? "",
  endpoints,
  nowMs = Date.now(),
  onUpdate,
} = {}) {
  const cached = readCachedGitHubStars(storage, nowMs);
  if (cached) {
    onUpdate?.(cached.stars);
    if (cached.fresh) return cached.stars;
  }
  const latest = await fetchGitHubStars({ fetcher, locationOrigin, endpoints });
  if (latest !== null) {
    writeCachedGitHubStars(storage, latest, nowMs);
    onUpdate?.(latest);
    return latest;
  }
  return cached ? cached.stars : null;
};const formatGitHubStarCopy=function formatGitHubStarCopy(count, labels = DEFAULT_GITHUB_STAR_LABELS, locale = "en") {
  const copy = { ...DEFAULT_GITHUB_STAR_LABELS, ...(labels ?? {}) };
  if (!isValidStarCount(count)) {
    return {
      formatted: "",
      exact: "",
      suffix: "",
      title: copy.githubTitle,
    };
  }
  const formatted = formatGitHubStars(count);
  const numberLocale = locale === "zh" ? "zh-CN" : locale || "en-US";
  const exact = count.toLocaleString(numberLocale);
  const unit = count === 1 ? copy.githubStarSingular : copy.githubStarPlural;
  return {
    formatted,
    exact,
    suffix: ` ${unit}`,
    title: copy.githubStarsTitle.replace("{count}", exact).replace("{unit}", unit),
  };
};const applyGitHubStarsToLink=function applyGitHubStarsToLink(
  link,
  count,
  labels = DEFAULT_GITHUB_STAR_LABELS,
  locale = "en",
) {
  if (!link || !isValidStarCount(count)) return;
  const { formatted, suffix, title } = formatGitHubStarCopy(count, labels, locale);
  const badge = link.querySelector?.("[data-tb-github-stars]");
  if (badge) badge.textContent = formatted;
  const suffixNode = link.querySelector?.("[data-tb-github-stars-suffix]");
  if (suffixNode) suffixNode.textContent = suffix;
  link.setAttribute?.("data-tb-github-stars-count", String(count));
  link.setAttribute?.("data-stars-loaded", "true");
  link.setAttribute?.("title", title);
};const attachGitHubStars=function attachGitHubStars(root, options = {}) {
  const link = root?.matches?.("[data-tb-github]")
    ? root
    : root?.querySelector?.("[data-tb-github]");
  if (!link) return () => {};
  let active = true;
  void loadGitHubStars({
    ...options,
    onUpdate: (count) => {
      if (!active) return;
      const locale =
        options.getLocale?.(link) ??
        link.closest?.("[data-tb-locale]")?.getAttribute?.("data-tb-locale") ??
        options.locale ??
        "en";
      const labels =
        options.labelsByLocale?.[locale] ?? options.labelsByLocale?.en ?? options.labels;
      applyGitHubStarsToLink(link, count, labels, locale);
    },
  });
  return () => {
    active = false;
  };
};document.querySelectorAll('[data-tb-github]').forEach(node=>attachGitHubStars(node,{labelsByLocale:LABELS_BY_LOCALE}));})();
(() => {
 const SDK_COPY={"en":{"contextLabel":"SDK channel context","kindJava":"Java Javadoc","kindPython":"Python SDK","switchBetaJava":"Beta Java","switchBetaPython":"Beta Python","switchStableJava":"Stable Java","backToBetaDocs":"Back to Beta Docs","backToStableDocs":"Back to Docs","pdocNavToggleLabel":"Modules & API","pdocNavOpen":"Open module navigation","pdocNavClose":"Close module navigation","fallbackToStableRoot":"Beta-only page — Stable Java opens the Stable SDK home.","fallbackToBetaRoot":"Stable-only page — Beta Java opens the Beta SDK home.","fallbackBannerFromBeta":"That API page is only available in Beta Java SDK, so you were redirected to the Stable SDK home.","fallbackBannerFromStable":"That API page is only available in Stable Java SDK, so you were redirected to the Beta SDK home.","fallbackDismiss":"Dismiss notice"},"zh":{"contextLabel":"SDK 通道上下文","kindJava":"Java Javadoc","kindPython":"Python SDK","switchBetaJava":"Beta Java","switchBetaPython":"Beta Python","switchStableJava":"Stable Java","backToBetaDocs":"返回 Beta 文档","backToStableDocs":"返回文档","pdocNavToggleLabel":"模块与 API","pdocNavOpen":"展开模块导航","pdocNavClose":"收起模块导航","fallbackToStableRoot":"此页面仅存在于 Beta 通道，切换至 Stable Java 将打开稳定版 SDK 首页。","fallbackToBetaRoot":"此页面仅存在于稳定版通道，切换至 Beta Java 将打开 Beta SDK 首页。","fallbackBannerFromBeta":"原 API 页面仅存在于 Beta Java SDK，已为您跳转至稳定版 SDK 首页。","fallbackBannerFromStable":"原 API 页面仅存在于稳定版 Java SDK，已为您跳转至 Beta SDK 首页。","fallbackDismiss":"关闭提示"},"ja":{"contextLabel":"SDK チャンネルコンテキスト","kindJava":"Java Javadoc","kindPython":"Python SDK","switchBetaJava":"Beta Java","switchBetaPython":"Beta Python","switchStableJava":"Stable Java","backToBetaDocs":"Beta ドキュメントに戻る","backToStableDocs":"ドキュメントに戻る","pdocNavToggleLabel":"モジュールと API","pdocNavOpen":"モジュールナビゲーションを開く","pdocNavClose":"モジュールナビゲーションを閉じる","fallbackToStableRoot":"このページは Beta 専用です。Stable Java に切り替えると安定版 SDK トップへ移動します。","fallbackToBetaRoot":"このページは安定版専用です。Beta Java に切り替えると Beta SDK トップへ移動します。","fallbackBannerFromBeta":"元の API ページは Beta Java SDK 専用のため、安定版 SDK トップへ移動しました。","fallbackBannerFromStable":"元の API ページは安定版 Java SDK 専用のため、Beta SDK トップへ移動しました。","fallbackDismiss":"通知を閉じる"},"ko":{"contextLabel":"SDK 채널 컨텍스트","kindJava":"Java Javadoc","kindPython":"Python SDK","switchBetaJava":"Beta Java","switchBetaPython":"Beta Python","switchStableJava":"Stable Java","backToBetaDocs":"Beta 문서로 돌아가기","backToStableDocs":"문서로 돌아가기","pdocNavToggleLabel":"모듈 및 API","pdocNavOpen":"모듈 탐색 열기","pdocNavClose":"모듈 탐색 닫기","fallbackToStableRoot":"이 페이지는 Beta 전용입니다. Stable Java로 전환하면 안정판 SDK 홈으로 이동합니다.","fallbackToBetaRoot":"이 페이지는 안정판 전용입니다. Beta Java로 전환하면 Beta SDK 홈으로 이동합니다.","fallbackBannerFromBeta":"이전 API 페이지는 Beta Java SDK 전용이므로 안정판 SDK 홈으로 이동했습니다.","fallbackBannerFromStable":"이전 API 페이지는 안정판 Java SDK 전용이므로 Beta SDK 홈으로 이동했습니다.","fallbackDismiss":"알림 닫기"}};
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
   const base=(link.getAttribute('data-sdk-docs-base')||'/docs').replace(/\/+$/,'');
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
  dismissBtn.textContent='×';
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
})();