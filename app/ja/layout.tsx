import type { Metadata } from "next";
import { latinFontVariables } from "@/brand/fonts-latin";
import { jaFontVariable } from "@/brand/fonts-ja";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { DocsLanguageLayout, docsLanguageMetadata } from "@/components/docs-language-layout";

export const metadata: Metadata = docsLanguageMetadata;

export default function JaLanguageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <DocsLanguageLayout lang="ja" fontClassName={`${latinFontVariables} ${jaFontVariable}`}>
      <AnnouncementBanner locale="ja" />
      <div className="pt-20 flex-1">{children}</div>
    </DocsLanguageLayout>
  );
}
