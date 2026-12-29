import type { DocChannel } from "./channel-routing.mjs";
import type { Language } from "./i18n";
import type { McpSearchResultItem } from "./search-scope.mjs";

export declare const DEFAULT_FUSED_MCP_LIMIT: number;
export declare const DEFAULT_SCOPED_MCP_LIMIT: number;

export interface PreparedMcpCatalogIndex {
  channel: DocChannel;
  releaseVersion: string;
  pluginVersion: string;
  entries: unknown[];
}

export function prepareMcpCatalogIndex(rawIndex: unknown): PreparedMcpCatalogIndex;

export function loadChannelMcpCatalogIndex(
  channel: DocChannel,
  generatedDir?: string,
): Promise<PreparedMcpCatalogIndex>;

export function buildMcpResultUrl(options: {
  channel: DocChannel;
  locale?: Language | string;
  anchor: string;
}): string;

export function searchMcpCatalog(
  index: PreparedMcpCatalogIndex,
  query: string,
  options?: {
    locale?: Language | string;
    limit?: number;
    includeScore?: boolean;
  },
): Array<McpSearchResultItem & { _score?: number }>;

export function fuseMcpSearchResults(options: {
  mergedResults: unknown[];
  mcpResults: Array<McpSearchResultItem & { _score?: number }>;
  query: string;
  maxMcpInAll?: number;
}): unknown[];
