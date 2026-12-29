"use client";

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default";
import { channelSearchCopy } from "@/components/channel-search-copy";
import { useLanguage } from "@/components/language-provider";
import { getChannelFromPathname } from "@/lib/channels";
import { getAvailableSearchScopes, type SearchScope } from "@/lib/search-scope.mjs";

const SKELETON_SCOPE_WIDTHS: Record<SearchScope, string> = {
  all: "w-10",
  docs: "w-12",
  java: "w-[74px]",
  python: "w-[86px]",
  mcp: "w-12",
};

interface LazySearchDialogContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const LazySearchDialogContext = createContext<LazySearchDialogContextValue>({
  open: false,
  onOpenChange: () => {},
});

/**
 * Lightweight, accessible loading skeleton matching Fumadocs SearchDialog
 * dimensions while the dynamic ChannelSearchDialog chunk is downloading.
 */
export function SearchDialogSkeleton({ open, onOpenChange }: LazySearchDialogContextValue) {
  const pathname = usePathname() ?? "";
  const activeChannel = getChannelFromPathname(pathname);
  const availableScopes = getAvailableSearchScopes(activeChannel);
  const { language } = useLanguage();
  const copy = channelSearchCopy[language];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onOpenChange]);

  if (!open) {
    return null;
  }

  return (
    <>
      <div
        aria-hidden="true"
        data-search-dialog-skeleton-overlay=""
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-50 bg-fd-overlay backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-label={copy.dialogTitle}
        data-search-dialog-skeleton=""
        className="fixed top-4 left-1/2 z-50 w-[calc(100%-1rem)] max-w-screen-sm -translate-x-1/2 overflow-hidden rounded-xl border bg-fd-popover text-fd-popover-foreground shadow-2xl shadow-black/50 md:top-[calc(50%-250px)]"
      >
        <div className="flex flex-row items-center gap-2 border-b p-3">
          <Search
            className="size-5 shrink-0 animate-pulse text-fd-muted-foreground"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-sm text-fd-muted-foreground">{copy.loadingLabel}</span>
          </div>
          <button
            type="button"
            aria-label={copy.closeLabel}
            onClick={() => onOpenChange(false)}
            className="inline-flex h-7 cursor-pointer items-center justify-center rounded-md border px-2 font-mono text-xs font-medium text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
          >
            ESC
          </button>
        </div>

        <div
          data-search-scope-bar-skeleton=""
          aria-hidden="true"
          className="flex flex-wrap items-center gap-1.5 border-b bg-fd-secondary/30 px-3 py-2"
        >
          {availableScopes.map((scopeValue) => (
            <div
              key={scopeValue}
              className={`h-[26px] animate-pulse rounded-md bg-fd-muted ${SKELETON_SCOPE_WIDTHS[scopeValue]}`}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2.5 p-3" aria-hidden="true">
          <div className="h-10 w-full animate-pulse rounded-lg bg-fd-secondary/70" />
          <div className="h-10 w-5/6 animate-pulse rounded-lg bg-fd-secondary/60" />
          <div className="h-10 w-2/3 animate-pulse rounded-lg bg-fd-secondary/50" />
        </div>

        <div
          className="flex items-center gap-1.5 border-t bg-fd-secondary/50 p-3"
          aria-hidden="true"
        >
          <div className="h-6 w-28 animate-pulse rounded-md bg-fd-muted" />
          <div className="h-6 w-32 animate-pulse rounded-md bg-fd-muted" />
        </div>
      </div>
    </>
  );
}

function LazySearchDialogFallback() {
  const { open, onOpenChange } = useContext(LazySearchDialogContext);
  return <SearchDialogSkeleton open={open} onOpenChange={onOpenChange} />;
}

const DynamicChannelSearchDialog = dynamic<DefaultSearchDialogProps>(
  () => import("@/components/channel-search-dialog").then((mod) => mod.ChannelSearchDialog),
  {
    ssr: false,
    loading: LazySearchDialogFallback,
  },
);

/** Lazily loads the channel-scoped search dialog on demand when search is opened. */
export function LazyChannelSearchDialog(props: DefaultSearchDialogProps) {
  const { open, onOpenChange } = props;
  const pathname = usePathname() ?? "";
  const triggerRef = useRef<HTMLElement | null>(null);
  const openPathnameRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);
  const contextValue = useMemo(() => ({ open, onOpenChange }), [open, onOpenChange]);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      openPathnameRef.current = pathname;
    } else if (!open && wasOpenRef.current) {
      const previousTrigger = triggerRef.current;
      const openedAtPathname = openPathnameRef.current;
      triggerRef.current = null;
      openPathnameRef.current = null;

      if (previousTrigger?.isConnected && openedAtPathname === pathname) {
        previousTrigger.focus();
        requestAnimationFrame(() => {
          if (
            previousTrigger.isConnected &&
            (!document.activeElement || document.activeElement === document.body)
          ) {
            previousTrigger.focus();
          }
        });
      }
    }
    wasOpenRef.current = open;
  }, [open, pathname]);

  return (
    <LazySearchDialogContext.Provider value={contextValue}>
      <DynamicChannelSearchDialog {...props} />
    </LazySearchDialogContext.Provider>
  );
}
