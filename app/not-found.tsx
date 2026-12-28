"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Home } from "lucide-react";
import { brandFontVariables } from "@/brand/fonts";
import { persistLanguagePreference, readLanguagePreference } from "@/brand/language-preference.mjs";
import { BrandFooter, BrandHeader, BrandLanguage } from "@/brand/shell";
import { docsNotFoundCopy } from "@/components/docs-not-found-copy";
import { CHANNEL_BETA } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

export default function NotFound() {
  const [locale, setLocale] = useState<Language>("en");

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

  const copy = docsNotFoundCopy[locale];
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
            </div>
          </main>
        </div>
        <BrandFooter locale={locale} />
      </body>
    </html>
  );
}
