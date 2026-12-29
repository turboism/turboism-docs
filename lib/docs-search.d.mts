import type { DocChannel } from "./channel-routing.mjs";
import type { SearchEndpoint } from "./search-route.mjs";

export declare const DOCS_SEARCH_INDEX_SCHEMA_VERSION: number;

export interface DocsSearchQueryOptions {
  limit?: number;
  tag?: string | string[];
}

export interface DocsSearchResult {
  id: string;
  type: string;
  content: string;
  breadcrumbs?: string[];
  url: string;
}

export interface PrebuiltDocsSearchHandler extends SearchEndpoint {
  search: (query: string, options?: DocsSearchQueryOptions) => Promise<DocsSearchResult[]>;
}

export function restoreDocsSearchDatabase(
  payload: Record<string, unknown>,
  locale: string,
): unknown;

export function searchDocsDatabase(
  db: unknown,
  query: string,
  options?: DocsSearchQueryOptions,
): Promise<DocsSearchResult[]>;

export function createPrebuiltDocsSearchHandler(
  payload: Record<string, unknown>,
  locale: string,
): PrebuiltDocsSearchHandler;

export function loadChannelDocsSearchHandler(
  channel: DocChannel | string,
  locale: string,
  generatedDir?: string,
): Promise<PrebuiltDocsSearchHandler>;
