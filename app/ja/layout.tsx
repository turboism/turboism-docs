import type { Metadata } from "next";
import { latinFontVariables } from "@/brand/fonts-latin";
import { jaFontVariable } from "@/brand/fonts-ja";
import { DocsLanguageLayout, docsLanguageMetadata } from "@/components/docs-language-layout";

export const metadata: Metadata = docsLanguageMetadata;

export default function JaLanguageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <DocsLanguageLayout lang="ja" fontClassName={`${latinFontVariables} ${jaFontVariable}`}>
      {children}
    </DocsLanguageLayout>
  );
}
