import type { ErrorCodeBlocking, ErrorCodesClientStrings } from "./error-codes-filter-runtime.mjs";
import type { Language } from "./i18n";

export type { ErrorCodeBlocking, ErrorCodesClientStrings };

export declare const ERROR_CODE_BLOCKING_VALUES: readonly ErrorCodeBlocking[];

export interface ErrorCodesUiStrings {
  filterRegionLabel: string;
  filterSearchLabel: string;
  filterSearchPlaceholder: string;
  filterClearSearchLabel: string;
  filterGroupLabel: string;
  filterBlockingLabel: string;
  filterBlockingPrefix: string;
  filterResetLabel: string;
  filterResultsSummary: (
    matchedEntries: number,
    totalEntries: number,
    matchedGroups: number,
    totalGroups: number,
  ) => string;
  filterEmptyTitle: string;
  filterEmptyDescription: string;
  copyCodeLabel: (code: string) => string;
  copiedCodeStatus: (code: string) => string;
  copyCodeFailedStatus: (code: string) => string;
  copyLinkLabel: (code: string) => string;
  copiedLinkStatus: (code: string) => string;
  copyLinkFailedStatus: (code: string) => string;
  exitCodeDisplayPrefix: string;
}

export function getErrorCodesClientStrings(locale?: Language | string): ErrorCodesClientStrings;

export declare const ERROR_CODES_UI_STRINGS: Readonly<Record<Language, ErrorCodesUiStrings>>;
