"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Check, Copy, Link2, RotateCcw, Search, X } from "lucide-react";
import { copyMarkdownText } from "@/lib/copy-markdown.mjs";
import {
  filterErrorCodes,
  isErrorCodeAnchorHidden,
  type ErrorCodesFilterEntry,
  type ErrorCodesFilterIndex,
} from "@/lib/error-codes-filter.mjs";
import {
  ERROR_CODE_BLOCKING_VALUES,
  ERROR_CODES_UI_STRINGS,
  type ErrorCodeBlocking,
} from "@/lib/error-codes-ui-strings.mjs";
import type { Language } from "@/lib/i18n";

const BLOCKING_CHIP_ACTIVE_CLASS: Record<ErrorCodeBlocking, string> = {
  yes: "border-rose-700/60 bg-rose-500/15 text-rose-950 ring-1 ring-rose-700/30 dark:border-rose-400/60 dark:text-rose-100 dark:ring-rose-400/30",
  no: "border-emerald-700/60 bg-emerald-500/15 text-emerald-950 ring-1 ring-emerald-700/30 dark:border-emerald-400/60 dark:text-emerald-100 dark:ring-emerald-400/30",
  partial:
    "border-amber-700/60 bg-amber-500/15 text-amber-950 ring-1 ring-amber-700/30 dark:border-amber-400/60 dark:text-amber-100 dark:ring-amber-400/30",
};

const CHIP_INACTIVE_CLASS =
  "border-fd-border bg-fd-background text-fd-muted-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50 hover:text-fd-foreground";

const GROUP_CHIP_ACTIVE_CLASS = "border-fd-primary bg-fd-primary text-fd-primary-foreground";

interface RowPortalTarget {
  entry: ErrorCodesFilterEntry;
  host: HTMLElement;
}

interface ErrorCodesInteractiveClientProps {
  locale: Language;
  filterIndex: ErrorCodesFilterIndex;
  children: ReactNode;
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

interface ErrorCodeCopyButtonProps {
  kind: "code" | "link";
  code: string;
  anchor: string;
  locale: Language;
  announce: (message: string) => void;
}

function ErrorCodeCopyButton({ kind, code, anchor, locale, announce }: ErrorCodeCopyButtonProps) {
  const s = ERROR_CODES_UI_STRINGS[locale];
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const valueToCopy =
      kind === "link"
        ? typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}#${anchor}`
          : `#${anchor}`
        : code;

    const result = await copyMarkdownText(valueToCopy);
    if (result.ok) {
      setStatus("copied");
      announce(kind === "link" ? s.copiedLinkStatus(code) : s.copiedCodeStatus(code));
      timerRef.current = setTimeout(() => {
        setStatus("idle");
        timerRef.current = null;
      }, 2000);
      return;
    }

    setStatus("error");
    announce(kind === "link" ? s.copyLinkFailedStatus(code) : s.copyCodeFailedStatus(code));
    timerRef.current = setTimeout(() => {
      setStatus("idle");
      timerRef.current = null;
    }, 3000);
  }

  const label =
    status === "copied"
      ? kind === "link"
        ? s.copiedLinkStatus(code)
        : s.copiedCodeStatus(code)
      : status === "error"
        ? kind === "link"
          ? s.copyLinkFailedStatus(code)
          : s.copyCodeFailedStatus(code)
        : kind === "link"
          ? s.copyLinkLabel(code)
          : s.copyCodeLabel(code);

  const Icon =
    status === "copied" ? Check : status === "error" ? AlertCircle : kind === "link" ? Link2 : Copy;

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label}
      title={label}
      data-error-codes-copy-button={kind}
      data-copy-code={code}
      data-copy-anchor={anchor}
      data-copy-state={status}
      className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
        status === "copied"
          ? "border-emerald-700/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-200"
          : status === "error"
            ? "border-red-700/30 bg-red-500/10 text-red-800 dark:border-red-400/30 dark:text-red-200"
            : "border-transparent text-fd-muted-foreground hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground"
      }`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
    </button>
  );
}

export function ErrorCodesInteractiveClient({
  locale,
  filterIndex,
  children,
}: ErrorCodesInteractiveClientProps) {
  const s = ERROR_CODES_UI_STRINGS[locale];
  const searchInputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollAnchorRef = useRef<string | null>(null);
  const hasInteractedRef = useRef(false);
  const filterAnnounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeHash = useSyncExternalStore(
    subscribeHashStore,
    getClientHashSnapshot,
    getServerHashSnapshot,
  );
  const [query, setQuery] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedBlocking, setSelectedBlocking] = useState<ErrorCodeBlocking[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [portalTargets, setPortalTargets] = useState<RowPortalTarget[]>([]);

  const filterResult = useMemo(
    () =>
      filterErrorCodes(filterIndex, {
        query,
        groups: selectedGroups,
        blocking: selectedBlocking,
      }),
    [filterIndex, query, selectedGroups, selectedBlocking],
  );

  const filterResultRef = useRef(filterResult);
  useEffect(() => {
    filterResultRef.current = filterResult;
  }, [filterResult]);

  const announce = useCallback((message: string) => {
    if (filterAnnounceTimerRef.current) {
      clearTimeout(filterAnnounceTimerRef.current);
      filterAnnounceTimerRef.current = null;
    }
    setLiveAnnouncement("");
    requestAnimationFrame(() => {
      setLiveAnnouncement(message);
    });
  }, []);

  const resetFilters = useCallback(() => {
    hasInteractedRef.current = true;
    setQuery("");
    setSelectedGroups([]);
    setSelectedBlocking([]);
  }, []);

  const toggleGroup = useCallback((groupId: string) => {
    hasInteractedRef.current = true;
    setSelectedGroups((prev) =>
      prev.includes(groupId) ? prev.filter((item) => item !== groupId) : [...prev, groupId],
    );
  }, []);

  const toggleBlocking = useCallback((blocking: ErrorCodeBlocking) => {
    hasInteractedRef.current = true;
    setSelectedBlocking((prev) =>
      prev.includes(blocking) ? prev.filter((item) => item !== blocking) : [...prev, blocking],
    );
  }, []);

  // Annotate server-rendered rows and attach lightweight portal mount hosts for row copy buttons.
  useEffect(() => {
    const contentRoot = contentRef.current;
    if (!contentRoot) return;

    const entryByAnchor = new Map(filterIndex.entries.map((entry) => [entry.anchor, entry]));
    const targets: RowPortalTarget[] = [];
    const createdHosts: HTMLElement[] = [];

    for (const entry of filterIndex.entries) {
      const anchorEl = contentRoot.querySelector<HTMLElement>(
        `[data-error-codes-anchor="${CSS.escape(entry.anchor)}"], #${CSS.escape(entry.anchor)}`,
      );
      if (!anchorEl) continue;

      anchorEl.style.scrollMarginTop = "6rem";

      const row = anchorEl.closest<HTMLTableRowElement>("tr");
      if (row) {
        row.dataset.errorCodesRow = entry.anchor;
        row.dataset.errorCodesGroup = entry.group;
        row.dataset.errorCodesBlocking = entry.blocking;
        row.style.scrollMarginTop = "6rem";
      }

      const cell = anchorEl.closest<HTMLTableCellElement>("td");
      if (!cell) continue;

      let host = cell.querySelector<HTMLElement>("[data-error-codes-row-actions]");
      if (!host) {
        host = document.createElement("span");
        host.dataset.errorCodesRowActions = entry.anchor;
        host.className = "inline-flex items-center gap-0.5";
        cell.appendChild(host);
        createdHosts.push(host);
      }

      const matchedEntry = entryByAnchor.get(entry.anchor);
      if (matchedEntry) {
        targets.push({ entry: matchedEntry, host });
      }
    }

    setPortalTargets(targets);

    return () => {
      setPortalTargets([]);
      for (const host of createdHosts) {
        host.remove();
      }
    };
  }, [filterIndex]);

  // Synchronize active hash highlight onto the matching server-rendered error-code row.
  useEffect(() => {
    const contentRoot = contentRef.current;
    if (!contentRoot) return;

    contentRoot.querySelectorAll<HTMLTableRowElement>("tr[data-error-codes-row]").forEach((row) => {
      const rowAnchor = row.dataset.errorCodesRow ?? "";
      if (activeHash && rowAnchor === activeHash) {
        row.dataset.errorCodesHighlighted = "true";
      } else {
        delete row.dataset.errorCodesHighlighted;
      }
    });
  }, [activeHash, filterIndex]);

  // Synchronize visibility onto server-rendered table rows and group sections.
  useEffect(() => {
    const contentRoot = contentRef.current;
    if (!contentRoot) return;

    const { hasActiveFilter, visibleAnchors, visibleGroupIds } = filterResult;

    contentRoot.querySelectorAll<HTMLTableRowElement>("tr[data-error-codes-row]").forEach((row) => {
      const anchor = row.dataset.errorCodesRow ?? "";
      row.hidden = hasActiveFilter && !visibleAnchors.has(anchor);
    });

    // Also handle any row whose anchor span hasn't been tagged yet (defensive).
    for (const entry of filterIndex.entries) {
      const anchorEl = contentRoot.querySelector<HTMLElement>(`#${CSS.escape(entry.anchor)}`);
      const row = anchorEl?.closest<HTMLTableRowElement>("tr");
      if (row) {
        row.hidden = hasActiveFilter && !visibleAnchors.has(entry.anchor);
      }
    }

    // Hide/show each group's <h2> heading and all following sibling nodes until the next <h2>.
    const groupIdSet = new Set(filterIndex.groups.map((g) => g.id));
    const childElements = Array.from(contentRoot.children).filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );

    let currentGroupId: string | null = null;
    for (const el of childElements) {
      if (el.tagName === "H2" && el.id && groupIdSet.has(el.id)) {
        currentGroupId = el.id;
      }
      if (currentGroupId !== null) {
        el.hidden = hasActiveFilter && !visibleGroupIds.has(currentGroupId);
      }
    }

    if (pendingScrollAnchorRef.current) {
      const targetId = pendingScrollAnchorRef.current;
      pendingScrollAnchorRef.current = null;
      requestAnimationFrame(() => {
        const target = document.getElementById(targetId);
        const scrollTarget = target?.closest("tr") ?? target;
        scrollTarget?.scrollIntoView({ block: "center" });
      });
    }
  }, [filterIndex, filterResult]);

  // Announce filter count updates politely after user interaction.
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    if (filterAnnounceTimerRef.current) {
      clearTimeout(filterAnnounceTimerRef.current);
    }
    const summaryText =
      filterResult.matchedEntries === 0
        ? s.filterEmptyTitle
        : s.filterResultsSummary(
            filterResult.matchedEntries,
            filterResult.totalEntries,
            filterResult.matchedGroups,
            filterResult.totalGroups,
          );
    filterAnnounceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(summaryText);
      filterAnnounceTimerRef.current = null;
    }, 250);
    return () => {
      if (filterAnnounceTimerRef.current) {
        clearTimeout(filterAnnounceTimerRef.current);
        filterAnnounceTimerRef.current = null;
      }
    };
  }, [filterResult, s]);

  // Ensure #anchor navigation never lands on a hidden error code or group.
  useEffect(() => {
    function revealAnchorIfHidden(rawHash: string) {
      const anchor = decodeHashAnchor(rawHash);
      if (!anchor) return;
      if (isErrorCodeAnchorHidden(anchor, filterIndex, filterResultRef.current)) {
        pendingScrollAnchorRef.current = anchor;
        setQuery("");
        setSelectedGroups([]);
        setSelectedBlocking([]);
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

  const summaryText = s.filterResultsSummary(
    filterResult.matchedEntries,
    filterResult.totalEntries,
    filterResult.matchedGroups,
    filterResult.totalGroups,
  );

  return (
    <div ref={containerRef} data-error-codes-reference="">
      <div
        role="search"
        aria-label={s.filterRegionLabel}
        data-error-codes-filter=""
        className="not-prose my-6 space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              {s.filterSearchLabel}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fd-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id={searchInputId}
              type="search"
              value={query}
              onChange={(event) => {
                hasInteractedRef.current = true;
                setQuery(event.target.value);
              }}
              placeholder={s.filterSearchPlaceholder}
              data-error-codes-filter-input=""
              className="w-full rounded-lg border border-fd-border bg-fd-background py-2 pr-9 pl-9 text-sm text-fd-foreground placeholder:text-fd-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  hasInteractedRef.current = true;
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label={s.filterClearSearchLabel}
                data-error-codes-filter-clear-query=""
                className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {filterResult.hasActiveFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              data-error-codes-filter-reset=""
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{s.filterResetLabel}</span>
            </button>
          ) : null}
        </div>

        <div className="space-y-2">
          <div
            role="group"
            aria-label={s.filterGroupLabel}
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterIndex.groups.map((group) => {
              const active = selectedGroups.includes(group.id);
              const count = filterResult.groupCounts.get(group.id) ?? 0;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleGroup(group.id)}
                  data-error-codes-filter-group={group.id}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                    active ? GROUP_CHIP_ACTIVE_CLASS : CHIP_INACTIVE_CLASS
                  }`}
                >
                  {active ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
                  <span>{group.heading}</span>
                  <span className="tabular-nums opacity-75">
                    {filterResult.hasActiveFilter
                      ? `(${count}/${group.total})`
                      : `(${group.total})`}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={s.filterBlockingLabel}
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="mr-0.5 text-xs font-medium text-fd-muted-foreground">
              {s.filterBlockingPrefix}
            </span>
            {ERROR_CODE_BLOCKING_VALUES.map((blocking) => {
              const active = selectedBlocking.includes(blocking);
              return (
                <button
                  key={blocking}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleBlocking(blocking)}
                  data-error-codes-filter-blocking={blocking}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                    active ? BLOCKING_CHIP_ACTIVE_CLASS[blocking] : CHIP_INACTIVE_CLASS
                  }`}
                >
                  {active ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
                  <span>{filterIndex.blockingLabels[blocking]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-error-codes-filter-summary=""
          className="flex flex-wrap items-center justify-between gap-2 border-t border-fd-border pt-2.5 text-xs text-fd-muted-foreground"
        >
          <span className="tabular-nums">{summaryText}</span>
        </div>
      </div>

      {filterResult.hasActiveFilter && filterResult.matchedEntries === 0 ? (
        <div
          data-error-codes-filter-empty=""
          className="not-prose my-6 flex flex-col items-start gap-3 rounded-xl border border-fd-border bg-fd-card p-6 text-fd-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fd-foreground">{s.filterEmptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{s.filterEmptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            data-error-codes-filter-empty-reset=""
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{s.filterResetLabel}</span>
          </button>
        </div>
      ) : null}

      <div ref={contentRef} data-error-codes-content="">
        {children}
      </div>

      {portalTargets.map(({ entry, host }) =>
        createPortal(
          <>
            <ErrorCodeCopyButton
              kind="code"
              code={entry.code}
              anchor={entry.anchor}
              locale={locale}
              announce={announce}
            />
            <ErrorCodeCopyButton
              kind="link"
              code={entry.code}
              anchor={entry.anchor}
              locale={locale}
              announce={announce}
            />
          </>,
          host,
          entry.anchor,
        ),
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </div>
  );
}
