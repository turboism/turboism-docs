import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ComponentProps, ComponentType } from "react";
import type { MDXComponents } from "mdx/types";
import { DocsBody, DocsDescription, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { SidebarTrigger } from "fumadocs-ui/layouts/docs/slots/sidebar";
import { PanelLeft } from "lucide-react";
import { BetaPrereleaseBanner } from "@/components/beta-prerelease-banner";
import { ChannelSwitcher } from "@/components/channel-switcher";
import { CrossChannelRecovery } from "@/components/cross-channel-recovery";
import { DocsArticlePage } from "@/components/docs-article-page";
import { DocsPageActions } from "@/components/docs-page-actions";
import { getMDXComponents } from "@/components/mdx";
import { OpenSearchButton } from "@/components/open-search-button";
import { TranslationFallbackCallout } from "@/components/translation-fallback-callout";
import { CHANNEL_BETA, CHANNEL_MANIFEST, CHANNEL_STABLE, type DocChannel } from "@/lib/channels";
import { getSourceByChannel, resolveChannelTargets } from "@/lib/source";
import { isLanguage, type Language } from "@/lib/i18n";
import { mergeKeyboardShortcutsToc } from "@/lib/keyboard-shortcuts-data.mjs";
import {
  channelUiLabels,
  pageActionLabels,
  searchTriggerLabels,
  sidebarTriggerLabels,
} from "@/lib/layout.shared";
import {
  buildDocIssueUrl,
  buildPageMarkdownPath,
  resolveTrackedDocSourcePath,
} from "@/lib/page-actions.mjs";
import { isMcpCatalogPagePath } from "@/lib/mcp-catalog-client.mjs";
import {
  DEFAULT_DESCRIPTION,
  DOCS_BASE_PATH,
  DOCS_BASE_URL,
  OG_LOCALE_BY_LANGUAGE,
  SITE_NAME,
  buildDocArticleJsonLd,
  buildLocaleAlternates,
} from "@/lib/seo";

export interface DocsPageParams {
  lang: string;
  slug?: string[];
}

function getOppositeChannel(channel: DocChannel): DocChannel {
  return channel === CHANNEL_BETA ? CHANNEL_STABLE : CHANNEL_BETA;
}

function DocsMobileControlBar({
  lang,
  channel,
  hideFallbackNotice = false,
}: {
  lang: Language;
  channel: DocChannel;
  hideFallbackNotice?: boolean;
}) {
  return (
    <div data-docs-mobile-controls="" className="flex items-start justify-between gap-2 md:hidden">
      <div className="flex shrink-0 items-center gap-2">
        <SidebarTrigger
          aria-label={sidebarTriggerLabels[lang]}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--tb-border)] bg-white text-[var(--tb-muted)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)] hover:text-[var(--tb-violet)] focus-visible:ring-2 focus-visible:ring-[var(--tb-violet)] focus-visible:ring-offset-2"
        >
          <PanelLeft className="size-5" aria-hidden="true" />
        </SidebarTrigger>
        <OpenSearchButton variant="compact" label={searchTriggerLabels[lang]} />
      </div>
      <ChannelSwitcher
        variant="compact"
        language={lang}
        initialChannel={channel}
        hideFallbackNotice={hideFallbackNotice}
      />
    </div>
  );
}

export function generateChannelStaticParams(channel: DocChannel): DocsPageParams[];
export function generateChannelStaticParams(
  channel: DocChannel,
  locale: Language,
): { slug: string[] }[];
export function generateChannelStaticParams(
  channel: DocChannel,
  locale?: Language,
): DocsPageParams[] | { slug: string[] }[] {
  const params = getSourceByChannel(channel).generateParams();
  if (locale) {
    return params
      .filter((entry) => entry.lang === locale)
      .map((entry) => ({
        slug: entry.slug ?? [],
      }));
  }
  return params
    .filter((entry) => entry.lang !== "zh" && entry.lang !== "ja")
    .map((entry) => ({
      lang: entry.lang,
      slug: entry.slug ?? [],
    }));
}

export async function generateChannelPageMetadata(
  channel: DocChannel,
  params: Promise<DocsPageParams>,
): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLanguage(lang)) return {};

  const docSlug = slug ?? [];
  const activeSource = getSourceByChannel(channel);
  const page = activeSource.getPage(docSlug, lang);
  if (!page) {
    const otherChannel = getOppositeChannel(channel);
    const channelTargets = resolveChannelTargets(lang, docSlug);
    const otherTarget = channelTargets[otherChannel];
    const otherPage = !otherTarget.isFallback
      ? getSourceByChannel(otherChannel).getPage(docSlug, lang)
      : undefined;
    if (!otherPage) return {};

    const labels = channelUiLabels[lang];
    const isTargetBeta = otherChannel === CHANNEL_BETA;
    const channelTitle = isTargetBeta ? labels.recoveryTitleToBeta : labels.recoveryTitleToStable;
    const channelBody = isTargetBeta ? labels.recoveryBodyToBeta : labels.recoveryBodyToStable;

    return {
      title: `${otherPage.data.title} — ${channelTitle}`,
      description: channelBody,
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const canonicalPath = `${DOCS_BASE_PATH}${page.url}`;
  const canonicalUrl = `${DOCS_BASE_URL}${page.url}`;
  const description = page.data.description || DEFAULT_DESCRIPTION;
  const alternatesSlug = channel === CHANNEL_BETA ? [CHANNEL_BETA, ...docSlug] : docSlug;

  return {
    title: page.data.title,
    description,
    ...(channel === CHANNEL_BETA
      ? {
          robots: {
            index: false,
            follow: false,
          },
        }
      : {}),
    alternates: {
      canonical: canonicalPath,
      languages: buildLocaleAlternates(alternatesSlug),
    },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: OG_LOCALE_BY_LANGUAGE[lang],
      title: `${page.data.title} · ${SITE_NAME}`,
      description,
      url: canonicalUrl,
    },
    twitter: {
      card: "summary",
      title: `${page.data.title} · ${SITE_NAME}`,
      description,
    },
  };
}

export async function DocsChannelPage({
  channel,
  params,
}: {
  channel: DocChannel;
  params: Promise<DocsPageParams>;
}) {
  const { lang, slug } = await params;
  if (!isLanguage(lang)) notFound();

  const docSlug = slug ?? [];
  const activeSource = getSourceByChannel(channel);
  const page = activeSource.getPage(docSlug, lang);
  if (!page) {
    const otherChannel = getOppositeChannel(channel);
    const channelTargets = resolveChannelTargets(lang, docSlug);
    const otherTarget = channelTargets[otherChannel];
    const otherPage = !otherTarget.isFallback
      ? getSourceByChannel(otherChannel).getPage(docSlug, lang)
      : undefined;
    if (!otherPage) notFound();

    return (
      <DocsArticlePage
        toc={[]}
        className="rounded-2xl border border-[var(--tb-border)] bg-white shadow-xs"
        tableOfContent={{
          container: { className: "border-s border-[var(--tb-border)] bg-[var(--tb-paper)]" },
        }}
      >
        <DocsMobileControlBar lang={lang} channel={channel} />
        <CrossChannelRecovery
          language={lang}
          activeChannel={channel}
          targetChannel={otherChannel}
          targetTitle={otherPage.data.title}
          targetDescription={otherPage.data.description}
          targetHref={otherTarget.href}
          currentChannelHomeHref={channelTargets[channel].href}
        />
      </DocsArticlePage>
    );
  }

  const stableTarget =
    channel === CHANNEL_BETA ? resolveChannelTargets(lang, docSlug)[CHANNEL_STABLE] : null;

  const MDX = page.data._exports.default as ComponentType<{
    components?: MDXComponents;
  }>;
  const articleJsonLd =
    channel === CHANNEL_STABLE
      ? JSON.stringify(
          buildDocArticleJsonLd({
            title: page.data.title,
            description: page.data.description,
            url: `${DOCS_BASE_URL}${page.url}`,
            lang,
          }),
        )
      : null;

  const fallbackLanguage =
    lang !== "en" && !new RegExp(`\\.${lang}\\.mdx?$`).test(page.path) ? lang : null;
  const canonicalUrl = `${DOCS_BASE_URL}${page.url}`;
  const trackedSourcePath = resolveTrackedDocSourcePath({
    channel,
    pagePath: page.path,
  });
  const issueUrl = buildDocIssueUrl({
    title: page.data.title,
    canonicalUrl,
    channelLabel: CHANNEL_MANIFEST.channels[channel].label,
    language: lang,
    sourcePath: trackedSourcePath,
    fallbackLanguage,
  });
  const markdownUrl = `${DOCS_BASE_PATH}${buildPageMarkdownPath({
    language: lang,
    channel,
    docSlug,
  })}`;
  const toc =
    docSlug.join("/") === "reference/keyboard-shortcuts"
      ? mergeKeyboardShortcutsToc(page.data.toc, lang, channel)
      : page.data.toc;

  let routeMdxComponents: MDXComponents | undefined;
  if (isMcpCatalogPagePath(page.path)) {
    const { McpCatalogReference, McpCatalogSummary } = await import("@/components/mcp-catalog");
    routeMdxComponents = {
      ...routeMdxComponents,
      McpCatalogSummary: (props: ComponentProps<typeof McpCatalogSummary>) => (
        <McpCatalogSummary channel={channel} locale={lang} {...props} />
      ),
      McpCatalogReference: (props: ComponentProps<typeof McpCatalogReference>) => (
        <McpCatalogReference channel={channel} locale={lang} {...props} />
      ),
    };
  }
  if (docSlug.join("/") === "reference/keyboard-shortcuts") {
    const { KeyboardShortcutsReference } =
      await import("@/components/keyboard-shortcuts-reference");
    routeMdxComponents = {
      ...routeMdxComponents,
      KeyboardShortcutsReference: (props: ComponentProps<typeof KeyboardShortcutsReference>) => (
        <KeyboardShortcutsReference channel={channel} locale={lang} {...props} />
      ),
    };
  }
  if (docSlug.join("/") === "reference/error-codes") {
    const { ErrorCodesInteractive } = await import("@/components/error-codes");
    routeMdxComponents = {
      ...routeMdxComponents,
      ErrorCodesInteractive: (props: ComponentProps<typeof ErrorCodesInteractive>) => (
        <ErrorCodesInteractive channel={channel} locale={lang} {...props} />
      ),
    };
  }

  return (
    <DocsArticlePage
      full={page.data.full}
      toc={toc}
      className="rounded-2xl border border-[var(--tb-border)] bg-white shadow-xs"
      tableOfContent={{
        container: { className: "border-s border-[var(--tb-border)] bg-[var(--tb-paper)]" },
      }}
    >
      {articleJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd }} />
      )}
      <DocsMobileControlBar
        lang={lang}
        channel={channel}
        hideFallbackNotice={Boolean(stableTarget)}
      />
      {stableTarget && (
        <BetaPrereleaseBanner
          language={lang}
          stableHref={stableTarget.href}
          isFallback={stableTarget.isFallback}
        />
      )}
      {fallbackLanguage && <TranslationFallbackCallout language={fallbackLanguage} />}
      <div className="mb-4 border-b border-[var(--tb-border)]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <DocsTitle className="text-[var(--tb-ink)]">{page.data.title}</DocsTitle>
          <DocsPageActions
            markdownUrl={markdownUrl}
            issueUrl={issueUrl}
            labels={pageActionLabels[lang]}
          />
        </div>
        <DocsDescription>{page.data.description}</DocsDescription>
      </div>
      <DocsBody
        lang={fallbackLanguage ? "en" : lang}
        className="[&_a]:text-[var(--tb-violet)] [&_a:hover]:text-[var(--tb-deep)]"
      >
        <MDX
          components={getMDXComponents(routeMdxComponents, {
            language: lang,
            channel,
            pagePath: page.path,
          })}
        />
      </DocsBody>
    </DocsArticlePage>
  );
}
