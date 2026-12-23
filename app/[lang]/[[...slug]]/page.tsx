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
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  buildChannelTarget,
  getChannelFromSlug,
  stripChannelFromSlug,
} from "@/lib/channels";
import { betaSource, getChannelSlugs, getSourceByChannel, stableSource } from "@/lib/source";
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

export function generateStaticParams() {
  const stableParams = stableSource.generateParams().map((params) => ({
    lang: params.lang,
    slug: params.slug ?? [],
  }));

  const betaParams = betaSource.generateParams().map((params) => ({
    lang: params.lang,
    slug: [CHANNEL_BETA, ...(params.slug ?? [])],
  }));

  return [...stableParams, ...betaParams];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug?: string[] }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLanguage(lang)) return {};

  const channel = getChannelFromSlug(slug);
  const docSlug = stripChannelFromSlug(slug);
  const activeSource = getSourceByChannel(channel);
  const page = activeSource.getPage(docSlug, lang);
  if (!page) return {};

  const canonicalPath = `${DOCS_BASE_PATH}${page.url}`;
  const canonicalUrl = `${DOCS_BASE_URL}${page.url}`;
  const description = page.data.description || DEFAULT_DESCRIPTION;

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
      languages: buildLocaleAlternates(slug ?? []),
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

export default async function DocumentationPage({
  params,
}: {
  params: Promise<{ lang: string; slug?: string[] }>;
}) {
  const { lang, slug } = await params;
  if (!isLanguage(lang)) notFound();

  const channel = getChannelFromSlug(slug);
  const docSlug = stripChannelFromSlug(slug);
  const activeSource = getSourceByChannel(channel);
  const page = activeSource.getPage(docSlug, lang);
  if (!page) notFound();

  const stableSlugs = getChannelSlugs(CHANNEL_STABLE, lang);
  const betaSlugs = getChannelSlugs(CHANNEL_BETA, lang);

  const stableTarget =
    channel === CHANNEL_BETA
      ? buildChannelTarget({
          language: lang,
          targetChannel: CHANNEL_STABLE,
          currentDocSlug: docSlug.join("/"),
          targetChannelSlugs: stableSlugs,
        })
      : null;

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

  return (
    <DocsArticlePage
      full={page.data.full}
      toc={page.data.toc}
      className="rounded-3xl border border-slate-200/70 bg-white/70 shadow-sm backdrop-blur-md"
      tableOfContent={{
        container: { className: "border-s border-slate-200/60 bg-white/50 backdrop-blur-md" },
      }}
    >
      {articleJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd }} />
      )}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <SidebarTrigger
          aria-label={sidebarTriggerLabels[lang]}
          className="flex size-11 items-center justify-center rounded-lg border border-slate-200/70 bg-white/70 text-slate-600 shadow-sm backdrop-blur-md transition-colors hover:bg-white/90 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[var(--tb-violet)] focus-visible:ring-offset-2"
        >
          <PanelLeft className="size-5" aria-hidden="true" />
        </SidebarTrigger>
        <ChannelSwitcher
          variant="compact"
          language={lang}
          initialChannel={channel}
          stableSlugs={stableSlugs}
          betaSlugs={betaSlugs}
        />
      </div>
      {channel === CHANNEL_BETA && stableTarget && (
        <BetaPrereleaseBanner language={lang} stableHref={stableTarget.href} />
      )}
      {lang === "ko" && !/\.ko\.mdx?$/.test(page.path) && (
        <p role="note" data-language-fallback="en" lang="ko">
          이 문서의 한국어 번역은 아직 제공되지 않아 영어 원문을 표시합니다.
        </p>
      )}
      <DocsTitle className="text-blue-600">{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody
        lang={lang === "ko" && !/\.ko\.mdx?$/.test(page.path) ? "en" : lang}
        className="[&_a]:text-blue-600"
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
