export declare const SEARCH_CACHE_CONTROL: string;
export declare const SEARCH_ERROR_CACHE_CONTROL: string;
export declare const DEFAULT_SEARCH_LOCALE: string;
export declare const SUPPORTED_SEARCH_LOCALES: readonly string[];

export interface SearchEndpoint {
  GET: (request: Request) => Promise<Response> | Response;
}

export interface ChannelSearchHandlerOptions {
  createStableHandler: (locale: string) => Promise<SearchEndpoint> | SearchEndpoint;
  createBetaHandler: (locale: string) => Promise<SearchEndpoint> | SearchEndpoint;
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
