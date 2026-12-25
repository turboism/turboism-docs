"use client";

import { Search } from "lucide-react";
import { useSearchContext } from "fumadocs-ui/contexts/search";

interface OpenSearchButtonProps {
  label: string;
  className?: string;
}

/** Opens the active channel-scoped Fumadocs search dialog via SearchContext. */
export function OpenSearchButton({ label, className }: OpenSearchButtonProps) {
  const { setOpenSearch } = useSearchContext();

  return (
    <button
      type="button"
      data-open-search-button=""
      onClick={() => setOpenSearch(true)}
      className={
        className ??
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--tb-border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--tb-ink)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/60 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
      }
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
