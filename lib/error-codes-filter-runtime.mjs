export const ERROR_CODE_BLOCKING_VALUES = Object.freeze(["yes", "no", "partial"]);

function normalizeSearchValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function matchesQueryTokens(searchText, tokens) {
  if (tokens.length === 0) {
    return true;
  }
  for (let i = 0; i < tokens.length; i += 1) {
    if (!searchText.includes(tokens[i])) {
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
  for (let i = 0; i < index.groups.length; i += 1) {
    groupCounts.set(index.groups[i].id, 0);
  }

  const visibleAnchors = new Set();
  for (let i = 0; i < index.entries.length; i += 1) {
    const entry = index.entries[i];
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
  for (let i = 0; i < index.groups.length; i += 1) {
    const groupId = index.groups[i].id;
    if ((groupCounts.get(groupId) ?? 0) > 0) {
      visibleGroupIds.add(groupId);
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

/**
 * Formats the localized filter results summary from a serializable template string.
 */
export function formatErrorCodesSummary(
  template,
  matchedEntries,
  totalEntries,
  matchedGroups,
  totalGroups,
) {
  return template
    .replace("{matchedEntries}", String(matchedEntries))
    .replace("{totalEntries}", String(totalEntries))
    .replace("{matchedGroups}", String(matchedGroups))
    .replace("{totalGroups}", String(totalGroups));
}

/**
 * Formats a localized `{code}` template string for copy button labels and announcements.
 */
export function formatErrorCodeTemplate(template, code) {
  return template.replace("{code}", () => String(code));
}
