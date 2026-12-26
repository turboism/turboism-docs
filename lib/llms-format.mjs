import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "./channel-routing.mjs";

export const LLM_CODING_CONTEXT_SLUG = "build-a-plugin/llm-coding-context";

const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);
const FENCE_OPEN_PATTERN = /^(\s*)(`{3,}|~{3,})/;
const JSX_IMPORT_OR_EXPORT_LINE = /^(?:import|export)\s+.+;?\s*$/;
const STANDALONE_JSX_WRAPPER_TAG =
  /^\s*<\/?(?:Tabs|Tab|Cards|Card|Callout|Steps|Step|Files|File|Folder|Accordions|Accordion)(?:\s+[^>]*)?>\s*$/;

const SECTION_TITLES = new Map([
  ["", "Overview"],
  ["use", "Use Turboism"],
  ["build-a-plugin", "Build a Plugin"],
  ["reference", "Reference"],
]);

/**
 * Parses catch-all segments for `/llms.mdx/[[...slug]]` into `{ language, channel, docSlug }`.
 * Returns `null` when the language is missing or unsupported.
 */
export function parseLlmsMdxSlug(slug) {
  if (!Array.isArray(slug) || slug.length === 0) return null;

  const cleaned = slug.map((segment) => String(segment ?? "").trim()).filter(Boolean);
  if (cleaned.length === 0) return null;

  const lastIndex = cleaned.length - 1;
  cleaned[lastIndex] = cleaned[lastIndex].replace(/\.mdx?$/i, "");

  const [language, ...rest] = cleaned;
  if (!DOC_LANGUAGE_SET.has(language)) return null;

  let channel = CHANNEL_STABLE;
  let docSlug = rest;
  if (rest[0] === CHANNEL_BETA) {
    channel = CHANNEL_BETA;
    docSlug = rest.slice(1);
  }

  if (docSlug.length === 1 && docSlug[0] === "index") {
    docSlug = [];
  } else if (docSlug.length > 1 && docSlug[docSlug.length - 1] === "index") {
    docSlug = docSlug.slice(0, -1);
  }

  return {
    language,
    channel,
    docSlug,
  };
}

/**
 * Cleans processed Markdown by removing redundant ESM/JSX wrapper lines outside fenced code blocks
 * and collapsing excessive blank lines.
 */
export function cleanProcessedMarkdown(markdown) {
  const lines = String(markdown ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const out = [];
  let fenceChar = null;
  let fenceLength = 0;

  for (const line of lines) {
    if (fenceChar !== null) {
      out.push(line);
      const closeMatch = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }

    const openMatch = line.match(FENCE_OPEN_PATTERN);
    if (openMatch) {
      fenceChar = openMatch[2][0];
      fenceLength = openMatch[2].length;
      out.push(line);
      continue;
    }

    if (JSX_IMPORT_OR_EXPORT_LINE.test(line.trim())) {
      continue;
    }

    if (STANDALONE_JSX_WRAPPER_TAG.test(line)) {
      continue;
    }

    out.push(line);
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Formats a single documentation page into a clean, self-contained Markdown document.
 */
export function formatPageMarkdown({
  title,
  description,
  canonicalUrl,
  channelLabel,
  sourcePath,
  body,
}) {
  const header = [`# ${title}`];
  if (description) {
    header.push("", `> ${description}`);
  }
  header.push("", `URL: ${canonicalUrl}`);
  if (channelLabel) {
    header.push(`Channel: ${channelLabel}`);
  }
  if (sourcePath) {
    header.push(`Source: ${sourcePath}`);
  }

  const cleanedBody = cleanProcessedMarkdown(body);
  if (!cleanedBody) {
    return `${header.join("\n")}\n`;
  }
  return `${header.join("\n")}\n\n${cleanedBody}\n`;
}

function getSectionKey(slugString) {
  if (!slugString) return "";
  return slugString.split("/")[0] ?? "";
}

function getSectionHeading(sectionKey) {
  if (SECTION_TITLES.has(sectionKey)) {
    return SECTION_TITLES.get(sectionKey);
  }
  return sectionKey
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

/**
 * Builds the `/docs/llms.txt` index for the Stable channel, prominently highlighting
 * `build-a-plugin/llm-coding-context` and linking to `/docs/llms-full.txt`.
 */
export function buildLlmsIndex({ stableVersion, cubismRange, docsBaseUrl, pages }) {
  const lines = [
    "# Turboism Docs",
    "",
    `> The authoritative product and developer documentation for Turboism (Stable ${stableVersion}, Cubism Editor ${cubismRange}).`,
    "",
    `- Full Stable documentation (single file): [llms-full.txt](${docsBaseUrl}/llms-full.txt)`,
    `- Per-page Markdown: append \`.mdx\` to any localized documentation URL (for example, \`${docsBaseUrl}/en/use/overview.mdx\`). Localized editions are available under \`en\`, \`zh\`, \`ja\`, and \`ko\`.`,
  ];

  const codingContext = pages.find((page) => page.slugString === LLM_CODING_CONTEXT_SLUG);
  if (codingContext) {
    lines.push(
      "",
      "## Recommended LLM Development Context",
      "",
      `- [${codingContext.title}](${codingContext.markdownUrl}): ${codingContext.description}`,
    );
  }

  const groups = new Map();
  for (const page of pages) {
    const key = getSectionKey(page.slugString);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(page);
  }

  const orderedKeys = [...SECTION_TITLES.keys()].filter((key) => groups.has(key));
  for (const key of groups.keys()) {
    if (!orderedKeys.includes(key)) {
      orderedKeys.push(key);
    }
  }

  for (const key of orderedKeys) {
    const groupPages = groups.get(key);
    if (!groupPages || groupPages.length === 0) continue;
    lines.push("", `## ${getSectionHeading(key)}`, "");
    for (const page of groupPages) {
      const descSuffix = page.description ? `: ${page.description}` : "";
      lines.push(`- [${page.title}](${page.markdownUrl})${descSuffix}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Builds the `/docs/llms-full.txt` full Stable Markdown aggregation, placing
 * `build-a-plugin/llm-coding-context` first so coding agents always see core guidance immediately.
 */
export function buildLlmsFull({ stableVersion, cubismRange, docsBaseUrl, pages }) {
  const ordered = [...pages].sort((a, b) => {
    if (a.slugString === LLM_CODING_CONTEXT_SLUG) return -1;
    if (b.slugString === LLM_CODING_CONTEXT_SLUG) return 1;
    return 0;
  });

  const preamble = [
    "# Turboism Docs — Full Stable Reference",
    "",
    `> Stable ${stableVersion} (Cubism Editor ${cubismRange}) · Index: ${docsBaseUrl}/llms.txt`,
  ].join("\n");

  const sections = ordered.map((page) => page.formattedMarkdown.trim());
  return `${[preamble, ...sections].join("\n\n---\n\n")}\n`;
}
