import type { Language } from "@/lib/i18n";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  type ChannelTarget,
  type ChannelTargets,
  type DocChannel,
} from "@/lib/channels";
import { betaSource } from "@/lib/source-beta";
import { stableSource } from "@/lib/source-stable";

export { betaSource, stableSource };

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

export function resolveChannelTargets(
  language: Language,
  docSlug: readonly string[],
): ChannelTargets {
  return {
    [CHANNEL_STABLE]: resolveChannelTarget(CHANNEL_STABLE, language, docSlug),
    [CHANNEL_BETA]: resolveChannelTarget(CHANNEL_BETA, language, docSlug),
  };
}

export function getChannelSlugs(channel: DocChannel, language: Language): string[] {
  const activeSource = getSourceByChannel(channel);
  return activeSource
    .getPages(language)
    .map((page) => page.slugs.join("/"))
    .filter((slug) => slug.length > 0);
}
