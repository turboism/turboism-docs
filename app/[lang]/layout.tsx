import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandFontVariables } from "@/brand/fonts";
import { RootProvider } from "fumadocs-ui/provider/next";
import { LanguageProvider } from "@/components/language-provider";
import { ChannelSearchDialog } from "@/components/channel-search-dialog";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { languages, isLanguage } from "@/lib/i18n";
import { providerOptions } from "@/lib/layout.shared";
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
  return languages.map((lang) => ({ lang }));
}
export default async function LanguageLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ lang: string }> }>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();
  return (
    <html lang={lang} className={brandFontVariables} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <LanguageProvider language={lang}>
          <RootProvider
            i18n={providerOptions(lang)}
            search={{ SearchDialog: ChannelSearchDialog, options: { api: "/docs/api/search" } }}
            theme={{ enabled: false }}
          >
            <SiteHeader />
            <AnnouncementBanner />
            <div className="pt-20 flex-1">{children}</div>
            <SiteFooter />
          </RootProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
