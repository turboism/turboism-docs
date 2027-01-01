"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ExternalLink, FileText, RotateCw, X } from "lucide-react";
import { fetchAndCopyMarkdown } from "@/lib/copy-markdown.mjs";

export interface PageActionLabels {
  toolbarLabel: string;
  copyMarkdown: string;
  copyingMarkdown: string;
  copiedMarkdown: string;
  copyMarkdownError: string;
  copyMarkdownErrorHint: string;
  openRawMarkdown: string;
  retryCopyMarkdown: string;
  dismissError: string;
  reportIssue: string;
  opensInNewTab: string;
}

export interface DocsPageActionsProps {
  markdownUrl: string;
  issueUrl: string;
  labels: PageActionLabels;
}

export interface DocsPageHeaderProps extends DocsPageActionsProps {
  title: ReactNode;
  description?: ReactNode;
}

type CopyState = "idle" | "copying" | "copied" | "error";

interface CopyRecord {
  url: string;
  state: CopyState;
}

const markdownCache = new Map<string, string>();

const ACTION_LINK_BASE_CLASS =
  "inline-flex min-h-11 items-center px-1 text-xs font-medium underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

const ACTION_LINK_CLASS = `${ACTION_LINK_BASE_CLASS} text-[var(--tb-violet)] hover:text-[var(--tb-deep)]`;

const ACTION_ERROR_LINK_CLASS = `${ACTION_LINK_BASE_CLASS} text-red-700 hover:text-red-900`;

const RECOVERY_ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-900 transition-colors hover:border-red-500 hover:bg-red-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

export function DocsPageHeader({
  title,
  description,
  markdownUrl,
  issueUrl,
  labels,
}: DocsPageHeaderProps) {
  const [copyRecord, setCopyRecord] = useState<CopyRecord>({ url: markdownUrl, state: "idle" });
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyButtonRef = useRef<HTMLButtonElement | null>(null);
  const isCopyingRef = useRef(false);
  const copyRequestIdRef = useRef(0);
  const copyState: CopyState = copyRecord.url === markdownUrl ? copyRecord.state : "idle";
  const isCopying = copyState === "copying";

  useEffect(() => {
    return () => {
      copyRequestIdRef.current += 1;
      isCopyingRef.current = false;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, [markdownUrl]);

  function clearResetTimer() {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }

  function handleDismissError() {
    clearResetTimer();
    setCopyRecord({ url: markdownUrl, state: "idle" });
    copyButtonRef.current?.focus();
  }

  function handleRetryCopyMarkdown() {
    copyButtonRef.current?.focus();
    void handleCopyMarkdown();
  }

  async function handleCopyMarkdown() {
    if (copyState === "copying" || isCopyingRef.current) return;
    isCopyingRef.current = true;
    const requestId = ++copyRequestIdRef.current;
    clearResetTimer();

    const targetUrl = markdownUrl;
    setCopyRecord({ url: targetUrl, state: "copying" });

    try {
      const result = await fetchAndCopyMarkdown({
        markdownUrl: targetUrl,
        cache: markdownCache,
      });

      if (copyRequestIdRef.current !== requestId) {
        return;
      }

      if (result.ok) {
        setCopyRecord({ url: targetUrl, state: "copied" });
        resetTimerRef.current = setTimeout(() => {
          setCopyRecord((prev) =>
            prev.url === targetUrl && prev.state === "copied"
              ? { url: targetUrl, state: "idle" }
              : prev,
          );
          resetTimerRef.current = null;
        }, 2500);
        return;
      }

      setCopyRecord({ url: targetUrl, state: "error" });
    } finally {
      if (copyRequestIdRef.current === requestId) {
        isCopyingRef.current = false;
      }
    }
  }

  const copyStateEntries: { state: CopyState; label: string; isError?: boolean }[] = [
    { state: "idle", label: labels.copyMarkdown },
    { state: "copying", label: labels.copyingMarkdown },
    { state: "copied", label: labels.copiedMarkdown },
    { state: "error", label: labels.copyMarkdownError, isError: true },
  ];

  const liveAnnouncement =
    copyState === "copied"
      ? labels.copiedMarkdown
      : copyState === "error"
        ? `${labels.copyMarkdownError}. ${labels.copyMarkdownErrorHint}`
        : "";

  return (
    <div className="mb-4 border-b border-[var(--tb-border)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        {title}
        <div
          role="group"
          aria-label={labels.toolbarLabel}
          data-docs-page-actions=""
          className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-2"
        >
          <button
            ref={copyButtonRef}
            type="button"
            onClick={handleCopyMarkdown}
            aria-disabled={isCopying || undefined}
            aria-busy={isCopying || undefined}
            data-copy-markdown=""
            data-copy-state={copyState}
            className={`${
              copyState === "error" ? ACTION_ERROR_LINK_CLASS : ACTION_LINK_CLASS
            } max-w-full cursor-pointer aria-disabled:cursor-wait aria-disabled:opacity-70`}
          >
            <span className="inline-grid max-w-full items-center justify-items-end">
              {copyStateEntries.map(({ state, label, isError }) => {
                const isActive = copyState === state;
                return (
                  <span
                    key={state}
                    aria-hidden={isActive ? undefined : true}
                    className={`col-start-1 row-start-1 inline-flex max-w-full items-center gap-1 text-right ${
                      isActive ? "" : "invisible select-none pointer-events-none"
                    }`}
                  >
                    {isError ? (
                      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span className="min-w-0 break-words">{label}</span>
                  </span>
                );
              })}
            </span>
          </button>

          <a
            href={issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-report-docs-issue=""
            className={`${ACTION_LINK_CLASS} gap-1`}
          >
            <span>{labels.reportIssue}</span>
            <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
            <span className="sr-only"> ({labels.opensInNewTab})</span>
          </a>

          <span role="status" aria-live="polite" className="sr-only">
            {liveAnnouncement}
          </span>
        </div>
      </div>

      {description}

      {copyState === "error" ? (
        <div
          data-copy-error-panel=""
          className="mt-3 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-900"
        >
          <p className="my-0 flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{labels.copyMarkdownErrorHint}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={markdownUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-copy-error-open-markdown=""
              className={RECOVERY_ACTION_CLASS}
            >
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{labels.openRawMarkdown}</span>
              <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
              <span className="sr-only"> ({labels.opensInNewTab})</span>
            </a>
            <button
              type="button"
              onClick={handleRetryCopyMarkdown}
              data-copy-error-retry=""
              className={`${RECOVERY_ACTION_CLASS} cursor-pointer`}
            >
              <RotateCw className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{labels.retryCopyMarkdown}</span>
            </button>
            <button
              type="button"
              onClick={handleDismissError}
              data-copy-error-dismiss=""
              className={`${RECOVERY_ACTION_CLASS} cursor-pointer`}
            >
              <X className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{labels.dismissError}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
