import { readFile } from "node:fs/promises";
import path from "node:path";
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";
import { splitIdentifierTokens } from "./sdk-symbol-search.mjs";

export const DEFAULT_FUSED_MCP_LIMIT = 6;
export const DEFAULT_SCOPED_MCP_LIMIT = 30;

const KIND_BONUS = {
  tool: 40,
  resource: 30,
  template: 25,
  prompt: 20,
};

/**
 * Prepares a generated `mcp-catalog-{stable,beta}.json` index into a fast
 * in-memory search structure.
 */
export function prepareMcpCatalogIndex(rawIndex) {
  if (!rawIndex || typeof rawIndex !== "object" || !Array.isArray(rawIndex.entries)) {
    throw new Error("Invalid MCP catalog index payload.");
  }
  const channel = rawIndex.channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const entries = rawIndex.entries.map((entry) => {
    const name = String(entry.name ?? "");
    const nameLower = name.toLowerCase();
    const domain = String(entry.domain ?? "general");
    const domainLower = domain.toLowerCase();
    const effect = entry.effect ? String(entry.effect) : null;
    const effectLower = effect ? effect.toLowerCase() : "";
    const anchor = String(entry.anchor ?? "");
    const kind = String(entry.kind ?? "tool");
    const descriptions = entry.description ?? {};
    const descriptionLowerByLocale = {
      en: String(descriptions.en ?? "").toLowerCase(),
      zh: String(descriptions.zh ?? "").toLowerCase(),
      ja: String(descriptions.ja ?? "").toLowerCase(),
      ko: String(descriptions.ko ?? "").toLowerCase(),
    };
    const tokens = new Set([
      ...splitIdentifierTokens(name),
      ...splitIdentifierTokens(domain),
      ...(effect ? splitIdentifierTokens(effect) : []),
    ]);

    return {
      kind,
      name,
      nameLower,
      domain,
      domainLower,
      effect,
      effectLower,
      anchor,
      description: descriptions,
      descriptionLowerByLocale,
      tokens,
    };
  });

  return {
    channel,
    releaseVersion: rawIndex.releaseVersion ?? "",
    pluginVersion: rawIndex.pluginVersion ?? "",
    entries,
  };
}

const channelIndexCache = new Map();

export async function loadChannelMcpCatalogIndex(
  channel,
  generatedDir = path.join(process.cwd(), "lib", "generated"),
) {
  const normalizedChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const cacheKey = `${generatedDir}:${normalizedChannel}`;
  let pending = channelIndexCache.get(cacheKey);
  if (!pending) {
    const filePath = path.join(generatedDir, `mcp-catalog-${normalizedChannel}.json`);
    pending = readFile(filePath, "utf8")
      .then((raw) => prepareMcpCatalogIndex(JSON.parse(raw)))
      .catch((error) => {
        if (channelIndexCache.get(cacheKey) === pending) {
          channelIndexCache.delete(cacheKey);
        }
        throw error;
      });
    channelIndexCache.set(cacheKey, pending);
  }
  return pending;
}

export function buildMcpResultUrl({ channel, locale, anchor }) {
  const safeLocale = normalizeLocale(locale);
  const channelPrefix = channel === CHANNEL_BETA ? "/beta" : "";
  return `/docs/${safeLocale}${channelPrefix}/build-a-plugin/mcp#${anchor}`;
}

function scoreEntry(entry, queryLower, queryTokens, safeLocale) {
  let score = 0;

  if (entry.nameLower === queryLower) {
    score += 1200;
  } else if (entry.nameLower.startsWith(queryLower)) {
    score += 800;
  } else if (entry.nameLower.includes(queryLower)) {
    score += 550;
  }

  if (entry.domainLower === queryLower) {
    score += 420;
  } else if (entry.domainLower.includes(queryLower)) {
    score += 220;
  }

  if (entry.effectLower && entry.effectLower === queryLower) {
    score += 240;
  }

  const localeDesc = entry.descriptionLowerByLocale[safeLocale] || "";
  const enDesc = entry.descriptionLowerByLocale.en || "";

  if (localeDesc && localeDesc.includes(queryLower)) {
    score += 260;
  } else if (enDesc && enDesc.includes(queryLower)) {
    score += 200;
  }

  if (queryTokens.length > 0) {
    let matchedTokens = 0;
    for (const token of queryTokens) {
      if (
        entry.tokens.has(token) ||
        entry.nameLower.includes(token) ||
        entry.domainLower.includes(token) ||
        (localeDesc && localeDesc.includes(token)) ||
        (enDesc && enDesc.includes(token))
      ) {
        matchedTokens += 1;
      }
    }
    if (matchedTokens === 0 && score === 0) {
      return 0;
    }
    if (matchedTokens === queryTokens.length) {
      score += 300 + matchedTokens * 40;
    } else {
      score += matchedTokens * 55;
    }
  }

  if (score === 0) return 0;
  return score + (KIND_BONUS[entry.kind] ?? 0);
}

/**
 * Searches the prepared MCP catalog index and returns ranked search results
 * linking directly to the localized MCP docs page anchor.
 */
export function searchMcpCatalog(index, query, options = {}) {
  const trimmed = String(query ?? "").trim();
  if (!trimmed || !index || !Array.isArray(index.entries)) {
    return [];
  }

  const safeLocale = normalizeLocale(options.locale ?? "en");
  const limit = Number.isFinite(options.limit) ? options.limit : DEFAULT_SCOPED_MCP_LIMIT;
  const includeScore = Boolean(options.includeScore);
  const queryLower = trimmed.toLowerCase();
  const queryTokens = splitIdentifierTokens(trimmed);

  const scored = [];
  for (const entry of index.entries) {
    const score = scoreEntry(entry, queryLower, queryTokens, safeLocale);
    if (score <= 0) continue;
    scored.push({ entry, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.name.localeCompare(b.entry.name);
  });

  return scored.slice(0, limit).map(({ entry, score }) => {
    const summary = entry.description[safeLocale] ?? entry.description.en ?? "";
    const item = {
      id: `mcp:${index.channel}:${entry.kind}:${entry.name}`,
      type: "page",
      url: buildMcpResultUrl({
        channel: index.channel,
        locale: safeLocale,
        anchor: entry.anchor,
      }),
      content: entry.name,
      mcp: {
        kind: entry.kind,
        name: entry.name,
        domain: entry.domain,
        effect: entry.effect,
        summary,
      },
    };
    if (includeScore) {
      item._score = score;
    }
    return item;
  });
}

/**
 * Fuses MCP catalog search hits into the merged docs + SDK result array for `scope=all`.
 * Promotes strong MCP identifier queries (`turboism.*` / `turboism://*`) near the top.
 */
export function fuseMcpSearchResults({
  mergedResults,
  mcpResults,
  query,
  maxMcpInAll = DEFAULT_FUSED_MCP_LIMIT,
}) {
  if (!Array.isArray(mcpResults) || mcpResults.length === 0) {
    return mergedResults;
  }

  const trimmed = String(query ?? "")
    .trim()
    .toLowerCase();
  const isMcpIdentifierQuery =
    trimmed.startsWith("turboism.") || trimmed.startsWith("turboism://") || trimmed.includes("mcp");

  const strippedMcp = mcpResults.slice(0, maxMcpInAll).map((item) => {
    const clone = { ...item };
    delete clone._score;
    return clone;
  });

  if (mergedResults.length === 0) {
    return strippedMcp;
  }

  if (isMcpIdentifierQuery || (mcpResults[0]?._score ?? 0) >= 800) {
    return [...strippedMcp, ...mergedResults];
  }

  const insertIndex = Math.min(3, mergedResults.length);
  return [
    ...mergedResults.slice(0, insertIndex),
    ...strippedMcp,
    ...mergedResults.slice(insertIndex),
  ];
}
