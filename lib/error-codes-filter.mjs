import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";
import {
  GROUP_METADATA,
  INSTALLER_EXIT_CODE_CATALOG,
  PAGE_METADATA,
  RUNTIME_ERROR_CODE_CATALOG,
} from "./error-codes/catalog.mjs";
import betaData from "./error-codes/data-beta.json" with { type: "json" };
import stableData from "./error-codes/data-stable.json" with { type: "json" };

function normalizeSearchValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function buildSearchText(parts) {
  return parts
    .map((part) => (Array.isArray(part) ? part.join(" ") : String(part ?? "")))
    .join(" ")
    .toLowerCase();
}

export function getErrorCodesChannelData(channel = CHANNEL_STABLE) {
  return channel === CHANNEL_BETA ? betaData : stableData;
}

/**
 * Builds a compact, single-channel, single-locale filter index that can be serialized
 * across the Server -> Client Component boundary without bundling the full catalog.
 */
export function buildErrorCodesFilterIndex({ channel = CHANNEL_STABLE, locale = "en" } = {}) {
  const normalizedChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const safeLocale = normalizeLocale(locale);
  const data = getErrorCodesChannelData(normalizedChannel);
  const page = PAGE_METADATA[safeLocale] ?? PAGE_METADATA.en;

  const groups = [];
  const entries = [];

  if (Array.isArray(data.installerExitCodes) && data.installerExitCodes.length > 0) {
    const groupId = "installer-exit-codes";
    const groupHeading = GROUP_METADATA[groupId]?.[safeLocale]?.heading ?? groupId;
    groups.push({
      id: groupId,
      heading: groupHeading,
      total: data.installerExitCodes.length,
    });

    for (const entry of data.installerExitCodes) {
      const meta = INSTALLER_EXIT_CODE_CATALOG[entry.code];
      const loc = meta?.[safeLocale] ?? meta?.en ?? { trigger: "", recovery: "" };
      const blocking = meta?.blocking ?? "no";
      const blockingLabel = page.blockingLabels[blocking] ?? blocking;
      const sourceNames = (entry.sources ?? []).map((src) => src.split("/").pop() ?? src);

      entries.push({
        code: entry.code,
        kind: "exit-code",
        anchor: entry.anchor,
        group: groupId,
        blocking,
        searchText: buildSearchText([
          entry.code,
          entry.anchor,
          `exit code ${entry.code}`,
          `exit-code-${entry.code}`,
          groupId,
          groupHeading,
          blocking,
          blockingLabel,
          sourceNames,
          entry.symbols ?? [],
          loc.trigger,
          loc.recovery,
        ]),
      });
    }
  }

  const runtimeGroups = (data.groups ?? []).filter((id) => id !== "installer-exit-codes");
  for (const groupId of runtimeGroups) {
    const groupEntries = (data.runtimeErrorCodes ?? []).filter((item) => item.group === groupId);
    if (groupEntries.length === 0) {
      continue;
    }
    const groupHeading = GROUP_METADATA[groupId]?.[safeLocale]?.heading ?? groupId;
    groups.push({
      id: groupId,
      heading: groupHeading,
      total: groupEntries.length,
    });

    for (const entry of groupEntries) {
      const meta = RUNTIME_ERROR_CODE_CATALOG[entry.code];
      const loc = meta?.[safeLocale] ?? meta?.en ?? { trigger: "", recovery: "" };
      const blocking = meta?.blocking ?? "yes";
      const blockingLabel = page.blockingLabels[blocking] ?? blocking;
      const sourceNames = (entry.sources ?? []).map((src) => src.split("/").pop() ?? src);

      entries.push({
        code: entry.code,
        kind: "runtime",
        anchor: entry.anchor,
        group: groupId,
        blocking,
        searchText: buildSearchText([
          entry.code,
          entry.code.replaceAll("_", " "),
          entry.anchor,
          groupId,
          groupHeading,
          blocking,
          blockingLabel,
          sourceNames,
          loc.trigger,
          loc.recovery,
        ]),
      });
    }
  }

  return {
    channel: normalizedChannel,
    locale: safeLocale,
    blockingLabels: { ...page.blockingLabels },
    groups,
    entries,
  };
}

function matchesQueryTokens(searchText, tokens) {
  if (tokens.length === 0) {
    return true;
  }
  for (const token of tokens) {
    if (!searchText.includes(token)) {
      return false;
    }
  }
  return true;
}

/**
 * Evaluates active keyword, domain/group, and blocking-status filters against the
 * precomputed error-codes filter index.
 */
export function filterErrorCodes(index, { query = "", groups = [], blocking = [] } = {}) {
  const normalizedQuery = normalizeSearchValue(query);
  const queryTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
  const groupSet = new Set(Array.isArray(groups) ? groups : []);
  const blockingSet = new Set(Array.isArray(blocking) ? blocking : []);

  const hasQuery = queryTokens.length > 0;
  const hasGroupFilter = groupSet.size > 0;
  const hasBlockingFilter = blockingSet.size > 0;
  const hasActiveFilter = hasQuery || hasGroupFilter || hasBlockingFilter;

  const groupCounts = new Map();
  for (const group of index.groups) {
    groupCounts.set(group.id, 0);
  }

  const visibleAnchors = new Set();
  for (const entry of index.entries) {
    if (hasGroupFilter && !groupSet.has(entry.group)) {
      continue;
    }
    if (hasBlockingFilter && !blockingSet.has(entry.blocking)) {
      continue;
    }
    if (!matchesQueryTokens(entry.searchText, queryTokens)) {
      continue;
    }
    visibleAnchors.add(entry.anchor);
    groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
  }

  const visibleGroupIds = new Set();
  for (const group of index.groups) {
    if ((groupCounts.get(group.id) ?? 0) > 0) {
      visibleGroupIds.add(group.id);
    }
  }

  return {
    hasActiveFilter,
    hasQuery,
    hasGroupFilter,
    hasBlockingFilter,
    visibleAnchors,
    groupCounts,
    visibleGroupIds,
    matchedEntries: visibleAnchors.size,
    totalEntries: index.entries.length,
    matchedGroups: visibleGroupIds.size,
    totalGroups: index.groups.length,
  };
}

/**
 * Returns true if `anchor` refers to a group heading or error/exit code entry that is
 * currently hidden by the active filter state.
 */
export function isErrorCodeAnchorHidden(anchor, index, filterResult) {
  if (!anchor || !filterResult.hasActiveFilter) {
    return false;
  }

  if (index.groups.some((group) => group.id === anchor)) {
    return !filterResult.visibleGroupIds.has(anchor);
  }

  if (index.entries.some((entry) => entry.anchor === anchor)) {
    return !filterResult.visibleAnchors.has(anchor);
  }

  return false;
}
