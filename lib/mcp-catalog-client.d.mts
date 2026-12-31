import type {
  McpCatalogFilterIndex,
  McpCatalogFilterResult,
  McpCatalogFilterState,
} from "./mcp-catalog-filter.mjs";

export type McpOperationEffect =
  "READ" | "UNDOABLE_WRITE" | "HISTORY_CONTROL" | "EXTERNAL_SIDE_EFFECT" | "TRANSACTION_CONTROL";

export const MCP_OPERATION_EFFECTS: readonly McpOperationEffect[];

export interface McpCatalogClientStrings {
  toolsLabel: string;
  txEligibleBadge: string;
  txEligibleTitle: string;
  effectLabels: Record<McpOperationEffect, string>;
  filterRegionLabel: string;
  filterSearchLabel: string;
  filterSearchPlaceholder: string;
  filterClearSearchLabel: string;
  filterEffectLabel: string;
  filterTxOnlyLabel: string;
  filterResetLabel: string;
  filterResultsSummaryTemplate: string;
  filterEmptyTitle: string;
  filterEmptyDescription: string;
  filterEmptyToolsDescription: string;
  copyIdentifierLabelTemplate: string;
  copiedIdentifierStatusTemplate: string;
  copyFailedStatusTemplate: string;
}

export interface McpCatalogDomRowRef {
  el: HTMLElement;
  anchor: string;
}

export interface McpCatalogDomDomainRef {
  el: HTMLElement;
  domainId: string;
  total: number;
  countEl: HTMLElement | null;
  lastCountText: string;
}

export interface McpCatalogDomSectionRef {
  el: HTMLElement;
  key: string;
  countEl: HTMLElement | null;
  lastCountText: string;
}

export interface McpCatalogDomCache {
  toolRows: McpCatalogDomRowRef[];
  resourceRows: McpCatalogDomRowRef[];
  templateRows: McpCatalogDomRowRef[];
  promptRows: McpCatalogDomRowRef[];
  errorRows: McpCatalogDomRowRef[];
  domainGroups: McpCatalogDomDomainRef[];
  domainChips: McpCatalogDomDomainRef[];
  domainNav: HTMLElement | null;
  sections: McpCatalogDomSectionRef[];
}

export interface McpCopyDelegate {
  handleClick: (event: { target: EventTarget | null }) => Promise<boolean> | null;
  dispose: () => void;
}

export function isMcpCatalogPagePath(pagePath: string | null | undefined): boolean;

export function formatMcpTemplate(
  template: string,
  values: Record<string, string | number>,
): string;

export function formatMcpFilterResultsSummary(
  template: string,
  counts: {
    matchedTools: number;
    totalTools: number;
    matchedDomains: number;
    totalDomains: number;
  },
): string;

export function formatMcpCopyMessage(template: string, value: string): string;

export function filterMcpCatalog(
  index: McpCatalogFilterIndex,
  state?: McpCatalogFilterState,
): McpCatalogFilterResult;

export function isCatalogAnchorHidden(
  anchor: string,
  index: McpCatalogFilterIndex,
  filterResult: McpCatalogFilterResult,
): boolean;

export function buildMcpCatalogDomCache(root: HTMLElement): McpCatalogDomCache;

export function syncMcpCatalogDom(
  cache: McpCatalogDomCache,
  filterResult: McpCatalogFilterResult,
  toolsLabel: string,
): void;

export function createMcpCopyDelegate(options: {
  strings: Pick<
    McpCatalogClientStrings,
    "copyIdentifierLabelTemplate" | "copiedIdentifierStatusTemplate" | "copyFailedStatusTemplate"
  >;
  copyText: (value: string) => Promise<{ ok: boolean }>;
  announce: (message: string) => void;
  setTimer?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (timerId: ReturnType<typeof setTimeout>) => void;
  successResetMs?: number;
  errorResetMs?: number;
}): McpCopyDelegate;
