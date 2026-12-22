"use client";

import type { ComponentProps } from "react";
import {
  DocsPage as FumadocsPage,
  useDocsPage,
  type DocsPageProps,
} from "fumadocs-ui/layouts/docs/page";

function DocsMainContainer({ className, children, ...props }: ComponentProps<"article">) {
  const { full } = useDocsPage();
  const classes = [
    "flex flex-col w-full mx-auto [grid-area:main] px-4 py-6 gap-4 md:px-6 md:pt-8 xl:px-8 xl:pt-14",
    full ? "max-w-[1168px]" : "max-w-[900px]",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main id="nd-page" data-full={full} {...props} className={classes}>
      {children}
    </main>
  );
}

export function DocsArticlePage(props: DocsPageProps) {
  return (
    <FumadocsPage
      {...props}
      slots={{
        ...props.slots,
        container: DocsMainContainer,
      }}
    />
  );
}
