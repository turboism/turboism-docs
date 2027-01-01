import type { DocChannel } from "./channel-routing.mjs";
import type { Language } from "./i18n";

export type ErrorCodeBlocking = "yes" | "no" | "partial";

export declare const ERROR_CODE_BLOCKING_VALUES: readonly ErrorCodeBlocking[];

export interface ErrorCodesFilterGroup {
  readonly id: string;
  readonly heading: string;
  readonly total: number;
}

export interface ErrorCodesFilterEntry {
  readonly code: string;
  readonly kind: "runtime" | "exit-code";
  readonly anchor: string;
  readonly group: string;
  readonly blocking: ErrorCodeBlocking;
  readonly searchText: string;
}

export interface ErrorCodesFilterIndex {
  readonly channel: DocChannel;
  readonly locale: Language;
  readonly blockingLabels: Readonly<Record<ErrorCodeBlocking, string>>;
  readonly groups: readonly ErrorCodesFilterGroup[];
  readonly entries: readonly ErrorCodesFilterEntry[];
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

export interface ErrorCodesClientStrings {
  readonly filterRegionLabel: string;
  readonly filterSearchLabel: string;
  readonly filterSearchPlaceholder: string;
  readonly filterClearSearchLabel: string;
  readonly filterGroupLabel: string;
  readonly filterBlockingLabel: string;
  readonly filterBlockingPrefix: string;
  readonly filterResetLabel: string;
  readonly filterResultsSummaryTemplate: string;
  readonly filterEmptyTitle: string;
  readonly filterEmptyDescription: string;
  readonly copyCodeLabelTemplate: string;
  readonly copiedCodeStatusTemplate: string;
  readonly copyCodeFailedStatusTemplate: string;
  readonly copyLinkLabelTemplate: string;
  readonly copiedLinkStatusTemplate: string;
  readonly copyLinkFailedStatusTemplate: string;
}

export function filterErrorCodes(
  index: ErrorCodesFilterIndex,
  criteria?: ErrorCodesFilterCriteria,
): ErrorCodesFilterResult;

export function isErrorCodeAnchorHidden(
  anchor: string,
  index: ErrorCodesFilterIndex,
  filterResult: ErrorCodesFilterResult,
): boolean;

export function formatErrorCodesSummary(
  template: string,
  matchedEntries: number,
  totalEntries: number,
  matchedGroups: number,
  totalGroups: number,
): string;

export function formatErrorCodeTemplate(template: string, code: string): string;
