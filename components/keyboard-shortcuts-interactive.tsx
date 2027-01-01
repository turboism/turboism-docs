"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Check, Keyboard, Printer, RotateCcw, Search, X } from "lucide-react";
import { copyMarkdownText } from "@/lib/copy-markdown.mjs";
import {
  detectPlatformFromNavigator,
  filterKeyboardShortcutsIndex,
  formatKeyboardShortcutsSummary,
  formatShortcutTitleTemplate,
  isShortcutAnchorHiddenInIndex,
  SHORTCUT_KINDS,
  type KeyboardShortcutsClientStrings,
  type KeyboardShortcutsFilterIndex,
  type ShortcutGroupId,
  type ShortcutKind,
  type ShortcutPlatform,
} from "@/lib/keyboard-shortcuts-filter.mjs";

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

interface KeyboardShortcutsInteractiveProps {
  filterIndex: KeyboardShortcutsFilterIndex;
  strings: KeyboardShortcutsClientStrings;
  children: ReactNode;
}

export function KeyboardShortcutsInteractive({
  filterIndex,
  strings,
  children,
}: KeyboardShortcutsInteractiveProps) {
  const searchInputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollAnchorRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeCopyButtonRef = useRef<HTMLButtonElement | null>(null);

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
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const filterResult = useMemo(
    () =>
      filterKeyboardShortcutsIndex(filterIndex, {
        query,
        group: selectedGroup,
        kind: selectedKind,
      }),
    [filterIndex, query, selectedGroup, selectedKind],
  );

  const filterResultRef = useRef(filterResult);
  useEffect(() => {
    filterResultRef.current = filterResult;
  }, [filterResult]);

  const hasGroupDynamicCounts = query.trim().length > 0 || selectedKind !== "all";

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

  const resetCopyButtonState = useCallback(
    (button: HTMLButtonElement | null) => {
      if (!button) return;
      const entryTitle = button.dataset.shortcutTitle ?? "";
      const idleLabel = formatShortcutTitleTemplate(strings.copyLinkLabelTemplate, entryTitle);
      button.dataset.copyState = "idle";
      button.setAttribute("aria-label", idleLabel);
      button.setAttribute("title", idleLabel);
    },
    [strings.copyLinkLabelTemplate],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleContainerClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLButtonElement>("[data-shortcut-copy-link]");
      if (!button) return;

      const entryId = button.dataset.shortcutCopyLink ?? "";
      const entryTitle = button.dataset.shortcutTitle ?? "";
      if (!entryId) return;

      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (activeCopyButtonRef.current && activeCopyButtonRef.current !== button) {
        resetCopyButtonState(activeCopyButtonRef.current);
      }
      activeCopyButtonRef.current = button;

      const anchor = `#shortcut-${entryId}`;
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}${window.location.search}${anchor}`
          : anchor;

      void copyMarkdownText(shareUrl).then((result) => {
        if (activeCopyButtonRef.current !== button) return;
        if (result.ok) {
          const copiedLabel = formatShortcutTitleTemplate(
            strings.copiedLinkStatusTemplate,
            entryTitle,
          );
          button.dataset.copyState = "copied";
          button.setAttribute("aria-label", copiedLabel);
          button.setAttribute("title", copiedLabel);
          announce(copiedLabel);
          copyTimerRef.current = setTimeout(() => {
            resetCopyButtonState(button);
            if (activeCopyButtonRef.current === button) {
              activeCopyButtonRef.current = null;
            }
            copyTimerRef.current = null;
          }, 2000);
          return;
        }

        const failedLabel = formatShortcutTitleTemplate(
          strings.copyLinkFailedStatusTemplate,
          entryTitle,
        );
        button.dataset.copyState = "error";
        button.setAttribute("aria-label", failedLabel);
        button.setAttribute("title", failedLabel);
        announce(failedLabel);
        copyTimerRef.current = setTimeout(() => {
          resetCopyButtonState(button);
          if (activeCopyButtonRef.current === button) {
            activeCopyButtonRef.current = null;
          }
          copyTimerRef.current = null;
        }, 3000);
      });
    },
    [
      announce,
      resetCopyButtonState,
      strings.copiedLinkStatusTemplate,
      strings.copyLinkFailedStatusTemplate,
    ],
  );

  const handlePrint = useCallback(() => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  // Synchronize active hash highlight onto the matching server-rendered row.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    root.querySelectorAll<HTMLElement>("[data-shortcut-row]").forEach((row) => {
      if (activeHash && row.id === activeHash) {
        row.dataset.shortcutHighlighted = "true";
      } else {
        delete row.dataset.shortcutHighlighted;
      }
    });
  }, [activeHash]);

  // Synchronize row and group visibility/counts onto the server-rendered tables,
  // and scroll to a revealed anchor on the next frame after filters clear.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const { hasActiveFilter, visibleEntryIds, groupCounts, matchedCount } = filterResult;

    const groupsWrapper = root.querySelector<HTMLElement>("[data-shortcuts-groups]");
    if (groupsWrapper) {
      groupsWrapper.hidden = matchedCount === 0;
    }

    root.querySelectorAll<HTMLElement>("[data-shortcut-row]").forEach((row) => {
      const id = row.dataset.shortcutRow ?? "";
      row.hidden = hasActiveFilter && !visibleEntryIds.has(id);
    });

    root.querySelectorAll<HTMLElement>("[data-shortcuts-group]").forEach((section) => {
      const groupId = section.dataset.shortcutsGroup ?? "";
      const count = groupCounts.get(groupId) ?? 0;
      section.hidden = hasActiveFilter && count === 0;
      const countEl = section.querySelector<HTMLElement>("[data-shortcuts-group-count]");
      if (countEl) {
        countEl.textContent = String(count);
      }
    });

    if (
      pendingScrollAnchorRef.current &&
      !isShortcutAnchorHiddenInIndex(pendingScrollAnchorRef.current, filterIndex, filterResult)
    ) {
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
    }
  }, [filterIndex, filterResult]);

  // Ensure #shortcuts-* and #shortcut-* navigation never lands on a filtered-out entry.
  useEffect(() => {
    function revealAnchorIfHidden(rawHash: string) {
      const anchor = decodeHashAnchor(rawHash);
      if (!anchor) return;
      if (isShortcutAnchorHiddenInIndex(anchor, filterIndex, filterResultRef.current)) {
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
  }, [filterIndex]);

  const summary = formatKeyboardShortcutsSummary(
    strings.summaryTemplates,
    filterResult.matchedCount,
    filterResult.totalCount,
    filterResult.matchedGroupCount,
  );

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      data-keyboard-shortcuts-reference=""
      data-shortcut-platform={platform}
      className="not-prose my-6 space-y-6"
    >
      {/* Controls panel (hidden when printing) */}
      <div
        role="search"
        aria-label={strings.regionLabel}
        data-shortcuts-controls=""
        className="space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground print:hidden"
      >
        {/* Top row: platform switcher + search + print/reset */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div
            role="group"
            aria-label={strings.platformLabel}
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
              <span>{strings.platformWinLinux}</span>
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
              <span>{strings.platformMac}</span>
            </button>
          </div>

          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              {strings.searchLabel}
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
              placeholder={strings.searchPlaceholder}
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
                aria-label={strings.clearSearchLabel}
                data-shortcuts-clear-query=""
                className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {filterResult.hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                data-shortcuts-reset=""
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{strings.resetLabel}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={handlePrint}
              data-shortcuts-print=""
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              <span>{strings.printLabel}</span>
            </button>
          </div>
        </div>

        {/* Workflow group filter chips */}
        <div
          role="group"
          aria-label={strings.groupFilterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedGroup === "all"}
            data-group-filter="all"
            data-group-count={filterResult.baseMatchedCount}
            data-group-total={filterIndex.total}
            onClick={() => setSelectedGroup("all")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              selectedGroup === "all"
                ? "border-fd-primary bg-fd-primary text-fd-primary-foreground"
                : CHIP_INACTIVE_CLASS
            }`}
          >
            <span>{strings.allGroupsLabel}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">
              {hasGroupDynamicCounts
                ? `(${filterResult.baseMatchedCount}/${filterIndex.total})`
                : `(${filterIndex.total})`}
            </span>
          </button>
          {filterIndex.groups.map((group) => {
            const active = selectedGroup === group.id;
            const count = filterResult.groupMatchCounts.get(group.id) ?? 0;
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
                data-group-total={group.total}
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
                <span>{group.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {hasGroupDynamicCounts ? `(${count}/${group.total})` : `(${group.total})`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Binding kind filter chips */}
        <div
          role="group"
          aria-label={strings.kindFilterLabel}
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
            <span>{strings.allKindsLabel}</span>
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
                <span>{strings.kindLabels[kind]}</span>
              </button>
            );
          })}
        </div>

        <p
          data-shortcuts-mac-note=""
          className="rounded-lg border border-fd-border bg-fd-muted/40 px-3 py-2 text-xs text-fd-muted-foreground"
        >
          {strings.platformNoteMac}
        </p>

        <div
          data-shortcuts-summary=""
          className="flex flex-wrap items-center justify-between gap-2 border-t border-fd-border pt-2.5 text-xs text-fd-muted-foreground"
        >
          <span className="tabular-nums">{summary}</span>
        </div>
      </div>

      {/* Empty state */}
      {filterResult.matchedCount === 0 ? (
        <div
          data-shortcuts-empty=""
          className="flex flex-col items-start gap-3 rounded-xl border border-fd-border bg-fd-card p-6 text-fd-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fd-foreground">{strings.emptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{strings.emptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{strings.resetLabel}</span>
          </button>
        </div>
      ) : null}

      {children}

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement || summary}
      </span>
    </div>
  );
}
