import type { DocChannel } from "./channel-routing.mjs";
import type { SearchScope } from "./sdk-symbol-search.mjs";

export declare const SEARCH_CACHE_CONTROL: string;
export declare const SEARCH_ERROR_CACHE_CONTROL: string;
export declare const DEFAULT_SEARCH_LOCALE: string;
export declare const SUPPORTED_SEARCH_LOCALES: readonly string[];

export interface DocsSearchOptions {
  locale?: string;
  limit?: number;
  tag?: string | string[];
}

export interface SearchEndpoint {
  GET?: (request: Request) => Promise<Response> | Response;
  search?: (query: string, options?: DocsSearchOptions) => Promise<unknown[]> | unknown[];
}

export interface SdkSymbolSearchRequest {
  channel: DocChannel;
  query: string;
  scope: SearchScope;
  limit: number;
  includeScore?: boolean;
}

export interface McpCatalogSearchRequest {
  channel: DocChannel;
  locale: string;
  query: string;
  limit: number;
  includeScore?: boolean;
}

export interface ErrorCodesSearchRequest {
  channel: DocChannel;
  locale: string;
  query: string;
  limit: number;
  includeScore?: boolean;
}

export interface ChannelSearchHandlerOptions {
  createStableHandler: (locale: string) => Promise<SearchEndpoint> | SearchEndpoint;
  createBetaHandler: (locale: string) => Promise<SearchEndpoint> | SearchEndpoint;
  searchSdkSymbols?: (params: SdkSymbolSearchRequest) => Promise<unknown[]> | unknown[];
  searchMcpCatalog?: (params: McpCatalogSearchRequest) => Promise<unknown[]> | unknown[];
  searchErrorCodes?: (params: ErrorCodesSearchRequest) => Promise<unknown[]> | unknown[];
  locales?: Iterable<string>;
  defaultLocale?: string;
}

export function normalizeSearchLocale(
  locale: string | null | undefined,
  supportedLocales?: Iterable<string>,
  defaultLocale?: string,
): string;

export function applySearchCacheHeaders(response: Response): Response;

export function createChannelSearchHandler(
  options: ChannelSearchHandlerOptions,
): (request: Request) => Promise<Response>;
