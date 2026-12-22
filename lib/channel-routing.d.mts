import type { Language } from "@/lib/i18n";

export type DocChannel = "stable" | "beta";

export declare const CHANNEL_STABLE: "stable";
export declare const CHANNEL_BETA: "beta";
export declare const DOC_CHANNELS: readonly [typeof CHANNEL_STABLE, typeof CHANNEL_BETA];

export function stripDocsBasePath(pathname: string): string;
export function getChannelFromSlug(slug: string[] | undefined): DocChannel;
export function stripChannelFromSlug(slug: string[] | undefined): string[];
export function extractDocSlugFromPathname(pathname: string): {
  channel: DocChannel;
  docSlug: string;
};
export function getChannelFromPathname(pathname: string): DocChannel;
export function isDocsHomePathname(pathname: string): boolean;
export function buildAudienceHref(
  language: Language,
  channel: DocChannel,
  subPath: string,
): string;
export function buildChannelTarget(options: {
  language: Language;
  targetChannel: DocChannel;
  currentDocSlug: string;
  targetChannelSlugs: ReadonlySet<string> | readonly string[];
}): { href: string; isFallback: boolean };
