import type { Language } from "./i18n";
import type { McpCatalogClientStrings, McpOperationEffect } from "./mcp-catalog-client.mjs";

export type { McpCatalogClientStrings, McpOperationEffect };

export const MCP_OPERATION_EFFECTS: readonly McpOperationEffect[];

export interface McpCatalogUiStrings {
  summaryHeading: string;
  releaseLabel: string;
  pluginVersionLabel: string;
  protocolLabel: string;
  toolsLabel: string;
  resourcesLabel: string;
  templatesLabel: string;
  promptsLabel: string;
  domainsLabel: string;
  jumpToLabel: string;
  toolsSection: string;
  resourcesSection: string;
  templatesSection: string;
  promptsSection: string;
  errorsSection: string;
  colTool: string;
  colEffect: string;
  colDescription: string;
  colSchema: string;
  colUri: string;
  colUriTemplate: string;
  colPrompt: string;
  colErrorCode: string;
  colLayer: string;
  colRecovery: string;
  txEligibleBadge: string;
  txEligibleTitle: string;
  inputPrefix: string;
  outputPrefix: string;
  effectLabels: Record<McpOperationEffect, string>;
  layerLabels: Record<string, string>;
  filterRegionLabel: string;
  filterSearchLabel: string;
  filterSearchPlaceholder: string;
  filterClearSearchLabel: string;
  filterEffectLabel: string;
  filterTxOnlyLabel: string;
  filterResetLabel: string;
  filterResultsSummary: (
    matchedTools: number,
    totalTools: number,
    matchedDomains: number,
    totalDomains: number,
  ) => string;
  filterEmptyTitle: string;
  filterEmptyDescription: string;
  filterEmptyToolsDescription: string;
  copyIdentifierLabel: (value: string) => string;
  copiedIdentifierStatus: (value: string) => string;
  copyFailedStatus: (value: string) => string;
  llmsTitle: string;
  llmsIntro: (releaseVersion: string, pluginVersion: string, protocolVersion: string) => string;
}

export const MCP_CATALOG_UI_STRINGS: Record<Language, McpCatalogUiStrings>;

export function buildMcpCatalogClientStrings(locale?: Language): McpCatalogClientStrings;
