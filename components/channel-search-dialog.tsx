"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, ArrowRight, ChevronRight, Loader2, RotateCcw, SearchX } from "lucide-react";
import type { HighlightedText, SortedResult } from "fumadocs-core/search";
import { useDocsSearch } from "fumadocs-core/search/client";
import { useOnChange } from "fumadocs-core/utils/use-on-change";
import { useI18n } from "fumadocs-ui/contexts/i18n";
import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogFooter,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogListItem,
  SearchDialogOverlay,
  TagsList,
  TagsListItem,
  useSearchList,
  type SearchItemType,
} from "fumadocs-ui/components/dialog/search";
import {
  channelSearchCopy,
  getChannelSearchDisplay,
  type ChannelSearchCopy,
} from "@/components/channel-search-copy";
import { useLanguage } from "@/components/language-provider";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  getChannelFromPathname,
  type DocChannel,
} from "@/lib/channels";
import { isLanguage } from "@/lib/i18n";
import {
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_MCP,
  SEARCH_SCOPE_PYTHON,
  coerceSearchScopeForChannel,
  getAvailableSearchScopes,
  type ErrorCodeBlocking,
  type ErrorCodeSearchResultItem,
  type McpSearchResultItem,
  type SdkSearchResultItem,
  type SearchScope,
} from "@/lib/search-scope.mjs";
import {
  DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE,
  DEFAULT_OPPOSITE_PROBE_DELAY_MS,
  createScopedSearchClient,
  createSearchResultCache,
  getOppositeChannel,
  probeOppositeChannel,
  shouldProbeOppositeChannel,
} from "@/lib/search-fallback.mjs";

interface ProbeState {
  key: string;
  status: "checking" | "found" | "empty" | "error";
  targetChannel: DocChannel;
  hitCount: number;
}

type UnifiedSearchResult = SortedResult & {
  sdk?: SdkSearchResultItem["sdk"];
  mcp?: McpSearchResultItem["mcp"];
  errorCode?: ErrorCodeSearchResultItem["errorCode"];
};

const clientSearchCache = createSearchResultCache<UnifiedSearchResult[]>(
  DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE,
);

function stopEnterPropagation(event: KeyboardEvent<HTMLElement>) {
  if (event.key === "Enter") {
    event.stopPropagation();
  }
}

function isSdkSearchResult(item: unknown): item is SdkSearchResultItem {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<SdkSearchResultItem>;
  return Boolean(
    candidate.sdk &&
    typeof candidate.sdk === "object" &&
    (candidate.sdk.language === "java" || candidate.sdk.language === "python") &&
    typeof candidate.url === "string",
  );
}

function isMcpSearchResult(item: unknown): item is McpSearchResultItem {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<McpSearchResultItem>;
  return Boolean(
    candidate.mcp &&
    typeof candidate.mcp === "object" &&
    typeof candidate.mcp.name === "string" &&
    typeof candidate.url === "string",
  );
}

function isErrorCodeSearchResult(item: unknown): item is ErrorCodeSearchResultItem {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<ErrorCodeSearchResultItem>;
  return Boolean(
    candidate.errorCode &&
    typeof candidate.errorCode === "object" &&
    typeof candidate.errorCode.code === "string" &&
    typeof candidate.url === "string",
  );
}

function renderHighlightedContent(
  content: ReactNode,
  contentWithHighlights?: HighlightedText<ReactNode>[],
): ReactNode {
  if (Array.isArray(contentWithHighlights) && contentWithHighlights.length > 0) {
    return contentWithHighlights.map((segment, index) =>
      segment.styles?.highlight ? (
        <mark key={index} className="bg-transparent text-fd-primary underline">
          {segment.content}
        </mark>
      ) : (
        <Fragment key={index}>{segment.content}</Fragment>
      ),
    );
  }

  if (typeof content === "string" && content.includes("<mark>")) {
    const parts = content.split(/(<mark>[\s\S]*?<\/mark>)/gi);
    return parts.map((part, index) => {
      if (/^<mark>[\s\S]*<\/mark>$/i.test(part)) {
        return (
          <mark key={index} className="bg-transparent text-fd-primary underline">
            {part.slice(6, -7)}
          </mark>
        );
      }
      return <Fragment key={index}>{part}</Fragment>;
    });
  }

  return content;
}

function renderSdkSymbolNode(item: SdkSearchResultItem, copy: ChannelSearchCopy) {
  const { sdk } = item;
  const isPython = sdk.language === "python";
  const sourceLabel = isPython ? copy.sourcePython : copy.sourceJava;
  const kindLabel = copy.symbolKinds[sdk.kind] ?? sdk.kind;
  const subtitle =
    sdk.owner && sdk.container
      ? `${sdk.container} · ${sdk.owner}`
      : sdk.container && sdk.container !== sdk.symbol
        ? sdk.container
        : "";

  const sourceBadgeClass = isPython
    ? "border-emerald-300/90 bg-emerald-50 text-emerald-900"
    : "border-amber-300/90 bg-amber-50 text-amber-950";

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-sm font-medium text-fd-foreground">
          {sdk.symbol}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span
            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${sourceBadgeClass}`}
          >
            {sourceLabel}
          </span>
          <span className="inline-flex items-center rounded border border-fd-border bg-fd-secondary px-1.5 py-0.5 text-[10px] font-medium leading-none text-fd-muted-foreground">
            {kindLabel}
          </span>
        </span>
      </div>
      {subtitle && (
        <span className="truncate font-mono text-xs text-fd-muted-foreground">{subtitle}</span>
      )}
      {sdk.summary && (
        <span className="truncate text-xs text-fd-muted-foreground/90">{sdk.summary}</span>
      )}
    </div>
  );
}

function SdkSearchResultListItem({
  itemId,
  sdkItem,
  copy,
  onClose,
}: {
  itemId: string;
  sdkItem: SdkSearchResultItem;
  copy: ChannelSearchCopy;
  onClose: () => void;
}) {
  const { active: activeId, setActive } = useSearchList();
  const active = itemId === activeId;

  const setAnchorRef = useCallback(
    (element: HTMLAnchorElement | null) => {
      if (active && element) {
        element.scrollIntoView({ block: "nearest" });
      }
    },
    [active],
  );

  return (
    <a
      ref={setAnchorRef}
      href={sdkItem.url}
      data-active={active ? "true" : "false"}
      data-search-result-source={sdkItem.sdk.language}
      data-search-result-kind={sdkItem.sdk.kind}
      data-search-result-url={sdkItem.url}
      onPointerMove={() => setActive(itemId)}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        onClose();
      }}
      className={`relative block shrink-0 select-none overflow-hidden rounded-lg px-2.5 py-2 text-start text-sm no-underline ${
        active ? "bg-fd-accent text-fd-accent-foreground" : ""
      }`}
    >
      {renderSdkSymbolNode(sdkItem, copy)}
    </a>
  );
}

function renderMcpItemNode(item: McpSearchResultItem, copy: ChannelSearchCopy) {
  const { mcp } = item;
  const kindLabel = copy.mcpKinds[mcp.kind] ?? mcp.kind;
  const subtitle = mcp.effect ? `${mcp.domain} · ${mcp.effect}` : mcp.domain;

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-sm font-medium text-fd-foreground">
          {mcp.name}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span className="inline-flex items-center rounded border border-cyan-300/90 bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-cyan-950">
            {copy.sourceMcp}
          </span>
          <span className="inline-flex items-center rounded border border-fd-border bg-fd-secondary px-1.5 py-0.5 text-[10px] font-medium leading-none text-fd-muted-foreground">
            {kindLabel}
          </span>
        </span>
      </div>
      {subtitle && (
        <span className="truncate font-mono text-xs text-fd-muted-foreground">{subtitle}</span>
      )}
      {mcp.summary && (
        <span className="truncate text-xs text-fd-muted-foreground/90">{mcp.summary}</span>
      )}
    </div>
  );
}

function McpSearchResultListItem({
  itemId,
  mcpItem,
  copy,
  onClose,
}: {
  itemId: string;
  mcpItem: McpSearchResultItem;
  copy: ChannelSearchCopy;
  onClose: () => void;
}) {
  const { active: activeId, setActive } = useSearchList();
  const active = itemId === activeId;

  const setAnchorRef = useCallback(
    (element: HTMLAnchorElement | null) => {
      if (active && element) {
        element.scrollIntoView({ block: "nearest" });
      }
    },
    [active],
  );

  return (
    <a
      ref={setAnchorRef}
      href={mcpItem.url}
      data-active={active ? "true" : "false"}
      data-search-result-source="mcp"
      data-search-result-kind={mcpItem.mcp.kind}
      data-search-result-url={mcpItem.url}
      onPointerMove={() => setActive(itemId)}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        onClose();
      }}
      className={`relative block shrink-0 select-none overflow-hidden rounded-lg px-2.5 py-2 text-start text-sm no-underline ${
        active ? "bg-fd-accent text-fd-accent-foreground" : ""
      }`}
    >
      {renderMcpItemNode(mcpItem, copy)}
    </a>
  );
}

const ERROR_CODE_BLOCKING_BADGE_CLASS: Record<ErrorCodeBlocking, string> = {
  yes: "border-rose-300/90 bg-rose-50 text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200",
  no: "border-emerald-300/90 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200",
  partial:
    "border-amber-300/90 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200",
};

function renderErrorCodeItemNode(item: ErrorCodeSearchResultItem, copy: ChannelSearchCopy) {
  const { errorCode } = item;
  const kindLabel = copy.errorCodeKinds[errorCode.kind] ?? copy.sourceErrorCode;
  const blockingClass =
    ERROR_CODE_BLOCKING_BADGE_CLASS[errorCode.blocking] ??
    "border-fd-border bg-fd-secondary text-fd-muted-foreground";

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-sm font-medium text-fd-foreground">
          {item.content}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span className="inline-flex items-center rounded border border-fd-border bg-fd-secondary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-fd-foreground">
            {kindLabel}
          </span>
          <span
            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${blockingClass}`}
          >
            {copy.errorCodeBlockingPrefix} {errorCode.blockingLabel}
          </span>
        </span>
      </div>
      {errorCode.groupLabel && (
        <span className="truncate text-xs text-fd-muted-foreground">{errorCode.groupLabel}</span>
      )}
      {errorCode.summary && (
        <span className="truncate text-xs text-fd-muted-foreground/90">{errorCode.summary}</span>
      )}
    </div>
  );
}

function ErrorCodeSearchResultListItem({
  itemId,
  errorCodeItem,
  copy,
  onClose,
}: {
  itemId: string;
  errorCodeItem: ErrorCodeSearchResultItem;
  copy: ChannelSearchCopy;
  onClose: () => void;
}) {
  const { active: activeId, setActive } = useSearchList();
  const active = itemId === activeId;

  const setAnchorRef = useCallback(
    (element: HTMLAnchorElement | null) => {
      if (active && element) {
        element.scrollIntoView({ block: "nearest" });
      }
    },
    [active],
  );

  return (
    <a
      ref={setAnchorRef}
      href={errorCodeItem.url}
      data-active={active ? "true" : "false"}
      data-search-result-source="error-code"
      data-search-result-kind={errorCodeItem.errorCode.kind}
      data-search-result-url={errorCodeItem.url}
      onPointerMove={() => setActive(itemId)}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        onClose();
      }}
      className={`relative block shrink-0 select-none overflow-hidden rounded-lg px-2.5 py-2 text-start text-sm no-underline ${
        active ? "bg-fd-accent text-fd-accent-foreground" : ""
      }`}
    >
      {renderErrorCodeItemNode(errorCodeItem, copy)}
    </a>
  );
}

/**
 * Channel-scoped docs search dialog with unified Java/Python SDK symbol search,
 * scope filtering, and on-demand opposite-channel fallback probing when the
 * active channel returns zero results.
 */
export function ChannelSearchDialog({
  defaultTag,
  tags = [],
  api = "/docs/api/search",
  delayMs,
  allowClear = false,
  links = [],
  footer,
  open,
  onOpenChange,
  ...props
}: DefaultSearchDialogProps) {
  const pathname = usePathname() ?? "";
  const activeChannel = getChannelFromPathname(pathname);
  const { locale } = useI18n();
  const { language } = useLanguage();
  const resolvedLanguage = isLanguage(locale) ? locale : language;
  const copy = channelSearchCopy[resolvedLanguage];

  const [tag, setTag] = useState<string | undefined>(defaultTag ?? activeChannel);
  const [scope, setScope] = useState<SearchScope>(SEARCH_SCOPE_ALL);
  const [isComposing, setIsComposing] = useState(false);

  const handleChannelChange = useCallback((nextChannel: string | undefined) => {
    const resolvedChannel: DocChannel =
      nextChannel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
    setTag(nextChannel);
    setScope((prevScope) => coerceSearchScopeForChannel(prevScope, resolvedChannel));
  }, []);

  useOnChange(open, (nextOpen) => {
    if (nextOpen) {
      handleChannelChange(defaultTag ?? activeChannel);
    } else {
      setIsComposing(false);
    }
  });

  useOnChange(activeChannel, (nextChannel) => {
    handleChannelChange(nextChannel);
  });

  const currentChannel: DocChannel = tag === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const effectiveScope = coerceSearchScopeForChannel(scope, currentChannel);
  const oppositeChannel = getOppositeChannel(currentChannel);

  const [retryCount, setRetryCount] = useState(0);
  const abortedWhileClosedRef = useRef(false);

  const client = useMemo(
    () =>
      createScopedSearchClient({
        api,
        locale,
        tag: currentChannel,
        scope: effectiveScope,
        retryCount,
        cache: clientSearchCache,
      }),
    [api, locale, currentChannel, effectiveScope, retryCount],
  );

  useEffect(() => {
    return () => {
      client.abort();
    };
  }, [client]);

  useEffect(() => {
    if (!open) {
      if (client.abort()) {
        abortedWhileClosedRef.current = true;
      }
      return;
    }

    if (abortedWhileClosedRef.current) {
      abortedWhileClosedRef.current = false;
      queueMicrotask(() => {
        setRetryCount((count) => count + 1);
      });
    }
  }, [open, client]);

  const { search, setSearch, query } = useDocsSearch({
    client,
    delayMs,
  });

  const handleRetry = () => {
    setRetryCount((count) => count + 1);
  };

  const defaultItems = useMemo(() => {
    if (links.length === 0) return null;
    return links.map(([name, link]) => ({
      type: "page" as const,
      id: name,
      content: name,
      url: link,
    }));
  }, [links]);

  const { listItems, sdkItemsById, mcpItemsById, errorCodeItemsById } = useMemo<{
    listItems: SearchItemType[] | null;
    sdkItemsById: Map<string, SdkSearchResultItem>;
    mcpItemsById: Map<string, McpSearchResultItem>;
    errorCodeItemsById: Map<string, ErrorCodeSearchResultItem>;
  }>(() => {
    const sdkMap = new Map<string, SdkSearchResultItem>();
    const mcpMap = new Map<string, McpSearchResultItem>();
    const errorCodeMap = new Map<string, ErrorCodeSearchResultItem>();
    if (query.data === "empty") {
      return {
        listItems: defaultItems,
        sdkItemsById: sdkMap,
        mcpItemsById: mcpMap,
        errorCodeItemsById: errorCodeMap,
      };
    }
    if (!Array.isArray(query.data)) {
      return {
        listItems: null,
        sdkItemsById: sdkMap,
        mcpItemsById: mcpMap,
        errorCodeItemsById: errorCodeMap,
      };
    }
    const items = query.data.map((rawItem): SearchItemType => {
      if (isSdkSearchResult(rawItem)) {
        sdkMap.set(rawItem.id, rawItem);
        return {
          type: "action",
          id: rawItem.id,
          node: null,
          onSelect: () => {
            window.location.assign(rawItem.url);
          },
        };
      }
      if (isMcpSearchResult(rawItem)) {
        mcpMap.set(rawItem.id, rawItem);
        return {
          type: "action",
          id: rawItem.id,
          node: null,
          onSelect: () => {
            window.location.assign(rawItem.url);
          },
        };
      }
      if (isErrorCodeSearchResult(rawItem)) {
        errorCodeMap.set(rawItem.id, rawItem);
        return {
          type: "action",
          id: rawItem.id,
          node: null,
          onSelect: () => {
            window.location.assign(rawItem.url);
          },
        };
      }
      return rawItem;
    });
    return {
      listItems: items,
      sdkItemsById: sdkMap,
      mcpItemsById: mcpMap,
      errorCodeItemsById: errorCodeMap,
    };
  }, [query.data, defaultItems]);

  const canProbe = shouldProbeOppositeChannel({
    open,
    query: search,
    isLoading: query.isLoading,
    results: query.data,
    error: query.error,
    activeChannel: currentChannel,
    scope: effectiveScope,
  });

  const probeKey = canProbe
    ? `${currentChannel}:${locale ?? ""}:${effectiveScope}:${search.trim()}`
    : null;
  const [probeState, setProbeState] = useState<ProbeState | null>(null);

  useEffect(() => {
    if (!probeKey) return;

    const controller = new AbortController();
    const targetChannel = getOppositeChannel(currentChannel);
    const debounceMs = Math.max(delayMs ?? 100, DEFAULT_OPPOSITE_PROBE_DELAY_MS);

    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;

      setProbeState({
        key: probeKey,
        status: "checking",
        targetChannel,
        hitCount: 0,
      });

      void probeOppositeChannel({
        api,
        query: search,
        locale,
        targetChannel,
        scope: effectiveScope,
        signal: controller.signal,
      }).then((result) => {
        if (controller.signal.aborted || result.status === "aborted") return;
        if (
          (result.status === "found" || result.status === "empty") &&
          result.url &&
          Array.isArray(result.results)
        ) {
          clientSearchCache.set(result.url, result.results as UnifiedSearchResult[]);
        }
        setProbeState({
          key: probeKey,
          status: result.status,
          targetChannel: result.targetChannel,
          hitCount: result.hitCount,
        });
      });
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [probeKey, api, search, locale, currentChannel, effectiveScope, delayMs]);

  const activeProbe = probeState && probeState.key === probeKey ? probeState : null;
  const targetDisplay = getChannelSearchDisplay(copy, oppositeChannel);
  const isTargetBeta = oppositeChannel === CHANNEL_BETA;

  const scopeLabels: Record<SearchScope, string> = {
    [SEARCH_SCOPE_ALL]: copy.scopeAll,
    [SEARCH_SCOPE_DOCS]: copy.scopeDocs,
    [SEARCH_SCOPE_JAVA]: copy.scopeJava,
    [SEARCH_SCOPE_PYTHON]: copy.scopePython,
    [SEARCH_SCOPE_MCP]: copy.scopeMcp,
  };
  const scopeOptions: Array<{ value: SearchScope; label: string }> = getAvailableSearchScopes(
    currentChannel,
  ).map((value) => ({
    value,
    label: scopeLabels[value],
  }));
  const activeScopeLabel = scopeLabels[effectiveScope];

  const statusMessage = (() => {
    if (!open || isComposing || !search.trim() || query.isLoading || query.error) {
      return "";
    }
    if (!Array.isArray(query.data)) {
      return "";
    }
    if (query.data.length > 0) {
      return copy.formatResultCount(query.data.length);
    }
    if (activeProbe?.status === "checking") {
      return `${copy.checkingPrefix}${targetDisplay.name} ${targetDisplay.version}${copy.checkingSuffix}`;
    }
    if (activeProbe?.status === "found") {
      return copy.formatFoundSummary(
        targetDisplay.name,
        targetDisplay.version,
        activeProbe.hitCount,
      );
    }
    if (effectiveScope !== SEARCH_SCOPE_ALL) {
      return activeProbe?.status === "empty"
        ? copy.formatNoResultsInScopeBothChannels(activeScopeLabel)
        : copy.formatNoResultsInScope(activeScopeLabel);
    }
    if (activeProbe?.status === "empty") {
      return copy.noResultsBothChannels;
    }
    return copy.noResultsTitle;
  })();

  const renderEmpty = () => {
    if (activeProbe?.status === "checking") {
      return (
        <div
          data-cross-channel-probe-status="checking"
          className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-sm text-fd-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin text-[var(--tb-violet)]" aria-hidden="true" />
          <span>
            {copy.checkingPrefix}
            {targetDisplay.name} {targetDisplay.version}
            {copy.checkingSuffix}
          </span>
        </div>
      );
    }

    if (activeProbe?.status === "found") {
      const cardSurfaceClass = isTargetBeta
        ? "border-amber-300/90 bg-amber-50/70"
        : "border-[var(--tb-border)] bg-[var(--tb-soft)]/70";
      const badgeClass = isTargetBeta
        ? "border-amber-300 bg-amber-50 text-amber-950"
        : "border-[var(--tb-border)] bg-white text-[var(--tb-violet)]";
      const dotClass = isTargetBeta ? "bg-amber-600" : "bg-[var(--tb-violet)]";

      return (
        <div
          data-cross-channel-search-fallback=""
          data-target-channel={oppositeChannel}
          data-hit-count={String(activeProbe.hitCount)}
          className="p-3"
        >
          <div className={`rounded-xl border p-4 text-start shadow-xs ${cardSurfaceClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
              >
                <span aria-hidden="true" className={`size-1.5 rounded-full ${dotClass}`} />
                <span>
                  {copy.foundEyebrowPrefix}
                  {targetDisplay.name} {targetDisplay.version}
                  {copy.foundEyebrowSuffix}
                </span>
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${badgeClass}`}
              >
                {targetDisplay.version}
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--tb-ink)]">
              {copy.formatFoundSummary(
                targetDisplay.name,
                targetDisplay.version,
                activeProbe.hitCount,
              )}
            </p>

            <div className="mt-3.5">
              <button
                type="button"
                data-switch-search-channel={oppositeChannel}
                onClick={() => handleChannelChange(oppositeChannel)}
                onKeyDown={stopEnterPropagation}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                <span>
                  {copy.formatSwitchAction(
                    targetDisplay.name,
                    targetDisplay.version,
                    activeProbe.hitCount,
                  )}
                </span>
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (effectiveScope !== SEARCH_SCOPE_ALL) {
      const scopeEmptyMessage =
        activeProbe?.status === "empty"
          ? copy.formatNoResultsInScopeBothChannels(activeScopeLabel)
          : copy.formatNoResultsInScope(activeScopeLabel);

      return (
        <div
          data-search-empty-scope={effectiveScope}
          className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center"
        >
          <SearchX className="size-5 text-fd-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-fd-foreground">{copy.noResultsTitle}</p>
          <p className="max-w-sm text-xs text-fd-muted-foreground">{scopeEmptyMessage}</p>
          <button
            type="button"
            data-search-reset-scope=""
            onClick={() => setScope(SEARCH_SCOPE_ALL)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.stopPropagation();
              }
            }}
            className="mt-1 inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--tb-border)] bg-[var(--tb-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--tb-violet)] transition-colors hover:bg-[var(--tb-violet)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.resetScopeAction}</span>
          </button>
        </div>
      );
    }

    if (activeProbe?.status === "empty") {
      return (
        <div
          data-search-empty-both-channels=""
          className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center"
        >
          <SearchX className="size-5 text-fd-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-fd-foreground">{copy.noResultsTitle}</p>
          <p className="max-w-sm text-xs text-fd-muted-foreground">{copy.noResultsBothChannels}</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
        <p className="text-sm font-medium text-fd-foreground">{copy.noResultsTitle}</p>
        <p className="max-w-sm text-xs text-fd-muted-foreground">{copy.noResultsFallbackHint}</p>
      </div>
    );
  };

  return (
    <SearchDialog
      search={search}
      onSearchChange={setSearch}
      isLoading={query.isLoading}
      open={open}
      onOpenChange={onOpenChange}
      {...props}
    >
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
        >
          <SearchDialogIcon />
          <SearchDialogInput aria-label={copy.searchInputLabel} />
          <SearchDialogClose onKeyDown={stopEnterPropagation} />
        </SearchDialogHeader>
        <div
          role="group"
          aria-label={copy.scopeFilterLabel}
          data-search-scope-bar=""
          className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-fd-secondary/30"
        >
          {scopeOptions.map((option) => {
            const active = effectiveScope === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                data-search-scope={option.value}
                data-active={active ? "true" : "false"}
                onClick={() => setScope(option.value)}
                onKeyDown={stopEnterPropagation}
                className={
                  active
                    ? "inline-flex cursor-pointer items-center rounded-md border border-[var(--tb-violet)] bg-[var(--tb-violet)] px-2.5 py-1 text-xs font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
                    : "inline-flex cursor-pointer items-center rounded-md border border-fd-border bg-fd-background px-2.5 py-1 text-xs font-medium text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {query.error ? (
          <div
            role="alert"
            data-search-error=""
            className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center"
          >
            <AlertCircle className="size-5 text-red-600" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-fd-foreground">{copy.searchErrorTitle}</p>
              <p className="max-w-sm text-xs text-fd-muted-foreground">
                {copy.searchErrorDescription}
              </p>
            </div>
            <button
              type="button"
              data-search-retry=""
              disabled={query.isLoading}
              onClick={handleRetry}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {query.isLoading ? (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{copy.retryAction}</span>
            </button>
          </div>
        ) : (
          <SearchDialogList
            items={listItems}
            Empty={renderEmpty}
            Item={({ item, onClick }) => {
              if (item.type === "action") {
                const sdkItem = sdkItemsById.get(item.id);
                if (sdkItem) {
                  return (
                    <SdkSearchResultListItem
                      itemId={item.id}
                      sdkItem={sdkItem}
                      copy={copy}
                      onClose={() => onOpenChange(false)}
                    />
                  );
                }
                const mcpItem = mcpItemsById.get(item.id);
                if (mcpItem) {
                  return (
                    <McpSearchResultListItem
                      itemId={item.id}
                      mcpItem={mcpItem}
                      copy={copy}
                      onClose={() => onOpenChange(false)}
                    />
                  );
                }
                const errorCodeItem = errorCodeItemsById.get(item.id);
                if (errorCodeItem) {
                  return (
                    <ErrorCodeSearchResultListItem
                      itemId={item.id}
                      errorCodeItem={errorCodeItem}
                      copy={copy}
                      onClose={() => onOpenChange(false)}
                    />
                  );
                }
                return (
                  <SearchDialogListItem item={item} onClick={onClick} aria-selected={undefined} />
                );
              }

              if (item.type === "page") {
                return (
                  <SearchDialogListItem
                    item={item}
                    onClick={onClick}
                    aria-selected={undefined}
                    data-search-result-source="docs"
                  >
                    {item.breadcrumbs && item.breadcrumbs.length > 0 && (
                      <div
                        data-search-result-breadcrumbs=""
                        className="mb-0.5 inline-flex flex-wrap items-center gap-0.5 text-xs text-fd-muted-foreground"
                      >
                        {item.breadcrumbs.map((crumb, index) => (
                          <Fragment key={index}>
                            {index > 0 && (
                              <ChevronRight
                                className="size-3.5 shrink-0 rtl:rotate-180"
                                aria-hidden="true"
                              />
                            )}
                            <span>{crumb}</span>
                          </Fragment>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-medium text-fd-foreground">
                        {renderHighlightedContent(item.content, item.contentWithHighlights)}
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded border border-[var(--tb-border)] bg-[var(--tb-soft)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--tb-violet)]">
                        {copy.sourceDocs}
                      </span>
                    </div>
                  </SearchDialogListItem>
                );
              }

              return (
                <SearchDialogListItem
                  item={item}
                  onClick={onClick}
                  aria-selected={undefined}
                  data-search-result-source="docs"
                />
              );
            }}
          />
        )}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-search-status=""
          className="sr-only"
        >
          {statusMessage}
        </div>
        <SearchDialogFooter>
          {tags.length > 0 && (
            <TagsList
              tag={currentChannel}
              onTagChange={handleChannelChange}
              allowClear={allowClear}
              role="group"
              aria-label={copy.channelFilterGroupLabel}
              className="gap-1.5"
            >
              {tags.map((item) => (
                <TagsListItem
                  key={item.value}
                  value={item.value}
                  tabIndex={0}
                  aria-pressed={item.value === currentChannel}
                  className="inline-flex min-h-7 items-center px-2.5 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.stopPropagation();
                    }
                  }}
                >
                  {item.name}
                </TagsListItem>
              ))}
            </TagsList>
          )}
          {footer}
        </SearchDialogFooter>
      </SearchDialogContent>
    </SearchDialog>
  );
}
