"use client";
import { useEffect, useRef, useState } from "react";

// Single source of truth: www/public/announcement.txt, served from the apex domain.
const SOURCE = process.env.NEXT_PUBLIC_ANNOUNCEMENT_URL ?? "https://turboism.dev/announcement.txt";
const MAX_LENGTH = 300;
const GAP = 48;
const SPEED = 50; // px per second

export const ANNOUNCEMENT_CACHE_STORAGE_KEY = "turboism-announcement-v1";
export const ANNOUNCEMENT_CACHE_TTL_MS = 15 * 60 * 1000;
export const ANNOUNCEMENT_FETCH_TIMEOUT_MS = 5000;

type StorageLike = Pick<Storage, "getItem" | "setItem"> | null | undefined;
type CachedAnnouncementRecord = {
  raw: string;
  fetchedAt: number;
};
type CachedAnnouncementResult = {
  raw: string;
  fetchedAt: number;
  fresh: boolean;
};

let memoryAnnouncementCache: CachedAnnouncementRecord | null = null;
let inFlightAnnouncementPromise: Promise<string | null> | null = null;

function isFreshEntry(
  entry: CachedAnnouncementRecord | null,
  nowMs: number,
): CachedAnnouncementResult | null {
  if (!entry || typeof entry.raw !== "string") return null;
  if (typeof entry.fetchedAt !== "number" || !Number.isFinite(entry.fetchedAt)) return null;
  const age = nowMs - entry.fetchedAt;
  return {
    raw: entry.raw,
    fetchedAt: entry.fetchedAt,
    fresh: age >= -ANNOUNCEMENT_CACHE_TTL_MS && age < ANNOUNCEMENT_CACHE_TTL_MS,
  };
}

function getDefaultStorage(): StorageLike {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function resetAnnouncementCache() {
  memoryAnnouncementCache = null;
  inFlightAnnouncementPromise = null;
}

export function readCachedAnnouncement(
  storage: StorageLike = getDefaultStorage(),
  nowMs = Date.now(),
): CachedAnnouncementResult | null {
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(ANNOUNCEMENT_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAnnouncementRecord> | null;
    if (!parsed || typeof parsed.raw !== "string") return null;
    if (typeof parsed.fetchedAt !== "number" || !Number.isFinite(parsed.fetchedAt)) return null;
    return isFreshEntry({ raw: parsed.raw, fetchedAt: parsed.fetchedAt }, nowMs);
  } catch {
    return null;
  }
}

export function writeCachedAnnouncement(
  storage: StorageLike,
  raw: string,
  nowMs = Date.now(),
): void {
  if (typeof raw !== "string") return;
  if (!storage || typeof storage.setItem !== "function") return;
  try {
    storage.setItem(ANNOUNCEMENT_CACHE_STORAGE_KEY, JSON.stringify({ raw, fetchedAt: nowMs }));
  } catch {
    // Ignore restricted storage environments such as private browsing quotas.
  }
}

export async function fetchAnnouncement({
  fetcher = globalThis.fetch,
  source = SOURCE,
  timeoutMs = ANNOUNCEMENT_FETCH_TIMEOUT_MS,
}: {
  fetcher?: typeof fetch;
  source?: string;
  timeoutMs?: number;
} = {}): Promise<string | null> {
  if (typeof fetcher !== "function") return null;
  const useSharedDedupe =
    fetcher === globalThis.fetch &&
    source === SOURCE &&
    timeoutMs === ANNOUNCEMENT_FETCH_TIMEOUT_MS;
  if (useSharedDedupe && inFlightAnnouncementPromise) return inFlightAnnouncementPromise;

  const task = (async (): Promise<string | null> => {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetcher(source, { signal: controller?.signal });
      if (!res) return null;
      if (res.ok && res.headers?.get("content-type")?.startsWith("text/plain")) {
        return await res.text();
      }
      // Release an unused body; otherwise the request stays open until the page is closed.
      void res.body?.cancel?.()?.catch?.(() => {});
      if (res.status === 404 || res.ok) return "";
      return null;
    } catch {
      return null;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  })();

  if (!useSharedDedupe) return task;
  inFlightAnnouncementPromise = task;
  try {
    return await task;
  } finally {
    if (inFlightAnnouncementPromise === task) inFlightAnnouncementPromise = null;
  }
}

export async function loadAnnouncement({
  storage = getDefaultStorage(),
  fetcher = globalThis.fetch,
  source = SOURCE,
  nowMs = Date.now(),
  onUpdate,
}: {
  storage?: StorageLike;
  fetcher?: typeof fetch;
  source?: string;
  nowMs?: number;
  onUpdate?: (raw: string) => void;
} = {}): Promise<string | null> {
  const memoryCached = isFreshEntry(memoryAnnouncementCache, nowMs);
  const storageCached = memoryCached?.fresh ? null : readCachedAnnouncement(storage, nowMs);
  const cached = storageCached?.fresh ? storageCached : (memoryCached ?? storageCached);
  if (cached) {
    if (storageCached?.fresh) {
      memoryAnnouncementCache = { raw: storageCached.raw, fetchedAt: storageCached.fetchedAt };
    }
    onUpdate?.(cached.raw);
    if (cached.fresh) return cached.raw;
  }
  const latest = await fetchAnnouncement({ fetcher, source });
  if (latest !== null) {
    memoryAnnouncementCache = { raw: latest, fetchedAt: nowMs };
    writeCachedAnnouncement(storage, latest, nowMs);
    onUpdate?.(latest);
    return latest;
  }
  return cached ? cached.raw : null;
}

const LABELS: Record<string, { pause: string; resume: string }> = {
  en: { pause: "Pause announcement scrolling", resume: "Resume announcement scrolling" },
  zh: { pause: "暂停公告滚动", resume: "继续公告滚动" },
  ja: { pause: "お知らせのスクロールを一時停止", resume: "お知らせのスクロールを再開" },
  ko: { pause: "공지 스크롤 일시정지", resume: "공지 스크롤 다시 시작" },
};

// File format: one line per language, e.g. "en: Maintenance on Saturday" / "zh: 周六维护".
// Lines without a language prefix are shown to every language that has no line of its own.
const LINE = /^(en|zh|ja|ko)\s*[:：]\s*(.*)$/i;

function normalizeLocale(value?: string) {
  const lang = (value || "").trim().toLowerCase();
  return lang ? lang.slice(0, 2) : "en";
}

function currentLocale() {
  const lang = (document.documentElement.lang || navigator.language || "en").toLowerCase();
  return lang.slice(0, 2);
}

function pick(raw: string, locale: string) {
  const byLocale: Record<string, string> = {};
  const plain: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const match = LINE.exec(line.trim());
    if (match) byLocale[match[1].toLowerCase()] = match[2].trim();
    else if (line.trim()) plain.push(line.trim());
  }
  const text =
    byLocale[locale] || plain.join(" ") || byLocale.en || Object.values(byLocale)[0] || "";
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_LENGTH);
}

export type AnnouncementBannerProps = {
  locale?: string;
};

export function AnnouncementBanner({ locale: explicitLocale }: AnnouncementBannerProps = {}) {
  const [raw, setRaw] = useState("");
  const [observedLocale, setObservedLocale] = useState(() =>
    explicitLocale ? normalizeLocale(explicitLocale) : "en",
  );
  const locale = explicitLocale ? normalizeLocale(explicitLocale) : observedLocale;

  useEffect(() => {
    let active = true;
    void loadAnnouncement({
      onUpdate: (nextRaw) => {
        if (active) setRaw(nextRaw);
      },
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (explicitLocale) return;
    const sync = () => setObservedLocale(currentLocale());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return () => observer.disconnect();
  }, [explicitLocale]);

  const text = pick(raw, locale);
  const root = useRef<HTMLDivElement>(null);
  const item = useRef<HTMLSpanElement>(null);
  const [scroll, setScroll] = useState(false);
  const [paused, setPaused] = useState(false);
  const [duration, setDuration] = useState(20);

  useEffect(() => {
    const docEl = typeof document !== "undefined" ? document.documentElement : null;
    if (!text) {
      docEl?.style?.removeProperty("--tb-announcement-offset");
      return;
    }
    const el = root.current;
    const first = item.current;
    if (!el || !first) return;
    const motionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let frameId: number | null = null;
    let lastOffset = "";
    let pendingHeight: number | undefined;
    const syncOffset = (height: number) => {
      if (!docEl?.style || !Number.isFinite(height) || height <= 0) return;
      const nextOffset = `${Math.ceil(height)}px`;
      if (nextOffset === lastOffset) return;
      lastOffset = nextOffset;
      docEl.style.setProperty("--tb-announcement-offset", nextOffset);
    };
    const runMeasure = (observedHeight?: number) => {
      frameId = null;
      const height =
        typeof observedHeight === "number" && Number.isFinite(observedHeight) && observedHeight > 0
          ? observedHeight
          : el.offsetHeight;
      const reducedMotion = Boolean(motionQuery?.matches);
      let nextScroll = false;
      let nextDuration: number | null = null;
      if (!reducedMotion) {
        const natural = first.offsetWidth - (el.dataset.scroll === "true" ? GAP : 0);
        const available = el.clientWidth - 32;
        nextScroll = natural > available;
        nextDuration = Math.max(8, (natural + GAP) / SPEED);
      }
      syncOffset(height);
      if (reducedMotion) {
        setScroll(false);
        setPaused(false);
        return;
      }
      setScroll(nextScroll);
      if (!nextScroll) setPaused(false);
      if (nextDuration !== null) setDuration(nextDuration);
    };
    const scheduleMeasure = (entries?: ResizeObserverEntry[] | MediaQueryListEvent) => {
      if (Array.isArray(entries)) {
        const entry = entries[entries.length - 1];
        const borderBox = Array.isArray(entry?.borderBoxSize)
          ? entry.borderBoxSize[0]
          : entry?.borderBoxSize;
        pendingHeight =
          typeof borderBox?.blockSize === "number" && borderBox.blockSize > 0
            ? borderBox.blockSize
            : undefined;
      } else {
        pendingHeight = undefined;
      }
      if (frameId !== null) return;
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        frameId = window.requestAnimationFrame(() => {
          const measured = pendingHeight;
          pendingHeight = undefined;
          runMeasure(measured);
        });
      } else {
        const measured = pendingHeight;
        pendingHeight = undefined;
        runMeasure(measured);
      }
    };
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(scheduleMeasure) : null;
    if (observer) {
      observer.observe(el);
    } else {
      scheduleMeasure();
    }
    motionQuery?.addEventListener("change", scheduleMeasure);
    return () => {
      if (
        frameId !== null &&
        typeof window !== "undefined" &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(frameId);
        frameId = null;
      }
      observer?.disconnect();
      motionQuery?.removeEventListener("change", scheduleMeasure);
      docEl?.style?.removeProperty("--tb-announcement-offset");
    };
  }, [text]);

  if (!text) return null;
  const labels = LABELS[locale] ?? LABELS.en;
  const toggleLabel = paused ? labels.resume : labels.pause;
  return (
    <div
      ref={root}
      className="tb-announcement"
      data-scroll={scroll}
      data-paused={paused}
      style={{ "--tb-announce-duration": `${duration}s` } as React.CSSProperties}
    >
      <div className="tb-announcement-viewport" role="status">
        <span className="tb-announcement-track">
          <span className="tb-announcement-item" ref={item}>
            {text}
          </span>
          {scroll && (
            <span className="tb-announcement-item" aria-hidden="true">
              {text}
            </span>
          )}
        </span>
      </div>
      {scroll && (
        <button
          type="button"
          className="tb-announcement-toggle"
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <polygon points="3,2 10,6 3,10" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <rect x="2.5" y="2" width="2.5" height="8" rx="0.5" />
              <rect x="7" y="2" width="2.5" height="8" rx="0.5" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
