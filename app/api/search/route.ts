import { loadChannelDocsSearchHandler } from "@/lib/docs-search.mjs";
import { loadChannelErrorCodesIndex, searchErrorCodes } from "@/lib/error-codes-search.mjs";
import { i18n, type Language } from "@/lib/i18n";
import { loadChannelMcpCatalogIndex, searchMcpCatalog } from "@/lib/mcp-catalog-search.mjs";
import { loadChannelSdkSymbolIndex, searchSdkSymbols } from "@/lib/sdk-symbol-search.mjs";
import { createChannelSearchHandler } from "@/lib/search-route.mjs";

export const GET = createChannelSearchHandler({
  defaultLocale: i18n.defaultLanguage,
  locales: i18n.languages,
  createStableHandler: (locale) => loadChannelDocsSearchHandler("stable", locale as Language),
  createBetaHandler: (locale) => loadChannelDocsSearchHandler("beta", locale as Language),
  searchSdkSymbols: async ({ channel, query, scope, limit, includeScore }) => {
    const index = await loadChannelSdkSymbolIndex(channel);
    return searchSdkSymbols(index, query, { scope, limit, includeScore });
  },
  searchMcpCatalog: async ({ channel, locale, query, limit, includeScore }) => {
    const index = await loadChannelMcpCatalogIndex(channel);
    return searchMcpCatalog(index, query, { locale, limit, includeScore });
  },
  searchErrorCodes: ({ channel, locale, query, limit, includeScore }) => {
    const index = loadChannelErrorCodesIndex(channel);
    return searchErrorCodes(index, query, { locale, limit, includeScore });
  },
});
