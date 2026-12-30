import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { latinFontVariables } from "@/brand/fonts-latin";
import { RootProvider } from "fumadocs-ui/provider/next";
import { LanguageProvider } from "@/components/language-provider";
import { LazyChannelSearchDialog } from "@/components/lazy-channel-search-dialog";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { CHANNEL_BETA, CHANNEL_STABLE } from "@/lib/channels";
import { languages, isLanguage } from "@/lib/i18n";
import { channelUiLabels, providerOptions } from "@/lib/layout.shared";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_ROBOTS,
  DOCS_BASE_URL,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_ORIGIN,
  TITLE_TEMPLATE,
} from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  applicationName: SITE_NAME,
  title: { default: SITE_NAME, template: TITLE_TEMPLATE },
  description: DEFAULT_DESCRIPTION,
  keywords: [...SITE_KEYWORDS],
  robots: DEFAULT_ROBOTS,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    url: DOCS_BASE_URL,
  },
  twitter: {
    card: "summary",
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
  },
};
export function generateStaticParams() {
  return languages.filter((lang) => lang !== "zh" && lang !== "ja").map((lang) => ({ lang }));
}
export default async function LanguageLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ lang: string }> }>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();
  const channelLabels = channelUiLabels[lang];
  const searchTags = [
    {
      name: `${channelLabels.stableTitle} (${channelLabels.stableBadge})`,
      value: CHANNEL_STABLE,
    },
    {
      name: `${channelLabels.betaTitle} (${channelLabels.betaBadge})`,
      value: CHANNEL_BETA,
    },
  ];
  return (
    <html lang={lang} className={latinFontVariables} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <LanguageProvider language={lang}>
          <RootProvider
            i18n={providerOptions(lang)}
            search={{
              SearchDialog: LazyChannelSearchDialog,
              preload: false,
              options: {
                api: "/docs/api/search",
                tags: searchTags,
              },
            }}
            theme={{ enabled: false }}
          >
            <SiteHeader />
            <AnnouncementBanner locale={lang} />
            <div className="pt-20 flex-1">{children}</div>
            <SiteFooter />
          </RootProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
