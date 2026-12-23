import type { MetadataRoute } from "next";
import { stableSource } from "@/lib/source";
import { languages } from "@/lib/i18n";
import {
  DOCS_BASE_URL,
  SDK_INDEX_URL,
  buildSitemapLocaleAlternates,
} from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const lastModified = new Date();
  const homeAlternates = buildSitemapLocaleAlternates();

  for (const lang of languages) {
    const homeUrl = `${DOCS_BASE_URL}/${lang}`;
    entries.set(homeUrl, {
      url: homeUrl,
      lastModified,
      changeFrequency: "weekly",
      priority: lang === "en" ? 1.0 : 0.9,
      alternates: { languages: homeAlternates },
    });

    for (const page of stableSource.getPages(lang)) {
      const pageUrl = `${DOCS_BASE_URL}${page.url}`;
      if (!entries.has(pageUrl)) {
        entries.set(pageUrl, {
          url: pageUrl,
          lastModified,
          changeFrequency: "weekly",
          priority: lang === "en" ? 0.8 : 0.7,
          alternates: { languages: buildSitemapLocaleAlternates(page.slugs) },
        });
      }
    }
  }

  entries.set(SDK_INDEX_URL, {
    url: SDK_INDEX_URL,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.7,
  });

  return [...entries.values()];
}
