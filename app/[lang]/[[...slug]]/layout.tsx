import { notFound } from "next/navigation";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { ChannelSwitcher } from "@/components/channel-switcher";
import { getChannelFromSlug, stripChannelFromSlug } from "@/lib/channels";
import { getSourceByChannel, resolveChannelTargets } from "@/lib/source";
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
  const docSlug = stripChannelFromSlug(slug);
  const activeSource = getSourceByChannel(channel);
  const channelTargets = resolveChannelTargets(lang, docSlug);

  return (
    <DocsLayout
      {...baseOptions(lang)}
      tree={activeSource.getPageTree(lang)}
      sidebar={{
        className: "border-e border-[var(--tb-border)] bg-[var(--tb-paper)]",
        banner: (
          <ChannelSwitcher language={lang} initialChannel={channel} targets={channelTargets} />
        ),
      }}
      containerProps={{ className: "bg-transparent" }}
    >
      {children}
    </DocsLayout>
  );
}
