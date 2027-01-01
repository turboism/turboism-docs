import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";
import { ERROR_CODES_UI_STRINGS } from "./error-codes-ui-strings.mjs";
import {
  GROUP_METADATA,
  INSTALLER_EXIT_CODE_CATALOG,
  LOCALES,
  PAGE_METADATA,
  RUNTIME_ERROR_CODE_CATALOG,
} from "./error-codes/catalog.mjs";
import betaData from "./error-codes/data-beta.json" with { type: "json" };
import stableData from "./error-codes/data-stable.json" with { type: "json" };
import { splitIdentifierTokens } from "./sdk-symbol-search.mjs";

export const DEFAULT_FUSED_ERROR_CODES_LIMIT = 6;
export const DEFAULT_SCOPED_ERROR_CODES_LIMIT = 20;

const EXIT_CODE_QUERY_PATTERN =
  /^(?:(?:exit[\s_-]*code|退出码|終了コード|종료\s*코드)[\s:#_-]*)?(\d+)$/i;
const RUNTIME_CODE_QUERY_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/i;

function stripMarkdownFormatting(text) {
  return String(text ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function buildLocalizedRecord(getter) {
  const record = {};
  for (const locale of LOCALES) {
    record[locale] = getter(locale);
  }
  return record;
}

/**
 * Prepares a channel error-codes data manifest into an in-memory search index
 * covering all four locales while strictly preserving Stable/Beta isolation.
 */
export function prepareErrorCodesSearchIndex(rawData) {
  if (!rawData || typeof rawData !== "object") {
    throw new Error("Invalid error codes data payload.");
  }
  const channel = rawData.channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const entries = [];

  for (const item of rawData.installerExitCodes ?? []) {
    const meta = INSTALLER_EXIT_CODE_CATALOG[item.code];
    if (!meta) continue;
    const code = String(item.code);
    const codeLower = code.toLowerCase();
    const anchor = String(item.anchor ?? `exit-code-${code}`);
    const anchorLower = anchor.toLowerCase();
    const group = String(item.group ?? "installer-exit-codes");
    const blocking = meta.blocking ?? "no";
    const sources = (item.sources ?? []).map((src) => src.split("/").pop() ?? src);
    const symbols = Array.isArray(item.symbols) ? item.symbols : [];

    const groupLabelByLocale = buildLocalizedRecord(
      (loc) => GROUP_METADATA[group]?.[loc]?.heading ?? group,
    );
    const blockingLabelByLocale = buildLocalizedRecord(
      (loc) => PAGE_METADATA[loc]?.blockingLabels?.[blocking] ?? blocking,
    );
    const triggerByLocale = buildLocalizedRecord((loc) =>
      stripMarkdownFormatting(meta[loc]?.trigger ?? meta.en?.trigger ?? ""),
    );
    const recoveryByLocale = buildLocalizedRecord((loc) =>
      stripMarkdownFormatting(meta[loc]?.recovery ?? meta.en?.recovery ?? ""),
    );
    const textLowerByLocale = buildLocalizedRecord((loc) =>
      `${groupLabelByLocale[loc]} ${triggerByLocale[loc]} ${recoveryByLocale[loc]}`.toLowerCase(),
    );

    const sourceTokens = new Set([
      ...sources.flatMap((s) => splitIdentifierTokens(s)),
      ...symbols.flatMap((s) => splitIdentifierTokens(s)),
    ]);
    const sourcesLower = sources.map((s) => s.toLowerCase());
    const symbolsLower = symbols.map((s) => s.toLowerCase());

    entries.push({
      kind: "exit-code",
      code,
      codeLower,
      anchor,
      anchorLower,
      group,
      groupLower: group.toLowerCase(),
      blocking,
      sourcesLower,
      symbolsLower,
      codeTokens: new Set([codeLower, "exit", "code", ...splitIdentifierTokens(anchor)]),
      sourceTokens,
      groupLabelByLocale,
      blockingLabelByLocale,
      triggerByLocale,
      textLowerByLocale,
    });
  }

  for (const item of rawData.runtimeErrorCodes ?? []) {
    const meta = RUNTIME_ERROR_CODE_CATALOG[item.code];
    if (!meta) continue;
    const code = String(item.code);
    const codeLower = code.toLowerCase();
    const anchor = String(item.anchor ?? codeLower);
    const anchorLower = anchor.toLowerCase();
    const group = String(item.group ?? "");
    const blocking = meta.blocking ?? "yes";
    const sources = (item.sources ?? []).map((src) => src.split("/").pop() ?? src);

    const groupLabelByLocale = buildLocalizedRecord(
      (loc) => GROUP_METADATA[group]?.[loc]?.heading ?? group,
    );
    const blockingLabelByLocale = buildLocalizedRecord(
      (loc) => PAGE_METADATA[loc]?.blockingLabels?.[blocking] ?? blocking,
    );
    const triggerByLocale = buildLocalizedRecord((loc) =>
      stripMarkdownFormatting(meta[loc]?.trigger ?? meta.en?.trigger ?? ""),
    );
    const recoveryByLocale = buildLocalizedRecord((loc) =>
      stripMarkdownFormatting(meta[loc]?.recovery ?? meta.en?.recovery ?? ""),
    );
    const textLowerByLocale = buildLocalizedRecord((loc) =>
      `${groupLabelByLocale[loc]} ${triggerByLocale[loc]} ${recoveryByLocale[loc]}`.toLowerCase(),
    );

    const codeTokens = new Set(splitIdentifierTokens(code));
    const sourceTokens = new Set(sources.flatMap((s) => splitIdentifierTokens(s)));
    const sourcesLower = sources.map((s) => s.toLowerCase());

    entries.push({
      kind: "runtime",
      code,
      codeLower,
      anchor,
      anchorLower,
      group,
      groupLower: group.toLowerCase(),
      blocking,
      sourcesLower,
      symbolsLower: [],
      codeTokens,
      sourceTokens,
      groupLabelByLocale,
      blockingLabelByLocale,
      triggerByLocale,
      textLowerByLocale,
    });
  }

  return {
    channel,
    sourceRef: rawData.sourceRef ?? "",
    entries,
  };
}

const channelIndexCache = new Map();

export function loadChannelErrorCodesIndex(channel = CHANNEL_STABLE) {
  const normalizedChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  let cached = channelIndexCache.get(normalizedChannel);
  if (!cached) {
    const rawData = normalizedChannel === CHANNEL_BETA ? betaData : stableData;
    cached = prepareErrorCodesSearchIndex(rawData);
    channelIndexCache.set(normalizedChannel, cached);
  }
  return cached;
}

export function buildErrorCodeResultUrl({ channel, locale, anchor }) {
  const safeLocale = normalizeLocale(locale);
  const channelPrefix = channel === CHANNEL_BETA ? "/beta" : "";
  return `/docs/${safeLocale}${channelPrefix}/reference/error-codes#${anchor}`;
}

function scoreEntry(entry, queryLower, queryTokens, exitCodeQueryNumber, safeLocale) {
  let score = 0;

  if (entry.kind === "exit-code") {
    if (exitCodeQueryNumber !== null && entry.code === exitCodeQueryNumber) {
      score += 1350;
    } else if (entry.anchorLower === queryLower) {
      score += 1300;
    }
  } else if (entry.codeLower === queryLower || entry.anchorLower === queryLower) {
    score += 1400;
  } else if (entry.codeLower.startsWith(queryLower)) {
    score += 950;
  } else if (queryLower.length >= 3 && entry.codeLower.includes(queryLower)) {
    score += 800;
  }

  if (
    queryLower.length >= 3 &&
    (entry.symbolsLower.some((sym) => sym === queryLower || sym.includes(queryLower)) ||
      entry.sourcesLower.some((src) => src === queryLower || src.includes(queryLower)))
  ) {
    score += 520;
  }

  if (queryLower.length >= 3 && entry.groupLower.includes(queryLower)) {
    score += 320;
  }

  const localeText = entry.textLowerByLocale[safeLocale] || "";
  const enText = entry.textLowerByLocale.en || "";

  if (queryLower.length >= 2) {
    if (localeText.includes(queryLower)) {
      score += 260;
    } else if (enText.includes(queryLower)) {
      score += 200;
    }
  }

  if (queryTokens.length > 0) {
    let matchedCodeTokens = 0;
    let matchedAnyTokens = 0;

    for (const token of queryTokens) {
      const inCode =
        entry.codeTokens.has(token) || (token.length >= 3 && entry.codeLower.includes(token));
      if (inCode) {
        matchedCodeTokens += 1;
        matchedAnyTokens += 1;
        continue;
      }
      if (
        entry.sourceTokens.has(token) ||
        (token.length >= 3 &&
          (entry.groupLower.includes(token) ||
            localeText.includes(token) ||
            enText.includes(token)))
      ) {
        matchedAnyTokens += 1;
      }
    }

    if (matchedAnyTokens === 0 && score === 0) {
      return 0;
    }

    if (entry.kind === "runtime" && matchedCodeTokens === queryTokens.length) {
      score += 720 + matchedCodeTokens * 45;
    } else if (matchedAnyTokens === queryTokens.length && queryTokens.length > 1) {
      score += 360 + matchedAnyTokens * 40;
    } else if (matchedCodeTokens > 0) {
      score += matchedCodeTokens * 120;
    } else if (matchedAnyTokens > 0) {
      score += matchedAnyTokens * 50;
    }
  }

  return score;
}

/**
 * Searches the prepared error-codes index and returns ranked search results
 * linking directly to the localized Error Codes reference page `#anchor`.
 */
export function searchErrorCodes(index, query, options = {}) {
  const trimmed = String(query ?? "").trim();
  if (!trimmed || !index || !Array.isArray(index.entries)) {
    return [];
  }

  const safeLocale = normalizeLocale(options.locale ?? "en");
  const limit = Number.isFinite(options.limit) ? options.limit : DEFAULT_SCOPED_ERROR_CODES_LIMIT;
  const includeScore = Boolean(options.includeScore);
  const queryLower = trimmed.toLowerCase();
  const queryTokens = splitIdentifierTokens(trimmed);
  const exitCodeMatch = EXIT_CODE_QUERY_PATTERN.exec(trimmed);
  const exitCodeQueryNumber = exitCodeMatch ? exitCodeMatch[1] : null;
  const ui = ERROR_CODES_UI_STRINGS[safeLocale] ?? ERROR_CODES_UI_STRINGS.en;

  const scored = [];
  for (const entry of index.entries) {
    const score = scoreEntry(entry, queryLower, queryTokens, exitCodeQueryNumber, safeLocale);
    if (score <= 0) continue;
    scored.push({ entry, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.code.localeCompare(b.entry.code);
  });

  return scored.slice(0, limit).map(({ entry, score }) => {
    const groupLabel = entry.groupLabelByLocale[safeLocale] ?? entry.groupLabelByLocale.en ?? "";
    const blockingLabel =
      entry.blockingLabelByLocale[safeLocale] ?? entry.blockingLabelByLocale.en ?? entry.blocking;
    const summary = entry.triggerByLocale[safeLocale] ?? entry.triggerByLocale.en ?? "";
    const displayLabel =
      entry.kind === "exit-code" ? `${ui.exitCodeDisplayPrefix} ${entry.code}` : entry.code;

    const item = {
      id: `error-code:${index.channel}:${entry.anchor}`,
      type: "page",
      url: buildErrorCodeResultUrl({
        channel: index.channel,
        locale: safeLocale,
        anchor: entry.anchor,
      }),
      content: displayLabel,
      errorCode: {
        code: entry.code,
        kind: entry.kind,
        anchor: entry.anchor,
        group: entry.group,
        groupLabel,
        blocking: entry.blocking,
        blockingLabel,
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
 * Fuses structured error-code search hits into the merged result array for `scope=all`.
 * Promotes high-confidence error codes, underscore fragments, and exit-code queries to the top.
 */
export function fuseErrorCodeSearchResults({
  mergedResults,
  errorCodeResults,
  query,
  maxErrorCodesInAll = DEFAULT_FUSED_ERROR_CODES_LIMIT,
}) {
  if (!Array.isArray(errorCodeResults) || errorCodeResults.length === 0) {
    return mergedResults;
  }

  const trimmed = String(query ?? "").trim();
  const isErrorCodeQuery =
    RUNTIME_CODE_QUERY_PATTERN.test(trimmed) || EXIT_CODE_QUERY_PATTERN.test(trimmed);

  const strippedErrorCodes = errorCodeResults.slice(0, maxErrorCodesInAll).map((item) => {
    const clone = { ...item };
    delete clone._score;
    return clone;
  });

  if (mergedResults.length === 0) {
    return strippedErrorCodes;
  }

  if (isErrorCodeQuery || (errorCodeResults[0]?._score ?? 0) >= 700) {
    return [...strippedErrorCodes, ...mergedResults];
  }

  const insertIndex = Math.min(3, mergedResults.length);
  return [
    ...mergedResults.slice(0, insertIndex),
    ...strippedErrorCodes,
    ...mergedResults.slice(insertIndex),
  ];
}
