import type { Metadata } from "next";
import { latinFontVariables } from "@/brand/fonts-latin";
import { zhFontVariable } from "@/brand/fonts-zh";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { DocsLanguageLayout, docsLanguageMetadata } from "@/components/docs-language-layout";

export const metadata: Metadata = docsLanguageMetadata;

export default function ZhLanguageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <DocsLanguageLayout lang="zh" fontClassName={`${latinFontVariables} ${zhFontVariable}`}>
      <AnnouncementBanner locale="zh" />
      <div className="pt-20 flex-1">{children}</div>
    </DocsLanguageLayout>
  );
}
