import {
  CHANNEL_BETA,
  CHANNEL_MANIFEST,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  type DocChannel,
} from "@/lib/channels";
import { languages, type Language } from "@/lib/i18n";
import {
  buildLlmsFull,
  buildLlmsIndex,
  buildLlmsMdxStaticParams,
  formatPageMarkdown,
  type LlmsFullPageEntry,
  type LlmsIndexPageEntry,
  type LlmsStaticParamEntry,
} from "@/lib/llms-format.mjs";
import { buildMcpLlmsSummary, getMcpCatalogData } from "@/lib/mcp-catalog-shared.mjs";
import { buildPageMarkdownPath, resolveTrackedDocSourcePath } from "@/lib/page-actions.mjs";
import { DEFAULT_DESCRIPTION, DOCS_BASE_URL, SITE_ORIGIN } from "@/lib/seo";
import { getSourceByChannel, stableSource } from "@/lib/source";

type DocsPageEntry = NonNullable<ReturnType<typeof stableSource.getPage>>;

export function generateLlmsMdxStaticParams(): Array<{ slug: string[] }> {
  const entries: LlmsStaticParamEntry[] = [];

  for (const channel of DOC_CHANNELS) {
    const activeSource = getSourceByChannel(channel);
    for (const language of languages) {
      for (const page of activeSource.getPages(language)) {
        entries.push({
          channel,
          language,
          docSlug: page.slugs,
        });
      }
    }
  }

  return buildLlmsMdxStaticParams(entries);
}

async function readPageProcessedBody(page: DocsPageEntry): Promise<string> {
  try {
    return await page.data.getText("processed");
  } catch {
    return await page.data.getText("raw");
  }
}

export async function renderDocPageMarkdown(
  channel: DocChannel,
  language: Language,
  docSlug: readonly string[],
): Promise<string | null> {
  const activeSource = getSourceByChannel(channel);
  const page = activeSource.getPage([...docSlug], language);
  if (!page) return null;

  const channelMeta = CHANNEL_MANIFEST.channels[channel];
  const sourcePath = resolveTrackedDocSourcePath({
    channel,
    pagePath: page.path,
  });
  const canonicalUrl = `${DOCS_BASE_URL}${page.url}`;
  const body = await readPageProcessedBody(page);

  return formatPageMarkdown({
    title: page.data.title,
    description: page.data.description,
    canonicalUrl,
    channelLabel: channelMeta.label,
    sourcePath,
    body,
    channel,
    language,
    pagePath: page.path,
  });
}

export function generateLlmsIndex(
  channel: DocChannel = CHANNEL_STABLE,
  language: Language = "en",
): string {
  const channelMeta = CHANNEL_MANIFEST.channels[channel];
  const activeSource = getSourceByChannel(channel);
  const mcpCatalog = getMcpCatalogData(channel);
  const pages: LlmsIndexPageEntry[] = activeSource.getPages(language).map((page) => {
    const markdownPath = buildPageMarkdownPath({
      language,
      channel,
      docSlug: page.slugs,
    });
    return {
      slugString: page.slugs.join("/"),
      title: page.data.title,
      description: page.data.description || DEFAULT_DESCRIPTION,
      markdownUrl: `${DOCS_BASE_URL}${markdownPath}`,
    };
  });

  return buildLlmsIndex({
    channel,
    version: channelMeta.version,
    cubismRange: channelMeta.cubismRange,
    docsBaseUrl: DOCS_BASE_URL,
    pages,
    mcpSummary: {
      releaseVersion: mcpCatalog.releaseVersion,
      pluginVersion: mcpCatalog.pluginVersion,
      protocolVersion: mcpCatalog.protocolVersion,
      counts: mcpCatalog.counts,
    },
  });
}

export async function generateLlmsFull(
  channel: DocChannel = CHANNEL_STABLE,
  language: Language = "en",
): Promise<string> {
  const channelMeta = CHANNEL_MANIFEST.channels[channel];
  const activeSource = getSourceByChannel(channel);
  const channelPages = activeSource.getPages(language);

  const entries: LlmsFullPageEntry[] = await Promise.all(
    channelPages.map(async (page) => {
      const sourcePath = resolveTrackedDocSourcePath({
        channel,
        pagePath: page.path,
      });
      const body = await readPageProcessedBody(page);
      const formattedMarkdown = formatPageMarkdown({
        title: page.data.title,
        description: page.data.description,
        canonicalUrl: `${DOCS_BASE_URL}${page.url}`,
        channelLabel: channelMeta.label,
        sourcePath,
        body,
        channel,
        language,
        pagePath: page.path,
      });
      return {
        slugString: page.slugs.join("/"),
        formattedMarkdown,
      };
    }),
  );

  return buildLlmsFull({
    channel,
    version: channelMeta.version,
    cubismRange: channelMeta.cubismRange,
    docsBaseUrl: DOCS_BASE_URL,
    pages: entries,
  });
}

export function generateMcpLlmsSummary(
  channel: DocChannel = CHANNEL_STABLE,
  language: Language = "en",
): string {
  return buildMcpLlmsSummary({
    channel,
    locale: language,
    baseUrl: SITE_ORIGIN,
  });
}

export function generateStableLlmsIndex(): string {
  return generateLlmsIndex(CHANNEL_STABLE, "en");
}

export async function generateStableLlmsFull(): Promise<string> {
  return generateLlmsFull(CHANNEL_STABLE, "en");
}

export function getMarkdownResponseHeaders(channel: DocChannel): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "text/markdown; charset=utf-8",
    "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
  };
  if (channel === CHANNEL_BETA) {
    headers["X-Robots-Tag"] = "noindex, nofollow";
  }
  return headers;
}
