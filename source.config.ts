import { defineConfig, defineDocs } from "fumadocs-mdx/config";
import { parseCodeBlockAttributes } from "fumadocs-core/mdx-plugins";
import { extractLeadingCommentSummary } from "./lib/code-summary.mjs";

export const stableDocs = defineDocs({
  dir: "content/docs/stable",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export const betaDocs = defineDocs({
  dir: "content/docs/.channels/beta",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export default defineConfig({
  mdxOptions: {
    rehypeCodeOptions: {
      addLanguageClass: true,
      parseMetaString(meta) {
        const parsed = parseCodeBlockAttributes(meta, [
          "title",
          "tab",
          "noCopy",
          "lineNumbers",
          "lines",
        ]);
        const data: Record<string, boolean | number | string> = {};
        for (const [key, value] of Object.entries(parsed.attributes)) {
          if (key === "noCopy") {
            data.allowCopy = "false";
          } else if (key === "lineNumbers") {
            data["data-line-numbers"] = true;
            if (typeof value === "number") {
              data["data-line-numbers-start"] = value;
            }
          } else if (key === "lines") {
            data["data-code-lines"] = Number(value);
          } else if (value !== null) {
            data[key] = value;
          }
        }
        return data;
      },
      transformers: [
        {
          name: "turboism:code-metadata",
          pre(node) {
            node.properties["data-code-lines"] =
              this.source.length === 0 ? 0 : this.source.split("\n").length;
            node.properties["data-code-language"] = this.options.lang;
            node.properties["data-code-comment"] = extractLeadingCommentSummary(this.source);
          },
        },
      ],
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
      colorReplacements: {
        "github-dark": {
          "#6a737d": "#94a3b8",
        },
      },
    },
  },
});
