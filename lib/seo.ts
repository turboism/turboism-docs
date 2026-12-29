import type { Metadata } from "next";
import { languages, type Language } from "@/lib/i18n";

export const SITE_ORIGIN = "https://turboism.dev";
export const DOCS_BASE_PATH = "/docs";
export const DOCS_BASE_URL = `${SITE_ORIGIN}${DOCS_BASE_PATH}`;
export const SITEMAP_URL = `${DOCS_BASE_URL}/sitemap.xml`;
export const SDK_INDEX_URL = `${SITE_ORIGIN}/sdk/index.html`;
export const SITE_NAME = "Turboism Docs";
export const TITLE_TEMPLATE = "%s · Turboism Docs";
export const DEFAULT_DESCRIPTION =
  "The authoritative product and developer documentation for Turboism.";

export const SITE_KEYWORDS = [
  "Turboism documentation",
  "Live2D Cubism plugin development",
  "Turboism SDK",
  "Cubism Editor Java Agent",
  "Turboism plugin scripting",
] as const;

export const ROBOTS_DISALLOW_PATHS = [
  `${DOCS_BASE_PATH}/api/search`,
  `${DOCS_BASE_PATH}/sdk-beta`,
  `${DOCS_BASE_PATH}/api/sdk-beta`,
  `${DOCS_BASE_PATH}/python-sdk`,
  `${DOCS_BASE_PATH}/api/python-sdk`,
  `${DOCS_BASE_PATH}/llms.mdx/*/beta`,
  `${DOCS_BASE_PATH}/*/beta.mdx`,
  `${DOCS_BASE_PATH}/*/beta/*.mdx`,
  `${DOCS_BASE_PATH}/beta/llms.txt`,
  `${DOCS_BASE_PATH}/beta/llms-full.txt`,
  `${DOCS_BASE_PATH}/beta/mcp-llms.txt`,
] as const;

export const OG_LOCALE_BY_LANGUAGE: Record<Language, string> = {
  en: "en_US",
  zh: "zh_CN",
  ja: "ja_JP",
  ko: "ko_KR",
};

export const DEFAULT_ROBOTS: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
};

/** Builds relative hreflang links across all supported docs locales plus x-default. */
export function buildLocaleAlternates(
  slugSegments: readonly string[] = [],
): Record<string, string> {
  const suffix = slugSegments.length > 0 ? `/${slugSegments.join("/")}` : "";
  const map: Record<string, string> = {};
  for (const lang of languages) {
    map[lang] = `${DOCS_BASE_PATH}/${lang}${suffix}`;
  }
  map["x-default"] = `${DOCS_BASE_PATH}/en${suffix}`;
  return map;
}

/** Builds absolute hreflang links for sitemap entries across all supported docs locales. */
export function buildSitemapLocaleAlternates(
  slugSegments: readonly string[] = [],
): Record<string, string> {
  const suffix = slugSegments.length > 0 ? `/${slugSegments.join("/")}` : "";
  const map: Record<string, string> = {};
  for (const lang of languages) {
    map[lang] = `${DOCS_BASE_URL}/${lang}${suffix}`;
  }
  return map;
}

export interface DocArticleJsonLdInput {
  title: string;
  description?: string;
  url: string;
  lang: Language;
}

/** Builds TechArticle JSON-LD for individual documentation pages. */
export function buildDocArticleJsonLd({ title, description, url, lang }: DocArticleJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: title,
    description: description || DEFAULT_DESCRIPTION,
    url,
    inLanguage: lang,
    publisher: {
      "@type": "Organization",
      name: "Turboism",
      url: SITE_ORIGIN,
    },
    isPartOf: {
      "@type": "WebSite",
      name: SITE_NAME,
      url: DOCS_BASE_URL,
    },
  };
}
