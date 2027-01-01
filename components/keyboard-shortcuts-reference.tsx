"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Keyboard,
  Link2,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { CHANNEL_STABLE, resolveDocsLinkHref, type DocChannel } from "@/lib/channels";
import { copyMarkdownText } from "@/lib/copy-markdown.mjs";
import type { Language } from "@/lib/i18n";
import {
  detectPlatformFromNavigator,
  filterKeyboardShortcuts,
  formatKeycapToken,
  getKeyboardShortcutsForChannel,
  getLocalizedShortcutText,
  groupKeyboardShortcuts,
  isShortcutAnchorHidden,
  KEYBOARD_SHORTCUT_ENTRIES,
  KEYBOARD_SHORTCUTS_UI_STRINGS,
  SHORTCUT_GROUPS,
  SHORTCUT_KINDS,
  type KeyboardShortcutEntry,
  type ShortcutGroupId,
  type ShortcutKind,
  type ShortcutPlatform,
} from "@/lib/keyboard-shortcuts-data.mjs";

interface KeyboardShortcutsReferenceProps {
  channel?: DocChannel;
  locale?: Language;
}

const KIND_BADGE_CLASS: Record<ShortcutKind, string> = {
  default: "border-sky-700/30 bg-sky-500/10 text-sky-900 dark:border-sky-400/30 dark:text-sky-200",
  modifier:
    "border-violet-700/30 bg-violet-500/10 text-violet-900 dark:border-violet-400/30 dark:text-violet-200",
  bindable:
    "border-amber-700/30 bg-amber-500/10 text-amber-950 dark:border-amber-400/30 dark:text-amber-200",
};

const KIND_CHIP_ACTIVE_CLASS: Record<ShortcutKind, string> = {
  default:
    "border-sky-700/60 bg-sky-500/15 text-sky-950 ring-1 ring-sky-700/30 dark:border-sky-400/60 dark:text-sky-100 dark:ring-sky-400/30",
  modifier:
    "border-violet-700/60 bg-violet-500/15 text-violet-950 ring-1 ring-violet-700/30 dark:border-violet-400/60 dark:text-violet-100 dark:ring-violet-400/30",
  bindable:
    "border-amber-700/60 bg-amber-500/15 text-amber-950 ring-1 ring-amber-700/30 dark:border-amber-400/60 dark:text-amber-100 dark:ring-amber-400/30",
};

const CHIP_INACTIVE_CLASS =
  "border-fd-border bg-fd-background text-fd-muted-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50 hover:text-fd-foreground";

const CHIP_DISABLED_CLASS =
  "cursor-not-allowed border-fd-border/60 bg-fd-muted/30 text-fd-muted-foreground/60 opacity-60";

const PLATFORM_STORAGE_KEY = "turboism-docs-shortcuts-platform";
const platformStoreListeners = new Set<() => void>();

function readStoredPlatform(): ShortcutPlatform | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(PLATFORM_STORAGE_KEY);
    if (stored === "mac" || stored === "win-linux") {
      return stored;
    }
  } catch {
    // Ignore storage access errors in private browsing or restricted environments.
  }
  return null;
}

function writeStoredPlatform(platform: ShortcutPlatform) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLATFORM_STORAGE_KEY, platform);
  } catch {
    // Ignore storage write errors in private browsing or restricted environments.
  }
  for (const listener of platformStoreListeners) {
    listener();
  }
}

function subscribePlatformStore(callback: () => void) {
  platformStoreListeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      platformStoreListeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PLATFORM_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    platformStoreListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientStoredPlatformSnapshot(): ShortcutPlatform | null {
  return readStoredPlatform();
}

function getServerStoredPlatformSnapshot(): ShortcutPlatform | null {
  return null;
}

function decodeHashAnchor(rawHash: string): string {
  const trimmed = rawHash.replace(/^#/, "");
  if (!trimmed) return "";
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

function subscribeHashStore(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("hashchange", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
  };
}

function getClientHashSnapshot(): string {
  if (typeof window === "undefined") return "";
  return decodeHashAnchor(window.location.hash);
}

function getServerHashSnapshot(): string {
  return "";
}

const KBD_CLASS =
  "inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-fd-border border-b-2 bg-fd-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-fd-foreground shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]";

function subscribeNoop() {
  return () => {};
}

function getClientPlatformSnapshot(): ShortcutPlatform {
  if (typeof navigator === "undefined") return "win-linux";
  return detectPlatformFromNavigator(navigator.platform ?? "", navigator.userAgent ?? "");
}

function getServerPlatformSnapshot(): ShortcutPlatform {
  return "win-linux";
}

function ShortcutKeycaps({
  entry,
  platform,
  locale,
}: {
  entry: KeyboardShortcutEntry;
  platform: ShortcutPlatform;
  locale: Language;
}) {
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
  const combos = platform === "mac" ? entry.keys.mac : entry.keys.winLinux;

  if (combos.length === 0) {
    const label = entry.kind === "modifier" ? s.automaticKeyLabel : s.noDefaultKeyLabel;
    return (
      <span
        data-shortcut-unbound=""
        className="inline-flex items-center rounded-md border border-dashed border-fd-border bg-fd-muted/40 px-2 py-0.5 text-xs text-fd-muted-foreground"
      >
        {label}
      </span>
    );
  }

  return (
    <div data-shortcut-keys="" className="flex flex-wrap items-center gap-1.5">
      {combos.map((combo, comboIdx) => (
        <Fragment key={`${entry.id}-${platform}-${comboIdx}`}>
          {comboIdx > 0 ? (
            <span className="text-[11px] text-fd-muted-foreground">{s.orSeparator}</span>
          ) : null}
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            {combo.map((token, tokenIdx) => (
              <Fragment key={`${entry.id}-${platform}-${comboIdx}-${tokenIdx}`}>
                {tokenIdx > 0 ? (
                  <span aria-hidden="true" className="text-[11px] text-fd-muted-foreground">
                    +
                  </span>
                ) : null}
                <kbd className={KBD_CLASS}>{formatKeycapToken(token, platform)}</kbd>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

export function KeyboardShortcutsReference({
  channel = CHANNEL_STABLE,
  locale = "en",
}: KeyboardShortcutsReferenceProps) {
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollAnchorRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const detectedPlatform = useSyncExternalStore(
    subscribeNoop,
    getClientPlatformSnapshot,
    getServerPlatformSnapshot,
  );
  const storedPlatform = useSyncExternalStore(
    subscribePlatformStore,
    getClientStoredPlatformSnapshot,
    getServerStoredPlatformSnapshot,
  );
  const activeHash = useSyncExternalStore(
    subscribeHashStore,
    getClientHashSnapshot,
    getServerHashSnapshot,
  );
  const [manualPlatform, setManualPlatform] = useState<ShortcutPlatform | null>(null);
  const platform: ShortcutPlatform = manualPlatform ?? storedPlatform ?? detectedPlatform;

  const selectPlatform = useCallback((nextPlatform: ShortcutPlatform) => {
    setManualPlatform(nextPlatform);
    writeStoredPlatform(nextPlatform);
  }, []);

  const [query, setQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<ShortcutGroupId | "all">("all");
  const [selectedKind, setSelectedKind] = useState<ShortcutKind | "all">("all");
  const [copyFeedback, setCopyFeedback] = useState<{
    entryId: string;
    status: "copied" | "error";
  } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const channelEntries = useMemo(
    () => getKeyboardShortcutsForChannel(channel, KEYBOARD_SHORTCUT_ENTRIES),
    [channel],
  );

  const baseFilteredEntries = useMemo(
    () =>
      filterKeyboardShortcuts(channelEntries, {
        channel,
        query,
        group: "all",
        kind: selectedKind,
        locale,
      }),
    [channelEntries, channel, query, selectedKind, locale],
  );

  const filteredEntries = useMemo(
    () =>
      selectedGroup === "all"
        ? baseFilteredEntries
        : baseFilteredEntries.filter((entry) => entry.group === selectedGroup),
    [baseFilteredEntries, selectedGroup],
  );

  const filteredEntriesRef = useRef(filteredEntries);
  useEffect(() => {
    filteredEntriesRef.current = filteredEntries;
  }, [filteredEntries]);

  const groupedEntries = useMemo(
    () => groupKeyboardShortcuts(filteredEntries, { channel }),
    [filteredEntries, channel],
  );

  const groupTotals = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of channelEntries) {
      counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    }
    return counts;
  }, [channelEntries]);

  const visibleGroups = useMemo(
    () => SHORTCUT_GROUPS.filter((group) => (groupTotals.get(group.id) ?? 0) > 0),
    [groupTotals],
  );

  const groupMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of baseFilteredEntries) {
      counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    }
    return counts;
  }, [baseFilteredEntries]);

  const hasGroupDynamicCounts = query.trim().length > 0 || selectedKind !== "all";
  const hasActiveFilter = hasGroupDynamicCounts || selectedGroup !== "all";

  const resetFilters = useCallback(() => {
    setQuery("");
    setSelectedGroup("all");
    setSelectedKind("all");
  }, []);

  const announce = useCallback((message: string) => {
    setLiveAnnouncement("");
    requestAnimationFrame(() => {
      setLiveAnnouncement(message);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyAnchorLink = useCallback(
    async (entryId: string, entryTitle: string) => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }

      const anchor = `#shortcut-${entryId}`;
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}${window.location.search}${anchor}`
          : anchor;

      const result = await copyMarkdownText(shareUrl);
      if (result.ok) {
        setCopyFeedback({ entryId, status: "copied" });
        announce(s.copiedLinkStatus(entryTitle));
        copyTimerRef.current = setTimeout(() => {
          setCopyFeedback(null);
          copyTimerRef.current = null;
        }, 2000);
        return;
      }

      setCopyFeedback({ entryId, status: "error" });
      announce(s.copyLinkFailedStatus(entryTitle));
      copyTimerRef.current = setTimeout(() => {
        setCopyFeedback(null);
        copyTimerRef.current = null;
      }, 3000);
    },
    [announce, s],
  );

  // Scroll to a revealed anchor on the next frame after filters clear.
  useEffect(() => {
    if (!pendingScrollAnchorRef.current) return;
    const targetId = pendingScrollAnchorRef.current;
    pendingScrollAnchorRef.current = null;
    requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  }, [filteredEntries]);

  // Ensure #shortcuts-* and #shortcut-* navigation never lands on a filtered-out entry.
  useEffect(() => {
    function revealAnchorIfHidden(rawHash: string) {
      const anchor = decodeHashAnchor(rawHash);
      if (!anchor) return;
      if (isShortcutAnchorHidden(anchor, filteredEntriesRef.current)) {
        pendingScrollAnchorRef.current = anchor;
        setQuery("");
        setSelectedGroup("all");
        setSelectedKind("all");
      }
    }

    function handleHashChange() {
      revealAnchorIfHidden(window.location.hash);
    }

    function handleDocumentClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || href === "#") return;
      revealAnchorIfHidden(href);
    }

    revealAnchorIfHidden(window.location.hash);
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, []);

  const handlePrint = useCallback(() => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  const summary = s.summaryText(
    filteredEntries.length,
    channelEntries.length,
    groupedEntries.length,
  );

  return (
    <div
      data-keyboard-shortcuts-reference=""
      data-shortcut-platform={platform}
      className="not-prose my-6 space-y-6"
    >
      {/* Controls panel (hidden when printing) */}
      <div
        role="search"
        aria-label={s.regionLabel}
        data-shortcuts-controls=""
        className="space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground print:hidden"
      >
        {/* Top row: platform switcher + search + print/reset */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div
            role="group"
            aria-label={s.platformLabel}
            data-shortcuts-platform-toggle=""
            className="inline-flex shrink-0 items-center rounded-lg border border-fd-border bg-fd-background p-0.5"
          >
            <button
              type="button"
              aria-pressed={platform === "win-linux"}
              data-platform-option="win-linux"
              onClick={() => selectPlatform("win-linux")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                platform === "win-linux"
                  ? "bg-fd-primary text-fd-primary-foreground"
                  : "text-fd-muted-foreground hover:text-fd-foreground"
              }`}
            >
              <Keyboard className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{s.platformWinLinux}</span>
            </button>
            <button
              type="button"
              aria-pressed={platform === "mac"}
              data-platform-option="mac"
              onClick={() => selectPlatform("mac")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                platform === "mac"
                  ? "bg-fd-primary text-fd-primary-foreground"
                  : "text-fd-muted-foreground hover:text-fd-foreground"
              }`}
            >
              <span>{s.platformMac}</span>
            </button>
          </div>

          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              {s.searchLabel}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fd-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id={searchInputId}
              type="text"
              inputMode="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={s.searchPlaceholder}
              data-shortcuts-search-input=""
              className="w-full rounded-lg border border-fd-border bg-fd-background py-2 pr-9 pl-9 text-sm text-fd-foreground placeholder:text-fd-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label={s.clearSearchLabel}
                data-shortcuts-clear-query=""
                className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                data-shortcuts-reset=""
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{s.resetLabel}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={handlePrint}
              data-shortcuts-print=""
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              <span>{s.printLabel}</span>
            </button>
          </div>
        </div>

        {/* Workflow group filter chips */}
        <div
          role="group"
          aria-label={s.groupFilterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedGroup === "all"}
            data-group-filter="all"
            data-group-count={baseFilteredEntries.length}
            data-group-total={channelEntries.length}
            onClick={() => setSelectedGroup("all")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              selectedGroup === "all"
                ? "border-fd-primary bg-fd-primary text-fd-primary-foreground"
                : CHIP_INACTIVE_CLASS
            }`}
          >
            <span>{s.allGroupsLabel}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">
              {hasGroupDynamicCounts
                ? `(${baseFilteredEntries.length}/${channelEntries.length})`
                : `(${channelEntries.length})`}
            </span>
          </button>
          {visibleGroups.map((group) => {
            const active = selectedGroup === group.id;
            const total = groupTotals.get(group.id) ?? 0;
            const count = groupMatchCounts.get(group.id) ?? 0;
            const isDisabled = hasGroupDynamicCounts && count === 0 && !active;
            return (
              <button
                key={group.id}
                type="button"
                aria-pressed={active}
                disabled={isDisabled}
                aria-disabled={isDisabled || undefined}
                data-group-filter={group.id}
                data-group-count={count}
                data-group-total={total}
                onClick={() => {
                  if (isDisabled) return;
                  setSelectedGroup(active ? "all" : group.id);
                }}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                  active
                    ? "cursor-pointer border-fd-primary bg-fd-primary text-fd-primary-foreground"
                    : isDisabled
                      ? CHIP_DISABLED_CLASS
                      : `cursor-pointer ${CHIP_INACTIVE_CLASS}`
                }`}
              >
                <span>{getLocalizedShortcutText(group.label, locale)}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {hasGroupDynamicCounts ? `(${count}/${total})` : `(${total})`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Binding kind filter chips */}
        <div
          role="group"
          aria-label={s.kindFilterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedKind === "all"}
            data-kind-filter="all"
            onClick={() => setSelectedKind("all")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              selectedKind === "all"
                ? "border-fd-foreground/40 bg-fd-accent text-fd-foreground"
                : CHIP_INACTIVE_CLASS
            }`}
          >
            <span>{s.allKindsLabel}</span>
          </button>
          {SHORTCUT_KINDS.map((kind) => {
            const active = selectedKind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                data-kind-filter={kind}
                onClick={() => setSelectedKind(active ? "all" : kind)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                  active ? KIND_CHIP_ACTIVE_CLASS[kind] : CHIP_INACTIVE_CLASS
                }`}
              >
                {active ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
                <span>{s.kindLabels[kind]}</span>
              </button>
            );
          })}
        </div>

        {platform === "mac" ? (
          <p
            data-shortcuts-mac-note=""
            className="rounded-lg border border-fd-border bg-fd-muted/40 px-3 py-2 text-xs text-fd-muted-foreground"
          >
            {s.platformNoteMac}
          </p>
        ) : null}

        <div
          data-shortcuts-summary=""
          className="flex flex-wrap items-center justify-between gap-2 border-t border-fd-border pt-2.5 text-xs text-fd-muted-foreground"
        >
          <span className="tabular-nums">{summary}</span>
        </div>
      </div>

      {/* Empty state */}
      {groupedEntries.length === 0 ? (
        <div
          data-shortcuts-empty=""
          className="flex flex-col items-start gap-3 rounded-xl border border-fd-border bg-fd-card p-6 text-fd-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fd-foreground">{s.emptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{s.emptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{s.resetLabel}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8 print:space-y-4">
          {groupedEntries.map((group) => (
            <section
              key={group.id}
              data-shortcuts-group={group.id}
              aria-labelledby={group.anchor}
              className="space-y-2.5 print:break-inside-avoid-page"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3
                    id={group.anchor}
                    className="scroll-m-24 text-lg font-semibold text-fd-foreground print:text-base"
                  >
                    {getLocalizedShortcutText(group.label, locale)}
                  </h3>
                  <span className="text-xs tabular-nums text-fd-muted-foreground">
                    {group.entries.length}
                  </span>
                </div>
                <p className="text-xs text-fd-muted-foreground">
                  {getLocalizedShortcutText(group.description, locale)}
                </p>
              </div>

              <div
                role="group"
                aria-labelledby={group.anchor}
                tabIndex={0}
                className="overflow-x-auto rounded-lg border border-fd-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary print:overflow-visible"
              >
                <table className="w-full border-collapse text-left text-sm print:text-xs">
                  <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
                    <tr>
                      <th scope="col" className="w-44 px-3 py-2 font-medium">
                        {s.colShortcut}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {s.colAction}
                      </th>
                      <th scope="col" className="w-48 px-3 py-2 font-medium">
                        {s.colContext}
                      </th>
                      <th scope="col" className="w-44 px-3 py-2 font-medium">
                        {s.colPlugin}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fd-border">
                    {group.entries.map((entry) => {
                      const docHref = resolveDocsLinkHref({
                        href: entry.docHref,
                        language: locale,
                        channel,
                        pagePath: "reference/keyboard-shortcuts",
                      });
                      const entryTitle = getLocalizedShortcutText(entry.title, locale);
                      const rowAnchor = `shortcut-${entry.id}`;
                      const isHighlighted = activeHash === rowAnchor;
                      const copyState =
                        copyFeedback?.entryId === entry.id ? copyFeedback.status : "idle";
                      const copyButtonLabel =
                        copyState === "copied"
                          ? s.copiedLinkStatus(entryTitle)
                          : copyState === "error"
                            ? s.copyLinkFailedStatus(entryTitle)
                            : s.copyLinkLabel(entryTitle);
                      return (
                        <tr
                          key={entry.id}
                          id={rowAnchor}
                          data-shortcut-row={entry.id}
                          data-shortcut-kind={entry.kind}
                          data-shortcut-highlighted={isHighlighted ? "true" : undefined}
                          className={`group/shortcut-row scroll-m-24 align-top transition-colors hover:bg-fd-muted/20 target:bg-fd-primary/10 target:ring-1 target:ring-inset target:ring-fd-primary/40 print:break-inside-avoid ${
                            isHighlighted
                              ? "bg-fd-primary/10 ring-1 ring-inset ring-fd-primary/40"
                              : ""
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="space-y-1.5">
                              <ShortcutKeycaps entry={entry} platform={platform} locale={locale} />
                              <div>
                                <span
                                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${KIND_BADGE_CLASS[entry.kind]}`}
                                >
                                  {s.kindLabels[entry.kind]}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-fd-foreground">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium leading-snug">{entryTitle}</p>
                              <div className="flex shrink-0 items-center gap-1 print:hidden">
                                <a
                                  href={`#${rowAnchor}`}
                                  aria-label={s.anchorLinkLabel(entryTitle)}
                                  title={s.anchorLinkLabel(entryTitle)}
                                  data-shortcut-anchor-link={entry.id}
                                  className="inline-flex size-6 items-center justify-center rounded border border-transparent text-fd-muted-foreground opacity-70 transition-colors hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary group-hover/shortcut-row:opacity-100"
                                >
                                  <Link2 className="size-3.5" aria-hidden="true" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleCopyAnchorLink(entry.id, entryTitle)}
                                  aria-label={copyButtonLabel}
                                  title={copyButtonLabel}
                                  data-shortcut-copy-link={entry.id}
                                  data-copy-state={copyState}
                                  className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                                    copyState === "copied"
                                      ? "border-emerald-700/30 bg-emerald-500/10 text-emerald-800 opacity-100 dark:border-emerald-400/30 dark:text-emerald-200"
                                      : copyState === "error"
                                        ? "border-red-700/30 bg-red-500/10 text-red-800 opacity-100 dark:border-red-400/30 dark:text-red-200"
                                        : "border-transparent text-fd-muted-foreground opacity-70 hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground hover:opacity-100 group-hover/shortcut-row:opacity-100"
                                  }`}
                                >
                                  {copyState === "copied" ? (
                                    <Check className="size-3.5" aria-hidden="true" />
                                  ) : copyState === "error" ? (
                                    <AlertCircle className="size-3.5" aria-hidden="true" />
                                  ) : (
                                    <Copy className="size-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-fd-muted-foreground">
                              {getLocalizedShortcutText(entry.description, locale)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs leading-relaxed text-fd-muted-foreground">
                            {getLocalizedShortcutText(entry.context, locale)}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <a
                              href={docHref}
                              className="font-medium text-fd-foreground underline decoration-fd-border underline-offset-4 hover:text-fd-primary hover:decoration-fd-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                            >
                              {getLocalizedShortcutText(entry.pluginName, locale)}
                            </a>
                            <div className="mt-1 font-mono text-[11px] text-fd-muted-foreground">
                              {entry.pluginId}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement || summary}
      </span>
    </div>
  );
}
