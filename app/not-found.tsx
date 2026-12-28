"use client";

import Link from "next/link";
import { docsNotFoundCopy } from "@/components/docs-not-found-copy";
import { StandaloneDocsShell } from "@/components/standalone-docs-shell";

export default function NotFound() {
  return (
    <StandaloneDocsShell>
      {(locale) => {
        const copy = docsNotFoundCopy[locale];
        return (
          <>
            <p className="font-mono text-xs font-semibold tracking-widest text-[var(--tb-violet)] uppercase">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--tb-ink)]">
              {copy.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--tb-muted)]">
              {copy.description}
            </p>
            <div className="mt-8">
              <Link
                href={`/${locale}`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                {copy.action}
              </Link>
            </div>
          </>
        );
      }}
    </StandaloneDocsShell>
  );
}
