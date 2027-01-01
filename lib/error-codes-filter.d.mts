import type { DocChannel } from "./channel-routing.mjs";
import type { ErrorCodeBlocking } from "./error-codes-ui-strings.mjs";
import type { Language } from "./i18n";

export interface ErrorCodesFilterGroup {
  id: string;
  heading: string;
  total: number;
}

export interface ErrorCodesFilterEntry {
  code: string;
  kind: "runtime" | "exit-code";
  anchor: string;
  group: string;
  blocking: ErrorCodeBlocking;
  searchText: string;
}

export interface ErrorCodesFilterIndex {
  channel: DocChannel;
  locale: Language;
  blockingLabels: Record<ErrorCodeBlocking, string>;
  groups: ErrorCodesFilterGroup[];
  entries: ErrorCodesFilterEntry[];
}

export interface ErrorCodesFilterCriteria {
  query?: string;
  groups?: readonly string[];
  blocking?: readonly ErrorCodeBlocking[];
}

export interface ErrorCodesFilterResult {
  hasActiveFilter: boolean;
  hasQuery: boolean;
  hasGroupFilter: boolean;
  hasBlockingFilter: boolean;
  visibleAnchors: Set<string>;
  groupCounts: Map<string, number>;
  visibleGroupIds: Set<string>;
  matchedEntries: number;
  totalEntries: number;
  matchedGroups: number;
  totalGroups: number;
}

export function buildErrorCodesFilterIndex(options?: {
  channel?: DocChannel;
  locale?: Language | string;
}): ErrorCodesFilterIndex;

export function filterErrorCodes(
  index: ErrorCodesFilterIndex,
  criteria?: ErrorCodesFilterCriteria,
): ErrorCodesFilterResult;

export function isErrorCodeAnchorHidden(
  anchor: string,
  index: ErrorCodesFilterIndex,
  filterResult: ErrorCodesFilterResult,
): boolean;
