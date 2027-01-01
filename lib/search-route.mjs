import {
  DEFAULT_FUSED_ERROR_CODES_LIMIT,
  fuseErrorCodeSearchResults,
} from "./error-codes-search.mjs";
import {
  DEFAULT_FUSED_MCP_LIMIT,
  DEFAULT_SCOPED_MCP_LIMIT,
  fuseMcpSearchResults,
} from "./mcp-catalog-search.mjs";
import {
  DEFAULT_FUSED_SDK_LIMIT,
  DEFAULT_SCOPED_SDK_LIMIT,
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  mergeSearchResults,
  normalizeSearchScope,
} from "./sdk-symbol-search.mjs";
import { SEARCH_SCOPE_MCP } from "./search-scope.mjs";

export const SEARCH_CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
export const SEARCH_ERROR_CACHE_CONTROL = "no-store";
export const DEFAULT_SEARCH_LOCALE = "en";
export const SUPPORTED_SEARCH_LOCALES = ["en", "zh", "ja", "ko"];

const DEFAULT_SUPPORTED_LOCALE_SET = new Set(SUPPORTED_SEARCH_LOCALES);

/**
 * Normalizes a requested locale query parameter against the supported locale set,
 * falling back to `defaultLocale` for missing or unknown values so untrusted
 * parameters cannot create unbounded cache keys.
 *
 * @param {string | null | undefined} locale
 * @param {Iterable<string>} [supportedLocales]
 * @param {string} [defaultLocale]
 */
export function normalizeSearchLocale(
  locale,
  supportedLocales = DEFAULT_SUPPORTED_LOCALE_SET,
  defaultLocale = DEFAULT_SEARCH_LOCALE,
) {
  if (typeof locale !== "string") {
    return defaultLocale;
  }
  const normalized = locale.trim().toLowerCase();
  const localeSet = supportedLocales instanceof Set ? supportedLocales : new Set(supportedLocales);
  return localeSet.has(normalized) ? normalized : defaultLocale;
}

/**
 * Returns a Response with public CDN/browser cache headers for HTTP 200 search
 * results and `no-store` for non-200 error responses.
 *
 * @param {Response} response
 */
export function applySearchCacheHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set(
    "Cache-Control",
    response.status === 200 ? SEARCH_CACHE_CONTROL : SEARCH_ERROR_CACHE_CONTROL,
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * @typedef {{
 *   GET?: (request: Request) => Promise<Response> | Response;
 *   search?: (
 *     query: string,
 *     options?: { locale?: string; limit?: number; tag?: string | string[] },
 *   ) => Promise<unknown[]> | unknown[];
 * }} SearchRouteHandler
 */

/**
 * Creates a GET route handler that lazily initializes and caches separate
 * search handlers per `(channel, locale)` pair on first request.
 *
 * @param {{
 *   createStableHandler: (locale: string) => Promise<SearchRouteHandler> | SearchRouteHandler;
 *   createBetaHandler: (locale: string) => Promise<SearchRouteHandler> | SearchRouteHandler;
 *   locales?: Iterable<string>;
 *   defaultLocale?: string;
 * }} options
 */
export function createChannelSearchHandler({
  createStableHandler,
  createBetaHandler,
  searchSdkSymbols,
  searchMcpCatalog,
  searchErrorCodes,
  locales = SUPPORTED_SEARCH_LOCALES,
  defaultLocale = DEFAULT_SEARCH_LOCALE,
}) {
  const supportedLocaleSet = new Set(locales);
  /** @type {Map<string, Promise<SearchRouteHandler>>} */
  const handlers = new Map();

  /**
   * @param {"stable" | "beta"} channel
   * @param {string} locale
   */
  function getScopedHandler(channel, locale) {
    const cacheKey = `${channel}:${locale}`;
    let handlerPromise = handlers.get(cacheKey);
    if (!handlerPromise) {
      const factory = channel === "beta" ? createBetaHandler : createStableHandler;
      handlerPromise = Promise.resolve().then(() => factory(locale));
      handlers.set(cacheKey, handlerPromise);
      handlerPromise.catch(() => {
        if (handlers.get(cacheKey) === handlerPromise) {
          handlers.delete(cacheKey);
        }
      });
    }
    return handlerPromise;
  }

  /** @param {Request} request */
  return async function GET(request) {
    try {
      const url = new URL(request.url);
      const requestedChannel = url.searchParams.get("channel") ?? url.searchParams.get("tag");
      const channel = requestedChannel === "beta" ? "beta" : "stable";
      const locale = normalizeSearchLocale(
        url.searchParams.get("locale"),
        supportedLocaleSet,
        defaultLocale,
      );
      const scope = normalizeSearchScope(url.searchParams.get("scope"));
      const queryText = (url.searchParams.get("query") ?? "").trim();

      // MCP-only scope: skip MDX and SDK search handlers completely.
      if (scope === SEARCH_SCOPE_MCP) {
        if (!queryText || typeof searchMcpCatalog !== "function") {
          return applySearchCacheHeaders(Response.json([]));
        }
        const mcpResults = await searchMcpCatalog({
          channel,
          locale,
          query: queryText,
          limit: DEFAULT_SCOPED_MCP_LIMIT,
        });
        return applySearchCacheHeaders(Response.json(mcpResults));
      }

      // SDK-only scope ("java" or "python"): skip MDX search handler completely.
      if (scope !== SEARCH_SCOPE_ALL && scope !== SEARCH_SCOPE_DOCS) {
        if (!queryText || typeof searchSdkSymbols !== "function") {
          return applySearchCacheHeaders(Response.json([]));
        }
        const sdkResults = await searchSdkSymbols({
          channel,
          query: queryText,
          scope,
          limit: DEFAULT_SCOPED_SDK_LIMIT,
        });
        return applySearchCacheHeaders(Response.json(sdkResults));
      }

      if (!queryText) {
        return applySearchCacheHeaders(Response.json([]));
      }

      const rawLimit = url.searchParams.has("limit")
        ? Number(url.searchParams.get("limit"))
        : undefined;
      const limit =
        typeof rawLimit === "number" && Number.isInteger(rawLimit) && rawLimit > 0
          ? rawLimit
          : undefined;

      const buildScopedRequest = () => {
        const scopedUrl = new URL(url);
        scopedUrl.searchParams.delete("channel");
        scopedUrl.searchParams.delete("tag");
        scopedUrl.searchParams.delete("scope");
        scopedUrl.searchParams.set("locale", locale);
        return new Request(scopedUrl, {
          method: request.method,
          headers: request.headers,
        });
      };

      const docsSearchOptions = limit !== undefined ? { locale, limit } : { locale };
      const docsPromise = getScopedHandler(channel, locale).then(async (handler) => {
        if (typeof handler.search === "function") {
          return {
            kind: "results",
            results: await handler.search(queryText, docsSearchOptions),
          };
        }
        if (typeof handler.GET !== "function") {
          throw new Error("Search handler must implement search() or GET().");
        }
        return {
          kind: "response",
          response: await handler.GET(buildScopedRequest()),
        };
      });

      const hasSdkSearch = typeof searchSdkSymbols === "function";
      const hasMcpSearch = typeof searchMcpCatalog === "function";
      const hasErrorCodeSearch = typeof searchErrorCodes === "function";
      const includeSdkSearch = scope !== SEARCH_SCOPE_DOCS && hasSdkSearch;
      const includeMcpSearch = scope !== SEARCH_SCOPE_DOCS && hasMcpSearch;
      const includeErrorCodeSearch = hasErrorCodeSearch;

      if (!includeSdkSearch && !includeMcpSearch && !includeErrorCodeSearch) {
        const docsOutcome = await docsPromise;
        if (docsOutcome.kind === "results") {
          return applySearchCacheHeaders(Response.json(docsOutcome.results));
        }
        return applySearchCacheHeaders(docsOutcome.response);
      }

      const [docsOutcome, sdkResults, mcpResults, errorCodeResults] = await Promise.all([
        docsPromise,
        includeSdkSearch
          ? searchSdkSymbols({
              channel,
              query: queryText,
              scope: SEARCH_SCOPE_ALL,
              limit: DEFAULT_FUSED_SDK_LIMIT,
              includeScore: true,
            })
          : Promise.resolve([]),
        includeMcpSearch
          ? searchMcpCatalog({
              channel,
              locale,
              query: queryText,
              limit: DEFAULT_FUSED_MCP_LIMIT,
              includeScore: true,
            })
          : Promise.resolve([]),
        includeErrorCodeSearch
          ? searchErrorCodes({
              channel,
              locale,
              query: queryText,
              limit: DEFAULT_FUSED_ERROR_CODES_LIMIT,
              includeScore: true,
            })
          : Promise.resolve([]),
      ]);

      let docsResults;
      if (docsOutcome.kind === "results") {
        docsResults = docsOutcome.results;
      } else {
        const docsResponse = docsOutcome.response;
        if (docsResponse.status !== 200) {
          return applySearchCacheHeaders(docsResponse);
        }

        docsResults = await docsResponse.json();
        if (!Array.isArray(docsResults)) {
          return applySearchCacheHeaders(
            Response.json(docsResults, {
              status: docsResponse.status,
              headers: docsResponse.headers,
            }),
          );
        }
      }

      if (!Array.isArray(docsResults)) {
        return applySearchCacheHeaders(Response.json(docsResults));
      }

      const docsAndSdk = includeSdkSearch
        ? mergeSearchResults({
            docsResults,
            sdkResults,
            query: queryText,
            maxSdkInAll: DEFAULT_FUSED_SDK_LIMIT,
          })
        : docsResults;
      const docsSdkAndMcp = includeMcpSearch
        ? fuseMcpSearchResults({
            mergedResults: docsAndSdk,
            mcpResults,
            query: queryText,
            maxMcpInAll: DEFAULT_FUSED_MCP_LIMIT,
          })
        : docsAndSdk;
      const merged = includeErrorCodeSearch
        ? fuseErrorCodeSearchResults({
            mergedResults: docsSdkAndMcp,
            errorCodeResults,
            query: queryText,
            maxErrorCodesInAll: DEFAULT_FUSED_ERROR_CODES_LIMIT,
          })
        : docsSdkAndMcp;
      return applySearchCacheHeaders(Response.json(merged));
    } catch {
      return Response.json(
        { error: "Search request failed" },
        {
          status: 500,
          headers: {
            "Cache-Control": SEARCH_ERROR_CACHE_CONTROL,
          },
        },
      );
    }
  };
}
