import type { Language } from "@/lib/i18n";

export type DocChannel = "stable" | "beta";

export interface ChannelTarget {
  href: string;
  isFallback: boolean;
}

export type ChannelTargets = Record<DocChannel, ChannelTarget>;

export declare const CHANNEL_STABLE: "stable";
export declare const CHANNEL_BETA: "beta";
export declare const DOC_CHANNELS: readonly [typeof CHANNEL_STABLE, typeof CHANNEL_BETA];
export declare const DOC_LANGUAGES: readonly Language[];

export function stripDocsBasePath(pathname: string): string;
export function getChannelFromSlug(slug: string[] | undefined): DocChannel;
export function stripChannelFromSlug(slug: string[] | undefined): string[];
export function extractDocSlugFromPathname(pathname: string): {
  channel: DocChannel;
  docSlug: string;
};
export function getChannelFromPathname(pathname: string): DocChannel;
export function resolveDocsLinkHref(options: {
  href: string | undefined;
  language: Language;
  channel: DocChannel;
  pagePath: string;
}): string | undefined;
export function buildChannelTarget(options: {
  language: Language;
  targetChannel: DocChannel;
  currentDocSlug: string;
  targetChannelSlugs: ReadonlySet<string> | readonly string[];
}): { href: string; isFallback: boolean };
export function buildChannelTargetsFromMissingSlugs(options: {
  language: Language;
  activeChannel: DocChannel;
  currentDocSlug: string;
  missingTargetSlugs: ReadonlySet<string> | readonly string[];
}): ChannelTargets;
