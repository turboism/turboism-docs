import type { DocChannel } from "./channels";
import type { Language } from "./i18n";
import type {
  KeyboardShortcutsClientStrings,
  KeyboardShortcutsFilterIndex,
  ShortcutGroupId,
  ShortcutKind,
  ShortcutPlatform,
} from "./keyboard-shortcuts-filter.mjs";

export type {
  KeyboardShortcutsClientStrings,
  KeyboardShortcutsFilterIndex,
  ShortcutGroupId,
  ShortcutKind,
  ShortcutPlatform,
};

export type LocalizedText = Record<Language, string>;

export interface ShortcutGroupDefinition {
  readonly id: ShortcutGroupId;
  readonly anchor: string;
  readonly label: LocalizedText;
  readonly description: LocalizedText;
}

export interface ShortcutSourceProvenance {
  readonly pluginDirs: readonly string[];
  readonly file: string;
  readonly symbol: string;
  readonly defaultShortcutLiteral?: string;
  readonly keyStrokeToken?: string;
}

export interface KeyboardShortcutEntry {
  readonly id: string;
  readonly channels: readonly DocChannel[];
  readonly group: ShortcutGroupId;
  readonly kind: ShortcutKind;
  readonly keys: {
    readonly winLinux: readonly (readonly string[])[];
    readonly mac: readonly (readonly string[])[];
  };
  readonly pluginId: string;
  readonly pluginName: LocalizedText;
  readonly title: LocalizedText;
  readonly context: LocalizedText;
  readonly description: LocalizedText;
  readonly docHref: string;
  readonly source: ShortcutSourceProvenance;
  readonly keywords?: readonly string[];
}

export interface KeyboardShortcutGroupWithEntries extends ShortcutGroupDefinition {
  readonly entries: readonly KeyboardShortcutEntry[];
}

export interface KeyboardShortcutsUiStrings {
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
  readonly noDefaultKeyLabel: string;
  readonly automaticKeyLabel: string;
  readonly colShortcut: string;
  readonly colAction: string;
  readonly colContext: string;
  readonly colPlugin: string;
  readonly docLinkLabel: string;
  readonly orSeparator: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly summaryText: (matched: number, total: number, groupCount: number) => string;
  readonly markdownPlatformHeader: string;
  readonly anchorLinkLabel: (title: string) => string;
  readonly copyLinkLabel: (title: string) => string;
  readonly copiedLinkStatus: (title: string) => string;
  readonly copyLinkFailedStatus: (title: string) => string;
}

export interface ShortcutTocItem {
  readonly title: string;
  readonly url: string;
  readonly depth: number;
}

export declare const SHORTCUT_PLATFORMS: readonly ShortcutPlatform[];
export declare const SHORTCUT_KINDS: readonly ShortcutKind[];
export declare const SHORTCUT_GROUPS: readonly ShortcutGroupDefinition[];
export declare const KEYBOARD_SHORTCUT_ENTRIES: readonly KeyboardShortcutEntry[];
export declare const KEYBOARD_SHORTCUTS_UI_STRINGS: Record<Language, KeyboardShortcutsUiStrings>;

export declare function formatKeycapToken(token: string, platform: ShortcutPlatform): string;
export declare function detectPlatformFromNavigator(
  platform?: string,
  userAgent?: string,
): ShortcutPlatform;
export declare function getLocalizedShortcutText(
  map: Partial<LocalizedText>,
  locale: Language,
): string;
export declare function getKeyboardShortcutsClientStrings(
  locale?: Language,
): KeyboardShortcutsClientStrings;
export declare function buildKeyboardShortcutsFilterIndex(
  entries?: readonly KeyboardShortcutEntry[],
  locale?: Language,
): KeyboardShortcutsFilterIndex;
export declare function getKeyboardShortcutsForChannel(
  channel?: DocChannel,
  entries?: readonly KeyboardShortcutEntry[],
): KeyboardShortcutEntry[];
export declare function filterKeyboardShortcuts(
  entries?: readonly KeyboardShortcutEntry[],
  options?: {
    channel?: DocChannel;
    query?: string;
    group?: ShortcutGroupId | "all";
    kind?: ShortcutKind | "all";
    locale?: Language;
  },
): KeyboardShortcutEntry[];
export declare function groupKeyboardShortcuts(
  entries?: readonly KeyboardShortcutEntry[],
  options?: {
    channel?: DocChannel;
  },
): KeyboardShortcutGroupWithEntries[];
export declare function isShortcutAnchorHidden(
  anchor: string,
  visibleEntries?: readonly KeyboardShortcutEntry[],
): boolean;
export declare function mergeKeyboardShortcutsToc<
  T extends { title: unknown; url: string; depth: number },
>(toc: readonly T[], locale?: Language, channel?: DocChannel): (T | ShortcutTocItem)[];
export declare function renderKeyboardShortcutsMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
