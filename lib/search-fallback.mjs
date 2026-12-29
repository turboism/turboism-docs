import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { getAvailableSearchScopes, normalizeSearchScope } from "./search-scope.mjs";

export const DEFAULT_OPPOSITE_PROBE_DELAY_MS = 180;
export const DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE = 100;

/**
 * Returns true when an error represents an intentional AbortController cancellation.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isAbortError(error) {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")
  );
}

/**
 * Creates a bounded LRU cache backed by a Map. Reading or writing refreshes
 * recency, and inserting past capacity evicts the least recently used entry.
 *
 * @template T
 * @param {number} [maxSize]
 */
export function createSearchResultCache(maxSize = DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE) {
  const limit =
    Number.isInteger(maxSize) && maxSize > 0 ? maxSize : DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE;
  /** @type {Map<string, T>} */
  const entries = new Map();

  return {
    /**
     * @param {string} key
     * @returns {T | undefined}
     */
    get(key) {
      if (!entries.has(key)) return undefined;
      const value = entries.get(key);
      entries.delete(key);
      entries.set(key, /** @type {T} */ (value));
      return value;
    },
    /**
     * @param {string} key
     * @param {T} value
     */
    set(key, value) {
      if (entries.has(key)) {
        entries.delete(key);
      } else if (entries.size >= limit) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey !== undefined) {
          entries.delete(oldestKey);
        }
      }
      entries.set(key, value);
    },
    /**
     * @param {string} key
     * @returns {boolean}
     */
    has(key) {
      return entries.has(key);
    },
    /**
     * @param {string} key
     * @returns {boolean}
     */
    delete(key) {
      return entries.delete(key);
    },
    clear() {
      entries.clear();
    },
    keys() {
      return entries.keys();
    },
    get size() {
      return entries.size;
    },
    get maxSize() {
      return limit;
    },
  };
}

/**
 * Returns the opposite documentation channel for cross-channel fallback probing.
 *
 * @param {"stable" | "beta"} channel
 * @returns {"stable" | "beta"}
 */
export function getOppositeChannel(channel) {
  return channel === CHANNEL_BETA ? CHANNEL_STABLE : CHANNEL_BETA;
}

/**
 * Determines whether the client should issue an on-demand opposite-channel probe.
 * Probing only runs when the dialog is open, the trimmed query is non-empty,
 * the primary search has finished without error, the primary channel returned
 * an empty array, and the requested scope is supported by the opposite channel.
 *
 * @param {{
 *   open: boolean;
 *   query: string;
 *   isLoading: boolean;
 *   results: unknown;
 *   error?: unknown;
 *   activeChannel: string | undefined;
 *   scope?: string;
 * }} params
 * @returns {boolean}
 */
export function shouldProbeOppositeChannel({
  open,
  query,
  isLoading,
  results,
  error,
  activeChannel,
  scope,
}) {
  if (!open || isLoading || error) return false;
  if (activeChannel !== CHANNEL_STABLE && activeChannel !== CHANNEL_BETA) return false;
  if (typeof query !== "string" || query.trim().length === 0) return false;
  if (scope !== undefined) {
    const oppositeChannel = getOppositeChannel(activeChannel);
    const normalizedScope = normalizeSearchScope(scope);
    if (!getAvailableSearchScopes(oppositeChannel).includes(normalizedScope)) {
      return false;
    }
  }
  return Array.isArray(results) && results.length === 0;
}

/**
 * Builds the `/docs/api/search` URL for probing the opposite channel using the
 * same parameter ordering as fumadocs-core's `fetchClient` so browser HTTP cache
 * entries are shared on channel switch.
 *
 * @param {{
 *   api?: string;
 *   query: string;
 *   locale?: string;
 *   targetChannel: "stable" | "beta";
 *   origin?: string;
 * }} params
 * @returns {string}
 */
export function buildOppositeChannelSearchUrl({
  api = "/docs/api/search",
  query,
  locale,
  targetChannel,
  scope,
  origin = typeof window !== "undefined" ? window.location.origin : "https://turboism.dev",
}) {
  const url = new URL(api, origin);
  url.searchParams.set("query", query);
  if (locale) {
    url.searchParams.set("locale", locale);
  }
  url.searchParams.set("tag", targetChannel);
  if (scope && scope !== "all") {
    url.searchParams.set("scope", scope);
  }
  return url.toString();
}

/**
 * Probes the opposite channel's search API with AbortController support.
 * Network errors and non-200 responses silently degrade to `{ status: "error" }`.
 *
 * @param {{
 *   api?: string;
 *   query: string;
 *   locale?: string;
 *   targetChannel: "stable" | "beta";
 *   scope?: string;
 *   signal?: AbortSignal;
 *   fetchImpl?: typeof fetch;
 *   origin?: string;
 * }} params
 * @returns {Promise<{
 *   status: "found" | "empty" | "error" | "aborted";
 *   targetChannel: "stable" | "beta";
 *   hitCount: number;
 * }>}
 */
export async function probeOppositeChannel({
  api = "/docs/api/search",
  query,
  locale,
  targetChannel,
  scope,
  signal,
  fetchImpl = fetch,
  origin,
}) {
  if (signal?.aborted) {
    return { status: "aborted", targetChannel, hitCount: 0 };
  }

  const url = buildOppositeChannelSearchUrl({
    api,
    query,
    locale,
    targetChannel,
    scope,
    origin,
  });

  try {
    const response = await fetchImpl(url, { signal });
    if (signal?.aborted) {
      return { status: "aborted", targetChannel, hitCount: 0 };
    }
    if (!response.ok) {
      return { status: "error", targetChannel, hitCount: 0 };
    }
    const payload = await response.json();
    if (signal?.aborted) {
      return { status: "aborted", targetChannel, hitCount: 0 };
    }
    if (!Array.isArray(payload)) {
      return { status: "error", targetChannel, hitCount: 0 };
    }
    return {
      status: payload.length > 0 ? "found" : "empty",
      targetChannel,
      hitCount: payload.length,
      url,
      results: payload,
    };
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      return { status: "aborted", targetChannel, hitCount: 0 };
    }
    return { status: "error", targetChannel, hitCount: 0 };
  }
}

/**
 * Creates a channel- and scope-aware search client with AbortController request
 * cancellation and shared bounded LRU cache lookup/population.
 *
 * @template T
 * @param {{
 *   api?: string;
 *   locale?: string;
 *   tag: "stable" | "beta";
 *   scope?: string;
 *   retryCount: number;
 *   cache?: ReturnType<typeof createSearchResultCache<T[]>>;
 *   fetchImpl?: typeof fetch;
 *   origin?: string;
 * }} params
 */
export function createScopedSearchClient({
  api = "/docs/api/search",
  locale,
  tag,
  scope,
  retryCount,
  cache,
  fetchImpl = fetch,
  origin,
}) {
  /** @type {AbortController | null} */
  let activeController = null;

  /**
   * Aborts any currently in-flight search request.
   *
   * @returns {boolean} True when an active request was aborted.
   */
  function abort() {
    if (!activeController) {
      return false;
    }
    activeController.abort();
    activeController = null;
    return true;
  }

  return {
    deps: [api, locale, tag, scope, retryCount],
    abort,
    /**
     * @param {string} query
     * @returns {Promise<T[]>}
     */
    async search(query) {
      abort();

      const url = buildOppositeChannelSearchUrl({
        api,
        query,
        locale,
        targetChannel: tag,
        scope,
        origin,
      });

      const cached = cache?.get(url);
      if (cached !== undefined) {
        return cached;
      }

      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await fetchImpl(url, { signal: controller.signal });
        if (controller.signal.aborted) {
          return [];
        }
        if (!res.ok) {
          const message = await res.text();
          if (controller.signal.aborted) {
            return [];
          }
          throw new Error(message);
        }
        const result = /** @type {T[]} */ (await res.json());
        if (controller.signal.aborted) {
          return [];
        }
        cache?.set(url, result);
        return result;
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) {
          return [];
        }
        throw err;
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
      }
    },
  };
}
