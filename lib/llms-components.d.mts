import type { DocChannel } from "./channel-routing.mjs";

export type Language = "en" | "zh" | "ja" | "ko";
export type LocalizedText = Record<Language, string>;

export interface OfficialSource {
  version: string;
  urls: LocalizedText;
  nameZh?: string;
  nameEn?: string;
  nameJa?: string;
  nameKo?: string;
}

export interface PartialFeature {
  key: string;
  mode: "only" | "not_on";
  range: string;
  boundaryPrefix: boolean;
  label: LocalizedText;
  officialSource?: OfficialSource;
}

export interface PluginEntry {
  directory: string;
  id: string;
  name: string;
  bundled: boolean;
  requiresCubism: boolean;
  turboismApi?: string;
  supportedRange: string;
  supportedCount: number;
  supportedBoundaryPrefix: boolean;
  fullFeatureSince?: string;
  partialFeatures: PartialFeature[];
  hostValidation: {
    verified: string | null;
    boundary: string | null;
  };
}

export interface MinorCoverageCell {
  status: "full" | "partial" | "none";
  minAdmitted: number;
  maxAdmitted: number;
  total: number;
  fullFrom?: string;
}

export interface CapabilityGroupEntry {
  id: string;
  label: LocalizedText;
  totalCapabilities: number;
  minorCoverage: Record<string, MinorCoverageCell>;
}

export interface RestrictedCapabilityEntry {
  id: string;
  group: string;
  label: LocalizedText;
  admittedRange: string;
  missingRange: string;
  introducedIn: string | null;
  officialSource?: OfficialSource;
}

export interface MinorLineEntry {
  line: string;
  range: string;
  count: number;
  versions: string[];
  admittedCapabilitiesStart: number;
  admittedCapabilitiesEnd: number;
  totalCapabilities: number;
  fullGroups: number;
  partialGroups: number;
  noneGroups: number;
}

export interface ReleaseEntry {
  version: string;
  channel: "stable" | "nightly" | "beta";
  cubismVersions: string[];
  cubismRange: string;
  platforms: string[];
}

export interface CompatibilityDataset {
  format: string;
  sourceCommit: string;
  sourceCommitFull: string;
  reviewedVersions: string[];
  reviewedRange: string;
  releases: ReleaseEntry[];
  minorLines: MinorLineEntry[];
  plugins: PluginEntry[];
  capabilityGroups: CapabilityGroupEntry[];
  restrictedCapabilities: RestrictedCapabilityEntry[];
}

export interface CompatibilityUiStrings {
  releaseTableCaption: string;
  pluginTableCaption: string;
  minorLineSummaryTableCaption: string;
  capabilityGroupTableCaption: string;
  restrictedCapabilityTableCaption: string;
  releaseColRelease: string;
  releaseColChannel: string;
  releaseColVersions: string;
  releaseColPlatform: string;
  channelLabels: Record<ReleaseEntry["channel"], string>;
  platformLabels: Record<string, string>;
  exactVersionsNote: (count: number) => string;
  allReviewedVersionsNote: (count: number) => string;
  sourcePinnedNote: (range: string, count: number) => string;
  colPlugin: string;
  colSupported: string;
  colDeltas: string;
  allReviewed: (range: string) => string;
  earlierLackFeature: string;
  fullFeatureSince: (min: string) => string;
  onlyOn: string;
  notOn: string;
  officialAdded: (version: string, feature: string) => string;
  hostVerified: string;
  hostVerifiedTitle: (versions: string) => string;
  validationLegend: string;
  colMinorLine: string;
  colReviewedRange: string;
  colPatchCount: string;
  colAdmittedCaps: string;
  colGroupSummary: (count: number) => string;
  groupSummaryFormat: (full: number, partial: number, none: number) => string;
  colCapabilityGroup: string;
  legendText: string;
  statusFullLabel: string;
  statusPartialLabel: string;
  statusNoneLabel: string;
  colCapabilityId: string;
  colCapabilityFeature: string;
  colAdmittedVersions: string;
  colAbsentVersions: string;
}

export declare const SUPPORTED_LLMS_COMPONENTS: readonly string[];
export declare const COMPATIBILITY_UI_STRINGS: Record<Language, CompatibilityUiStrings>;

export declare function normalizeLocale(locale?: string): Language;
export declare function getCompatibilityData(channel?: DocChannel): CompatibilityDataset;
export declare function getReleaseChannelName(channel: ReleaseEntry["channel"]): string;
export declare function formatCoveragePercent(admitted: number, total: number): string;
export declare function resolvePartialFeatureParts(
  note: PartialFeature,
  locale: Language,
): {
  label: string;
  connector: string;
  range: string;
  suffixText: string | null;
  suffixUrl: string | null;
};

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
