"use client";

import Link from "next/link";
import { docsNotFoundCopy } from "@/components/docs-not-found-copy";
import { useLanguage } from "@/components/language-provider";

export default function LocaleNotFound() {
  const { language } = useLanguage();
  const copy = docsNotFoundCopy[language];

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-border)] bg-white px-8 py-12 shadow-xs">
        <p className="font-mono text-xs font-semibold tracking-widest text-[var(--tb-violet)] uppercase">
          {copy.eyebrow}
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--tb-ink)]">
          {copy.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--tb-muted)]">{copy.description}</p>
        <div className="mt-8">
          <Link
            href={`/${language}`}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
          >
            {copy.action}
          </Link>
        </div>
      </div>
    </main>
  );
}
