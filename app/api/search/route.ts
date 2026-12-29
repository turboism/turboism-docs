import { createFromSource } from "fumadocs-core/search/server";
import type { DocChannel } from "@/lib/channels";
import { i18n, type Language } from "@/lib/i18n";
import { loadChannelMcpCatalogIndex, searchMcpCatalog } from "@/lib/mcp-catalog-search.mjs";
import { loadChannelSdkSymbolIndex, searchSdkSymbols } from "@/lib/sdk-symbol-search.mjs";
import { createChannelSearchHandler } from "@/lib/search-route.mjs";
import { createSearchLocaleOptions } from "@/lib/search-tokenizer.mjs";
import type { stableSource as StableSource } from "@/lib/source-stable";

async function loadChannelSource(channel: DocChannel): Promise<typeof StableSource> {
  if (channel === "beta") {
    const { betaSource } = await import("@/lib/source-beta");
    return betaSource;
  }
  const { stableSource } = await import("@/lib/source-stable");
  return stableSource;
}

function createLocaleScopedSource(
  source: typeof StableSource,
  locale: Language,
): typeof StableSource {
  return {
    getPages: () => source.getPages(locale),
    getPageTree: (lang?: string) => source.getPageTree(lang ?? locale),
  } as unknown as typeof StableSource;
}

async function createChannelLocaleHandler(channel: DocChannel, locale: Language) {
  const source = await loadChannelSource(channel);
  return createFromSource(
    createLocaleScopedSource(source, locale),
    createSearchLocaleOptions(locale),
  );
}

export const GET = createChannelSearchHandler({
  defaultLocale: i18n.defaultLanguage,
  locales: i18n.languages,
  createStableHandler: (locale) => createChannelLocaleHandler("stable", locale as Language),
  createBetaHandler: (locale) => createChannelLocaleHandler("beta", locale as Language),
  searchSdkSymbols: async ({ channel, query, scope, limit, includeScore }) => {
    const index = await loadChannelSdkSymbolIndex(channel);
    return searchSdkSymbols(index, query, { scope, limit, includeScore });
  },
  searchMcpCatalog: async ({ channel, locale, query, limit, includeScore }) => {
    const index = await loadChannelMcpCatalogIndex(channel);
    return searchMcpCatalog(index, query, { locale, limit, includeScore });
  },
});
