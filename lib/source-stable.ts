import { defineDocs } from "fumadocs-mdx/macro";
import { loader } from "fumadocs-core/source";
import { i18n } from "@/lib/i18n";

const stableDocs = defineDocs({
  dir: "content/docs/stable",
});

export const stableSource = loader({
  baseUrl: "/",
  i18n,
  source: stableDocs.toFumadocsSource(),
});
