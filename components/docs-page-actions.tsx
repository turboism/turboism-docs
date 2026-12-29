"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Flag,
  Link2,
  RotateCw,
  SquarePen,
  X,
} from "lucide-react";
import { fetchAndCopyMarkdown } from "@/lib/copy-markdown.mjs";

export interface PageActionLabels {
  toolbarLabel: string;
  copyMarkdown: string;
  copyingMarkdown: string;
  copiedMarkdown: string;
  copyMarkdownError: string;
  copyMarkdownErrorHint: string;
  viewMarkdown: string;
  openRawMarkdown: string;
  retryCopyMarkdown: string;
  dismissError: string;
  llmsIndex: string;
  copyLlmsUrl: string;
  copiedLlmsUrl: string;
  editOnGithub: string;
  reportIssue: string;
}

export interface DocsPageActionsProps {
  markdownUrl: string;
  llmsUrl: string;
  editUrl: string;
  issueUrl: string;
  labels: PageActionLabels;
}

type CopyState = "idle" | "copying" | "copied" | "error";

interface CopyRecord {
  url: string;
  state: CopyState;
}

const markdownCache = new Map<string, string>();

const ACTION_ITEM_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--tb-border)] bg-[var(--tb-paper)] px-3 py-2 text-xs font-medium text-[var(--tb-muted-on-soft)] transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)] hover:text-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

const RECOVERY_ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-900 transition-colors hover:border-red-500 hover:bg-red-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

export function DocsPageActions({
  markdownUrl,
  llmsUrl,
  editUrl,
  issueUrl,
  labels,
}: DocsPageActionsProps) {
  const [copyRecord, setCopyRecord] = useState<CopyRecord>({ url: markdownUrl, state: "idle" });
  const [llmsUrlCopied, setLlmsUrlCopied] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const llmsResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      if (llmsResetTimerRef.current) {
        clearTimeout(llmsResetTimerRef.current);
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

  async function handleCopyLlmsUrl() {
    if (llmsResetTimerRef.current) {
      clearTimeout(llmsResetTimerRef.current);
      llmsResetTimerRef.current = null;
    }
    const absoluteUrl =
      typeof window !== "undefined" ? new URL(llmsUrl, window.location.origin).toString() : llmsUrl;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setLlmsUrlCopied(true);
      llmsResetTimerRef.current = setTimeout(() => {
        setLlmsUrlCopied(false);
        llmsResetTimerRef.current = null;
      }, 2500);
    } catch {
      // Fallback: open index directly if clipboard API is blocked.
      if (typeof window !== "undefined") {
        window.open(llmsUrl, "_blank", "noopener,noreferrer");
      }
    }
  }

  const copyLabel =
    copyState === "copying"
      ? labels.copyingMarkdown
      : copyState === "copied"
        ? labels.copiedMarkdown
        : copyState === "error"
          ? labels.copyMarkdownError
          : labels.copyMarkdown;

  const liveAnnouncement =
    copyState === "copied"
      ? labels.copiedMarkdown
      : copyState === "error"
        ? `${labels.copyMarkdownError}. ${labels.copyMarkdownErrorHint}`
        : llmsUrlCopied
          ? labels.copiedLlmsUrl
          : "";

  return (
    <div
      role="group"
      aria-label={labels.toolbarLabel}
      data-docs-page-actions=""
      className="flex flex-col gap-3 border-b border-[var(--tb-border)] pb-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={copyButtonRef}
          type="button"
          onClick={handleCopyMarkdown}
          aria-disabled={isCopying || undefined}
          aria-busy={isCopying || undefined}
          data-copy-markdown=""
          data-copy-state={copyState}
          className={`${ACTION_ITEM_CLASS} cursor-pointer aria-disabled:cursor-wait aria-disabled:opacity-70`}
        >
          {copyState === "copied" ? (
            <Check className="size-3.5 shrink-0 text-[var(--tb-deep)]" aria-hidden="true" />
          ) : copyState === "error" ? (
            <AlertCircle className="size-3.5 shrink-0 text-red-700" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{copyLabel}</span>
        </button>

        <a
          href={markdownUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-view-markdown=""
          className={ACTION_ITEM_CLASS}
        >
          <FileText className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{labels.viewMarkdown}</span>
          <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>

        <button
          type="button"
          onClick={handleCopyLlmsUrl}
          data-copy-llms-url=""
          data-copy-state={llmsUrlCopied ? "copied" : "idle"}
          className={`${ACTION_ITEM_CLASS} cursor-pointer`}
        >
          {llmsUrlCopied ? (
            <Check className="size-3.5 shrink-0 text-[var(--tb-deep)]" aria-hidden="true" />
          ) : (
            <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{llmsUrlCopied ? labels.copiedLlmsUrl : labels.copyLlmsUrl}</span>
        </button>

        <a
          href={llmsUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-open-llms-index=""
          className={ACTION_ITEM_CLASS}
        >
          <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{labels.llmsIndex}</span>
          <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>

        <a
          href={editUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-edit-on-github=""
          className={ACTION_ITEM_CLASS}
        >
          <SquarePen className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{labels.editOnGithub}</span>
          <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>

        <a
          href={issueUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-report-docs-issue=""
          className={ACTION_ITEM_CLASS}
        >
          <Flag className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{labels.reportIssue}</span>
          <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>
      </div>

      {copyState === "error" ? (
        <div
          data-copy-error-panel=""
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-900"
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

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </div>
  );
}
