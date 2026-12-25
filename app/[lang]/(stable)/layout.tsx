import type { ReactNode } from "react";
import { DocsChannelLayout } from "@/components/docs-channel-layout";
import { CHANNEL_STABLE } from "@/lib/channels";

export default async function StableLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  return (
    <DocsChannelLayout channel={CHANNEL_STABLE} params={params}>
      {children}
    </DocsChannelLayout>
  );
}
