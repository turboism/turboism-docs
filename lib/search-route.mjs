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
 * @typedef {{ GET: (request: Request) => Promise<Response> | Response }} SearchRouteHandler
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

      url.searchParams.delete("channel");
      url.searchParams.delete("tag");
      url.searchParams.set("locale", locale);

      const scopedRequest = new Request(url, {
        method: request.method,
        headers: request.headers,
      });

      const handler = await getScopedHandler(channel, locale);
      const response = await handler.GET(scopedRequest);
      return applySearchCacheHeaders(response);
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
