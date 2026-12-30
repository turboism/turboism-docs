import type { Language } from "./i18n";
import type {
  McpCatalogData,
  McpCatalogDomainGroup,
  McpOperationEffect,
} from "./mcp-catalog-shared.mjs";

export interface McpCatalogFilterDomain {
  id: string;
  anchor: string;
  total: number;
}

export interface McpCatalogFilterTool {
  anchor: string;
  domain: string;
  effect: McpOperationEffect;
  transactionEligible: boolean;
  searchText: string;
}

export interface McpCatalogFilterEntry {
  anchor: string;
  searchText: string;
}

export interface McpCatalogFilterIndex {
  domains: McpCatalogFilterDomain[];
  tools: McpCatalogFilterTool[];
  resources: McpCatalogFilterEntry[];
  resourceTemplates: McpCatalogFilterEntry[];
  prompts: McpCatalogFilterEntry[];
  errorCodes: McpCatalogFilterEntry[];
}

export interface McpCatalogFilterState {
  query?: string;
  effects?: readonly McpOperationEffect[];
  txOnly?: boolean;
}

export interface McpCatalogFilterResult {
  hasActiveFilter: boolean;
  hasQuery: boolean;
  hasToolFilter: boolean;
  visibleToolAnchors: Set<string>;
  visibleResourceAnchors: Set<string>;
  visibleTemplateAnchors: Set<string>;
  visiblePromptAnchors: Set<string>;
  visibleErrorAnchors: Set<string>;
  domainCounts: Map<string, number>;
  visibleDomainIds: Set<string>;
  matchedTools: number;
  totalTools: number;
  matchedDomains: number;
  totalDomains: number;
  matchedResources: number;
  totalResources: number;
  matchedTemplates: number;
  totalTemplates: number;
  matchedPrompts: number;
  totalPrompts: number;
  matchedErrors: number;
  totalErrors: number;
  totalMatched: number;
}

export function buildMcpCatalogFilterIndex(options: {
  catalog: McpCatalogData;
  groups: McpCatalogDomainGroup[];
  locale?: Language;
}): McpCatalogFilterIndex;

export function filterMcpCatalog(
  index: McpCatalogFilterIndex,
  state?: McpCatalogFilterState,
): McpCatalogFilterResult;

export function isCatalogAnchorHidden(
  anchor: string,
  index: McpCatalogFilterIndex,
  filterResult: McpCatalogFilterResult,
): boolean;
