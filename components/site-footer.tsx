"use client";

import { BrandFooter } from "@/brand/shell";
import { useLanguage } from "@/components/language-provider";

export function SiteFooter() {
  const { language } = useLanguage();
  return <BrandFooter locale={language} />;
}
