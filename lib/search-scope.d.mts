export type SearchScope = "all" | "docs" | "java" | "python" | "mcp";
export type SdkLanguage = "java" | "python";
export type SdkSymbolKind =
  "package" | "type" | "member" | "module" | "class" | "function" | "variable";
export type McpSearchKind = "tool" | "resource" | "template" | "prompt";
export type ErrorCodeSearchKind = "runtime" | "exit-code";
export type ErrorCodeBlocking = "yes" | "no" | "partial";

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

export interface McpSearchMetadata {
  kind: McpSearchKind;
  name: string;
  domain: string;
  effect: string | null;
  summary: string;
}

export interface McpSearchResultItem {
  id: string;
  type: "page";
  url: string;
  content: string;
  mcp: McpSearchMetadata;
}

export interface ErrorCodeSearchMetadata {
  code: string;
  kind: ErrorCodeSearchKind;
  anchor: string;
  group: string;
  groupLabel: string;
  blocking: ErrorCodeBlocking;
  blockingLabel: string;
  summary: string;
}

export interface ErrorCodeSearchResultItem {
  id: string;
  type: "page";
  url: string;
  content: string;
  errorCode: ErrorCodeSearchMetadata;
}

export declare const SEARCH_SCOPE_ALL: "all";
export declare const SEARCH_SCOPE_DOCS: "docs";
export declare const SEARCH_SCOPE_JAVA: "java";
export declare const SEARCH_SCOPE_PYTHON: "python";
export declare const SEARCH_SCOPE_MCP: "mcp";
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
