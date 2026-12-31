import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_LANGUAGES,
  resolveDocsLinkHref,
} from "./channel-routing.mjs";
import { renderCustomMdxComponent } from "./llms-components.mjs";

export const LLM_CODING_CONTEXT_SLUG = "build-a-plugin/llm-coding-context";

const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);
const DOCS_BASE_PATH = "/docs";
const FENCE_OPEN_PATTERN = /^(\s*)(`{3,}|~{3,})/;
const JSX_IMPORT_OR_EXPORT_LINE = /^(?:import|export)\s+.+;?\s*$/;
const STANDALONE_JSX_WRAPPER_TAG =
  /^\s*<\/?(?:Tabs|Tab|Cards|Card|Callout|Steps|Step|Files|File|Folder|Accordions|Accordion|ErrorCodesInteractive)(?:\s+[^>]*)?>\s*$/;
const STANDALONE_CUSTOM_COMPONENT_TAG =
  /^\s*<([A-Z][A-Za-z0-9]*)((?:\s+[^<>]*)?)\s*(?:\/>|>\s*<\/\1>)\s*$/;
const INLINE_CUSTOM_COMPONENT_AT_START =
  /^<([A-Z][A-Za-z0-9]*)((?:\s+[^<>]*)?)\s*(?:\/>|>\s*<\/\1>)/;
const JSX_ATTRIBUTE_PATTERN =
  /([A-Za-z_][A-Za-z0-9_-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*(true|false|"[^"]*"|'[^']*')\s*\}))?/g;
const DOCS_REWRITABLE_LINK_PREFIX = /^(?:\/docs(?=\/|\?|#|$)|\.\.?\/)/;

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
 * Builds deduplicated `{ slug: string[] }` static params for `/llms.mdx/[[...slug]]`
 * from `{ channel, language, docSlug }` entries.
 *
 * Root documents (`docSlug.length === 0`) expand to both the bare entry (`[lang]` / `[lang, "beta"]`)
 * and the explicit `index` entry (`[lang, "index"]` / `[lang, "beta", "index"]`) so both
 * `/{lang}.mdx` and `/{lang}/index.mdx` (and their Beta equivalents) hit build-time static output.
 */
export function buildLlmsMdxStaticParams(entries) {
  const seen = new Set();
  const params = [];

  function pushSlug(slug) {
    const key = slug.join("/");
    if (seen.has(key)) return;
    seen.add(key);
    params.push({ slug });
  }

  for (const entry of entries ?? []) {
    const { channel, language, docSlug = [] } = entry ?? {};
    if (!DOC_LANGUAGE_SET.has(language)) continue;
    if (channel !== CHANNEL_STABLE && channel !== CHANNEL_BETA) continue;

    const segments = (Array.isArray(docSlug) ? docSlug : [])
      .map((segment) => String(segment ?? "").trim())
      .filter(Boolean);
    const prefix = channel === CHANNEL_BETA ? [language, CHANNEL_BETA] : [language];

    if (segments.length === 0) {
      pushSlug(prefix);
      pushSlug([...prefix, "index"]);
    } else {
      pushSlug([...prefix, ...segments]);
    }
  }

  return params;
}

function parseJsxAttributes(attrSource) {
  const attrs = {};
  if (!attrSource) return attrs;

  for (const match of attrSource.matchAll(JSX_ATTRIBUTE_PATTERN)) {
    const [, name, doubleQuoted, singleQuoted, exprValue] = match;
    if (doubleQuoted !== undefined) {
      attrs[name] = doubleQuoted;
    } else if (singleQuoted !== undefined) {
      attrs[name] = singleQuoted;
    } else if (exprValue !== undefined) {
      if (exprValue === "true") {
        attrs[name] = true;
      } else if (exprValue === "false") {
        attrs[name] = false;
      } else if (
        (exprValue.startsWith('"') && exprValue.endsWith('"')) ||
        (exprValue.startsWith("'") && exprValue.endsWith("'"))
      ) {
        attrs[name] = exprValue.slice(1, -1);
      }
    } else {
      attrs[name] = true;
    }
  }

  return attrs;
}

function findInlineCodeEnd(line, startIndex) {
  let tickCount = 0;
  while (startIndex + tickCount < line.length && line[startIndex + tickCount] === "`") {
    tickCount++;
  }
  if (tickCount === 0) return -1;

  let cursor = startIndex + tickCount;
  while (cursor < line.length) {
    if (line[cursor] === "`") {
      let run = 0;
      while (cursor + run < line.length && line[cursor + run] === "`") {
        run++;
      }
      if (run === tickCount) {
        return cursor + run;
      }
      cursor += run;
    } else {
      cursor++;
    }
  }
  return -1;
}

function rewriteDocsMarkdownHref(rawHref, { channel, language, pagePath }) {
  if (!language || !DOC_LANGUAGE_SET.has(language)) return rawHref;
  if (!DOCS_REWRITABLE_LINK_PREFIX.test(rawHref)) return rawHref;

  const resolved = resolveDocsLinkHref({
    href: rawHref,
    language,
    channel,
    pagePath,
  });

  if (typeof resolved !== "string" || !resolved.startsWith("/") || resolved.startsWith("//")) {
    return resolved;
  }
  if (resolved === DOCS_BASE_PATH || resolved.startsWith(`${DOCS_BASE_PATH}/`)) {
    return resolved;
  }
  return `${DOCS_BASE_PATH}${resolved}`;
}

function rewriteMarkdownLinkDestination(rawDestination, context) {
  const leadingMatch = rawDestination.match(/^\s*/);
  const trailingMatch = rawDestination.match(/\s*$/);
  const leading = leadingMatch ? leadingMatch[0] : "";
  const trailing = trailingMatch ? trailingMatch[0] : "";
  const trimmed = rawDestination.slice(leading.length, rawDestination.length - trailing.length);
  if (!trimmed) return rawDestination;

  if (trimmed.startsWith("<")) {
    const closeAngle = trimmed.indexOf(">");
    if (closeAngle > 1) {
      const urlPart = trimmed.slice(1, closeAngle);
      const rest = trimmed.slice(closeAngle + 1);
      const rewritten = rewriteDocsMarkdownHref(urlPart, context);
      return `${leading}<${rewritten}>${rest}${trailing}`;
    }
  }

  const wsIndex = trimmed.search(/\s/);
  if (wsIndex > 0) {
    const urlPart = trimmed.slice(0, wsIndex);
    const rest = trimmed.slice(wsIndex);
    const rewritten = rewriteDocsMarkdownHref(urlPart, context);
    return `${leading}${rewritten}${rest}${trailing}`;
  }

  const rewritten = rewriteDocsMarkdownHref(trimmed, context);
  return `${leading}${rewritten}${trailing}`;
}

function findMatchingBracket(line, openBracketIndex) {
  let depth = 0;
  let i = openBracketIndex;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "`") {
      const codeEnd = findInlineCodeEnd(line, i);
      if (codeEnd > i) {
        i = codeEnd;
        continue;
      }
    }
    if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function findMatchingParen(line, openParenIndex) {
  let depth = 0;
  let quote = null;
  let i = openParenIndex;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (quote !== null) {
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function expandAndRewriteLine(line, context) {
  let result = "";
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if (ch === "`") {
      const codeEnd = findInlineCodeEnd(line, i);
      if (codeEnd > i) {
        result += line.slice(i, codeEnd);
        i = codeEnd;
        continue;
      }
    }

    if (ch === "<") {
      const tagMatch = INLINE_CUSTOM_COMPONENT_AT_START.exec(line.slice(i));
      if (tagMatch) {
        const [fullMatch, tagName, attrSource] = tagMatch;
        const expanded = renderCustomMdxComponent(tagName, parseJsxAttributes(attrSource), context);
        if (expanded !== null) {
          result += expanded.rendered;
          i += fullMatch.length;
          continue;
        }
      }
    }

    if (ch === "[" && (i === 0 || (line[i - 1] !== "!" && line[i - 1] !== "\\"))) {
      const closeBracket = findMatchingBracket(line, i);
      if (closeBracket > i && line[closeBracket + 1] === "(") {
        const closeParen = findMatchingParen(line, closeBracket + 1);
        if (closeParen > closeBracket + 1) {
          const rawLabel = line.slice(i + 1, closeBracket);
          const rawDest = line.slice(closeBracket + 2, closeParen);
          const expandedLabel = expandAndRewriteLine(rawLabel, context);
          const rewrittenDest = rewriteMarkdownLinkDestination(rawDest, context);
          result += `[${expandedLabel}](${rewrittenDest})`;
          i = closeParen + 1;
          continue;
        }
      }
    }

    result += ch;
    i++;
  }

  return result;
}

/**
 * Cleans processed Markdown by removing redundant ESM/JSX wrapper lines outside fenced code blocks,
 * expanding registered custom MDX components, rewriting channel-aware internal links, and
 * collapsing excessive blank lines.
 */
export function cleanProcessedMarkdown(markdown, options = {}) {
  const context = {
    channel: options.channel ?? CHANNEL_STABLE,
    language: options.language,
    pagePath: options.pagePath ?? "",
  };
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

    const standaloneComponentMatch = line.match(STANDALONE_CUSTOM_COMPONENT_TAG);
    if (standaloneComponentMatch) {
      const [, tagName, attrSource] = standaloneComponentMatch;
      const expanded = renderCustomMdxComponent(tagName, parseJsxAttributes(attrSource), context);
      if (expanded !== null) {
        if (expanded.rendered) {
          const rewrittenBlock = expanded.rendered
            .split("\n")
            .map((blockLine) => expandAndRewriteLine(blockLine, context))
            .join("\n");
          if (expanded.isBlock) {
            out.push("", rewrittenBlock, "");
          } else {
            out.push(rewrittenBlock);
          }
        }
        continue;
      }
    }

    out.push(expandAndRewriteLine(line, context));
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
  channel,
  language,
  pagePath,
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

  const cleanedBody = cleanProcessedMarkdown(body, { channel, language, pagePath });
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
 * Builds the `/docs/llms.txt` or `/docs/beta/llms.txt` index, prominently highlighting
 * `build-a-plugin/llm-coding-context`, linking to `llms-full.txt`, and surfacing the MCP summary.
 */
export function buildLlmsIndex({
  channel = CHANNEL_STABLE,
  version,
  stableVersion,
  cubismRange,
  docsBaseUrl,
  pages,
  mcpSummary,
}) {
  const isBeta = channel === CHANNEL_BETA;
  const resolvedVersion = version ?? stableVersion ?? "";
  const channelPathPrefix = isBeta ? "/beta" : "";
  const fullPath = `${docsBaseUrl}${channelPathPrefix}/llms-full.txt`;
  const mcpLlmsPath = `${docsBaseUrl}${channelPathPrefix}/mcp-llms.txt`;
  const exampleMdxPath = isBeta
    ? `${docsBaseUrl}/en/beta/build-a-plugin/python-sdk.mdx`
    : `${docsBaseUrl}/en/use/overview.mdx`;

  const lines = [
    isBeta ? "# Turboism Docs (Beta)" : "# Turboism Docs",
    "",
    isBeta
      ? `> The prerelease Beta product and developer documentation for Turboism (Beta ${resolvedVersion}, Cubism Editor ${cubismRange}).`
      : `> The authoritative product and developer documentation for Turboism (Stable ${resolvedVersion}, Cubism Editor ${cubismRange}).`,
    "",
    `- Full ${isBeta ? "Beta" : "Stable"} documentation (single file): [llms-full.txt](${fullPath})`,
    `- Synced MCP Server catalog summary: [mcp-llms.txt](${mcpLlmsPath})`,
    `- Per-page Markdown: append \`.mdx\` to any localized documentation URL (for example, \`${exampleMdxPath}\`). Localized editions are available under \`en\`, \`zh\`, \`ja\`, and \`ko\`.`,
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

  if (mcpSummary) {
    lines.push(
      "",
      "## MCP Server Catalog",
      "",
      `- [MCP Catalog Summary (${mcpSummary.counts.tools} tools, ${mcpSummary.counts.resources} resources, ${mcpSummary.counts.templates} templates, ${mcpSummary.counts.prompts} prompts)](${mcpLlmsPath}): Loopback-only MCP ${mcpSummary.protocolVersion} catalog for Turboism ${mcpSummary.releaseVersion} (MCP plugin ${mcpSummary.pluginVersion}).`,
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
 * Builds the `/docs/llms-full.txt` or `/docs/beta/llms-full.txt` full Markdown aggregation, placing
 * `build-a-plugin/llm-coding-context` first so coding agents always see core guidance immediately.
 */
export function buildLlmsFull({
  channel = CHANNEL_STABLE,
  version,
  stableVersion,
  cubismRange,
  docsBaseUrl,
  pages,
}) {
  const isBeta = channel === CHANNEL_BETA;
  const resolvedVersion = version ?? stableVersion ?? "";
  const indexUrl = isBeta ? `${docsBaseUrl}/beta/llms.txt` : `${docsBaseUrl}/llms.txt`;
  const ordered = [...pages].sort((a, b) => {
    if (a.slugString === LLM_CODING_CONTEXT_SLUG) return -1;
    if (b.slugString === LLM_CODING_CONTEXT_SLUG) return 1;
    return 0;
  });

  const preamble = [
    isBeta ? "# Turboism Docs — Full Beta Reference" : "# Turboism Docs — Full Stable Reference",
    "",
    `> ${isBeta ? "Beta" : "Stable"} ${resolvedVersion} (Cubism Editor ${cubismRange}) · Index: ${indexUrl}`,
  ].join("\n");

  const sections = ordered.map((page) => page.formattedMarkdown.trim());
  return `${[preamble, ...sections].join("\n\n---\n\n")}\n`;
}
