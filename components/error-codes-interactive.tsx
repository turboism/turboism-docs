"use client";

import {
  useCallback,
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
  ERROR_CODE_BLOCKING_VALUES,
  filterErrorCodes,
  formatErrorCodesSummary,
  formatErrorCodeTemplate,
  isErrorCodeAnchorHidden,
  type ErrorCodeBlocking,
  type ErrorCodesClientStrings,
  type ErrorCodesFilterIndex,
} from "@/lib/error-codes-filter-runtime.mjs";

const BLOCKING_CHIP_ACTIVE_CLASS: Record<ErrorCodeBlocking, string> = {
  yes: "border-rose-700/60 bg-rose-500/15 text-rose-950 ring-1 ring-rose-700/30 dark:border-rose-400/60 dark:text-rose-100 dark:ring-rose-400/30",
  no: "border-emerald-700/60 bg-emerald-500/15 text-emerald-950 ring-1 ring-emerald-700/30 dark:border-emerald-400/60 dark:text-emerald-100 dark:ring-emerald-400/30",
  partial:
    "border-amber-700/60 bg-amber-500/15 text-amber-950 ring-1 ring-amber-700/30 dark:border-amber-400/60 dark:text-amber-100 dark:ring-amber-400/30",
};

const CHIP_INACTIVE_CLASS =
  "border-fd-border bg-fd-background text-fd-muted-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50 hover:text-fd-foreground";

const GROUP_CHIP_ACTIVE_CLASS = "border-fd-primary bg-fd-primary text-fd-primary-foreground";

const COPY_BUTTON_CLASS =
  "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border border-transparent text-fd-muted-foreground transition-colors hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary data-[copy-state=copied]:border-emerald-700/30 data-[copy-state=copied]:bg-emerald-500/10 data-[copy-state=copied]:text-emerald-800 data-[copy-state=copied]:hover:border-emerald-700/30 data-[copy-state=copied]:hover:bg-emerald-500/10 data-[copy-state=copied]:hover:text-emerald-800 dark:data-[copy-state=copied]:border-emerald-400/30 dark:data-[copy-state=copied]:text-emerald-200 dark:data-[copy-state=copied]:hover:border-emerald-400/30 dark:data-[copy-state=copied]:hover:text-emerald-200 data-[copy-state=error]:border-red-700/30 data-[copy-state=error]:bg-red-500/10 data-[copy-state=error]:text-red-800 data-[copy-state=error]:hover:border-red-700/30 data-[copy-state=error]:hover:bg-red-500/10 data-[copy-state=error]:hover:text-red-800 dark:data-[copy-state=error]:border-red-400/30 dark:data-[copy-state=error]:text-red-200 dark:data-[copy-state=error]:hover:border-red-400/30 dark:data-[copy-state=error]:hover:text-red-200";

const SVG_NS = "http://www.w3.org/2000/svg";

type SvgShape =
  | { tag: "rect"; attrs: Record<string, string> }
  | { tag: "path"; attrs: Record<string, string> }
  | { tag: "line"; attrs: Record<string, string> }
  | { tag: "circle"; attrs: Record<string, string> };

const COPY_ICON_SHAPES: readonly SvgShape[] = [
  { tag: "rect", attrs: { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" } },
  { tag: "path", attrs: { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" } },
];

const LINK_ICON_SHAPES: readonly SvgShape[] = [
  { tag: "path", attrs: { d: "M9 17H7A5 5 0 0 1 7 7h2" } },
  { tag: "path", attrs: { d: "M15 7h2a5 5 0 1 1 0 10h-2" } },
  { tag: "line", attrs: { x1: "8", x2: "16", y1: "12", y2: "12" } },
];

const CHECK_ICON_SHAPES: readonly SvgShape[] = [{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }];

const ALERT_ICON_SHAPES: readonly SvgShape[] = [
  { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
  { tag: "line", attrs: { x1: "12", x2: "12", y1: "8", y2: "12" } },
  { tag: "line", attrs: { x1: "12", x2: "12.01", y1: "16", y2: "16" } },
];

interface CachedGroupSection {
  groupId: string;
  elements: HTMLElement[];
}

interface ErrorCodesDomCache {
  rowByAnchor: Map<string, HTMLTableRowElement>;
  groupSections: CachedGroupSection[];
}

interface ErrorCodesInteractiveClientProps {
  filterIndex: ErrorCodesFilterIndex;
  strings: ErrorCodesClientStrings;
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

function setElementHiddenIfChanged(el: HTMLElement, shouldHide: boolean) {
  if (el.hidden !== shouldHide) {
    el.hidden = shouldHide;
  }
}

function createCopyIconSvg(
  state: "idle" | "copied" | "error",
  shapes: readonly SvgShape[],
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", "24");
  svg.setAttribute("height", "24");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("class", "size-3.5");
  svg.setAttribute("aria-hidden", "true");
  svg.dataset.copyIcon = state;

  for (const shape of shapes) {
    const el = document.createElementNS(SVG_NS, shape.tag);
    for (const [key, value] of Object.entries(shape.attrs)) {
      el.setAttribute(key, value);
    }
    svg.appendChild(el);
  }

  return svg;
}

function createCopyButtonTemplate(kind: "code" | "link"): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = COPY_BUTTON_CLASS;
  button.dataset.errorCodesCopyButton = kind;
  button.dataset.copyState = "idle";
  button.appendChild(
    createCopyIconSvg("idle", kind === "link" ? LINK_ICON_SHAPES : COPY_ICON_SHAPES),
  );
  button.appendChild(createCopyIconSvg("copied", CHECK_ICON_SHAPES));
  button.appendChild(createCopyIconSvg("error", ALERT_ICON_SHAPES));
  return button;
}

export function ErrorCodesInteractiveClient({
  filterIndex,
  strings,
  children,
}: ErrorCodesInteractiveClientProps) {
  const searchInputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollAnchorRef = useRef<string | null>(null);
  const hasInteractedRef = useRef(false);
  const filterAnnounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const domCacheRef = useRef<ErrorCodesDomCache | null>(null);
  const hasSyncedVisibilityRef = useRef(false);
  const copyTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const copyRequestSeqRef = useRef<Map<string, number>>(new Map());

  const [query, setQuery] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedBlocking, setSelectedBlocking] = useState<ErrorCodeBlocking[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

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

  // Clear all pending copy-state reset timers on unmount.
  useEffect(() => {
    const timers = copyTimersRef.current;
    const seqs = copyRequestSeqRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      seqs.clear();
    };
  }, []);

  // Single-pass mount effect: cache row/group DOM references and attach lightweight copy buttons.
  useEffect(() => {
    const contentRoot = contentRef.current;
    if (!contentRoot) return;

    const anchorElByKey = new Map<string, HTMLElement>();
    contentRoot.querySelectorAll<HTMLElement>("[data-error-codes-anchor]").forEach((el) => {
      const anchor = el.dataset.errorCodesAnchor;
      if (anchor) {
        anchorElByKey.set(anchor, el);
      }
    });

    const rowByAnchor = new Map<string, HTMLTableRowElement>();
    const createdHosts: HTMLElement[] = [];
    const copyCodeButtonTemplate = createCopyButtonTemplate("code");
    const copyLinkButtonTemplate = createCopyButtonTemplate("link");

    for (const entry of filterIndex.entries) {
      const anchorEl =
        anchorElByKey.get(entry.anchor) ??
        contentRoot.querySelector<HTMLElement>(`#${CSS.escape(entry.anchor)}`);
      if (!anchorEl) continue;

      anchorEl.style.scrollMarginTop = "6rem";

      const row = anchorEl.closest<HTMLTableRowElement>("tr");
      if (row) {
        row.dataset.errorCodesRow = entry.anchor;
        row.dataset.errorCodesGroup = entry.group;
        row.dataset.errorCodesBlocking = entry.blocking;
        row.style.scrollMarginTop = "6rem";
        rowByAnchor.set(entry.anchor, row);
      }

      const cell = anchorEl.closest<HTMLTableCellElement>("td");
      if (!cell) continue;

      let host = cell.querySelector<HTMLElement>("[data-error-codes-row-actions]");
      if (!host) {
        host = document.createElement("span");
        host.dataset.errorCodesRowActions = entry.anchor;
        host.className = "ml-1.5 inline-flex items-center gap-0.5 align-middle";

        const codeButton = copyCodeButtonTemplate.cloneNode(true) as HTMLButtonElement;
        const copyCodeLabel = formatErrorCodeTemplate(strings.copyCodeLabelTemplate, entry.code);
        codeButton.dataset.copyCode = entry.code;
        codeButton.dataset.copyAnchor = entry.anchor;
        codeButton.setAttribute("aria-label", copyCodeLabel);
        codeButton.setAttribute("title", copyCodeLabel);

        const linkButton = copyLinkButtonTemplate.cloneNode(true) as HTMLButtonElement;
        const copyLinkLabel = formatErrorCodeTemplate(strings.copyLinkLabelTemplate, entry.code);
        linkButton.dataset.copyCode = entry.code;
        linkButton.dataset.copyAnchor = entry.anchor;
        linkButton.setAttribute("aria-label", copyLinkLabel);
        linkButton.setAttribute("title", copyLinkLabel);

        host.appendChild(codeButton);
        host.appendChild(linkButton);
        cell.appendChild(host);
        createdHosts.push(host);
      }
    }

    const groupIdSet = new Set(filterIndex.groups.map((g) => g.id));
    const groupSections: CachedGroupSection[] = [];
    let currentSection: CachedGroupSection | null = null;

    for (let i = 0; i < contentRoot.children.length; i += 1) {
      const node = contentRoot.children[i];
      if (!(node instanceof HTMLElement)) continue;
      if (node.tagName === "H2" && node.id && groupIdSet.has(node.id)) {
        currentSection = { groupId: node.id, elements: [node] };
        groupSections.push(currentSection);
      } else if (currentSection !== null) {
        currentSection.elements.push(node);
      }
    }

    domCacheRef.current = { rowByAnchor, groupSections };
    hasSyncedVisibilityRef.current = false;

    const timers = copyTimersRef.current;
    const seqs = copyRequestSeqRef.current;
    return () => {
      domCacheRef.current = null;
      hasSyncedVisibilityRef.current = false;
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      seqs.clear();
      for (const host of createdHosts) {
        host.remove();
      }
    };
  }, [filterIndex, strings.copyCodeLabelTemplate, strings.copyLinkLabelTemplate]);

  // Delegated click handler for all row copy-code and copy-link buttons.
  const handleContentClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLButtonElement>("button[data-error-codes-copy-button]");
      if (!button) return;

      const kind = button.dataset.errorCodesCopyButton;
      if (kind !== "code" && kind !== "link") return;
      const code = button.dataset.copyCode ?? "";
      const anchor = button.dataset.copyAnchor ?? "";
      if (!code || !anchor) return;

      const buttonKey = `${kind}:${anchor}`;
      const existingTimer = copyTimersRef.current.get(buttonKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        copyTimersRef.current.delete(buttonKey);
      }
      const nextSeq = (copyRequestSeqRef.current.get(buttonKey) ?? 0) + 1;
      copyRequestSeqRef.current.set(buttonKey, nextSeq);

      const valueToCopy =
        kind === "link"
          ? typeof window !== "undefined"
            ? `${window.location.origin}${window.location.pathname}#${anchor}`
            : `#${anchor}`
          : code;

      void copyMarkdownText(valueToCopy).then((result) => {
        if (copyRequestSeqRef.current.get(buttonKey) !== nextSeq || !button.isConnected) {
          return;
        }
        const idleLabel = formatErrorCodeTemplate(
          kind === "link" ? strings.copyLinkLabelTemplate : strings.copyCodeLabelTemplate,
          code,
        );

        if (result.ok) {
          const copiedLabel = formatErrorCodeTemplate(
            kind === "link" ? strings.copiedLinkStatusTemplate : strings.copiedCodeStatusTemplate,
            code,
          );
          button.dataset.copyState = "copied";
          button.setAttribute("aria-label", copiedLabel);
          button.setAttribute("title", copiedLabel);
          announce(copiedLabel);
          const timer = setTimeout(() => {
            if (copyRequestSeqRef.current.get(buttonKey) === nextSeq && button.isConnected) {
              button.dataset.copyState = "idle";
              button.setAttribute("aria-label", idleLabel);
              button.setAttribute("title", idleLabel);
            }
            copyTimersRef.current.delete(buttonKey);
          }, 2000);
          copyTimersRef.current.set(buttonKey, timer);
          return;
        }

        const failedLabel = formatErrorCodeTemplate(
          kind === "link"
            ? strings.copyLinkFailedStatusTemplate
            : strings.copyCodeFailedStatusTemplate,
          code,
        );
        button.dataset.copyState = "error";
        button.setAttribute("aria-label", failedLabel);
        button.setAttribute("title", failedLabel);
        announce(failedLabel);
        const timer = setTimeout(() => {
          if (copyRequestSeqRef.current.get(buttonKey) === nextSeq && button.isConnected) {
            button.dataset.copyState = "idle";
            button.setAttribute("aria-label", idleLabel);
            button.setAttribute("title", idleLabel);
          }
          copyTimersRef.current.delete(buttonKey);
        }, 3000);
        copyTimersRef.current.set(buttonKey, timer);
      });
    },
    [
      announce,
      strings.copiedCodeStatusTemplate,
      strings.copiedLinkStatusTemplate,
      strings.copyCodeFailedStatusTemplate,
      strings.copyCodeLabelTemplate,
      strings.copyLinkFailedStatusTemplate,
      strings.copyLinkLabelTemplate,
    ],
  );

  // Synchronize visibility onto cached table rows and group sections without redundant writes.
  useEffect(() => {
    const cache = domCacheRef.current;
    if (!cache) return;

    const { hasActiveFilter, visibleAnchors, visibleGroupIds } = filterResult;

    if (hasActiveFilter || hasSyncedVisibilityRef.current) {
      hasSyncedVisibilityRef.current = true;

      for (const [anchor, row] of cache.rowByAnchor) {
        setElementHiddenIfChanged(row, hasActiveFilter && !visibleAnchors.has(anchor));
      }

      for (const section of cache.groupSections) {
        const shouldHide = hasActiveFilter && !visibleGroupIds.has(section.groupId);
        for (const el of section.elements) {
          setElementHiddenIfChanged(el, shouldHide);
        }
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
  }, [filterResult]);

  // Announce filter count updates politely after user interaction.
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    if (filterAnnounceTimerRef.current) {
      clearTimeout(filterAnnounceTimerRef.current);
    }
    const summaryText =
      filterResult.matchedEntries === 0
        ? strings.filterEmptyTitle
        : formatErrorCodesSummary(
            strings.filterResultsSummaryTemplate,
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
  }, [filterResult, strings.filterEmptyTitle, strings.filterResultsSummaryTemplate]);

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

  const summaryText = formatErrorCodesSummary(
    strings.filterResultsSummaryTemplate,
    filterResult.matchedEntries,
    filterResult.totalEntries,
    filterResult.matchedGroups,
    filterResult.totalGroups,
  );

  return (
    <div ref={containerRef} data-error-codes-reference="">
      <div
        role="search"
        aria-label={strings.filterRegionLabel}
        data-error-codes-filter=""
        className="not-prose my-6 space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              {strings.filterSearchLabel}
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
              placeholder={strings.filterSearchPlaceholder}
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
                aria-label={strings.filterClearSearchLabel}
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
              <span>{strings.filterResetLabel}</span>
            </button>
          ) : null}
        </div>

        <div className="space-y-2">
          <div
            role="group"
            aria-label={strings.filterGroupLabel}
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
            aria-label={strings.filterBlockingLabel}
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="mr-0.5 text-xs font-medium text-fd-muted-foreground">
              {strings.filterBlockingPrefix}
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
            <p className="text-sm font-semibold text-fd-foreground">{strings.filterEmptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{strings.filterEmptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            data-error-codes-filter-empty-reset=""
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{strings.filterResetLabel}</span>
          </button>
        </div>
      ) : null}

      <div ref={contentRef} data-error-codes-content="" onClick={handleContentClick}>
        {children}
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </div>
  );
}
