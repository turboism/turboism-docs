import type { Metadata } from "next";
import { CHANNEL_BETA } from "@/lib/channels";
import {
  DocsChannelPage,
  generateChannelPageMetadata,
  generateChannelStaticParams,
} from "@/lib/docs-page";

export function generateStaticParams() {
  return generateChannelStaticParams(CHANNEL_BETA, "zh");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  return generateChannelPageMetadata(
    CHANNEL_BETA,
    params.then(({ slug }) => ({ lang: "zh", slug })),
  );
}

export default async function ZhBetaDocumentationPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  return (
    <DocsChannelPage
      channel={CHANNEL_BETA}
      params={params.then(({ slug }) => ({ lang: "zh", slug }))}
    />
  );
}
