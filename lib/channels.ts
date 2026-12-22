import channelManifest from "@/docs-channels.json";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildAudienceHref,
  buildChannelTarget,
  extractDocSlugFromPathname,
  getChannelFromPathname,
  getChannelFromSlug,
  isDocsHomePathname,
  stripChannelFromSlug,
  stripDocsBasePath,
  type DocChannel,
} from "@/lib/channel-routing.mjs";

export {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildAudienceHref,
  buildChannelTarget,
  extractDocSlugFromPathname,
  getChannelFromPathname,
  getChannelFromSlug,
  isDocsHomePathname,
  stripChannelFromSlug,
  stripDocsBasePath,
};
export type { DocChannel };

export const CHANNEL_MANIFEST = channelManifest;

/** Returns the manifest metadata entry for the requested documentation channel. */
export function getChannelConfig(channel: DocChannel) {
  return channelManifest.channels[channel];
}
