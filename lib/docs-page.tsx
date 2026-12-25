import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ComponentType } from "react";
import type { MDXComponents } from "mdx/types";
import { DocsBody, DocsDescription, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { SidebarTrigger } from "fumadocs-ui/layouts/docs/slots/sidebar";
import { PanelLeft } from "lucide-react";
import { BetaPrereleaseBanner } from "@/components/beta-prerelease-banner";
import { ChannelSwitcher } from "@/components/channel-switcher";
import { DocsArticlePage } from "@/components/docs-article-page";
import { getMDXComponents } from "@/components/mdx";
import { TranslationFallbackCallout } from "@/components/translation-fallback-callout";
import { CHANNEL_BETA, CHANNEL_STABLE, type DocChannel } from "@/lib/channels";
import { getSourceByChannel, resolveChannelTargets } from "@/lib/source";
import { isLanguage } from "@/lib/i18n";
import { sidebarTriggerLabels } from "@/lib/layout.shared";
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

export function generateChannelStaticParams(channel: DocChannel) {
  return getSourceByChannel(channel)
    .generateParams()
    .map((params) => ({
      lang: params.lang,
      slug: params.slug ?? [],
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
  if (!page) return {};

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
  if (!page) notFound();

  const stableFallbackHref =
    channel === CHANNEL_BETA ? resolveChannelTargets(lang, docSlug)[CHANNEL_STABLE].href : null;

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

  return (
    <DocsArticlePage
      full={page.data.full}
      toc={page.data.toc}
      className="rounded-2xl border border-[var(--tb-border)] bg-white shadow-xs"
      tableOfContent={{
        container: { className: "border-s border-[var(--tb-border)] bg-[var(--tb-paper)]" },
      }}
    >
      {articleJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd }} />
      )}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <SidebarTrigger
          aria-label={sidebarTriggerLabels[lang]}
          className="flex size-11 items-center justify-center rounded-lg border border-[var(--tb-border)] bg-white text-[var(--tb-muted)] shadow-xs transition-colors hover:bg-[var(--tb-soft)] hover:text-[var(--tb-violet)] focus-visible:ring-2 focus-visible:ring-[var(--tb-violet)] focus-visible:ring-offset-2"
        >
          <PanelLeft className="size-5" aria-hidden="true" />
        </SidebarTrigger>
        <ChannelSwitcher variant="compact" language={lang} initialChannel={channel} />
      </div>
      {stableFallbackHref && (
        <BetaPrereleaseBanner language={lang} stableHref={stableFallbackHref} />
      )}
      {fallbackLanguage && <TranslationFallbackCallout language={fallbackLanguage} />}
      <DocsTitle className="text-[var(--tb-ink)]">{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody
        lang={fallbackLanguage ? "en" : lang}
        className="[&_a]:text-[var(--tb-violet)] [&_a:hover]:text-[var(--tb-deep)]"
      >
        <MDX
          components={getMDXComponents(undefined, {
            language: lang,
            channel,
            pagePath: page.path,
          })}
        />
      </DocsBody>
    </DocsArticlePage>
  );
}
