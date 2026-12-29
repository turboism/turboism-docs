"use client";

import { Search } from "lucide-react";
import { useSearchContext } from "fumadocs-ui/contexts/search";

export type OpenSearchButtonVariant = "default" | "compact";

interface OpenSearchButtonProps {
  label: string;
  variant?: OpenSearchButtonVariant;
  className?: string;
}

const DEFAULT_BUTTON_CLASS =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--tb-border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--tb-ink)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/60 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

const COMPACT_BUTTON_CLASS =
  "group inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--tb-border)] bg-white px-2.5 text-sm font-medium text-[var(--tb-muted)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/60 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)] sm:px-3";

/** Opens the active channel-scoped Fumadocs search dialog via SearchContext. */
export function OpenSearchButton({ label, variant = "default", className }: OpenSearchButtonProps) {
  const { setOpenSearch } = useSearchContext();
  const isCompact = variant === "compact";

  return (
    <button
      type="button"
      data-open-search-button=""
      data-open-search-variant={variant}
      aria-label={isCompact ? label : undefined}
      onClick={() => setOpenSearch(true)}
      className={className ?? (isCompact ? COMPACT_BUTTON_CLASS : DEFAULT_BUTTON_CLASS)}
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      {isCompact ? (
        <span className="hidden text-[var(--tb-ink)] transition-colors group-hover:text-[var(--tb-violet)] sm:inline">
          {label}
        </span>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
}
