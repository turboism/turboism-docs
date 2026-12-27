"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  DocsPage as FumadocsPage,
  useDocsPage,
  type DocsPageProps,
} from "fumadocs-ui/layouts/docs/page";
import { TOC, TOCProvider } from "fumadocs-ui/layouts/docs/page/slots/toc";
import { DocsMobileTocPopover } from "@/components/docs-mobile-toc-popover";

export interface DocsArticlePageProps extends DocsPageProps {
  pageActions?: ReactNode;
}

function DocsMainContainer({ className, children, ...props }: ComponentProps<"article">) {
  const { full } = useDocsPage();
  const mainClasses = [
    "flex flex-col w-full mx-auto [grid-area:main]",
    full ? "max-w-[1168px]" : "max-w-[900px]",
  ].join(" ");
  const articleClasses = [
    "flex flex-col flex-1 w-full px-4 py-6 gap-4 md:px-6 md:pt-8 xl:px-8 xl:pt-14",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main id="main-content" tabIndex={-1} className={mainClasses}>
      <article id="nd-page" data-full={full} {...props} className={articleClasses}>
        {children}
      </article>
    </main>
  );
}

export function DocsArticlePage({ pageActions, children, ...props }: DocsArticlePageProps) {
  return (
    <FumadocsPage
      {...props}
      slots={{
        ...props.slots,
        container: DocsMainContainer,
        toc: props.slots?.toc ?? {
          provider: TOCProvider,
          main: TOC,
          popover: DocsMobileTocPopover,
        },
      }}
    >
      {children}
      {pageActions}
    </FumadocsPage>
  );
}
