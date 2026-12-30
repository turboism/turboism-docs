"use client";

import { useEffect, useState, type ReactNode } from "react";
import { latinFontVariables } from "@/brand/fonts-latin";
import { persistLanguagePreference, readLanguagePreference } from "@/brand/language-preference.mjs";
import { BrandFooter, BrandHeader, BrandLanguage } from "@/brand/shell";
import type { Language } from "@/lib/i18n";

export interface StandaloneDocsShellProps {
  "data-global-error"?: "";
  children: (locale: Language) => ReactNode;
}

export function StandaloneDocsShell({
  "data-global-error": dataGlobalError,
  children,
}: StandaloneDocsShellProps) {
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

  const htmlLang = locale === "zh" ? "zh-CN" : locale;

  return (
    <html lang={htmlLang} className={latinFontVariables} suppressHydrationWarning>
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
            data-global-error={dataGlobalError}
            className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center"
          >
            <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-border)] bg-white px-8 py-12 shadow-xs">
              {children(locale)}
            </div>
          </main>
        </div>
        <BrandFooter locale={locale} />
      </body>
    </html>
  );
}
