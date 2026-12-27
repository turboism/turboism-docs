import type { DocChannel } from "./channel-routing.mjs";
import type { Language } from "./compatibility-shared.mjs";

export type {
  CapabilityGroupEntry,
  CompatibilityCoverageSummaryStats,
  CompatibilityDataset,
  CompatibilityUiStrings,
  Language,
  LocalizedText,
  MinorCoverageCell,
  MinorLineEntry,
  OfficialSource,
  PartialFeature,
  PartialFeatureParts,
  PluginEntry,
  ReleaseEntry,
  RestrictedCapabilityEntry,
} from "./compatibility-shared.mjs";

export {
  COMPATIBILITY_UI_STRINGS,
  formatCoveragePercent,
  getCompatibilityData,
  getReleaseChannelName,
  normalizeLocale,
  resolvePartialFeatureParts,
} from "./compatibility-shared.mjs";

export declare const SUPPORTED_LLMS_COMPONENTS: readonly string[];

export declare function renderCompatibilityCurrentVersionMarkdown(options?: {
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityReviewedRangeMarkdown(options?: {
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityMinorLineRangeMarkdown(options?: {
  line?: string;
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityReleaseSummaryMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityCoverageSummaryMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityReleaseTableMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export declare function renderCompatibilityPluginTableMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
  includeUnbundled?: boolean;
}): string;
export declare function renderCompatibilityCapabilityTableMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;
export declare function renderSdkApiChannelNoticeMarkdown(options?: {
  locale?: Language;
  channel?: DocChannel;
}): string;

export declare function renderCustomMdxComponent(
  name: string,
  attrs?: Record<string, string | boolean | undefined>,
  context?: { channel?: DocChannel; language?: Language },
): { isBlock: boolean; rendered: string } | null;
