import type { Metadata } from "next";
import { CHANNEL_STABLE } from "@/lib/channels";
import {
  DocsChannelPage,
  generateChannelPageMetadata,
  generateChannelStaticParams,
} from "@/lib/docs-page";

export function generateStaticParams() {
  return generateChannelStaticParams(CHANNEL_STABLE, "ja");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  return generateChannelPageMetadata(
    CHANNEL_STABLE,
    params.then(({ slug }) => ({ lang: "ja", slug })),
  );
}

export default async function JaStableDocumentationPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  return (
    <DocsChannelPage
      channel={CHANNEL_STABLE}
      params={params.then(({ slug }) => ({ lang: "ja", slug }))}
    />
  );
}
