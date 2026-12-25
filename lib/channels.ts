import channelManifest from "@/docs-channels.json";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildChannelTarget,
  buildChannelTargetsFromMissingSlugs,
  extractDocSlugFromPathname,
  getChannelFromPathname,
  getChannelFromSlug,
  resolveDocsLinkHref,
  stripChannelFromSlug,
  stripDocsBasePath,
  type ChannelTarget,
  type ChannelTargets,
  type DocChannel,
} from "@/lib/channel-routing.mjs";

export {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildChannelTarget,
  buildChannelTargetsFromMissingSlugs,
  extractDocSlugFromPathname,
  getChannelFromPathname,
  getChannelFromSlug,
  resolveDocsLinkHref,
  stripChannelFromSlug,
  stripDocsBasePath,
};
export type { ChannelTarget, ChannelTargets, DocChannel };

export const CHANNEL_MANIFEST = channelManifest;

/** Returns the manifest metadata entry for the requested documentation channel. */
export function getChannelConfig(channel: DocChannel) {
  return channelManifest.channels[channel];
}
