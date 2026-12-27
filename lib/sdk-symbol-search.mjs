import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_SEARCH_SCOPE,
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_PYTHON,
  SUPPORTED_SEARCH_SCOPES,
  normalizeSearchScope,
} from "./search-scope.mjs";

export {
  DEFAULT_SEARCH_SCOPE,
  SEARCH_SCOPE_ALL,
  SEARCH_SCOPE_DOCS,
  SEARCH_SCOPE_JAVA,
  SEARCH_SCOPE_PYTHON,
  SUPPORTED_SEARCH_SCOPES,
  normalizeSearchScope,
};

export const DEFAULT_FUSED_SDK_LIMIT = 8;
export const DEFAULT_SCOPED_SDK_LIMIT = 30;

const LANGUAGE_BY_CODE = ["java", "python"];
const KIND_BY_CODE = ["package", "type", "member", "module", "class", "function", "variable"];
const KIND_BONUS = {
  type: 60,
  class: 60,
  package: 50,
  module: 50,
  member: 20,
  function: 20,
  variable: 10,
};

/**
 * Splits camelCase, PascalCase, snake_case, kebab-case, and dot-separated
 * identifiers into lowercase search tokens.
 *
 * @param {string} input
 * @returns {string[]}
 */
export function splitIdentifierTokens(input) {
  if (typeof input !== "string" || input.length === 0) {
    return [];
  }
  const separated = input
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  return separated
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function buildSymbolUrl({ language, kind, name, container, owner, anchor, basePath }) {
  if (language === "java") {
    const pkgPath = container.replaceAll(".", "/");
    if (kind === "package") {
      return anchor ? `${basePath}/${anchor}` : `${basePath}/${pkgPath}/package-summary.html`;
    }
    if (kind === "type") {
      return anchor ? `${basePath}/${anchor}` : `${basePath}/${pkgPath}/${name}.html`;
    }
    const memberAnchor = anchor || name;
    return `${basePath}/${pkgPath}/${owner}.html#${memberAnchor}`;
  }
  // Python pdoc
  const modPath = container.replaceAll(".", "/");
  if (kind === "module") {
    return `${basePath}/${modPath}.html`;
  }
  return `${basePath}/${modPath}.html#${name}`;
}

/**
 * Expands a compact build-time SDK symbol index JSON object into a fast
 * in-memory search structure shared across all locales for a channel.
 *
 * @param {any} rawIndex
 */
export function prepareSdkSymbolIndex(rawIndex) {
  if (!rawIndex || typeof rawIndex !== "object" || !Array.isArray(rawIndex.entries)) {
    throw new Error("Invalid SDK symbol index payload.");
  }
  const channel = rawIndex.channel === "beta" ? "beta" : "stable";
  const containers = Array.isArray(rawIndex.containers) ? rawIndex.containers : [];
  const owners = Array.isArray(rawIndex.owners) ? rawIndex.owners : [];
  const javaBasePath =
    rawIndex.sources?.java?.basePath ?? (channel === "beta" ? "/docs/sdk-beta" : "/docs/sdk");
  const pythonBasePath = rawIndex.sources?.python?.basePath ?? "/docs/python-sdk";

  const items = new Array(rawIndex.entries.length);
  for (let i = 0; i < rawIndex.entries.length; i += 1) {
    const tuple = rawIndex.entries[i];
    const langCode = tuple[0];
    const kindCode = tuple[1];
    const name = tuple[2];
    const containerIdx = tuple[3];
    const ownerIdx = tuple[4] ?? -1;
    const anchor = tuple[5] ?? "";
    const summary = tuple[6] ?? "";

    const language = LANGUAGE_BY_CODE[langCode] ?? "java";
    const kind = KIND_BY_CODE[kindCode] ?? "member";
    const container = containerIdx >= 0 ? (containers[containerIdx] ?? "") : "";
    const owner = ownerIdx >= 0 ? (owners[ownerIdx] ?? null) : null;
    const basePath = language === "python" ? pythonBasePath : javaBasePath;
    const url = buildSymbolUrl({ language, kind, name, container, owner, anchor, basePath });

    const nameNoParens = name.replace(/\(.*$/, "");
    const lastDot = nameNoParens.lastIndexOf(".");
    const leafName = lastDot === -1 ? nameNoParens : nameNoParens.slice(lastDot + 1);
    const leafLower = leafName.toLowerCase();
    const nameNoParensLower = nameNoParens.toLowerCase();
    const ownerLeafLower = owner ? `${owner.toLowerCase()}.${leafLower}` : "";
    const containerLower = container.toLowerCase();
    const qualifiedLower =
      kind === "package" || kind === "module"
        ? containerLower
        : owner
          ? `${containerLower}.${owner.toLowerCase()}.${nameNoParensLower}`
          : `${containerLower}.${nameNoParensLower}`;

    const tokenSource =
      kind === "package" || kind === "module"
        ? container
        : owner
          ? `${owner} ${nameNoParens}`
          : nameNoParens;
    const camelTokens = splitIdentifierTokens(tokenSource);

    items[i] = {
      id: `sdk:${channel}:${language}:${kind}:${container}:${owner ?? ""}:${name}:${anchor || i}`,
      language,
      kind,
      name,
      container,
      owner,
      summary,
      url,
      leafLower,
      nameNoParensLower,
      ownerLeafLower,
      qualifiedLower,
      camelTokens,
      summaryLower: summary ? summary.toLowerCase() : "",
      nameLen: name.length,
      qualifiedLen: qualifiedLower.length,
    };
  }

  return {
    channel,
    sources: rawIndex.sources ?? {},
    items,
  };
}

/** @type {Map<string, Promise<ReturnType<typeof prepareSdkSymbolIndex>>>} */
const channelIndexCache = new Map();

/**
 * Lazily reads, parses, prepares, and caches the generated SDK symbol index
 * for a single documentation channel (`stable` or `beta`). Shared across all
 * four locales so symbol data is never duplicated per language.
 *
 * @param {"stable" | "beta"} channel
 * @param {string} [repoRoot]
 */
export function loadChannelSdkSymbolIndex(channel, repoRoot = process.cwd()) {
  const normalizedChannel = channel === "beta" ? "beta" : "stable";
  const cacheKey = `${repoRoot}:${normalizedChannel}`;
  let cached = channelIndexCache.get(cacheKey);
  if (!cached) {
    const fileName =
      normalizedChannel === "beta" ? "sdk-symbols-beta.json" : "sdk-symbols-stable.json";
    const filePath = path.join(repoRoot, "lib", "generated", fileName);
    cached = readFile(filePath, "utf8").then((raw) => prepareSdkSymbolIndex(JSON.parse(raw)));
    channelIndexCache.set(cacheKey, cached);
    cached.catch(() => {
      if (channelIndexCache.get(cacheKey) === cached) {
        channelIndexCache.delete(cacheKey);
      }
    });
  }
  return cached;
}

function matchCamelTokens(queryTokens, entryTokens) {
  if (queryTokens.length === 0 || entryTokens.length === 0) return 0;
  let exactHits = 0;
  let prefixHits = 0;
  for (let i = 0; i < queryTokens.length; i += 1) {
    const qt = queryTokens[i];
    let bestForToken = 0;
    for (let j = 0; j < entryTokens.length; j += 1) {
      const et = entryTokens[j];
      if (et === qt) {
        bestForToken = 2;
        break;
      }
      if (et.startsWith(qt)) {
        bestForToken = Math.max(bestForToken, 1);
      }
    }
    if (bestForToken === 0) return 0;
    if (bestForToken === 2) exactHits += 1;
    else prefixHits += 1;
  }
  if (exactHits === queryTokens.length && queryTokens.length === entryTokens.length) {
    return 480;
  }
  if (exactHits === queryTokens.length) {
    return 400;
  }
  return 300 + exactHits * 30 + prefixHits * 10;
}

function scoreEntry(entry, rawQuery, rawLower, terms, queryTokens) {
  let score = 0;
  let isExact = false;
  const isContainerKind = entry.kind === "package" || entry.kind === "module";
  const isTypeKind = entry.kind === "type" || entry.kind === "class";
  const hasSymbolPunctuationOrCase = /[A-Z._()]/.test(rawQuery);

  // Full query exact match
  const matchesQualified =
    entry.qualifiedLower === rawLower ||
    (entry.ownerLeafLower && entry.ownerLeafLower === rawLower);
  const matchesLeaf =
    !isContainerKind && (entry.leafLower === rawLower || entry.nameNoParensLower === rawLower);

  if (matchesQualified || matchesLeaf) {
    isExact = matchesQualified || isTypeKind || hasSymbolPunctuationOrCase;
    score += 1200;
    if (isTypeKind) {
      score += 140;
    } else if (isContainerKind) {
      score += 120;
    }
  } else if (
    entry.leafLower.startsWith(rawLower) ||
    entry.nameNoParensLower.startsWith(rawLower) ||
    (entry.ownerLeafLower && entry.ownerLeafLower.startsWith(rawLower)) ||
    entry.qualifiedLower.startsWith(rawLower)
  ) {
    score += 550;
  }

  // CamelCase / snake_case / dotted token matching
  if (queryTokens.length > 0) {
    const camelScore = matchCamelTokens(queryTokens, entry.camelTokens);
    if (camelScore > 0) {
      score += camelScore;
    }
  }

  // All whitespace-delimited terms must match somewhere
  for (let i = 0; i < terms.length; i += 1) {
    const term = terms[i];
    if (
      entry.leafLower === term ||
      entry.nameNoParensLower === term ||
      entry.qualifiedLower === term
    ) {
      score += 320;
    } else if (
      entry.leafLower.startsWith(term) ||
      entry.nameNoParensLower.startsWith(term) ||
      entry.qualifiedLower.startsWith(term)
    ) {
      score += 220;
    } else if (entry.leafLower.includes(term) || entry.nameNoParensLower.includes(term)) {
      score += 160;
    } else if (entry.qualifiedLower.includes(term)) {
      score += 110;
    } else if (term.length >= 3 && entry.summaryLower && entry.summaryLower.includes(term)) {
      score += 30;
    } else {
      // Fall back to camelCase token matching for multi-word queries like "action registry"
      let matchedCamel = false;
      for (let j = 0; j < entry.camelTokens.length; j += 1) {
        if (entry.camelTokens[j].startsWith(term)) {
          matchedCamel = true;
          break;
        }
      }
      if (matchedCamel) {
        score += 140;
      } else {
        return null;
      }
    }
  }

  if (score === 0) return null;
  score += KIND_BONUS[entry.kind] ?? 0;
  return { score, isExact };
}

/**
 * Searches a prepared channel SDK symbol index and returns ranked, capped
 * Fumadocs-compatible result items with `sdk` metadata.
 *
 * @param {ReturnType<typeof prepareSdkSymbolIndex>} preparedIndex
 * @param {string} rawQuery
 * @param {{ scope?: "all" | "docs" | "java" | "python"; limit?: number; includeScore?: boolean }} [options]
 */
export function searchSdkSymbols(preparedIndex, rawQuery, options = {}) {
  const scope = normalizeSearchScope(options.scope);
  if (scope === SEARCH_SCOPE_DOCS) {
    return [];
  }
  const trimmed = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (trimmed.length === 0) {
    return [];
  }

  const maxResults =
    typeof options.limit === "number" && options.limit >= 0
      ? options.limit
      : scope === SEARCH_SCOPE_ALL
        ? DEFAULT_FUSED_SDK_LIMIT
        : DEFAULT_SCOPED_SDK_LIMIT;
  if (maxResults === 0) {
    return [];
  }

  const rawLower = trimmed.toLowerCase();
  const terms = rawLower.split(/\s+/).filter(Boolean);
  const queryTokens = splitIdentifierTokens(trimmed);
  const languageFilter =
    scope === SEARCH_SCOPE_JAVA ? "java" : scope === SEARCH_SCOPE_PYTHON ? "python" : null;

  /** @type {Array<{ entry: any; score: number; isExact: boolean }>} */
  const top = [];
  const items = preparedIndex.items;

  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i];
    if (languageFilter && entry.language !== languageFilter) {
      continue;
    }
    const result = scoreEntry(entry, trimmed, rawLower, terms, queryTokens);
    if (!result) continue;

    const { score, isExact } = result;
    if (top.length === maxResults) {
      const worst = top[maxResults - 1];
      if (score < worst.score || (score === worst.score && entry.nameLen >= worst.entry.nameLen)) {
        continue;
      }
    }

    let pos = top.length < maxResults ? top.length : maxResults - 1;
    if (top.length < maxResults) {
      top.push(/** @type {any} */ (null));
    }
    while (pos > 0) {
      const prev = top[pos - 1];
      const better =
        score > prev.score ||
        (score === prev.score && entry.nameLen < prev.entry.nameLen) ||
        (score === prev.score &&
          entry.nameLen === prev.entry.nameLen &&
          entry.qualifiedLen < prev.entry.qualifiedLen);
      if (better) {
        top[pos] = prev;
        pos -= 1;
      } else {
        break;
      }
    }
    top[pos] = { entry, score, isExact };
  }

  return top.map(({ entry, score, isExact }) => {
    const item = {
      id: entry.id,
      type: "page",
      url: entry.url,
      content: entry.name,
      sdk: {
        language: entry.language,
        kind: entry.kind,
        symbol: entry.name,
        container: entry.container,
        owner: entry.owner,
        summary: entry.summary,
      },
    };
    if (options.includeScore) {
      return { ...item, _score: score, _exact: isExact };
    }
    return item;
  });
}

const MAX_PROMOTED_EXACT_SDK = 3;
const DOTTED_IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

/**
 * Returns true when the trimmed query is a dotted package, module, or qualified
 * symbol identifier (e.g. `turboism.action`, `dev.turboism.sdk.cubism.expressionpose`,
 * `ActionRegistry.Action`), excluding version numbers like `5.3.05`.
 *
 * @param {string | null | undefined} query
 */
export function isDottedIdentifierQuery(query) {
  if (typeof query !== "string") return false;
  return DOTTED_IDENTIFIER_PATTERN.test(query.trim());
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function filterDocsForDottedIdentifier(docsResults, query) {
  if (!isDottedIdentifierQuery(query) || docsResults.length === 0) {
    return docsResults;
  }
  const needle = query.trim().toLowerCase();
  const boundaryPattern = new RegExp(`(?<![a-z0-9_.])${escapeRegExp(needle)}(?![a-z0-9_.])`, "i");
  const matchingPageUrls = new Set();
  for (const item of docsResults) {
    if (!item || typeof item !== "object") continue;
    const content = typeof item.content === "string" ? item.content : "";
    const url = typeof item.url === "string" ? item.url : "";
    if (boundaryPattern.test(content) || boundaryPattern.test(url)) {
      matchingPageUrls.add(url.split("#", 1)[0]);
    }
  }
  if (matchingPageUrls.size === 0) {
    return [];
  }
  return docsResults.filter((item) => {
    if (!item || typeof item !== "object" || typeof item.url !== "string") return false;
    return matchingPageUrls.has(item.url.split("#", 1)[0]);
  });
}

/**
 * Fuses MDX documentation search results with ranked SDK symbol results while
 * preventing broad queries from drowning out core MDX guide pages.
 *
 * @param {{
 *   docsResults: any[];
 *   sdkResults: any[];
 *   query?: string;
 *   maxSdkInAll?: number;
 * }} params
 */
export function mergeSearchResults({
  docsResults,
  sdkResults,
  query = "",
  maxSdkInAll = DEFAULT_FUSED_SDK_LIMIT,
}) {
  const safeDocs = filterDocsForDottedIdentifier(
    Array.isArray(docsResults) ? docsResults : [],
    query,
  );
  const safeSdk = Array.isArray(sdkResults) ? sdkResults.slice(0, maxSdkInAll) : [];

  if (safeSdk.length === 0) {
    return safeDocs;
  }

  const stripMeta = (item) => {
    if ("_score" in item || "_exact" in item) {
      const rest = { ...item };
      delete rest._score;
      delete rest._exact;
      return rest;
    }
    return item;
  };

  if (safeDocs.length === 0) {
    return safeSdk.map(stripMeta);
  }

  const promotedExact = [];
  const trailingSdk = [];
  for (const item of safeSdk) {
    if (item._exact && promotedExact.length < MAX_PROMOTED_EXACT_SDK) {
      promotedExact.push(stripMeta(item));
    } else {
      trailingSdk.push(stripMeta(item));
    }
  }

  return [...promotedExact, ...safeDocs, ...trailingSdk];
}
