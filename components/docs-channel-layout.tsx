import { notFound } from "next/navigation";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { ChannelSwitcher, ChannelSwitcherProvider } from "@/components/channel-switcher";
import type { DocChannel } from "@/lib/channels";
import { getMissingChannelSlugs, getSourceByChannel } from "@/lib/source";
import { baseOptions } from "@/lib/layout.shared";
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

  return (
    <ChannelSwitcherProvider missingTargetSlugs={missingTargetSlugs}>
      <DocsLayout
        {...baseOptions(lang)}
        tree={activeSource.getPageTree(lang)}
        sidebar={{
          className: "border-e border-[var(--tb-border)] bg-[var(--tb-paper)]",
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
      </DocsLayout>
    </ChannelSwitcherProvider>
  );
}
