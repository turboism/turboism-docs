import { readFile } from "node:fs/promises";
import path from "node:path";
import { createContentHighlighter } from "fumadocs-core/search";
import { create, getByID, load, search } from "zbsearch";
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import {
  DEFAULT_SEARCH_LOCALE,
  SUPPORTED_SEARCH_LOCALES,
  normalizeSearchLocale,
} from "./search-route.mjs";
import { createSearchLocaleOptions } from "./search-tokenizer.mjs";

export const DOCS_SEARCH_INDEX_SCHEMA_VERSION = 1;

const ADVANCED_SCHEMA = {
  content: "string",
  page_id: "string",
  type: "string",
  breadcrumbs: "string[]",
  tags: "enum[]",
  url: "string",
  locale: "enum",
  embeddings: "vector[512]",
};

/**
 * Restores a pre-serialized ZBSearch database snapshot for the given locale while
 * preserving the matching query-time tokenizer (`createCjkTokenizer` for CJK locales,
 * English tokenizer for `en`) without re-tokenizing indexed documents.
 *
 * @param {Record<string, unknown>} payload
 * @param {string} locale
 */
export function restoreDocsSearchDatabase(payload, locale) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid prebuilt docs search index payload.");
  }
  const normalizedLocale = normalizeSearchLocale(
    locale,
    SUPPORTED_SEARCH_LOCALES,
    DEFAULT_SEARCH_LOCALE,
  );
  const rawData =
    "data" in payload && payload.data && typeof payload.data === "object"
      ? /** @type {Record<string, unknown>} */ (payload.data)
      : payload;

  if ("schemaVersion" in payload && payload.schemaVersion !== DOCS_SEARCH_INDEX_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported docs search index schemaVersion: ${String(payload.schemaVersion)}`,
    );
  }

  const localeOptions = createSearchLocaleOptions(normalizedLocale);
  const db = create({
    schema: ADVANCED_SCHEMA,
    language: localeOptions.language,
    sort: { enabled: false },
    components: localeOptions.tokenizer ? { tokenizer: localeOptions.tokenizer } : undefined,
  });

  load(db, /** @type {any} */ (rawData));
  return db;
}

/**
 * Executes an advanced grouped search against a restored ZBSearch database and returns
 * raw Fumadocs-compatible search result objects with Markdown `<mark>` highlights.
 *
 * @param {ReturnType<typeof create>} db
 * @param {string} query
 * @param {{ limit?: number; tag?: string | string[] }} [options]
 */
export async function searchDocsDatabase(db, query, options = {}) {
  const trimmed = typeof query === "string" ? query.trim() : "";
  if (!trimmed) {
    return [];
  }

  const limit =
    typeof options.limit === "number" && Number.isInteger(options.limit) && options.limit > 0
      ? options.limit
      : 60;
  const tags =
    typeof options.tag === "string"
      ? [options.tag]
      : Array.isArray(options.tag)
        ? options.tag.filter(Boolean)
        : [];

  /** @type {Record<string, unknown>} */
  const params = {
    term: trimmed,
    limit,
    mode: "fulltext",
    groupBy: {
      properties: ["page_id"],
      maxResult: 8,
    },
    properties: ["content"],
  };
  if (tags.length > 0) {
    params.where = { tags: { containsAll: tags } };
  }

  const highlighter = createContentHighlighter(trimmed);
  const result = await search(db, /** @type {any} */ (params));
  const list = [];

  for (const item of result.groups ?? []) {
    const pageId = String(item.values[0]);
    const page = /** @type {any} */ (getByID(db, pageId));
    if (!page) {
      continue;
    }

    list.push({
      id: pageId,
      type: "page",
      content: highlighter.highlightMarkdown(page.content),
      breadcrumbs: page.breadcrumbs,
      url: page.url,
    });

    for (const hit of item.result) {
      const doc = /** @type {any} */ (hit.document);
      if (doc.type === "page") {
        continue;
      }
      list.push({
        id: String(doc.id),
        content: highlighter.highlightMarkdown(doc.content),
        breadcrumbs: doc.breadcrumbs,
        type: doc.type,
        url: doc.url,
      });
    }
  }

  return list.length > limit ? list.slice(0, limit) : list;
}

/**
 * Wraps a restored ZBSearch database into a SearchRouteHandler exposing both direct
 * array-returning `search()` (used by `scope=all` fusion) and `GET(request)`.
 *
 * @param {Record<string, unknown>} payload
 * @param {string} locale
 */
export function createPrebuiltDocsSearchHandler(payload, locale) {
  const db = restoreDocsSearchDatabase(payload, locale);

  /**
   * @param {string} query
   * @param {{ limit?: number; tag?: string | string[] }} [options]
   */
  async function searchDocs(query, options = {}) {
    return searchDocsDatabase(db, query, options);
  }

  /** @param {Request} request */
  async function GET(request) {
    const url = new URL(request.url);
    const query = url.searchParams.get("query") ?? "";
    if (!query.trim()) {
      return Response.json([]);
    }
    const rawLimit = url.searchParams.has("limit")
      ? Number(url.searchParams.get("limit"))
      : undefined;
    const limit =
      Number.isInteger(rawLimit) && /** @type {number} */ (rawLimit) > 0 ? rawLimit : undefined;
    const tagParam = url.searchParams.get("tag");
    const tag = tagParam ? tagParam.split(",").filter(Boolean) : undefined;
    return Response.json(await searchDocs(query, { limit, tag }));
  }

  return {
    search: searchDocs,
    GET,
  };
}

/** @type {Map<string, Promise<ReturnType<typeof createPrebuiltDocsSearchHandler>>>} */
const docsSearchHandlerCache = new Map();

/**
 * Lazily loads, deserializes, and caches a prebuilt `(channel, locale)` docs search
 * handler from `lib/generated/docs-search-<channel>-<locale>.json`.
 * Failed loads are evicted from the cache so subsequent requests can retry.
 *
 * @param {"stable" | "beta" | string} channel
 * @param {string} locale
 * @param {string} [generatedDir]
 */
export function loadChannelDocsSearchHandler(
  channel,
  locale,
  generatedDir = path.join(process.cwd(), "lib", "generated"),
) {
  const normalizedChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const normalizedLocale = normalizeSearchLocale(
    locale,
    SUPPORTED_SEARCH_LOCALES,
    DEFAULT_SEARCH_LOCALE,
  );
  const cacheKey = `${generatedDir}:${normalizedChannel}:${normalizedLocale}`;
  let pending = docsSearchHandlerCache.get(cacheKey);
  if (!pending) {
    const filePath = path.join(
      generatedDir,
      `docs-search-${normalizedChannel}-${normalizedLocale}.json`,
    );
    pending = readFile(filePath, "utf8")
      .then((raw) => {
        const parsed = JSON.parse(raw);
        if (parsed.channel && parsed.channel !== normalizedChannel) {
          throw new Error(
            `Docs search index channel mismatch in ${filePath}: expected "${normalizedChannel}", got "${parsed.channel}".`,
          );
        }
        if (parsed.locale && parsed.locale !== normalizedLocale) {
          throw new Error(
            `Docs search index locale mismatch in ${filePath}: expected "${normalizedLocale}", got "${parsed.locale}".`,
          );
        }
        return createPrebuiltDocsSearchHandler(parsed, normalizedLocale);
      })
      .catch((error) => {
        if (docsSearchHandlerCache.get(cacheKey) === pending) {
          docsSearchHandlerCache.delete(cacheKey);
        }
        throw error;
      });
    docsSearchHandlerCache.set(cacheKey, pending);
  }
  return pending;
}
