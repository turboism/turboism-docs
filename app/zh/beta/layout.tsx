import type { ReactNode } from "react";
import { DocsChannelLayout } from "@/components/docs-channel-layout";
import { CHANNEL_BETA } from "@/lib/channels";

export default async function ZhBetaLayout({ children }: { children: ReactNode }) {
  return (
    <DocsChannelLayout channel={CHANNEL_BETA} params={Promise.resolve({ lang: "zh" })}>
      {children}
    </DocsChannelLayout>
  );
}
