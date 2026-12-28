export type SearchScope = "all" | "docs" | "java" | "python";
export type SdkLanguage = "java" | "python";
export type SdkSymbolKind =
  "package" | "type" | "member" | "module" | "class" | "function" | "variable";

export interface SdkSymbolMetadata {
  language: SdkLanguage;
  kind: SdkSymbolKind;
  symbol: string;
  container: string;
  owner: string | null;
  summary: string;
}

export interface SdkSearchResultItem {
  id: string;
  type: "page";
  url: string;
  content: string;
  sdk: SdkSymbolMetadata;
}

export declare const SEARCH_SCOPE_ALL: "all";
export declare const SEARCH_SCOPE_DOCS: "docs";
export declare const SEARCH_SCOPE_JAVA: "java";
export declare const SEARCH_SCOPE_PYTHON: "python";
export declare const DEFAULT_SEARCH_SCOPE: SearchScope;
export declare const SUPPORTED_SEARCH_SCOPES: readonly SearchScope[];
export declare const STABLE_SEARCH_SCOPES: readonly SearchScope[];
export declare const BETA_SEARCH_SCOPES: readonly SearchScope[];

export function normalizeSearchScope(scope: string | null | undefined): SearchScope;
export function getAvailableSearchScopes(
  channel: string | null | undefined,
): readonly SearchScope[];
export function coerceSearchScopeForChannel(
  scope: string | null | undefined,
  channel: string | null | undefined,
): SearchScope;
