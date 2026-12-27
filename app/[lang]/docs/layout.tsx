import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AccessibleDocsLayout } from "@/components/accessible-docs-layout";
import { source } from "@/lib/source";
import { baseOptions, sidebarDialogLabels } from "@/lib/layout.shared";
import { isLanguage } from "@/lib/i18n";

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  return (
    <AccessibleDocsLayout
      {...baseOptions(lang)}
      dialogLabel={sidebarDialogLabels[lang]}
      tree={source.getPageTree(lang)}
      sidebar={{ className: "bg-white/95 lg:bg-white/60 backdrop-blur-md" }}
      containerProps={{ className: "bg-transparent" }}
    >
      {children}
    </AccessibleDocsLayout>
  );
}
