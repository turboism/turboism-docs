import { defineDocs } from "fumadocs-mdx/macro";
import { loader } from "fumadocs-core/source";
import { i18n, type Language } from "@/lib/i18n";
import type { DocChannel } from "@/lib/channels";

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
  return channel === "beta" ? betaSource : stableSource;
}

export function getChannelSlugs(channel: DocChannel, language: Language): string[] {
  const activeSource = getSourceByChannel(channel);
  return activeSource
    .getPages(language)
    .map((page) => page.slugs.join("/"))
    .filter((slug) => slug.length > 0);
}
