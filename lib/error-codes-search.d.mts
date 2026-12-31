import type { DocChannel } from "./channel-routing.mjs";
import type { ErrorCodeSearchResultItem } from "./search-scope.mjs";

export declare const DEFAULT_FUSED_ERROR_CODES_LIMIT: number;
export declare const DEFAULT_SCOPED_ERROR_CODES_LIMIT: number;

export interface PreparedErrorCodesSearchIndex {
  channel: DocChannel;
  sourceRef: string;
  entries: unknown[];
}

export function prepareErrorCodesSearchIndex(rawData: unknown): PreparedErrorCodesSearchIndex;

export function loadChannelErrorCodesIndex(channel?: DocChannel): PreparedErrorCodesSearchIndex;

export function buildErrorCodeResultUrl(params: {
  channel: DocChannel;
  locale?: string;
  anchor: string;
}): string;

export function searchErrorCodes(
  index: PreparedErrorCodesSearchIndex,
  query: string,
  options?: {
    locale?: string;
    limit?: number;
    includeScore?: boolean;
  },
): Array<ErrorCodeSearchResultItem & { _score?: number }>;

export function fuseErrorCodeSearchResults<T>(params: {
  mergedResults: T[];
  errorCodeResults: Array<ErrorCodeSearchResultItem & { _score?: number }>;
  query: string;
  maxErrorCodesInAll?: number;
}): Array<T | ErrorCodeSearchResultItem>;
