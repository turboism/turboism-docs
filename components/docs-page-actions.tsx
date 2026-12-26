"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Flag, SquarePen } from "lucide-react";

export interface PageActionLabels {
  toolbarLabel: string;
  copyMarkdown: string;
  copyingMarkdown: string;
  copiedMarkdown: string;
  copyMarkdownError: string;
  editOnGithub: string;
  reportIssue: string;
}

export interface DocsPageActionsProps {
  markdownUrl: string;
  editUrl: string;
  issueUrl: string;
  labels: PageActionLabels;
}

type CopyState = "idle" | "copying" | "copied" | "error";

const markdownCache = new Map<string, string>();

const ACTION_ITEM_CLASS =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--tb-border)] bg-[var(--tb-paper)] px-3 py-1.5 text-xs font-medium text-[var(--tb-muted-on-soft)] transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)] hover:text-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

export function DocsPageActions({ markdownUrl, editUrl, issueUrl, labels }: DocsPageActionsProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  async function handleCopyMarkdown() {
    if (copyState === "copying") return;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setCopyState("copying");
    try {
      let markdown = markdownCache.get(markdownUrl);
      if (markdown === undefined) {
        const response = await fetch(markdownUrl, {
          headers: { Accept: "text/markdown, text/plain;q=0.9" },
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        markdown = await response.text();
        markdownCache.set(markdownUrl, markdown);
      }

      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(markdown);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }

    resetTimerRef.current = setTimeout(() => {
      setCopyState("idle");
      resetTimerRef.current = null;
    }, 2500);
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
        ? labels.copyMarkdownError
        : "";

  return (
    <div
      role="group"
      aria-label={labels.toolbarLabel}
      data-docs-page-actions=""
      className="flex flex-wrap items-center gap-2 border-b border-[var(--tb-border)] pb-4"
    >
      <button
        type="button"
        onClick={handleCopyMarkdown}
        disabled={copyState === "copying"}
        data-copy-markdown=""
        data-copy-state={copyState}
        className={`${ACTION_ITEM_CLASS} cursor-pointer disabled:cursor-wait disabled:opacity-70`}
      >
        {copyState === "copied" ? (
          <Check className="size-3.5 shrink-0 text-[var(--tb-deep)]" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{copyLabel}</span>
      </button>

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

      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </div>
  );
}
