"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Home, RotateCcw } from "lucide-react";
import "./globals.css";
import "@/brand/brand.css";
import "@/brand/typography.css";
import { brandFontVariables } from "@/brand/fonts";
import { persistLanguagePreference, readLanguagePreference } from "@/brand/language-preference.mjs";
import { BrandFooter, BrandHeader, BrandLanguage } from "@/brand/shell";
import { docsErrorCopy } from "@/components/docs-error-copy";
import type { Language } from "@/lib/i18n";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const [locale, setLocale] = useState<Language>("en");

  useEffect(() => {
    console.error(error);
  }, [error]);

  useEffect(() => {
    const sync = () => {
      const preferred = readLanguagePreference();
      if (preferred) setLocale(preferred);
    };
    const timer = window.setTimeout(sync, 0);
    window.addEventListener("turboism:language", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("turboism:language", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  const handleLanguageChange = (next: Language) => {
    setLocale(next);
    persistLanguagePreference(next);
  };

  const copy = docsErrorCopy[locale];
  const htmlLang = locale === "zh" ? "zh-CN" : locale;

  return (
    <html lang={htmlLang} className={brandFontVariables} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <BrandHeader
          active="docs"
          locale={locale}
          languageControl={<BrandLanguage locale={locale} onChange={handleLanguageChange} />}
        />
        <div className="flex flex-1 flex-col pt-20">
          <main
            id="main-content"
            tabIndex={-1}
            data-global-error=""
            className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center"
          >
            <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-border)] bg-white px-8 py-12 shadow-xs">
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
            </div>
          </main>
        </div>
        <BrandFooter locale={locale} />
      </body>
    </html>
  );
}
