import type { DocChannel } from "./channel-routing.mjs";

export declare const LLM_CODING_CONTEXT_SLUG: string;

export interface ParsedLlmsMdxSlug {
  language: "en" | "zh" | "ja" | "ko";
  channel: DocChannel;
  docSlug: string[];
}

export interface LlmsStaticParamEntry {
  language: "en" | "zh" | "ja" | "ko";
  channel: DocChannel;
  docSlug?: readonly string[];
}

export interface LlmsIndexPageEntry {
  slugString: string;
  title: string;
  description: string;
  markdownUrl: string;
}

export interface LlmsFullPageEntry {
  slugString: string;
  formattedMarkdown: string;
}

export declare function parseLlmsMdxSlug(
  slug: readonly string[] | undefined,
): ParsedLlmsMdxSlug | null;

export declare function buildLlmsMdxStaticParams(
  entries: readonly LlmsStaticParamEntry[],
): Array<{ slug: string[] }>;

export interface CleanMarkdownOptions {
  channel?: DocChannel;
  language?: "en" | "zh" | "ja" | "ko";
  pagePath?: string;
}

export declare function cleanProcessedMarkdown(
  markdown: string,
  options?: CleanMarkdownOptions,
): string;

export declare function formatPageMarkdown(options: {
  title: string;
  description?: string;
  canonicalUrl: string;
  channelLabel?: string;
  sourcePath?: string;
  body: string;
  channel?: DocChannel;
  language?: "en" | "zh" | "ja" | "ko";
  pagePath?: string;
}): string;

export interface LlmsMcpSummaryMeta {
  releaseVersion: string;
  pluginVersion: string;
  protocolVersion: string;
  counts: {
    tools: number;
    resources: number;
    templates: number;
    prompts: number;
  };
}

export declare function buildLlmsIndex(options: {
  channel?: DocChannel;
  version?: string;
  stableVersion?: string;
  cubismRange: string;
  docsBaseUrl: string;
  pages: readonly LlmsIndexPageEntry[];
  mcpSummary?: LlmsMcpSummaryMeta;
}): string;

export declare function buildLlmsFull(options: {
  channel?: DocChannel;
  version?: string;
  stableVersion?: string;
  cubismRange: string;
  docsBaseUrl: string;
  pages: readonly LlmsFullPageEntry[];
}): string;
