import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AccessibleDocsLayout } from "@/components/accessible-docs-layout";
import {
  ChannelSwitcher,
  ChannelSwitcherProvider,
  type ChannelSwitcherLabels,
} from "@/components/channel-switcher";
import type { DocChannel } from "@/lib/channels";
import { getMissingChannelSlugs, getSourceByChannel } from "@/lib/source";
import {
  baseOptions,
  channelUiLabels,
  sidebarCollapseLabels,
  sidebarDialogLabels,
} from "@/lib/layout.shared";
import { isLanguage } from "@/lib/i18n";

export async function DocsChannelLayout({
  channel,
  children,
  params,
}: {
  channel: DocChannel;
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  const activeSource = getSourceByChannel(channel);
  const missingTargetSlugs = getMissingChannelSlugs(channel, lang);
  const {
    switcherLabel,
    stableTitle,
    stableBadge,
    stableSummary,
    betaTitle,
    betaBadge,
    betaSummary,
    fallbackToStableRoot,
    fallbackToBetaRoot,
  } = channelUiLabels[lang];
  const switcherLabels: ChannelSwitcherLabels = {
    switcherLabel,
    stableTitle,
    stableBadge,
    stableSummary,
    betaTitle,
    betaBadge,
    betaSummary,
    fallbackToStableRoot,
    fallbackToBetaRoot,
  };

  return (
    <ChannelSwitcherProvider missingTargetSlugs={missingTargetSlugs} labels={switcherLabels}>
      <AccessibleDocsLayout
        {...baseOptions(lang)}
        dialogLabel={sidebarDialogLabels[lang]}
        collapseSidebarLabel={sidebarCollapseLabels[lang].collapse}
        expandSidebarLabel={sidebarCollapseLabels[lang].expand}
        tree={activeSource.getPageTree(lang)}
        sidebar={{
          className: "bg-white/95 lg:bg-white/60 backdrop-blur-md",
          banner: (
            <ChannelSwitcher
              language={lang}
              initialChannel={channel}
              missingTargetSlugs={missingTargetSlugs}
            />
          ),
        }}
        containerProps={{ className: "bg-transparent" }}
      >
        {children}
      </AccessibleDocsLayout>
    </ChannelSwitcherProvider>
  );
}
