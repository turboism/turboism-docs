export const SHORTCUT_PLATFORMS = Object.freeze(["win-linux", "mac"]);
export const SHORTCUT_KINDS = Object.freeze(["default", "modifier", "bindable"]);

/**
 * Detects whether a browser platform/user-agent string represents macOS.
 *
 * @param {string} [platform]
 * @param {string} [userAgent]
 * @returns {"win-linux" | "mac"}
 */
export function detectPlatformFromNavigator(platform = "", userAgent = "") {
  const combined = `${platform} ${userAgent}`;
  if (
    /(?:MacIntel|Macintosh|Mac OS X|macOS)/i.test(combined) &&
    !/(?:iPhone|iPad|iPod)/i.test(combined)
  ) {
    return "mac";
  }
  return "win-linux";
}

/**
 * Splits a user search query into normalized lowercase whitespace-delimited terms.
 *
 * @param {string} [query]
 * @returns {string[]}
 */
export function parseShortcutSearchTerms(query = "") {
  const normalizedQuery = String(query ?? "")
    .trim()
    .toLowerCase();
  return normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
}

/**
 * Returns true if `searchText` (already lowercased) contains every term.
 *
 * @param {string} searchText
 * @param {readonly string[]} terms
 * @returns {boolean}
 */
export function matchesShortcutSearchTerms(searchText, terms) {
  for (let i = 0; i < terms.length; i += 1) {
    if (!searchText.includes(terms[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Evaluates keyword, workflow group, and binding kind filters against a precomputed
 * single-locale keyboard shortcuts filter index.
 *
 * @param {{
 *   total: number;
 *   groups: readonly { id: string; anchor: string; label: string; total: number }[];
 *   entries: readonly { id: string; group: string; kind: string; searchText: string }[];
 * }} index
 * @param {{ query?: string; group?: string; kind?: string }} [options]
 */
export function filterKeyboardShortcutsIndex(
  index,
  { query = "", group = "all", kind = "all" } = {},
) {
  const terms = parseShortcutSearchTerms(query);
  const hasGroup = Boolean(group && group !== "all");
  const hasKind = Boolean(kind && kind !== "all");
  const hasActiveFilter = terms.length > 0 || hasGroup || hasKind;

  const groupMatchCounts = new Map();
  const groupCounts = new Map();
  for (let i = 0; i < index.groups.length; i += 1) {
    const groupId = index.groups[i].id;
    groupMatchCounts.set(groupId, 0);
    groupCounts.set(groupId, 0);
  }

  let baseMatchedCount = 0;
  const visibleEntryIds = new Set();
  for (let i = 0; i < index.entries.length; i += 1) {
    const entry = index.entries[i];
    if (hasKind && entry.kind !== kind) {
      continue;
    }
    if (terms.length > 0 && !matchesShortcutSearchTerms(entry.searchText, terms)) {
      continue;
    }
    baseMatchedCount += 1;
    groupMatchCounts.set(entry.group, (groupMatchCounts.get(entry.group) ?? 0) + 1);
    if (hasGroup && entry.group !== group) {
      continue;
    }
    visibleEntryIds.add(entry.id);
    groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
  }

  let matchedGroupCount = 0;
  for (const count of groupCounts.values()) {
    if (count > 0) {
      matchedGroupCount += 1;
    }
  }

  return {
    hasActiveFilter,
    visibleEntryIds,
    groupCounts,
    groupMatchCounts,
    baseMatchedCount,
    matchedCount: visibleEntryIds.size,
    totalCount: index.total,
    matchedGroupCount,
  };
}

/**
 * Returns `true` when `anchor` refers to a known keyboard shortcut group (`shortcuts-*`) or
 * entry row (`shortcut-*`) that is currently hidden by active filters in `filterResult`.
 *
 * @param {string} anchor
 * @param {{
 *   groups: readonly { id: string; anchor: string }[];
 *   entries: readonly { id: string }[];
 * }} index
 * @param {{
 *   visibleEntryIds: ReadonlySet<string>;
 *   groupCounts: ReadonlyMap<string, number>;
 * }} filterResult
 * @returns {boolean}
 */
export function isShortcutAnchorHiddenInIndex(anchor, index, filterResult) {
  const trimmed = String(anchor ?? "")
    .replace(/^#/, "")
    .trim();
  if (!trimmed) return false;

  for (let i = 0; i < index.groups.length; i += 1) {
    const group = index.groups[i];
    if (group.anchor === trimmed) {
      return (filterResult.groupCounts.get(group.id) ?? 0) === 0;
    }
  }

  if (trimmed.startsWith("shortcut-")) {
    const entryId = trimmed.slice("shortcut-".length);
    let known = false;
    for (let i = 0; i < index.entries.length; i += 1) {
      if (index.entries[i].id === entryId) {
        known = true;
        break;
      }
    }
    if (!known) {
      return false;
    }
    return !filterResult.visibleEntryIds.has(entryId);
  }

  return false;
}

/**
 * Formats the localized shortcuts summary count from a serializable template pair.
 *
 * @param {{ one: string; other: string }} templates
 * @param {number} matched
 * @param {number} total
 * @param {number} groupCount
 * @returns {string}
 */
export function formatKeyboardShortcutsSummary(templates, matched, total, groupCount) {
  const template = groupCount === 1 ? templates.one : templates.other;
  return template
    .replace("{matched}", String(matched))
    .replace("{total}", String(total))
    .replace("{groups}", String(groupCount));
}

/**
 * Formats a localized `{title}` template string for shortcut anchor/copy status labels.
 *
 * @param {string} template
 * @param {string} title
 * @returns {string}
 */
export function formatShortcutTitleTemplate(template, title) {
  return template.replace("{title}", title);
}
