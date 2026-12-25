import { cache } from "react";
import { defineDocs } from "fumadocs-mdx/macro";
import { loader } from "fumadocs-core/source";
import { i18n, type Language } from "@/lib/i18n";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  type ChannelTarget,
  type ChannelTargets,
  type DocChannel,
} from "@/lib/channels";

const stableDocs = defineDocs({
  dir: "content/docs/stable",
});

const betaDocs = defineDocs({
  dir: "content/docs/.channels/beta",
});

export const stableSource = loader({
  baseUrl: "/",
  i18n,
  source: stableDocs.toFumadocsSource(),
});

export const betaSource = loader({
  baseUrl: "/beta",
  i18n,
  source: betaDocs.toFumadocsSource(),
});

export const source = stableSource;

export function getSourceByChannel(channel: DocChannel) {
  return channel === CHANNEL_BETA ? betaSource : stableSource;
}

function resolveChannelTarget(
  targetChannel: DocChannel,
  language: Language,
  docSlug: readonly string[],
): ChannelTarget {
  const rootHref = targetChannel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  const normalizedSlug = docSlug.filter(Boolean).join("/");
  if (!normalizedSlug) {
    return { href: rootHref, isFallback: false };
  }

  const targetSource = getSourceByChannel(targetChannel);
  if (targetSource.getPage([...docSlug], language)) {
    return {
      href: `${rootHref}/${normalizedSlug}`,
      isFallback: false,
    };
  }

  return { href: rootHref, isFallback: true };
}

const resolveChannelTargetsCached = cache(
  (language: Language, normalizedSlug: string): ChannelTargets => {
    const docSlug = normalizedSlug ? normalizedSlug.split("/") : [];
    return {
      [CHANNEL_STABLE]: resolveChannelTarget(CHANNEL_STABLE, language, docSlug),
      [CHANNEL_BETA]: resolveChannelTarget(CHANNEL_BETA, language, docSlug),
    };
  },
);

export function resolveChannelTargets(
  language: Language,
  docSlug: readonly string[],
): ChannelTargets {
  const normalizedSlug = docSlug.filter(Boolean).join("/");
  return resolveChannelTargetsCached(language, normalizedSlug);
}

export function getChannelSlugs(channel: DocChannel, language: Language): string[] {
  const activeSource = getSourceByChannel(channel);
  return activeSource
    .getPages(language)
    .map((page) => page.slugs.join("/"))
    .filter((slug) => slug.length > 0);
}

/**
 * Returns the compact cross-channel diff: slugs present in `channel` that do not exist
 * in the opposite channel for `language`.
 */
export const getMissingChannelSlugs = cache((channel: DocChannel, language: Language): string[] => {
  const otherChannel = channel === CHANNEL_BETA ? CHANNEL_STABLE : CHANNEL_BETA;
  const otherSlugSet = new Set(getChannelSlugs(otherChannel, language));
  return getChannelSlugs(channel, language).filter((slug) => !otherSlugSet.has(slug));
});
