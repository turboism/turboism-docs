import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";

export const DOCS_GITHUB_REPO = "turboism/turboism-docs";
export const DOCS_GITHUB_BRANCH = "main";
export const DOCS_GITHUB_BASE_URL = `https://github.com/${DOCS_GITHUB_REPO}`;
export const DOCS_ISSUE_TEMPLATE = "documentation-feedback.md";
export const DOCS_ISSUE_LABEL = "documentation";

const STABLE_CONTENT_PREFIX = "content/docs/stable";
const BETA_CONTENT_PREFIX = "content/docs/beta";

/**
 * Normalizes a Fumadocs `page.path` into a safe POSIX relative path.
 * Rejects path traversal attempts.
 */
export function normalizeDocPagePath(pagePath) {
  const normalized = String(pagePath ?? "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .trim();

  if (!normalized) {
    throw new Error("Document page path must not be empty.");
  }

  const segments = normalized.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error(`Invalid document page path: ${pagePath}`);
  }

  return segments.join("/");
}

/**
 * Resolves the real Git-tracked `.mdx` path in `turboism/turboism-docs` for a rendered page.
 *
 * - Stable always maps to `content/docs/stable/<pagePath>`.
 * - Beta maps to `content/docs/beta/<pagePath>` when that overlay file exists on disk,
 *   otherwise falls back to its inherited base `content/docs/stable/<pagePath>`.
 * - Never returns the gitignored build output directory `content/docs/.channels/beta/`.
 */
export function resolveTrackedDocSourcePath({ channel, pagePath, repoRoot }) {
  const normalizedPath = normalizeDocPagePath(pagePath);

  if (channel === CHANNEL_BETA) {
    const betaOverlayRelative = `${BETA_CONTENT_PREFIX}/${normalizedPath}`;
    const betaOverlayAbsolute =
      repoRoot !== undefined
        ? path.join(/*turbopackIgnore: true*/ repoRoot, "content", "docs", "beta", normalizedPath)
        : path.join(process.cwd(), "content", "docs", "beta", normalizedPath);
    if (existsSync(betaOverlayAbsolute) && statSync(betaOverlayAbsolute).isFile()) {
      return betaOverlayRelative;
    }
    return `${STABLE_CONTENT_PREFIX}/${normalizedPath}`;
  }

  if (channel === CHANNEL_STABLE) {
    return `${STABLE_CONTENT_PREFIX}/${normalizedPath}`;
  }

  throw new Error(`Unsupported documentation channel: ${channel}`);
}

/** Builds the GitHub edit URL for a tracked repository file path. */
export function buildEditOnGithubUrl(
  repoPath,
  { repo = DOCS_GITHUB_REPO, branch = DOCS_GITHUB_BRANCH } = {},
) {
  const encodedPath = normalizeDocPagePath(repoPath)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://github.com/${repo}/edit/${encodeURIComponent(branch)}/${encodedPath}`;
}

/**
 * Builds the prefilled GitHub Issue URL for reporting a documentation problem.
 */
export function buildDocIssueUrl({
  title,
  canonicalUrl,
  channelLabel,
  language,
  sourcePath,
  fallbackLanguage = null,
  repo = DOCS_GITHUB_REPO,
}) {
  const normalizedSource = normalizeDocPagePath(sourcePath);
  const languageNote = fallbackLanguage
    ? `${language} (rendered from English fallback)`
    : `${language}`;

  const bodyLines = [
    "## Page",
    "",
    `- Title: ${title}`,
    `- URL: ${canonicalUrl}`,
    `- Channel: ${channelLabel}`,
    `- Language: ${languageNote}`,
    `- Source file: \`${normalizedSource}\``,
    "",
    "## Feedback",
    "",
    "Describe what should change and, where possible, suggest a source or corrected wording.",
  ];

  const params = new URLSearchParams({
    template: DOCS_ISSUE_TEMPLATE,
    labels: DOCS_ISSUE_LABEL,
    title: `Docs: ${title}`,
    body: bodyLines.join("\n"),
  });

  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

/**
 * Builds the basePath-relative `.mdx` route path for a given locale, channel, and doc slug.
 * Example: `("en", "stable", ["use", "overview"])` -> `"/en/use/overview.mdx"`.
 * Root pages resolve to `"/en/index.mdx"` or `"/en/beta/index.mdx"`.
 */
export function buildPageMarkdownPath({ language, channel, docSlug = [] }) {
  const segments = (Array.isArray(docSlug) ? docSlug : []).filter(Boolean);
  const prefix = channel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  if (segments.length === 0) {
    return `${prefix}/index.mdx`;
  }
  return `${prefix}/${segments.join("/")}.mdx`;
}

/**
 * Builds the basePath-relative `llms.txt` index path for the active documentation channel.
 * Stable resolves to `"/llms.txt"`; Beta resolves to `"/beta/llms.txt"`.
 */
export function buildChannelLlmsPath(channel = CHANNEL_STABLE) {
  return channel === CHANNEL_BETA ? `/${CHANNEL_BETA}/llms.txt` : "/llms.txt";
}
