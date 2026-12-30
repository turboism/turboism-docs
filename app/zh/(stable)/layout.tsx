import type { ReactNode } from "react";
import { DocsChannelLayout } from "@/components/docs-channel-layout";
import { CHANNEL_STABLE } from "@/lib/channels";

export default async function ZhStableLayout({ children }: { children: ReactNode }) {
  return (
    <DocsChannelLayout channel={CHANNEL_STABLE} params={Promise.resolve({ lang: "zh" })}>
      {children}
    </DocsChannelLayout>
  );
}
