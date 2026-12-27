"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, RotateCcw, SearchX } from "lucide-react";
import { useDocsSearch } from "fumadocs-core/search/client";
import { fetchClient } from "fumadocs-core/search/client/fetch";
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
  SearchDialogOverlay,
  TagsList,
  TagsListItem,
} from "fumadocs-ui/components/dialog/search";
import { channelSearchCopy, getChannelSearchDisplay } from "@/components/channel-search-copy";
import { useLanguage } from "@/components/language-provider";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  getChannelFromPathname,
  type DocChannel,
} from "@/lib/channels";
import { isLanguage } from "@/lib/i18n";
import {
  DEFAULT_OPPOSITE_PROBE_DELAY_MS,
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

/**
 * Channel-scoped docs search dialog with on-demand opposite-channel fallback
 * probing when the active channel returns zero results.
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
  useOnChange(activeChannel, (nextChannel) => {
    setTag(nextChannel);
  });

  const currentChannel: DocChannel = tag === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const oppositeChannel = getOppositeChannel(currentChannel);

  const [retryCount, setRetryCount] = useState(0);

  const client = useMemo(() => {
    const baseClient = fetchClient({
      api,
      locale,
      tag: currentChannel,
    });
    return {
      ...baseClient,
      deps: [...(baseClient.deps ?? []), retryCount],
    };
  }, [api, locale, currentChannel, retryCount]);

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

  const canProbe = shouldProbeOppositeChannel({
    open,
    query: search,
    isLoading: query.isLoading,
    results: query.data,
    error: query.error,
    activeChannel: currentChannel,
  });

  const probeKey = canProbe ? `${currentChannel}:${locale ?? ""}:${search.trim()}` : null;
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
        signal: controller.signal,
      }).then((result) => {
        if (controller.signal.aborted || result.status === "aborted") return;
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
  }, [probeKey, api, search, locale, currentChannel, delayMs]);

  const activeProbe = probeState && probeState.key === probeKey ? probeState : null;
  const targetDisplay = getChannelSearchDisplay(copy, oppositeChannel);
  const isTargetBeta = oppositeChannel === CHANNEL_BETA;

  const renderEmpty = () => {
    if (activeProbe?.status === "checking") {
      return (
        <div
          role="status"
          aria-live="polite"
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
                onClick={() => setTag(oppositeChannel)}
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
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput aria-label={copy.searchInputLabel} />
          <SearchDialogClose />
        </SearchDialogHeader>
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
            items={query.data !== "empty" ? query.data : defaultItems}
            Empty={renderEmpty}
          />
        )}
        <SearchDialogFooter>
          {tags.length > 0 && (
            <TagsList
              tag={currentChannel}
              onTagChange={setTag}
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
