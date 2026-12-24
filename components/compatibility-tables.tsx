import type { ReactNode } from "react";
import stableCompatibilityData from "@/lib/compatibility/data.json";
import betaCompatibilityData from "@/lib/compatibility/beta-data.json";
import type { DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

type LocalizedText = Record<Language, string>;

type OfficialSource = {
  version: string;
  url: string;
  nameZh?: string;
  nameEn?: string;
};

type PartialFeature = {
  key: string;
  mode: "only" | "not_on";
  range: string;
  boundaryPrefix: boolean;
  label: LocalizedText;
  officialSource?: OfficialSource;
};

type PluginEntry = {
  directory: string;
  id: string;
  name: string;
  requiresCubism: boolean;
  supportedRange: string;
  supportedCount: number;
  supportedBoundaryPrefix: boolean;
  fullFeatureSince?: string;
  partialFeatures: PartialFeature[];
  hostValidation: {
    verified: string | null;
    boundary: string | null;
  };
};

type MinorCoverageCell = {
  status: "full" | "partial" | "none";
  minAdmitted: number;
  maxAdmitted: number;
  total: number;
  fullFrom?: string;
};

type CapabilityGroupEntry = {
  id: string;
  label: LocalizedText;
  totalCapabilities: number;
  minorCoverage: Record<string, MinorCoverageCell>;
};

type RestrictedCapabilityEntry = {
  id: string;
  group: string;
  label: LocalizedText;
  admittedRange: string;
  missingRange: string;
  introducedIn: string | null;
  officialSource?: OfficialSource;
};

type MinorLineEntry = {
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
};

type ReleaseEntry = {
  version: string;
  channel: "stable" | "nightly" | "beta";
  cubismVersions: string[];
  cubismRange: string;
  platforms: string[];
};

type CompatibilityDataset = {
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
};

const stableData = stableCompatibilityData as CompatibilityDataset;
const betaData = betaCompatibilityData as CompatibilityDataset;

function getCompatibilityData(channel: DocChannel = "stable"): CompatibilityDataset {
  return channel === "beta" ? betaData : stableData;
}

function getReleaseChannelName(channel: ReleaseEntry["channel"]): string {
  if (channel === "beta") return "Beta";
  if (channel === "nightly") return "Nightly";
  return "Stable";
}

const UI_STRINGS: Record<
  Language,
  {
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
    sourcePinnedNote: (commit: string, range: string, count: number) => string;
    colPlugin: string;
    colSupported: string;
    colDeltas: string;
    colHostValidation: string;
    allReviewed: (range: string) => string;
    earlierLackFeature: string;
    fullFeatureSince: (min: string) => string;
    onlyOn: string;
    notOn: string;
    officialAdded: (version: string, feature: string) => string;
    hostVerified: string;
    confirmedBoundary: string;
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
> = {
  en: {
    releaseTableCaption: "Supported Cubism Editor versions by Turboism release",
    pluginTableCaption: "First-party plugin compatibility",
    minorLineSummaryTableCaption: "Capability coverage summary by Cubism Editor minor line",
    capabilityGroupTableCaption: "Capability group admission matrix by minor line",
    restrictedCapabilityTableCaption: "Capabilities with version boundaries",
    releaseColRelease: "Turboism release",
    releaseColChannel: "Channel",
    releaseColVersions: "Supported Cubism Editor versions",
    releaseColPlatform: "Host platform",
    channelLabels: {
      stable: "Stable",
      nightly: "Nightly",
      beta: "Beta",
    },
    platformLabels: {
      "windows-x64": "Windows x64",
    },
    exactVersionsNote: (count) => `${count} exact reviewed versions`,
    allReviewedVersionsNote: (count) => `All ${count} reviewed versions`,
    sourcePinnedNote: (commit, range, count) =>
      `Generated from reviewed compatibility data in turboism/Turboism at commit ${commit} (${count} reviewed Cubism Editor versions: ${range}).`,
    colPlugin: "Plugin",
    colSupported: "Supported versions",
    colDeltas: "Feature deltas",
    colHostValidation: "Real-host validation",
    allReviewed: (range) => `All reviewed versions (${range})`,
    earlierLackFeature: "earlier Cubism versions lack the feature entirely",
    fullFeatureSince: (min) => `Full feature set requires ${min}+`,
    onlyOn: "only on",
    notOn: "not on",
    officialAdded: (version, feature) => `Cubism ${version} added ${feature}`,
    hostVerified: "host-verified",
    confirmedBoundary: "confirmed boundary",
    validationLegend:
      "Real-host column: latest FINAL campaign result per task and version from validation/cubism-version-matrix/campaign-jobs.json, classified by triage. Infrastructure retries, probe drift, and inconclusive runs are never listed; unprobed versions stay blank — static review is the baseline everywhere.",
    colMinorLine: "Minor line",
    colReviewedRange: "Reviewed versions",
    colPatchCount: "Patches",
    colAdmittedCaps: "Admitted capabilities",
    colGroupSummary: (count) => `Capability groups (${count})`,
    groupSummaryFormat: (full, partial, none) =>
      `${full} full · ${partial} partial · ${none} absent`,
    colCapabilityGroup: "Capability group",
    legendText:
      "Legend: ✓ every capability in the group admitted · ◐ partially admitted · ✗ nothing admitted on that minor line. Admission requires both the static verification record and every narrowing selector contract or class-pin gate.",
    statusFullLabel: "All capabilities admitted",
    statusPartialLabel: "Partially admitted",
    statusNoneLabel: "Not admitted",
    colCapabilityId: "Capability ID",
    colCapabilityFeature: "Surface",
    colAdmittedVersions: "Admitted versions",
    colAbsentVersions: "No verified record",
  },
  zh: {
    releaseTableCaption: "各 Turboism 版本支持的 Cubism Editor 版本",
    pluginTableCaption: "第一方插件兼容性",
    minorLineSummaryTableCaption: "按 Cubism Editor 小版本线的能力覆盖摘要",
    capabilityGroupTableCaption: "按小版本线的能力组准入矩阵",
    restrictedCapabilityTableCaption: "存在版本边界的能力",
    releaseColRelease: "Turboism 版本",
    releaseColChannel: "发布渠道",
    releaseColVersions: "支持的 Cubism Editor 版本",
    releaseColPlatform: "宿主平台",
    channelLabels: {
      stable: "Stable（稳定版）",
      nightly: "Nightly",
      beta: "Beta",
    },
    platformLabels: {
      "windows-x64": "Windows x64",
    },
    exactVersionsNote: (count) => `${count} 个精确审核版本`,
    allReviewedVersionsNote: (count) => `全部 ${count} 个已审核版本`,
    sourcePinnedNote: (commit, range, count) =>
      `由 turboism/Turboism 仓库提交 ${commit} 的已审核兼容性数据生成（共 ${count} 个已审核 Cubism Editor 版本：${range}）。`,
    colPlugin: "插件",
    colSupported: "支持版本",
    colDeltas: "版本差异",
    colHostValidation: "实机验证",
    allReviewed: (range) => `全部审核版本（${range}）`,
    earlierLackFeature: "更早版本 Cubism 本身无此功能",
    fullFeatureSince: (min) => `完整功能需 ${min} 及以上`,
    onlyOn: "仅",
    notOn: "不适用于",
    officialAdded: (version, feature) => `Cubism ${version} 新增${feature}`,
    hostVerified: "实机验证通过",
    confirmedBoundary: "确认边界",
    validationLegend:
      "实机验证列：取自 validation/cubism-version-matrix/campaign-jobs.json 中每个任务×版本的最新 FINAL 结果并按 triage 分类。基础设施重试、探针漂移与不确定结果一律不列出；无探测版本留空——静态审核始终是所有版本的基线。",
    colMinorLine: "小版本线",
    colReviewedRange: "已审核版本范围",
    colPatchCount: "构建数",
    colAdmittedCaps: "准入能力数",
    colGroupSummary: (count) => `能力组分布（共 ${count} 组）`,
    groupSummaryFormat: (full, partial, none) =>
      `${full} 组完整 · ${partial} 组部分 · ${none} 组缺失`,
    colCapabilityGroup: "能力组",
    legendText:
      "图例：✓ 组内全部能力均准入 · ◐ 部分准入 · ✗ 该小版本线无准入。准入 = 静态验证记录在该版本承认该能力，且所有收窄它的选择器契约与类 pin 表也承认该版本。",
    statusFullLabel: "全部能力准入",
    statusPartialLabel: "部分能力准入",
    statusNoneLabel: "未准入",
    colCapabilityId: "能力标识",
    colCapabilityFeature: "功能表面",
    colAdmittedVersions: "准入版本",
    colAbsentVersions: "无已验证记录",
  },
  ja: {
    releaseTableCaption: "Turboism リリース別の対応 Cubism Editor バージョン",
    pluginTableCaption: "ファーストパーティプラグインの互換性",
    minorLineSummaryTableCaption: "Cubism Editor マイナーライン別のケイパビリティカバレッジ概要",
    capabilityGroupTableCaption: "マイナーライン別のケイパビリティグループ許可マトリクス",
    restrictedCapabilityTableCaption: "バージョン境界のあるケイパビリティ",
    releaseColRelease: "Turboism リリース",
    releaseColChannel: "チャンネル",
    releaseColVersions: "対応する Cubism Editor バージョン",
    releaseColPlatform: "ホストプラットフォーム",
    channelLabels: {
      stable: "Stable（安定版）",
      nightly: "Nightly",
      beta: "Beta",
    },
    platformLabels: {
      "windows-x64": "Windows x64",
    },
    exactVersionsNote: (count) => `${count} 個の正確なレビュー済みバージョン`,
    allReviewedVersionsNote: (count) => `全 ${count} 個のレビュー済みバージョン`,
    sourcePinnedNote: (commit, range, count) =>
      `turboism/Turboism リポジトリのコミット ${commit} におけるレビュー済み互換性データから生成（レビュー済み Cubism Editor 全 ${count} バージョン: ${range}）。`,
    colPlugin: "プラグイン",
    colSupported: "対応バージョン",
    colDeltas: "バージョン差分",
    colHostValidation: "実機検証",
    allReviewed: (range) => `全レビュー済みバージョン（${range}）`,
    earlierLackFeature: "それ以前の Cubism バージョンには機能自体がない",
    fullFeatureSince: (min) => `全機能は ${min} 以降が必要`,
    onlyOn: "のみ",
    notOn: "対象外",
    officialAdded: (version, feature) => `Cubism ${version} で${feature}を追加`,
    hostVerified: "実機検証済み",
    confirmedBoundary: "確認済み境界",
    validationLegend:
      "実機検証列：validation/cubism-version-matrix/campaign-jobs.json のタスク×バージョン別最新 FINAL 結果を triage で分類したもの。インフラ再試行・プローブドリフト・不確定な結果は表示しません。プローブ未実施のバージョンは空欄で、静的レビューが常に基線です。",
    colMinorLine: "マイナーライン",
    colReviewedRange: "レビュー済み範囲",
    colPatchCount: "パッチ数",
    colAdmittedCaps: "許可ケイパビリティ数",
    colGroupSummary: (count) => `ケイパビリティグループ内訳（全 ${count}）`,
    groupSummaryFormat: (full, partial, none) => `完全 ${full} · 部分 ${partial} · 非対応 ${none}`,
    colCapabilityGroup: "ケイパビリティグループ",
    legendText:
      "凡例: ✓ グループ内の全ケイパビリティが許可 · ◐ 部分的に許可 · ✗ そのマイナーラインでは不許可。許可 = 静的検証レコードがそのバージョンでケイパビリティを認め、かつ縮小するセレクタコントラクト/クラスピンもそのバージョンを認める。",
    statusFullLabel: "全ケイパビリティ許可",
    statusPartialLabel: "部分的に許可",
    statusNoneLabel: "不許可",
    colCapabilityId: "ケイパビリティ ID",
    colCapabilityFeature: "対象機能",
    colAdmittedVersions: "許可バージョン",
    colAbsentVersions: "検証済みレコードなし",
  },
  ko: {
    releaseTableCaption: "Turboism 릴리스별 지원 Cubism Editor 버전",
    pluginTableCaption: "퍼스트파티 플러그인 호환성",
    minorLineSummaryTableCaption: "Cubism Editor 마이너 라인별 capability 커버리지 요약",
    capabilityGroupTableCaption: "마이너 라인별 capability 그룹 허용 매트릭스",
    restrictedCapabilityTableCaption: "버전 경계가 있는 capability",
    releaseColRelease: "Turboism 릴리스",
    releaseColChannel: "채널",
    releaseColVersions: "지원되는 Cubism Editor 버전",
    releaseColPlatform: "호스트 플랫폼",
    channelLabels: {
      stable: "Stable (안정판)",
      nightly: "Nightly",
      beta: "Beta",
    },
    platformLabels: {
      "windows-x64": "Windows x64",
    },
    exactVersionsNote: (count) => `정확한 검토 버전 ${count}개`,
    allReviewedVersionsNote: (count) => `검토된 전체 ${count}개 버전`,
    sourcePinnedNote: (commit, range, count) =>
      `turboism/Turboism 저장소 커밋 ${commit}의 검토된 호환성 데이터에서 생성됨(검토된 Cubism Editor 버전 총 ${count}개: ${range}).`,
    colPlugin: "플러그인",
    colSupported: "지원 버전",
    colDeltas: "버전별 차이",
    colHostValidation: "실기 검증",
    allReviewed: (range) => `모든 검토 버전 (${range})`,
    earlierLackFeature: "이전 Cubism 버전에는 기능 자체가 없음",
    fullFeatureSince: (min) => `전체 기능은 ${min} 이상 필요`,
    onlyOn: "에서만",
    notOn: "제외",
    officialAdded: (version, feature) => `Cubism ${version}에 ${feature} 추가`,
    hostVerified: "실기 검증 통과",
    confirmedBoundary: "확인된 경계",
    validationLegend:
      "실기 검증 열: validation/cubism-version-matrix/campaign-jobs.json의 태스크×버전별 최신 FINAL 결과를 triage로 분류한 것입니다. 인프라 재시도·프로브 드리프트·불확실한 결과는 표시하지 않으며, 프로브가 없는 버전은 빈 칸입니다. 정적 검토가 항상 기준선입니다.",
    colMinorLine: "마이너 라인",
    colReviewedRange: "검토 버전 범위",
    colPatchCount: "패치 수",
    colAdmittedCaps: "허용 capability 수",
    colGroupSummary: (count) => `capability 그룹 요약 (총 ${count}개)`,
    groupSummaryFormat: (full, partial, none) =>
      `전체 허용 ${full} · 부분 허용 ${partial} · 미지원 ${none}`,
    colCapabilityGroup: "capability 그룹",
    legendText:
      "범례: ✓ 그룹 내 모든 capability 허용 · ◐ 부분 허용 · ✗ 해당 마이너 라인에서 불허. 허용 = 정적 검증 레코드가 그 버전에서 capability를 인정하고, 이를 축소하는 선택자 계약/클래스 핀도 그 버전을 인정함.",
    statusFullLabel: "모든 capability 허용",
    statusPartialLabel: "부분 허용",
    statusNoneLabel: "불허",
    colCapabilityId: "capability ID",
    colCapabilityFeature: "기능 표면",
    colAdmittedVersions: "허용 버전",
    colAbsentVersions: "검증된 레코드 없음",
  },
};

function renderPartialFeatureNote(note: PartialFeature, locale: Language) {
  const s = UI_STRINGS[locale];
  const label = note.label[locale] ?? note.label.en;
  const connector = note.mode === "only" ? s.onlyOn : s.notOn;
  const off = note.officialSource;
  let suffixText: string | null = null;
  let suffixUrl: string | null = null;

  if (note.boundaryPrefix) {
    if (off) {
      const featName =
        locale === "zh" ? (off.nameZh ?? off.nameEn ?? "") : (off.nameEn ?? off.nameZh ?? "");
      suffixText = featName ? s.officialAdded(off.version, featName) : `Cubism ${off.version}`;
      suffixUrl = off.url ?? null;
    } else {
      suffixText = s.earlierLackFeature;
    }
  }

  return (
    <span key={note.key}>
      {label} {connector} <code>{note.range}</code>
      {suffixText ? (
        <>
          {" ("}
          {suffixUrl ? (
            <a href={suffixUrl} target="_blank" rel="noreferrer noopener">
              {suffixText}
            </a>
          ) : (
            suffixText
          )}
          {")"}
        </>
      ) : null}
    </span>
  );
}

function ScrollableTableRegion({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="relative my-6 overflow-auto prose-no-margin focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
    >
      {children}
    </div>
  );
}

export function CompatibilityCurrentVersion({ channel = "stable" }: { channel?: DocChannel }) {
  const activeData = getCompatibilityData(channel);
  const current = activeData.releases[0];
  return <code>{current?.version ?? "—"}</code>;
}

export function CompatibilityReviewedRange({ channel = "stable" }: { channel?: DocChannel }) {
  const activeData = getCompatibilityData(channel);
  return <code>{activeData.reviewedRange}</code>;
}

export function CompatibilityMinorLineRange({
  line,
  channel = "stable",
}: {
  line: string;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const entry = activeData.minorLines.find((item) => item.line === line);
  return <code>{entry?.range ?? line}</code>;
}

function formatCoveragePercent(admitted: number, total: number): string {
  if (total <= 0) return "0%";
  if (admitted === total) return "100%";
  return `${((admitted / total) * 100).toFixed(1)}%`;
}

function joinInlineCodeList(values: string[], locale: Language): ReactNode {
  return values.map((value, index) => {
    let separator: string | null = null;
    if (index > 0) {
      if (locale === "zh" || locale === "ja") {
        separator = "、";
      } else if (locale === "ko") {
        separator = ", ";
      } else if (values.length === 2) {
        separator = " and ";
      } else if (index === values.length - 1) {
        separator = ", and ";
      } else {
        separator = ", ";
      }
    }
    return (
      <span key={value}>
        {separator}
        <code>{value}</code>
      </span>
    );
  });
}

export function CompatibilityReleaseSummary({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const current = activeData.releases[0];
  const currentChannelName = getReleaseChannelName(current.channel);
  const otherReleases = activeData.releases.slice(1);
  const companionCurrent = otherReleases.filter((rel) => rel.version !== "0.44.0");
  const historical = otherReleases.filter((rel) => rel.version === "0.44.0");
  const firstReviewed = activeData.reviewedVersions[0] ?? "";
  const lastReviewed = activeData.reviewedVersions[activeData.reviewedVersions.length - 1] ?? "";
  const minorRanges = activeData.minorLines.map((line) => line.range);

  const renderActiveReleaseBullet = (rel: ReleaseEntry) => {
    const channelName = getReleaseChannelName(rel.channel);
    const relFirst = rel.cubismVersions[0] ?? firstReviewed;
    const relLast = rel.cubismVersions[rel.cubismVersions.length - 1] ?? lastReviewed;
    const relCount = rel.cubismVersions.length;

    if (locale === "zh") {
      return (
        <>
          当前{" "}
          <strong>
            {channelName} <code>{rel.version}</code>
          </strong>{" "}
          支持 Windows x64 上{" "}
          <strong>
            从 {relFirst} 到 {relLast} 的全部 {relCount} 个已审核 Cubism Editor 版本
          </strong>
          （涵盖 {joinInlineCodeList(minorRanges, locale)}）。
        </>
      );
    }
    if (locale === "ja") {
      return (
        <>
          現在の{" "}
          <strong>
            {channelName} <code>{rel.version}</code>
          </strong>{" "}
          は、 Windows x64 上の{" "}
          <strong>
            {relFirst} から {relLast} までのレビュー済み全 {relCount} の Cubism Editor バージョン
          </strong>
          （{joinInlineCodeList(minorRanges, locale)}）に対応しています。
        </>
      );
    }
    if (locale === "ko") {
      return (
        <>
          현재{" "}
          <strong>
            {channelName} <code>{rel.version}</code>
          </strong>
          는 Windows x64에서{" "}
          <strong>
            {relFirst}부터 {relLast}까지의 검토된 Cubism Editor {relCount}개 버전 전체
          </strong>
          ({joinInlineCodeList(minorRanges, locale)})를 지원합니다.
        </>
      );
    }
    return (
      <>
        The current{" "}
        <strong>
          {channelName} <code>{rel.version}</code>
        </strong>{" "}
        supports all{" "}
        <strong>
          {relCount} reviewed Cubism Editor versions from {relFirst} to {relLast}
        </strong>{" "}
        ({joinInlineCodeList(minorRanges, locale)}) on Windows x64.
      </>
    );
  };

  return (
    <ul data-compatibility-channel={currentChannelName.toLowerCase()}>
      <li>{renderActiveReleaseBullet(current)}</li>
      {companionCurrent.map((rel) => (
        <li key={rel.version}>{renderActiveReleaseBullet(rel)}</li>
      ))}
      {historical.map((rel) => (
        <li key={rel.version}>
          {locale === "zh" ? (
            <>
              历史稳定版 <code>{rel.version}</code> 仅支持精确版本{" "}
              {joinInlineCodeList(rel.cubismVersions, locale)}
              ，此处仅作历史记录列出。
            </>
          ) : locale === "ja" ? (
            <>
              以前の安定版 <code>{rel.version}</code> は、正確なバージョン{" "}
              {joinInlineCodeList(rel.cubismVersions, locale)}{" "}
              のみに対応していました。履歴としてのみ記載しています。
            </>
          ) : locale === "ko" ? (
            <>
              이전 안정판 <code>{rel.version}</code>은 정확한 버전{" "}
              {joinInlineCodeList(rel.cubismVersions, locale)}만 지원했습니다. 이력 참고용으로만
              표시합니다.
            </>
          ) : (
            <>
              The earlier Stable release, <code>{rel.version}</code>, supported only the exact
              versions {joinInlineCodeList(rel.cubismVersions, locale)}. It is listed for history
              only.
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CompatibilityCoverageSummary({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const totalGroups = activeData.capabilityGroups.length;
  const totalCapabilities = activeData.minorLines[0]?.totalCapabilities ?? 0;
  const reviewedCount = activeData.reviewedVersions.length;
  const alwaysAdmittedCapabilities = totalCapabilities - activeData.restrictedCapabilities.length;
  const alwaysFullGroups = activeData.capabilityGroups.filter((group) =>
    activeData.minorLines.every((line) => group.minorCoverage[line.line]?.status === "full"),
  ).length;
  const floorGatedGroups = totalGroups - alwaysFullGroups;
  const linesNewestFirst = [...activeData.minorLines].reverse();

  const renderLineCoverage = (line: MinorLineEntry, index: number) => {
    const pct = formatCoveragePercent(line.admittedCapabilitiesEnd, line.totalCapabilities);
    const isRange = line.admittedCapabilitiesStart !== line.admittedCapabilitiesEnd;
    const isLast = index === linesNewestFirst.length - 1;

    if (locale === "zh") {
      return (
        <span key={line.line}>
          {index > 0 ? "，" : null}
          <code>{line.line}</code> 上{isRange ? "最高为 " : "为 "}
          <strong>{pct}</strong>
        </span>
      );
    }
    if (locale === "ja") {
      return (
        <span key={line.line}>
          {index > 0 ? "、" : null}
          <code>{line.line}</code> で{isRange ? "最大 " : ""}
          <strong>{pct}</strong>
        </span>
      );
    }
    if (locale === "ko") {
      return (
        <span key={line.line}>
          {index > 0 ? ", " : null}
          <code>{line.line}</code>에서 {isRange ? "최대 " : ""}
          <strong>{pct}</strong>
        </span>
      );
    }
    return (
      <span key={line.line}>
        {index > 0 ? (isLast ? ", and " : ", ") : null}
        {isRange ? "up to " : ""}
        <strong>{pct}</strong> on <code>{line.line}</code>
      </span>
    );
  };

  if (locale === "zh") {
    return (
      <p>
        Turboism 将宿主能力划分为 <strong>{totalGroups} 个能力组</strong>（共{" "}
        <strong>{totalCapabilities} 项能力</strong>）。在全部 {reviewedCount} 个已审核版本（
        <code>{activeData.reviewedRange}</code>）中，
        <strong>
          {totalCapabilities} 项中的 {alwaysAdmittedCapabilities} 项能力
        </strong>
        在每个已审核版本上均准入。覆盖率在 {linesNewestFirst.map(renderLineCoverage)}。
        <strong>
          {totalGroups} 个能力组中的 {alwaysFullGroups} 个
        </strong>
        在所有已审核版本上均完整准入，其余 <strong>{floorGatedGroups} 个能力组</strong>则因 Cubism
        Editor
        在特定版本才引入相应底层子系统而存在版本下限。因此，版本受支持并不意味着每项功能在每个版本上都可用。
      </p>
    );
  }

  if (locale === "ja") {
    return (
      <p>
        Turboism はホスト機能を <strong>{totalGroups} 個のケイパビリティグループ</strong>（合計{" "}
        <strong>{totalCapabilities} 個のケイパビリティ</strong>
        ）に分類しています。レビュー済み全 {reviewedCount} バージョン（
        <code>{activeData.reviewedRange}</code>）のうち、
        <strong>
          {totalCapabilities} 個中 {alwaysAdmittedCapabilities} 個のケイパビリティ
        </strong>
        はすべてのバージョンで許可されています。カバレッジは{" "}
        {linesNewestFirst.map(renderLineCoverage)} です。
        <strong>
          {totalGroups} グループ中 {alwaysFullGroups} グループ
        </strong>
        はすべてのバージョンで完全に許可されており、残りの{" "}
        <strong>{floorGatedGroups} グループ</strong>には Cubism Editor
        が該当サブシステムを導入したバージョンに応じた下限があります。したがって、バージョンが対応していても、すべての機能がすべてのバージョンで利用できるわけではありません。
      </p>
    );
  }

  if (locale === "ko") {
    return (
      <p>
        Turboism은 호스트 기능을 <strong>{totalGroups}개 capability 그룹</strong>(총{" "}
        <strong>{totalCapabilities}개 capability</strong>)으로 구성합니다. 검토된 {reviewedCount}개
        버전(<code>{activeData.reviewedRange}</code>) 전체에서{" "}
        <strong>
          {totalCapabilities}개 중 {alwaysAdmittedCapabilities}개 capability
        </strong>
        가 모든 버전에서 허용됩니다. 커버리지는 {linesNewestFirst.map(renderLineCoverage)}입니다.{" "}
        <strong>
          {totalGroups}개 그룹 중 {alwaysFullGroups}개
        </strong>
        는 모든 버전에서 완전히 허용되며, 나머지 <strong>{floorGatedGroups}개 그룹</strong>은 Cubism
        Editor가 해당 하위 시스템을 도입한 버전에 따른 하한선을 가집니다. 따라서 버전이 지원된다고
        해서 모든 기능을 모든 버전에서 사용할 수 있는 것은 아닙니다.
      </p>
    );
  }

  return (
    <p>
      Turboism organizes host capabilities into <strong>{totalGroups} capability groups</strong> (
      <strong>{totalCapabilities} capabilities</strong> total). Across the {reviewedCount} reviewed
      versions (<code>{activeData.reviewedRange}</code>),{" "}
      <strong>
        {alwaysAdmittedCapabilities} of {totalCapabilities} capabilities
      </strong>{" "}
      are admitted on every reviewed version. Coverage is {linesNewestFirst.map(renderLineCoverage)}
      .{" "}
      <strong>
        {alwaysFullGroups} of {totalGroups} groups
      </strong>{" "}
      are fully admitted on every reviewed version, while <strong>{floorGatedGroups} groups</strong>{" "}
      have version floors where Cubism Editor introduced the underlying subsystem. Version support
      therefore does not mean every feature is available on every version.
    </p>
  );
}

export function CompatibilityReleaseTable({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const s = UI_STRINGS[locale] ?? UI_STRINGS.en;

  return (
    <div>
      <ScrollableTableRegion caption={s.releaseTableCaption}>
        <table>
          <caption className="sr-only">{s.releaseTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{s.releaseColRelease}</th>
              <th scope="col">{s.releaseColChannel}</th>
              <th scope="col">{s.releaseColVersions}</th>
              <th scope="col">{s.releaseColPlatform}</th>
            </tr>
          </thead>
          <tbody>
            {activeData.releases.map((rel) => {
              const isAll = rel.cubismVersions.length === activeData.reviewedVersions.length;
              return (
                <tr key={rel.version}>
                  <th scope="row" className="bg-transparent font-normal">
                    <code>{rel.version}</code>
                  </th>
                  <td>{s.channelLabels[rel.channel]}</td>
                  <td>
                    <code>{rel.cubismRange}</code>{" "}
                    <span className="text-slate-500 text-xs">
                      (
                      {isAll
                        ? s.allReviewedVersionsNote(rel.cubismVersions.length)
                        : s.exactVersionsNote(rel.cubismVersions.length)}
                      )
                    </span>
                  </td>
                  <td>{rel.platforms.map((p) => s.platformLabels[p] ?? p).join(", ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollableTableRegion>
      <p className="text-slate-500 text-xs">
        {s.sourcePinnedNote(
          activeData.sourceCommit,
          activeData.reviewedRange,
          activeData.reviewedVersions.length,
        )}
      </p>
    </div>
  );
}

export function CompatibilityPluginTable({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const s = UI_STRINGS[locale] ?? UI_STRINGS.en;

  return (
    <div>
      <ScrollableTableRegion caption={s.pluginTableCaption}>
        <table>
          <caption className="sr-only">{s.pluginTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{s.colPlugin}</th>
              <th scope="col">{s.colSupported}</th>
              <th scope="col">{s.colDeltas}</th>
              <th scope="col">{s.colHostValidation}</th>
            </tr>
          </thead>
          <tbody>
            {activeData.plugins.map((plugin) => {
              const hasDeltas =
                Boolean(plugin.fullFeatureSince) || plugin.partialFeatures.length > 0;
              const hasHost =
                Boolean(plugin.hostValidation.verified) || Boolean(plugin.hostValidation.boundary);

              return (
                <tr key={plugin.directory}>
                  <th scope="row" className="bg-transparent font-normal">
                    <code>{plugin.directory}</code>
                  </th>
                  <td>
                    {plugin.supportedRange === "all" ? (
                      s.allReviewed(activeData.reviewedRange)
                    ) : (
                      <>
                        <code>{plugin.supportedRange}</code>
                        {plugin.supportedBoundaryPrefix ? (
                          <span className="text-slate-500 text-xs"> ({s.earlierLackFeature})</span>
                        ) : null}
                      </>
                    )}
                  </td>
                  <td>
                    {!hasDeltas ? (
                      "—"
                    ) : (
                      <ul className="my-0 list-none space-y-1 ps-0">
                        {plugin.fullFeatureSince ? (
                          <li>
                            <strong>{s.fullFeatureSince(plugin.fullFeatureSince)}</strong>
                          </li>
                        ) : null}
                        {plugin.partialFeatures.map((note) => (
                          <li key={note.key}>{renderPartialFeatureNote(note, locale)}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    {!hasHost ? (
                      "—"
                    ) : (
                      <ul className="my-0 list-none space-y-1 ps-0">
                        {plugin.hostValidation.verified ? (
                          <li>
                            {s.hostVerified} <code>{plugin.hostValidation.verified}</code>
                          </li>
                        ) : null}
                        {plugin.hostValidation.boundary ? (
                          <li className="text-slate-500">
                            {s.confirmedBoundary} <code>{plugin.hostValidation.boundary}</code>
                          </li>
                        ) : null}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollableTableRegion>
      <p className="text-slate-500 text-xs">{s.validationLegend}</p>
    </div>
  );
}

function renderCoverageCell(cell: MinorCoverageCell, locale: Language) {
  const s = UI_STRINGS[locale] ?? UI_STRINGS.en;
  if (cell.status === "full") {
    return (
      <span title={s.statusFullLabel}>
        <span aria-hidden="true">✓</span>
        <span className="sr-only">{s.statusFullLabel}</span>{" "}
        <span className="text-slate-500 text-xs">
          ({cell.total}/{cell.total})
        </span>
      </span>
    );
  }
  if (cell.status === "none") {
    return (
      <span className="text-slate-500" title={s.statusNoneLabel}>
        <span aria-hidden="true">✗</span>
        <span className="sr-only">{s.statusNoneLabel}</span>{" "}
        <span className="text-xs">(0/{cell.total})</span>
      </span>
    );
  }
  if (cell.fullFrom) {
    return (
      <span title={s.statusPartialLabel}>
        <span aria-hidden="true">◐ → ✓</span>
        <span className="sr-only">{s.statusPartialLabel}</span> <code>{cell.fullFrom}+</code>{" "}
        <span className="text-slate-500 text-xs">
          ({cell.minAdmitted}–{cell.maxAdmitted}/{cell.total})
        </span>
      </span>
    );
  }
  return (
    <span title={s.statusPartialLabel}>
      <span aria-hidden="true">◐</span>
      <span className="sr-only">{s.statusPartialLabel}</span>{" "}
      <span className="text-slate-500 text-xs">
        ({cell.maxAdmitted}/{cell.total})
      </span>
    </span>
  );
}

export function CompatibilityCapabilityTable({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  const activeData = getCompatibilityData(channel);
  const s = UI_STRINGS[locale] ?? UI_STRINGS.en;

  return (
    <div>
      <ScrollableTableRegion caption={s.minorLineSummaryTableCaption}>
        <table>
          <caption className="sr-only">{s.minorLineSummaryTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{s.colMinorLine}</th>
              <th scope="col">{s.colReviewedRange}</th>
              <th scope="col">{s.colPatchCount}</th>
              <th scope="col">{s.colAdmittedCaps}</th>
              <th scope="col">{s.colGroupSummary(activeData.capabilityGroups.length)}</th>
            </tr>
          </thead>
          <tbody>
            {activeData.minorLines.map((line) => {
              const capCount =
                line.admittedCapabilitiesStart === line.admittedCapabilitiesEnd
                  ? `${line.admittedCapabilitiesEnd} / ${line.totalCapabilities}`
                  : `${line.admittedCapabilitiesStart}–${line.admittedCapabilitiesEnd} / ${line.totalCapabilities}`;
              return (
                <tr key={line.line}>
                  <th scope="row" className="bg-transparent font-normal">
                    <code>{line.line}</code>
                  </th>
                  <td>
                    <code>{line.range}</code>
                  </td>
                  <td>{line.count}</td>
                  <td>
                    <code>{capCount}</code>
                  </td>
                  <td>
                    {s.groupSummaryFormat(line.fullGroups, line.partialGroups, line.noneGroups)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollableTableRegion>

      <p className="text-slate-500 text-xs">{s.legendText}</p>

      <ScrollableTableRegion caption={s.capabilityGroupTableCaption}>
        <table>
          <caption className="sr-only">{s.capabilityGroupTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{s.colCapabilityGroup}</th>
              {activeData.minorLines.map((line) => (
                <th key={line.line} scope="col">
                  <code>{line.line}</code>{" "}
                  <span className="font-normal text-[var(--tb-muted-on-soft)] text-xs">
                    ({line.range})
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activeData.capabilityGroups.map((group) => (
              <tr key={group.id}>
                <th scope="row" className="bg-transparent font-normal">
                  {group.label[locale] ?? group.label.en}
                </th>
                {activeData.minorLines.map((line) => (
                  <td key={line.line}>
                    {renderCoverageCell(group.minorCoverage[line.line], locale)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollableTableRegion>

      <ScrollableTableRegion caption={s.restrictedCapabilityTableCaption}>
        <table>
          <caption className="sr-only">{s.restrictedCapabilityTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{s.colCapabilityId}</th>
              <th scope="col">{s.colCapabilityFeature}</th>
              <th scope="col">{s.colAdmittedVersions}</th>
              <th scope="col">{s.colAbsentVersions}</th>
            </tr>
          </thead>
          <tbody>
            {activeData.restrictedCapabilities.map((cap) => (
              <tr key={cap.id}>
                <th scope="row" className="bg-transparent font-normal">
                  <code>{cap.id}</code>
                </th>
                <td>{cap.label[locale] ?? cap.label.en}</td>
                <td>
                  <code>{cap.admittedRange}</code>
                </td>
                <td>
                  <code>{cap.missingRange}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollableTableRegion>
    </div>
  );
}
