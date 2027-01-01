import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter } from "fumadocs-core/content/md/frontmatter";
import { defineI18n } from "fumadocs-core/i18n";
import { structure } from "fumadocs-core/mdx-plugins/remark-structure";
import { createFromSource } from "fumadocs-core/search/server";
import { loader } from "fumadocs-core/source";
import remarkMdx from "remark-mdx";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import { cleanProcessedMarkdown } from "../lib/llms-format.mjs";
import { createSearchLocaleOptions } from "../lib/search-tokenizer.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "..");
export const GENERATED_INDEX_DIR = join("lib", "generated");
export const DOCS_SEARCH_INDEX_SCHEMA_VERSION = 1;
export const DOCS_SEARCH_CHANNELS = [CHANNEL_STABLE, CHANNEL_BETA];
export const DOCS_SEARCH_LOCALES = ["en", "zh", "ja", "ko"];

const META_FILENAME_PATTERN = /^meta(?:\.[a-z-]+)?\.json$/;
const LOCALE_MDX_SUFFIX_PATTERN = /\.(zh|ja|ko)\.mdx$/;

/**
 * Infers the documentation locale from a content-relative MDX path.
 *
 * @param {string} relPath
 */
function inferLocaleFromRelPath(relPath) {
  const match = relPath.match(LOCALE_MDX_SUFFIX_PATTERN);
  return match ? match[1] : "en";
}

const DOCS_I18N = defineI18n({
  defaultLanguage: "en",
  languages: [...DOCS_SEARCH_LOCALES],
  fallbackLanguage: "en",
  hideLocale: "never",
  parser: "dot",
});

/**
 * Returns the generated filename for a `(channel, locale)` prebuilt docs search index.
 *
 * @param {"stable" | "beta"} channel
 * @param {string} locale
 */
export function getDocsSearchIndexFilename(channel, locale) {
  return `docs-search-${channel}-${locale}.json`;
}

/**
 * Extracts Fumadocs `structuredData` from expanded Markdown. Tries `remark-mdx` first so any
 * remaining inline JSX wrappers are stripped cleanly, and falls back to standard Markdown parsing
 * when expanded component prose contains literal braces (such as JSON envelope notation).
 *
 * @param {string} markdown
 */
function structureExpandedMarkdown(markdown) {
  try {
    return structure(markdown, [remarkMdx]);
  } catch {
    return structure(markdown);
  }
}

/**
 * Walks a docs content root and builds lightweight Fumadocs virtual source files
 * containing only frontmatter metadata, `structuredData`, and `meta*.json` tree files
 * (expanding registered custom MDX components via the shared `llms-format` pipeline
 * before structuring, and stripping `processedMarkdown` and compiled MDX JSX).
 *
 * @param {string} contentRoot
 * @param {"stable" | "beta"} channel
 */
function collectChannelSourceFiles(contentRoot, channel) {
  if (!existsSync(contentRoot)) {
    throw new Error(
      `Missing docs content directory: ${contentRoot}. Run scripts/compose-channels.mjs first.`,
    );
  }

  /** @type {Array<{ type: "page" | "meta"; path: string; data: Record<string, unknown> }>} */
  const files = [];

  /** @param {string} currentDir */
  const walk = (currentDir) => {
    const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }

      const relPath = relative(contentRoot, fullPath).replaceAll("\\", "/");
      if (entry.name.endsWith(".mdx")) {
        const raw = readFileSync(fullPath, "utf8");
        const parsed = frontmatter(raw);
        const data =
          parsed.data && typeof parsed.data === "object"
            ? /** @type {Record<string, unknown>} */ (parsed.data)
            : {};
        const language = inferLocaleFromRelPath(relPath);
        const expandedContent = cleanProcessedMarkdown(parsed.content, {
          channel,
          language,
          pagePath: relPath,
        });
        const structuredData = structureExpandedMarkdown(expandedContent);
        files.push({
          type: "page",
          path: relPath,
          data: {
            title: typeof data.title === "string" ? data.title : undefined,
            description: typeof data.description === "string" ? data.description : undefined,
            structuredData,
          },
        });
      } else if (META_FILENAME_PATTERN.test(entry.name)) {
        files.push({
          type: "meta",
          path: relPath,
          data: JSON.parse(readFileSync(fullPath, "utf8")),
        });
      }
    }
  };

  walk(contentRoot);
  return files;
}

/**
 * Builds pre-serialized ZBSearch indexes for all 8 `(channel, locale)` shards.
 *
 * @param {string} [repoRoot]
 */
export async function buildChannelDocsSearchIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  const channelConfigs = [
    {
      channel: CHANNEL_STABLE,
      baseUrl: "/",
      contentRoot: join(repoRoot, "content", "docs", "stable"),
    },
    {
      channel: CHANNEL_BETA,
      baseUrl: "/beta",
      contentRoot: join(repoRoot, "content", "docs", ".channels", "beta"),
    },
  ];

  /** @type {Array<{ channel: "stable" | "beta"; locale: string; filename: string; payload: { schemaVersion: number; channel: "stable" | "beta"; locale: string; type: "advanced"; pageCount: number; data: Record<string, unknown> } }>} */
  const shards = [];

  for (const { channel, baseUrl, contentRoot } of channelConfigs) {
    const files = collectChannelSourceFiles(contentRoot, channel);
    const source = loader({
      baseUrl,
      i18n: DOCS_I18N,
      source: { files },
    });

    for (const locale of DOCS_SEARCH_LOCALES) {
      const pages = source.getPages(locale);
      const localeScopedSource = {
        getPages: () => pages,
        getPageTree: (lang) => source.getPageTree(lang ?? locale),
      };

      const searchApi = createFromSource(localeScopedSource, {
        ...createSearchLocaleOptions(locale),
        sort: { enabled: false },
      });
      const exported = await searchApi.export();

      shards.push({
        channel,
        locale,
        filename: getDocsSearchIndexFilename(channel, locale),
        payload: {
          schemaVersion: DOCS_SEARCH_INDEX_SCHEMA_VERSION,
          channel,
          locale,
          type: "advanced",
          pageCount: pages.length,
          data: exported,
        },
      });
    }
  }

  return shards;
}

/**
 * Generates and writes all 8 `lib/generated/docs-search-<channel>-<locale>.json` files.
 *
 * @param {string} [repoRoot]
 */
export async function writeChannelDocsSearchIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  const shards = await buildChannelDocsSearchIndexes(repoRoot);
  const outDir = join(repoRoot, GENERATED_INDEX_DIR);
  mkdirSync(outDir, { recursive: true });

  const written = [];
  for (const shard of shards) {
    const filePath = join(outDir, shard.filename);
    const serialized = `${JSON.stringify(shard.payload)}\n`;
    writeFileSync(filePath, serialized, "utf8");
    written.push({
      channel: shard.channel,
      locale: shard.locale,
      filename: shard.filename,
      filePath,
      pageCount: shard.payload.pageCount,
      bytes: Buffer.byteLength(serialized, "utf8"),
    });
  }

  return written;
}

export async function main() {
  const startedAt = performance.now();
  const written = await writeChannelDocsSearchIndexes();
  const elapsedMs = (performance.now() - startedAt).toFixed(1);
  const lines = written.map(
    (entry) =>
      `  ${entry.channel}:${entry.locale} (${entry.filePath}): ${entry.pageCount} pages, ${(entry.bytes / 1024).toFixed(1)} KiB`,
  );
  console.log(
    `Built ${written.length} docs search indexes in ${elapsedMs}ms:\n${lines.join("\n")}`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
