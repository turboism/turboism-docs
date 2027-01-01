import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { latinFontVariables } from "@/brand/fonts-latin";
import { DocsLanguageLayout, docsLanguageMetadata } from "@/components/docs-language-layout";
import { languages, isLanguage } from "@/lib/i18n";

export const metadata: Metadata = docsLanguageMetadata;

export function generateStaticParams() {
  return languages.filter((lang) => lang !== "zh" && lang !== "ja").map((lang) => ({ lang }));
}

export default async function LanguageLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ lang: string }> }>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();
  return (
    <DocsLanguageLayout lang={lang} fontClassName={latinFontVariables}>
      {children}
    </DocsLanguageLayout>
  );
}
