"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Home, RotateCcw } from "lucide-react";
import "./globals.css";
import "@/brand/brand.css";
import "@/brand/typography.css";
import { docsErrorCopy } from "@/components/docs-error-copy";
import { StandaloneDocsShell } from "@/components/standalone-docs-shell";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StandaloneDocsShell data-global-error="">
      {(locale) => {
        const copy = docsErrorCopy[locale];
        return (
          <>
            <p className="font-mono text-xs font-semibold tracking-widest text-[var(--tb-violet)] uppercase">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--tb-ink)]">
              {copy.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--tb-muted-on-soft)]">
              {copy.description}
            </p>
            {error.digest ? (
              <p
                data-error-digest=""
                className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[var(--tb-border)] bg-[var(--tb-soft)]/60 px-2.5 py-1 font-mono text-xs text-[var(--tb-muted-on-soft)]"
              >
                <span>{copy.digestLabel}</span>
                <span>{error.digest}</span>
              </p>
            ) : null}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-error-retry-action=""
                onClick={() => reset()}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
                <span>{copy.retryAction}</span>
              </button>
              <Link
                href={`/${locale}`}
                data-error-home-action=""
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--tb-border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--tb-ink)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/60 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                <Home className="size-4 shrink-0" aria-hidden="true" />
                <span>{copy.homeAction}</span>
              </Link>
            </div>
          </>
        );
      }}
    </StandaloneDocsShell>
  );
}
