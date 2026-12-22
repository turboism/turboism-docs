import type { MetadataRoute } from "next";
import { stableSource } from "@/lib/source";
import { languages } from "@/lib/i18n";

const DOCS_ORIGIN = "https://turboism.dev/docs";
const SDK_INDEX_URL = "https://turboism.dev/sdk/index.html";

export default function sitemap(): MetadataRoute.Sitemap {
  const urls = new Set<string>();
  for (const lang of languages) {
    urls.add(`${DOCS_ORIGIN}/${lang}`);
    for (const page of stableSource.getPages(lang)) {
      urls.add(`${DOCS_ORIGIN}${page.url}`);
    }
  }
  urls.add(SDK_INDEX_URL);

  const lastModified = new Date();
  return [...urls].map((url) => ({ url, lastModified }));
}
