import { createFromSource, createSearchAPI, type AdvancedIndex } from "fumadocs-core/search/server";
import type * as PageTree from "fumadocs-core/page-tree";
import { languages, type Language } from "@/lib/i18n";
import { source } from "@/lib/source";

type DocsPage = ReturnType<typeof source.getPages>[number];

function findPageBreadcrumbs(
  nodes: PageTree.Node[],
  targetUrl: string,
  trail: string[] = [],
): string[] | undefined {
  for (const node of nodes) {
    if (node.type === "page" && node.url === targetUrl) {
      return trail;
    }
    if (node.type === "folder") {
      const nextTrail =
        typeof node.name === "string" && node.name.length > 0
          ? [...trail, node.name]
          : trail;
      if (node.index && node.index.url === targetUrl) {
        return nextTrail;
      }
      const found = findPageBreadcrumbs(node.children, targetUrl, nextTrail);
      if (found) return found;
    }
  }
  return undefined;
}

function buildBreadcrumbsForPage(lang: Language, page: DocsPage): string[] {
  const tree = source.getPageTree(lang);
  const baseTrail =
    typeof tree.name === "string" && tree.name.length > 0 ? [tree.name] : [];
  return findPageBreadcrumbs(tree.children, page.url, baseTrail) ?? baseTrail;
}

function buildPageIndex(lang: Language, page: DocsPage): AdvancedIndex {
  return {
    id: page.url,
    title: page.data.title ?? page.url,
    description: page.data.description,
    breadcrumbs: buildBreadcrumbsForPage(lang, page),
    structuredData: page.data.structuredData,
    url: page.url,
    locale: lang,
  };
}

export function createLocaleSearchServer(lang: Language) {
  return createSearchAPI("advanced", {
    language: "multilingual",
    indexes: () => source.getPages(lang).map((page) => buildPageIndex(lang, page)),
  });
}

export function createAllLocaleSearchServer() {
  const localeMap = Object.fromEntries(
    languages.map((lang) => [lang, { language: "multilingual" as const }]),
  ) as Record<Language, { language: "multilingual" }>;

  return createFromSource(source, { localeMap });
}
