import { notFound } from "next/navigation";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { ChannelSwitcher } from "@/components/channel-switcher";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  getChannelFromSlug,
} from "@/lib/channels";
import { getChannelSlugs, getSourceByChannel } from "@/lib/source";
import { baseOptions } from "@/lib/layout.shared";
import { isLanguage } from "@/lib/i18n";

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string; slug?: string[] }>;
}) {
  const { lang, slug } = await params;
  if (!isLanguage(lang)) notFound();

  const channel = getChannelFromSlug(slug);
  const activeSource = getSourceByChannel(channel);
  const stableSlugs = getChannelSlugs(CHANNEL_STABLE, lang);
  const betaSlugs = getChannelSlugs(CHANNEL_BETA, lang);

  return (
    <DocsLayout
      {...baseOptions(lang)}
      tree={activeSource.getPageTree(lang)}
      sidebar={{
        className: "bg-white/60 backdrop-blur-md",
        banner: (
          <ChannelSwitcher
            language={lang}
            initialChannel={channel}
            stableSlugs={stableSlugs}
            betaSlugs={betaSlugs}
          />
        ),
      }}
      containerProps={{ className: "bg-transparent" }}
    >
      {children}
    </DocsLayout>
  );
}
