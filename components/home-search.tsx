"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { Loader2, Search, X } from "lucide-react";
import { useDocsSearch } from "fumadocs-core/search/client";
import type { SortedResult } from "fumadocs-core/search";
import { useLanguage } from "@/components/language-provider";

const MAX_RESULTS = 3;

interface PreviewResult {
  id: string;
  url: string;
  title: string;
  section?: string;
  snippet?: string;
}

function cleanSnippetText(value: string): string {
  return value
    .replace(/\\([\\`*_{}[\]()#+\-.!|])/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

function renderHighlighted(content: string): ReactNode {
  const parts = content.split(/(<mark>[\s\S]*?<\/mark>)/g);
  return parts.map((part, index) => {
    if (part.startsWith("<mark>") && part.endsWith("</mark>")) {
      const text = cleanSnippetText(part.slice(6, -7));
      return (
        <mark
          key={index}
          className="rounded bg-[var(--tb-yellow)]/75 px-0.5 text-slate-900"
        >
          {text}
        </mark>
      );
    }
    return <span key={index}>{cleanSnippetText(part)}</span>;
  });
}

function groupPreviewResults(results: SortedResult[]): PreviewResult[] {
  const previews: PreviewResult[] = [];
  let current: PreviewResult | null = null;

  for (const item of results) {
    if (item.type === "page") {
      if (previews.length >= MAX_RESULTS) break;
      const section = item.breadcrumbs?.at(-1);
      current = {
        id: item.id,
        url: item.url,
        title: item.content,
        section: section && section.length > 0 ? section : undefined,
      };
      previews.push(current);
    } else if (current && !current.snippet && item.content.trim().length > 0) {
      current.snippet = item.content;
    }
  }

  return previews;
}

export function HomeSearch() {
  const { language, copy } = useLanguage();
  const searchCopy = copy.home.search;

  const { search, setSearch, query } = useDocsSearch({
    type: "static",
    from: `/docs/api/search/${language}`,
    locale: language,
    delayMs: 50,
  });

  const trimmedQuery = search.trim();
  const hasQuery = trimmedQuery.length > 0;

  const previews = useMemo(() => {
    if (!hasQuery || !Array.isArray(query.data)) return [];
    return groupPreviewResults(query.data);
  }, [hasQuery, query.data]);

  return (
    <section aria-label={searchCopy.sectionLabel} className="w-full">
      <div className="relative flex h-12 items-center rounded-xl border border-slate-300 bg-white px-4 shadow-xs transition-[border-color,box-shadow] focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20">
        <Search className="mr-3 size-5 shrink-0 text-blue-600" aria-hidden="true" />
        <input
          id="home-doc-search-input"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && search.length > 0) {
              setSearch("");
            }
          }}
          placeholder={searchCopy.placeholder}
          aria-label={searchCopy.inputLabel}
          autoComplete="off"
          spellCheck={false}
          className="w-full min-w-0 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label={searchCopy.clearLabel}
            className="ml-2 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-blue-50 hover:text-slate-900"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
        <span className="ml-3 shrink-0 text-xs font-medium text-slate-500">
          {searchCopy.instantBadge}
        </span>
      </div>

      <div
        role="group"
        aria-label={searchCopy.topicsLabel}
        className="mt-3 flex flex-wrap items-center gap-2"
      >
        {searchCopy.topics.map((topic) => {
          const isActive = trimmedQuery.toLowerCase() === topic.query.toLowerCase();
          return (
            <button
              key={topic.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSearch(isActive ? "" : topic.query)}
              className={
                isActive
                  ? "rounded-lg border border-blue-300 bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors"
                  : "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-blue-300 hover:text-slate-900"
              }
            >
              {topic.label}
            </button>
          );
        })}
      </div>

      {hasQuery && (
        <div
          aria-label={searchCopy.resultsLabel}
          aria-live="polite"
          className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          {query.error ? (
            <div className="px-5 py-6 text-center text-sm text-slate-600">
              {searchCopy.error}
            </div>
          ) : query.isLoading && previews.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-5 py-6 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin text-blue-600" aria-hidden="true" />
              <span>{searchCopy.loading}</span>
            </div>
          ) : previews.length === 0 ? (
            <div className="px-5 py-6 text-center">
              <p className="text-sm font-semibold text-slate-900">
                {searchCopy.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {searchCopy.emptyDescription}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {previews.map((item) => (
                <Link
                  key={item.id}
                  href={item.url}
                  className="group block px-5 py-4 transition-colors hover:bg-blue-50/50 focus-visible:bg-blue-50/70 focus-visible:outline-none"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900 transition-colors group-hover:text-blue-600">
                      {renderHighlighted(item.title)}
                    </h2>
                    {item.section && (
                      <span className="shrink-0 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        {item.section}
                      </span>
                    )}
                  </div>
                  {item.snippet && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                      {renderHighlighted(item.snippet)}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
