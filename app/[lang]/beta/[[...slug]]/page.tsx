import type { Metadata } from "next";
import { CHANNEL_BETA } from "@/lib/channels";
import {
  DocsChannelPage,
  generateChannelPageMetadata,
  generateChannelStaticParams,
  type DocsPageParams,
} from "@/lib/docs-page";

export function generateStaticParams() {
  return generateChannelStaticParams(CHANNEL_BETA);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<DocsPageParams>;
}): Promise<Metadata> {
  return generateChannelPageMetadata(CHANNEL_BETA, params);
}

export default async function BetaDocumentationPage({
  params,
}: {
  params: Promise<DocsPageParams>;
}) {
  return <DocsChannelPage channel={CHANNEL_BETA} params={params} />;
}
