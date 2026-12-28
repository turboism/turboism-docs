import type { DocChannel } from "./channel-routing.mjs";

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

export interface PreparedSdkSymbolPartition {
  items: unknown[];
  trigrams: Map<string, Uint32Array>;
  exact: Map<string, Uint32Array>;
}

export interface PreparedSdkSymbolIndex {
  channel: DocChannel;
  sources: Record<string, unknown>;
  items: unknown[];
  partitions: Record<SdkLanguage, PreparedSdkSymbolPartition>;
}

export declare const SEARCH_SCOPE_ALL: "all";
export declare const SEARCH_SCOPE_DOCS: "docs";
export declare const SEARCH_SCOPE_JAVA: "java";
export declare const SEARCH_SCOPE_PYTHON: "python";
export declare const DEFAULT_SEARCH_SCOPE: SearchScope;
export declare const SUPPORTED_SEARCH_SCOPES: readonly SearchScope[];
export declare const DEFAULT_FUSED_SDK_LIMIT: number;
export declare const DEFAULT_SCOPED_SDK_LIMIT: number;

export function normalizeSearchScope(scope: string | null | undefined): SearchScope;
export function splitIdentifierTokens(input: string): string[];
export function prepareSdkSymbolIndex(rawIndex: unknown): PreparedSdkSymbolIndex;
export function loadChannelSdkSymbolIndex(
  channel: DocChannel,
  repoRoot?: string,
): Promise<PreparedSdkSymbolIndex>;
export function searchSdkSymbols(
  preparedIndex: PreparedSdkSymbolIndex,
  rawQuery: string,
  options?: { scope?: SearchScope; limit?: number; includeScore?: boolean },
): SdkSearchResultItem[];
export function isDottedIdentifierQuery(query: string | null | undefined): boolean;
export function mergeSearchResults(params: {
  docsResults: unknown[];
  sdkResults: unknown[];
  query?: string;
  maxSdkInAll?: number;
}): unknown[];
