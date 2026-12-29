import { CHANNEL_BETA } from "./channel-routing.mjs";

export const SEARCH_SCOPE_ALL = "all";
export const SEARCH_SCOPE_DOCS = "docs";
export const SEARCH_SCOPE_JAVA = "java";
export const SEARCH_SCOPE_PYTHON = "python";
export const SEARCH_SCOPE_MCP = "mcp";
export const DEFAULT_SEARCH_SCOPE = SEARCH_SCOPE_ALL;
export const SUPPORTED_SEARCH_SCOPES = Object.freeze([
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_PYTHON,
  SEARCH_SCOPE_MCP,
]);
export const STABLE_SEARCH_SCOPES = Object.freeze([
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_MCP,
]);
export const BETA_SEARCH_SCOPES = SUPPORTED_SEARCH_SCOPES;

const SUPPORTED_SCOPE_SET = new Set(SUPPORTED_SEARCH_SCOPES);

/**
 * Normalizes a `scope` query parameter against the supported scope set,
 * falling back to `"all"` for missing or unknown values.
 *
 * @param {string | null | undefined} scope
 * @returns {"all" | "docs" | "java" | "python" | "mcp"}
 */
export function normalizeSearchScope(scope) {
  if (typeof scope !== "string") {
    return DEFAULT_SEARCH_SCOPE;
  }
  const normalized = scope.trim().toLowerCase();
  return SUPPORTED_SCOPE_SET.has(normalized)
    ? /** @type {"all" | "docs" | "java" | "python" | "mcp"} */ (normalized)
    : DEFAULT_SEARCH_SCOPE;
}

/**
 * Returns the search scopes supported by the given documentation channel.
 * Stable indexes docs, Java SDK symbols, and MCP catalog; Beta also indexes Python SDK symbols.
 *
 * @param {string | null | undefined} channel
 * @returns {readonly ("all" | "docs" | "java" | "python" | "mcp")[]}
 */
export function getAvailableSearchScopes(channel) {
  return channel === CHANNEL_BETA ? BETA_SEARCH_SCOPES : STABLE_SEARCH_SCOPES;
}

/**
 * Normalizes `scope` and coerces it back to `"all"` when the scope is not
 * available in the target documentation channel.
 *
 * @param {string | null | undefined} scope
 * @param {string | null | undefined} channel
 * @returns {"all" | "docs" | "java" | "python" | "mcp"}
 */
export function coerceSearchScopeForChannel(scope, channel) {
  const normalized = normalizeSearchScope(scope);
  return getAvailableSearchScopes(channel).includes(normalized) ? normalized : DEFAULT_SEARCH_SCOPE;
}
