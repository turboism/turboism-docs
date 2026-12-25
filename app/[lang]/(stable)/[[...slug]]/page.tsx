import type { Metadata } from "next";
import { CHANNEL_STABLE } from "@/lib/channels";
import {
  DocsChannelPage,
  generateChannelPageMetadata,
  generateChannelStaticParams,
  type DocsPageParams,
} from "@/lib/docs-page";

export function generateStaticParams() {
  return generateChannelStaticParams(CHANNEL_STABLE);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<DocsPageParams>;
}): Promise<Metadata> {
  return generateChannelPageMetadata(CHANNEL_STABLE, params);
}

export default async function StableDocumentationPage({
  params,
}: {
  params: Promise<DocsPageParams>;
}) {
  return <DocsChannelPage channel={CHANNEL_STABLE} params={params} />;
}
