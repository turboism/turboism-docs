export type ShortcutPlatform = "win-linux" | "mac";
export type ShortcutKind = "default" | "modifier" | "bindable";
export type ShortcutGroupId =
  | "global-command-palette"
  | "modeling-deformation"
  | "physics-animation"
  | "workflow-panels-ai"
  | "analysis-views";

export interface KeyboardShortcutsFilterGroup {
  readonly id: ShortcutGroupId;
  readonly anchor: string;
  readonly label: string;
  readonly total: number;
}

export interface KeyboardShortcutsFilterEntry {
  readonly id: string;
  readonly group: ShortcutGroupId;
  readonly kind: ShortcutKind;
  readonly searchText: string;
}

export interface KeyboardShortcutsFilterIndex {
  readonly total: number;
  readonly groups: readonly KeyboardShortcutsFilterGroup[];
  readonly entries: readonly KeyboardShortcutsFilterEntry[];
}

export interface KeyboardShortcutsFilterResult {
  readonly hasActiveFilter: boolean;
  readonly visibleEntryIds: ReadonlySet<string>;
  readonly groupCounts: ReadonlyMap<string, number>;
  readonly groupMatchCounts: ReadonlyMap<string, number>;
  readonly baseMatchedCount: number;
  readonly matchedCount: number;
  readonly totalCount: number;
  readonly matchedGroupCount: number;
}

export interface KeyboardShortcutsSummaryTemplates {
  readonly one: string;
  readonly other: string;
}

export interface KeyboardShortcutsClientStrings {
  readonly regionLabel: string;
  readonly platformLabel: string;
  readonly platformWinLinux: string;
  readonly platformMac: string;
  readonly platformNoteMac: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly clearSearchLabel: string;
  readonly resetLabel: string;
  readonly printLabel: string;
  readonly groupFilterLabel: string;
  readonly allGroupsLabel: string;
  readonly kindFilterLabel: string;
  readonly allKindsLabel: string;
  readonly kindLabels: Record<ShortcutKind, string>;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly summaryTemplates: KeyboardShortcutsSummaryTemplates;
  readonly copyLinkLabelTemplate: string;
  readonly copiedLinkStatusTemplate: string;
  readonly copyLinkFailedStatusTemplate: string;
}

export declare const SHORTCUT_PLATFORMS: readonly ShortcutPlatform[];
export declare const SHORTCUT_KINDS: readonly ShortcutKind[];

export declare function detectPlatformFromNavigator(
  platform?: string,
  userAgent?: string,
): ShortcutPlatform;
export declare function parseShortcutSearchTerms(query?: string): string[];
export declare function matchesShortcutSearchTerms(
  searchText: string,
  terms: readonly string[],
): boolean;
export declare function filterKeyboardShortcutsIndex(
  index: KeyboardShortcutsFilterIndex,
  options?: {
    query?: string;
    group?: ShortcutGroupId | "all";
    kind?: ShortcutKind | "all";
  },
): KeyboardShortcutsFilterResult;
export declare function isShortcutAnchorHiddenInIndex(
  anchor: string,
  index: KeyboardShortcutsFilterIndex,
  filterResult: KeyboardShortcutsFilterResult,
): boolean;
export declare function formatKeyboardShortcutsSummary(
  templates: KeyboardShortcutsSummaryTemplates,
  matched: number,
  total: number,
  groupCount: number,
): string;
export declare function formatShortcutTitleTemplate(template: string, title: string): string;
