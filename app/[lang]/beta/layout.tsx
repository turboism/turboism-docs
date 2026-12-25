import type { ReactNode } from "react";
import { DocsChannelLayout } from "@/components/docs-channel-layout";
import { CHANNEL_BETA } from "@/lib/channels";

export default async function BetaLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  return (
    <DocsChannelLayout channel={CHANNEL_BETA} params={params}>
      {children}
    </DocsChannelLayout>
  );
}
