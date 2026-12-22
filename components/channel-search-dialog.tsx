"use client";

import { usePathname } from "next/navigation";
import DefaultSearchDialog, {
  type DefaultSearchDialogProps,
} from "fumadocs-ui/components/dialog/search-default";
import { useLanguage } from "@/components/language-provider";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  getChannelFromPathname,
} from "@/lib/channels";
import { channelUiLabels } from "@/lib/layout.shared";

/** Scopes search queries to the active docs channel and exposes a channel tag selector. */
export function ChannelSearchDialog(props: DefaultSearchDialogProps) {
  const pathname = usePathname() ?? "";
  const { language } = useLanguage();
  const labels = channelUiLabels[language];
  const activeChannel = getChannelFromPathname(pathname);

  return (
    <DefaultSearchDialog
      {...props}
      defaultTag={activeChannel}
      tags={[
        {
          name: `${labels.stableTitle} (${labels.stableBadge})`,
          value: CHANNEL_STABLE,
        },
        {
          name: `${labels.betaTitle} (${labels.betaBadge})`,
          value: CHANNEL_BETA,
        },
      ]}
    />
  );
}
