"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Check, RotateCcw, Search, X } from "lucide-react";
import { copyMarkdownText } from "@/lib/copy-markdown.mjs";
import {
  buildMcpCatalogDomCache,
  createMcpCopyDelegate,
  filterMcpCatalog,
  formatMcpFilterResultsSummary,
  isCatalogAnchorHidden,
  MCP_OPERATION_EFFECTS,
  syncMcpCatalogDom,
  type McpCatalogClientStrings,
  type McpCatalogDomCache,
  type McpCopyDelegate,
  type McpOperationEffect,
} from "@/lib/mcp-catalog-client.mjs";
import type { McpCatalogFilterIndex } from "@/lib/mcp-catalog-filter.mjs";

const EFFECT_CHIP_ACTIVE_CLASS: Record<McpOperationEffect, string> = {
  READ: "border-emerald-700/60 bg-emerald-500/15 text-emerald-950 ring-1 ring-emerald-700/30 dark:border-emerald-400/60 dark:text-emerald-100 dark:ring-emerald-400/30",
  UNDOABLE_WRITE:
    "border-sky-700/60 bg-sky-500/15 text-sky-950 ring-1 ring-sky-700/30 dark:border-sky-400/60 dark:text-sky-100 dark:ring-sky-400/30",
  HISTORY_CONTROL:
    "border-violet-700/60 bg-violet-500/15 text-violet-950 ring-1 ring-violet-700/30 dark:border-violet-400/60 dark:text-violet-100 dark:ring-violet-400/30",
  EXTERNAL_SIDE_EFFECT:
    "border-amber-700/60 bg-amber-500/15 text-amber-950 ring-1 ring-amber-700/30 dark:border-amber-400/60 dark:text-amber-100 dark:ring-amber-400/30",
  TRANSACTION_CONTROL:
    "border-indigo-700/60 bg-indigo-500/15 text-indigo-950 ring-1 ring-indigo-700/30 dark:border-indigo-400/60 dark:text-indigo-100 dark:ring-indigo-400/30",
};

const EFFECT_CHIP_INACTIVE_CLASS =
  "border-fd-border bg-fd-background text-fd-muted-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50 hover:text-fd-foreground";

interface McpCatalogInteractiveProps {
  filterIndex: McpCatalogFilterIndex;
  strings: McpCatalogClientStrings;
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

export function McpCatalogInteractive({
  filterIndex,
  strings: s,
  children,
}: McpCatalogInteractiveProps) {
  const searchInputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollAnchorRef = useRef<string | null>(null);
  const hasInteractedRef = useRef(false);
  const filterAnnounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const domCacheRef = useRef<{
    root: HTMLDivElement;
    filterIndex: McpCatalogFilterIndex;
    cache: McpCatalogDomCache;
  } | null>(null);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedEffects, setSelectedEffects] = useState<McpOperationEffect[]>([]);
  const [txOnly, setTxOnly] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const filterResult = useMemo(
    () => filterMcpCatalog(filterIndex, { query: deferredQuery, effects: selectedEffects, txOnly }),
    [filterIndex, deferredQuery, selectedEffects, txOnly],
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

  const copyDelegateRef = useRef<McpCopyDelegate | null>(null);

  useEffect(() => {
    const delegate = createMcpCopyDelegate({
      strings: s,
      copyText: copyMarkdownText,
      announce,
    });
    copyDelegateRef.current = delegate;
    return () => {
      delegate.dispose();
      if (copyDelegateRef.current === delegate) {
        copyDelegateRef.current = null;
      }
    };
  }, [s, announce]);

  const handleContainerClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    void copyDelegateRef.current?.handleClick(event);
  }, []);

  const resetFilters = useCallback(() => {
    hasInteractedRef.current = true;
    setQuery("");
    setSelectedEffects([]);
    setTxOnly(false);
  }, []);

  const toggleEffect = useCallback((effect: McpOperationEffect) => {
    hasInteractedRef.current = true;
    setSelectedEffects((prev) =>
      prev.includes(effect) ? prev.filter((item) => item !== effect) : [...prev, effect],
    );
  }, []);

  // Synchronize visibility and dynamic counts onto the server-rendered catalog DOM.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    if (
      !hasInteractedRef.current &&
      !filterResult.hasActiveFilter &&
      !pendingScrollAnchorRef.current
    ) {
      return;
    }

    let entry = domCacheRef.current;
    if (!entry || entry.root !== root || entry.filterIndex !== filterIndex) {
      entry = {
        root,
        filterIndex,
        cache: buildMcpCatalogDomCache(root),
      };
      domCacheRef.current = entry;
    }

    syncMcpCatalogDom(entry.cache, filterResult, s.toolsLabel);

    if (
      pendingScrollAnchorRef.current &&
      !isCatalogAnchorHidden(pendingScrollAnchorRef.current, filterIndex, filterResult)
    ) {
      const targetId = pendingScrollAnchorRef.current;
      pendingScrollAnchorRef.current = null;
      requestAnimationFrame(() => {
        const target = document.getElementById(targetId);
        target?.scrollIntoView({ block: "start" });
      });
    }
  }, [filterIndex, filterResult, s.toolsLabel]);

  // Announce filter count updates politely after user interaction.
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    if (filterAnnounceTimerRef.current) {
      clearTimeout(filterAnnounceTimerRef.current);
    }
    const summaryText =
      filterResult.totalMatched === 0
        ? s.filterEmptyTitle
        : formatMcpFilterResultsSummary(s.filterResultsSummaryTemplate, filterResult);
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
  }, [filterResult, s.filterEmptyTitle, s.filterResultsSummaryTemplate]);

  // Ensure #anchor navigation never lands on a hidden catalog entry.
  useEffect(() => {
    function revealAnchorIfHidden(rawHash: string) {
      const anchor = decodeHashAnchor(rawHash);
      if (!anchor) return;
      if (isCatalogAnchorHidden(anchor, filterIndex, filterResultRef.current)) {
        hasInteractedRef.current = true;
        pendingScrollAnchorRef.current = anchor;
        setQuery("");
        setSelectedEffects([]);
        setTxOnly(false);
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

    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [filterIndex]);

  const summaryText = formatMcpFilterResultsSummary(s.filterResultsSummaryTemplate, filterResult);

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      data-mcp-catalog-reference=""
      className="not-prose my-6 space-y-10"
    >
      <div
        role="search"
        aria-label={s.filterRegionLabel}
        data-mcp-catalog-filter=""
        className="space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground"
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
              data-mcp-filter-input=""
              className="w-full rounded-lg border border-fd-border bg-fd-background py-2 pr-9 pl-9 text-sm text-fd-foreground placeholder:text-fd-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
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
                data-mcp-filter-clear-query=""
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
              data-mcp-filter-reset=""
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{s.filterResetLabel}</span>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={s.filterEffectLabel}
            className="flex flex-wrap items-center gap-1.5"
          >
            {MCP_OPERATION_EFFECTS.map((effect) => {
              const active = selectedEffects.includes(effect);
              return (
                <button
                  key={effect}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleEffect(effect)}
                  data-mcp-filter-effect={effect}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                    active ? EFFECT_CHIP_ACTIVE_CLASS[effect] : EFFECT_CHIP_INACTIVE_CLASS
                  }`}
                >
                  {active ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
                  <span>{s.effectLabels[effect]}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={txOnly}
            onClick={() => {
              hasInteractedRef.current = true;
              setTxOnly((prev) => !prev);
            }}
            title={s.txEligibleTitle}
            data-mcp-filter-tx=""
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              txOnly
                ? "border-fd-primary bg-fd-primary text-fd-primary-foreground"
                : "border-fd-border bg-fd-background text-fd-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50"
            }`}
          >
            {txOnly ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
            <span className="font-mono text-[11px]">{s.txEligibleBadge}</span>
            <span>{s.filterTxOnlyLabel}</span>
          </button>
        </div>

        <div
          data-mcp-filter-summary=""
          className="flex flex-wrap items-center justify-between gap-2 border-t border-fd-border pt-2.5 text-xs text-fd-muted-foreground"
        >
          <span className="tabular-nums">{summaryText}</span>
        </div>
      </div>

      {filterResult.hasActiveFilter && filterResult.totalMatched === 0 ? (
        <div
          data-mcp-filter-empty=""
          className="flex flex-col items-start gap-3 rounded-xl border border-fd-border bg-fd-card p-6 text-fd-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fd-foreground">{s.filterEmptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{s.filterEmptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            data-mcp-filter-empty-reset=""
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{s.filterResetLabel}</span>
          </button>
        </div>
      ) : filterResult.hasActiveFilter && filterResult.matchedTools === 0 ? (
        <div
          data-mcp-filter-empty-tools=""
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fd-border bg-fd-card px-4 py-3 text-xs text-fd-muted-foreground"
        >
          <span>{s.filterEmptyToolsDescription}</span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-fd-border bg-fd-background px-2.5 py-1 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            <span>{s.filterResetLabel}</span>
          </button>
        </div>
      ) : null}

      {children}

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </div>
  );
}
