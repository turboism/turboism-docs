export const SEARCH_CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
export const SEARCH_ERROR_CACHE_CONTROL = "no-store";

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
 * Creates a GET route handler that lazily initializes and caches separate
 * Stable and Beta search handlers on first request per channel.
 *
 * @param {{
 *   createStableHandler: () => { GET: (request: Request) => Promise<Response> | Response };
 *   createBetaHandler: () => { GET: (request: Request) => Promise<Response> | Response };
 * }} options
 */
export function createChannelSearchHandler({ createStableHandler, createBetaHandler }) {
  /** @type {{ GET: (request: Request) => Promise<Response> | Response } | undefined} */
  let stableHandler;
  /** @type {{ GET: (request: Request) => Promise<Response> | Response } | undefined} */
  let betaHandler;

  function getChannelHandler(isBeta) {
    if (isBeta) {
      betaHandler ??= createBetaHandler();
      return betaHandler;
    }

    stableHandler ??= createStableHandler();
    return stableHandler;
  }

  return async function GET(request) {
    try {
      const url = new URL(request.url);
      const requestedChannel = url.searchParams.get("channel") ?? url.searchParams.get("tag");
      const isBeta = requestedChannel === "beta";

      url.searchParams.delete("channel");
      url.searchParams.delete("tag");

      const scopedRequest = new Request(url, {
        method: request.method,
        headers: request.headers,
      });

      const response = await getChannelHandler(isBeta).GET(scopedRequest);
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
