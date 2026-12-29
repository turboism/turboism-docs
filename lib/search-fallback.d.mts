import type { DocChannel } from "./channel-routing.mjs";
import type { SearchScope } from "./search-scope.mjs";

export const DEFAULT_OPPOSITE_PROBE_DELAY_MS: number;
export const DEFAULT_CLIENT_SEARCH_CACHE_MAX_SIZE: number;

export interface OppositeChannelProbeResult<T = unknown> {
  status: "found" | "empty" | "error" | "aborted";
  targetChannel: DocChannel;
  hitCount: number;
  url?: string;
  results?: T[];
}

export interface SearchResultCache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  has(key: string): boolean;
  delete(key: string): boolean;
  clear(): void;
  keys(): MapIterator<string>;
  readonly size: number;
  readonly maxSize: number;
}

export interface ScopedSearchClient<T> {
  deps: [string, string | undefined, DocChannel, SearchScope | undefined, number];
  abort(): boolean;
  search(query: string): Promise<T[]>;
}

export function isAbortError(error: unknown): boolean;

export function createSearchResultCache<T>(maxSize?: number): SearchResultCache<T>;

export function createScopedSearchClient<T = unknown>(params: {
  api?: string;
  locale?: string;
  tag: DocChannel;
  scope?: SearchScope;
  retryCount: number;
  cache?: SearchResultCache<T[]>;
  fetchImpl?: typeof fetch;
  origin?: string;
}): ScopedSearchClient<T>;

export function getOppositeChannel(channel: DocChannel): DocChannel;

export function shouldProbeOppositeChannel(params: {
  open: boolean;
  query: string;
  isLoading: boolean;
  results: unknown;
  error?: unknown;
  activeChannel: string | undefined;
  scope?: SearchScope;
}): boolean;

export function buildOppositeChannelSearchUrl(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  scope?: SearchScope;
  origin?: string;
}): string;

export function probeOppositeChannel(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  scope?: SearchScope;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  origin?: string;
}): Promise<OppositeChannelProbeResult>;
