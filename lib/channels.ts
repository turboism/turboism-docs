import channelManifest from "@/docs-channels.json";
import type { Language } from "@/lib/i18n";

export type DocChannel = "stable" | "beta";

export const DOC_CHANNELS = ["stable", "beta"] as const;

export const CHANNEL_MANIFEST = channelManifest;

export function getChannelConfig(channel: DocChannel) {
  return channelManifest.channels[channel];
}

export function getChannelFromSlug(slug: string[] | undefined): DocChannel {
  return slug?.[0] === "beta" ? "beta" : "stable";
}

export function getChannelFromPathname(pathname: string): DocChannel {
  return /^\/(?:en|zh|ja|ko)\/beta(?:\/|$)/.test(pathname) ? "beta" : "stable";
}

export function stripChannelFromSlug(slug: string[] | undefined): string[] {
  if (!slug || slug.length === 0) return [];
  return slug[0] === "beta" ? slug.slice(1) : slug;
}

export function extractDocSlugFromPathname(pathname: string): {
  channel: DocChannel;
  docSlug: string;
} {
  const normalized = pathname.replace(/^\/docs(?=\/|$)/, "");
  const segments = normalized.split("/").filter(Boolean);
  // Expect /{lang}/...
  const rest = segments.slice(1);
  if (rest[0] === "beta") {
    return {
      channel: "beta",
      docSlug: rest.slice(1).join("/"),
    };
  }
  return {
    channel: "stable",
    docSlug: rest.join("/"),
  };
}

export function buildChannelTarget(options: {
  language: Language;
  targetChannel: DocChannel;
  currentDocSlug: string;
  targetChannelSlugs: ReadonlySet<string> | readonly string[];
}): { href: string; isFallback: boolean } {
  const { language, targetChannel, currentDocSlug, targetChannelSlugs } = options;
  const slugSet =
    targetChannelSlugs instanceof Set ? targetChannelSlugs : new Set(targetChannelSlugs);

  const normalizedSlug = currentDocSlug.replace(/^\/+|\/+$/g, "");
  if (normalizedSlug && slugSet.has(normalizedSlug)) {
    const href =
      targetChannel === "beta"
        ? `/${language}/beta/${normalizedSlug}`
        : `/${language}/${normalizedSlug}`;
    return { href, isFallback: false };
  }

  const rootHref = targetChannel === "beta" ? `/${language}/beta` : `/${language}`;
  return {
    href: rootHref,
    isFallback: normalizedSlug.length > 0,
  };
}
