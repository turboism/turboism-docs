export declare const SEARCH_CACHE_CONTROL: string;
export declare const SEARCH_ERROR_CACHE_CONTROL: string;

export interface SearchEndpoint {
  GET: (request: Request) => Promise<Response> | Response;
}

export interface ChannelSearchHandlerOptions {
  createStableHandler: () => SearchEndpoint;
  createBetaHandler: () => SearchEndpoint;
}

export function applySearchCacheHeaders(response: Response): Response;

export function createChannelSearchHandler(
  options: ChannelSearchHandlerOptions,
): (request: Request) => Promise<Response>;
