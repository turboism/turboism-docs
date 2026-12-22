import type { MetadataRoute } from "next";
import { stableSource } from "@/lib/source";
import { languages } from "@/lib/i18n";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://turboism.dev/docs";
  return [
    ...languages.map((lang) => ({ url: `${baseUrl}/${lang}`, lastModified: new Date() })),
    ...languages.flatMap((lang) =>
      stableSource.getPages(lang).map((page) => ({
        url: `${baseUrl}${page.url}`,
        lastModified: new Date(),
      })),
    ),
    { url: "https://turboism.dev/sdk/index.html", lastModified: new Date() },
  ];
}
