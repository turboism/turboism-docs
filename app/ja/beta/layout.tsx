import type { ReactNode } from "react";
import { DocsChannelLayout } from "@/components/docs-channel-layout";
import { CHANNEL_BETA } from "@/lib/channels";

export default async function JaBetaLayout({ children }: { children: ReactNode }) {
  return (
    <DocsChannelLayout channel={CHANNEL_BETA} params={Promise.resolve({ lang: "ja" })}>
      {children}
    </DocsChannelLayout>
  );
}
