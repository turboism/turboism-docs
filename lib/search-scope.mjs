export const SEARCH_SCOPE_ALL = "all";
export const SEARCH_SCOPE_DOCS = "docs";
export const SEARCH_SCOPE_JAVA = "java";
export const SEARCH_SCOPE_PYTHON = "python";
export const DEFAULT_SEARCH_SCOPE = SEARCH_SCOPE_ALL;
export const SUPPORTED_SEARCH_SCOPES = Object.freeze([
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_PYTHON,
]);

const SUPPORTED_SCOPE_SET = new Set(SUPPORTED_SEARCH_SCOPES);

/**
 * Normalizes a `scope` query parameter against the supported scope set,
 * falling back to `"all"` for missing or unknown values.
 *
 * @param {string | null | undefined} scope
 * @returns {"all" | "docs" | "java" | "python"}
 */
export function normalizeSearchScope(scope) {
  if (typeof scope !== "string") {
    return DEFAULT_SEARCH_SCOPE;
  }
  const normalized = scope.trim().toLowerCase();
  return SUPPORTED_SCOPE_SET.has(normalized)
    ? /** @type {"all" | "docs" | "java" | "python"} */ (normalized)
    : DEFAULT_SEARCH_SCOPE;
}
