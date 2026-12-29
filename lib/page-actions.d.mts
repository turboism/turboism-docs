import type { DocChannel } from "./channel-routing.mjs";

export declare const DOCS_GITHUB_REPO: string;
export declare const DOCS_GITHUB_BRANCH: string;
export declare const DOCS_GITHUB_BASE_URL: string;
export declare const DOCS_ISSUE_TEMPLATE: string;
export declare const DOCS_ISSUE_LABEL: string;

export declare function normalizeDocPagePath(pagePath: string): string;

export declare function resolveTrackedDocSourcePath(options: {
  channel: DocChannel;
  pagePath: string;
  repoRoot?: string;
}): string;

export declare function buildEditOnGithubUrl(
  repoPath: string,
  options?: {
    repo?: string;
    branch?: string;
  },
): string;

export declare function buildDocIssueUrl(options: {
  title: string;
  canonicalUrl: string;
  channelLabel: string;
  language: string;
  sourcePath: string;
  fallbackLanguage?: string | null;
  repo?: string;
}): string;

export declare function buildPageMarkdownPath(options: {
  language: string;
  channel: DocChannel;
  docSlug?: readonly string[];
}): string;

export declare function buildChannelLlmsPath(channel?: DocChannel): string;
