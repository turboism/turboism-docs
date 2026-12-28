import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { getAvailableSearchScopes, normalizeSearchScope } from "./search-scope.mjs";

export const DEFAULT_OPPOSITE_PROBE_DELAY_MS = 180;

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
    };
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      return { status: "aborted", targetChannel, hitCount: 0 };
    }
    return { status: "error", targetChannel, hitCount: 0 };
  }
}
