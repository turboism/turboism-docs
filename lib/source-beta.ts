import { defineDocs } from "fumadocs-mdx/macro";
import { loader } from "fumadocs-core/source";
import { i18n } from "@/lib/i18n";

const betaDocs = defineDocs({
  dir: "content/docs/.channels/beta",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export const betaSource = loader({
  baseUrl: "/beta",
  i18n,
  source: betaDocs.toFumadocsSource(),
});
