"use client";

import Link from "next/link";
import { ArrowRight, Home } from "lucide-react";
import { docsNotFoundCopy } from "@/components/docs-not-found-copy";
import { StandaloneDocsShell } from "@/components/standalone-docs-shell";
import { CHANNEL_BETA } from "@/lib/channels";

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
            <p className="mt-3 text-sm leading-relaxed text-[var(--tb-muted-on-soft)]">
              {copy.description}
            </p>
            <div className="mt-8 flex flex-col items-center gap-3">
              <Link
                href={`/${locale}`}
                data-not-found-home-action=""
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                <Home className="size-4 shrink-0" aria-hidden="true" />
                <span>{copy.stableHomeAction}</span>
              </Link>
              <Link
                href={`/${locale}/${CHANNEL_BETA}`}
                data-not-found-switch-channel-action=""
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--tb-muted-on-soft)] transition-colors hover:bg-[var(--tb-soft)]/70 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
              >
                <span>{copy.switchToBetaAction}</span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </>
        );
      }}
    </StandaloneDocsShell>
  );
}
