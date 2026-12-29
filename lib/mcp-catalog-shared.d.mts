import type { DocChannel } from "./channel-routing.mjs";
import type { Language } from "./i18n";

export interface LocalizedText {
  en: string;
  zh: string;
  ja: string;
  ko: string;
}

export type McpOperationEffect =
  "READ" | "UNDOABLE_WRITE" | "HISTORY_CONTROL" | "EXTERNAL_SIDE_EFFECT" | "TRANSACTION_CONTROL";

export interface McpCatalogDomain {
  id: string;
  anchor: string;
  label: LocalizedText;
  toolCount: number;
}

export interface McpCatalogTool {
  name: string;
  domain: string;
  anchor: string;
  effect: McpOperationEffect;
  readOnly: boolean;
  transactionEligible: boolean;
  description: LocalizedText;
  inputSummary: string;
  outputSummary: string;
}

export interface McpCatalogResource {
  uri: string;
  domain: string;
  anchor: string;
  description: LocalizedText;
}

export interface McpCatalogResourceTemplate {
  uriTemplate: string;
  domain: string;
  anchor: string;
  description: LocalizedText;
}

export interface McpCatalogPrompt {
  name: string;
  title: string;
  anchor: string;
  description: LocalizedText;
  arguments: string[];
}

export interface McpCatalogErrorCode {
  code: string;
  layer: "json-rpc" | "resource" | "tool";
  anchor: string;
  summary: LocalizedText;
  recovery: LocalizedText;
}

export interface McpCatalogData {
  format: string;
  channel: DocChannel;
  releaseVersion: string;
  pluginVersion: string;
  protocolVersion: string;
  source: {
    repo: string;
    ref: string;
    commit: string;
    commitShort: string;
    paths: string[];
  };
  counts: {
    tools: number;
    resources: number;
    templates: number;
    prompts: number;
    domains: number;
    errorCodes: number;
  };
  domains: McpCatalogDomain[];
  tools: McpCatalogTool[];
  resources: McpCatalogResource[];
  resourceTemplates: McpCatalogResourceTemplate[];
  prompts: McpCatalogPrompt[];
  errorCodes: McpCatalogErrorCode[];
}

export interface McpCatalogDomainGroup extends McpCatalogDomain {
  tools: McpCatalogTool[];
}

export const MCP_CATALOG_UI_STRINGS: Record<
  Language,
  {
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
    llmsTitle: string;
    llmsIntro: (releaseVersion: string, pluginVersion: string, protocolVersion: string) => string;
  }
>;

export function getMcpCatalogData(channel?: DocChannel): McpCatalogData;
export function getLocalizedText(localized: LocalizedText | string, locale?: Language): string;
export function groupMcpToolsByDomain(catalog: McpCatalogData): McpCatalogDomainGroup[];
export function renderMcpCatalogSummaryMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export function renderMcpCatalogReferenceMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export function buildMcpLlmsSummary(options?: {
  channel?: DocChannel;
  locale?: Language;
  baseUrl?: string;
}): string;
