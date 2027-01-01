import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";
import { filterErrorCodes, isErrorCodeAnchorHidden } from "./error-codes-filter-runtime.mjs";
import {
  GROUP_METADATA,
  INSTALLER_EXIT_CODE_CATALOG,
  PAGE_METADATA,
  RUNTIME_ERROR_CODE_CATALOG,
} from "./error-codes/catalog.mjs";
import betaData from "./error-codes/data-beta.json" with { type: "json" };
import stableData from "./error-codes/data-stable.json" with { type: "json" };

export { filterErrorCodes, isErrorCodeAnchorHidden };

const FILTER_INDEX_CACHE = new Map();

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
 * Results are cached per `(channel, locale)` and deeply frozen to ensure immutability.
 */
export function buildErrorCodesFilterIndex({ channel = CHANNEL_STABLE, locale = "en" } = {}) {
  const normalizedChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const safeLocale = normalizeLocale(locale);
  const cacheKey = `${normalizedChannel}:${safeLocale}`;
  const cached = FILTER_INDEX_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const data = getErrorCodesChannelData(normalizedChannel);
  const page = PAGE_METADATA[safeLocale] ?? PAGE_METADATA.en;

  const groups = [];
  const entries = [];

  if (Array.isArray(data.installerExitCodes) && data.installerExitCodes.length > 0) {
    const groupId = "installer-exit-codes";
    const groupHeading = GROUP_METADATA[groupId]?.[safeLocale]?.heading ?? groupId;
    groups.push(
      Object.freeze({
        id: groupId,
        heading: groupHeading,
        total: data.installerExitCodes.length,
      }),
    );

    for (const entry of data.installerExitCodes) {
      const meta = INSTALLER_EXIT_CODE_CATALOG[entry.code];
      const loc = meta?.[safeLocale] ?? meta?.en ?? { trigger: "", recovery: "" };
      const blocking = meta?.blocking ?? "no";
      const blockingLabel = page.blockingLabels[blocking] ?? blocking;
      const sourceNames = (entry.sources ?? []).map((src) => src.split("/").pop() ?? src);

      entries.push(
        Object.freeze({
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
        }),
      );
    }
  }

  const runtimeGroups = (data.groups ?? []).filter((id) => id !== "installer-exit-codes");
  for (const groupId of runtimeGroups) {
    const groupEntries = (data.runtimeErrorCodes ?? []).filter((item) => item.group === groupId);
    if (groupEntries.length === 0) {
      continue;
    }
    const groupHeading = GROUP_METADATA[groupId]?.[safeLocale]?.heading ?? groupId;
    groups.push(
      Object.freeze({
        id: groupId,
        heading: groupHeading,
        total: groupEntries.length,
      }),
    );

    for (const entry of groupEntries) {
      const meta = RUNTIME_ERROR_CODE_CATALOG[entry.code];
      const loc = meta?.[safeLocale] ?? meta?.en ?? { trigger: "", recovery: "" };
      const blocking = meta?.blocking ?? "yes";
      const blockingLabel = page.blockingLabels[blocking] ?? blocking;
      const sourceNames = (entry.sources ?? []).map((src) => src.split("/").pop() ?? src);

      entries.push(
        Object.freeze({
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
        }),
      );
    }
  }

  const index = Object.freeze({
    channel: normalizedChannel,
    locale: safeLocale,
    blockingLabels: Object.freeze({ ...page.blockingLabels }),
    groups: Object.freeze(groups),
    entries: Object.freeze(entries),
  });
  FILTER_INDEX_CACHE.set(cacheKey, index);
  return index;
}
