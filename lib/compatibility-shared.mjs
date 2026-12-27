import betaCompatibilityData from "./compatibility/beta-data.json" with { type: "json" };
import stableCompatibilityData from "./compatibility/data.json" with { type: "json" };
import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "./channel-routing.mjs";

const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);

export const COMPATIBILITY_UI_STRINGS = {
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
    sourcePinnedNote: (range, count) =>
      `Covers ${count} reviewed Cubism Editor versions (${range}).`,
    colPlugin: "Plugin",
    colSupported: "Supported versions",
    colDeltas: "Feature notes",
    allReviewed: (range) => `All reviewed versions (${range})`,
    earlierLackFeature: "earlier Cubism versions lack the feature entirely",
    fullFeatureSince: (min) => `Full feature set requires ${min}+`,
    onlyOn: "only on",
    notOn: "not on",
    officialAdded: (version, feature) => `Cubism ${version} added ${feature}`,
    hostVerified: "Tested on Cubism",
    hostVerifiedTitle: (versions) => `Verified on live Cubism Editor (${versions})`,
    validationLegend:
      'Every listed version range is reviewed before release. Plugins with a "Tested on Cubism" badge have also been verified on live Cubism Editor installations.',
    colMinorLine: "Minor line",
    colReviewedRange: "Reviewed versions",
    colPatchCount: "Patches",
    colAdmittedCaps: "Admitted capabilities",
    colGroupSummary: (count) => `Capability groups (${count})`,
    groupSummaryFormat: (full, partial, none) =>
      `${full} full · ${partial} partial · ${none} absent`,
    colCapabilityGroup: "Capability group",
    legendText:
      "Legend: ✓ all capabilities in the group are available · ◐ some capabilities are available · ✗ unavailable on that minor line. Availability reflects verified compatibility for each Cubism Editor release.",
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
    sourcePinnedNote: (range, count) => `涵盖 ${count} 个已审核的 Cubism Editor 版本（${range}）。`,
    colPlugin: "插件",
    colSupported: "支持版本",
    colDeltas: "功能差异",
    allReviewed: (range) => `全部审核版本（${range}）`,
    earlierLackFeature: "更早版本 Cubism 本身无此功能",
    fullFeatureSince: (min) => `完整功能需 ${min} 及以上`,
    onlyOn: "仅",
    notOn: "不适用于",
    officialAdded: (version, feature) => `Cubism ${version} 新增${feature}`,
    hostVerified: "已实机测试",
    hostVerifiedTitle: (versions) => `已在真实 Cubism Editor 上验证（${versions}）`,
    validationLegend:
      "所有列出的版本范围均在发布前完成审核。带有「已实机测试」标记的插件还经过了真实 Cubism Editor 环境的验证。",
    colMinorLine: "小版本线",
    colReviewedRange: "已审核版本范围",
    colPatchCount: "构建数",
    colAdmittedCaps: "准入能力数",
    colGroupSummary: (count) => `能力组分布（共 ${count} 组）`,
    groupSummaryFormat: (full, partial, none) =>
      `${full} 组完整 · ${partial} 组部分 · ${none} 组缺失`,
    colCapabilityGroup: "能力组",
    legendText:
      "图例：✓ 组内全部能力均可用 · ◐ 部分能力可用 · ✗ 该小版本线不可用。可用性反映各 Cubism Editor 版本的已验证兼容状态。",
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
    sourcePinnedNote: (range, count) =>
      `レビュー済みの Cubism Editor ${count} バージョン（${range}）を対象としています。`,
    colPlugin: "プラグイン",
    colSupported: "対応バージョン",
    colDeltas: "機能差分",
    allReviewed: (range) => `全レビュー済みバージョン（${range}）`,
    earlierLackFeature: "それ以前の Cubism バージョンには機能自体がない",
    fullFeatureSince: (min) => `全機能は ${min} 以降が必要`,
    onlyOn: "のみ",
    notOn: "対象外",
    officialAdded: (version, feature) => `Cubism ${version} で${feature}を追加`,
    hostVerified: "実機確認済み",
    hostVerifiedTitle: (versions) => `実際の Cubism Editor で確認済み（${versions}）`,
    validationLegend:
      "記載されたすべての対応バージョンはリリース前にレビューされています。「実機確認済み」バッジ付きのプラグインは、実際の Cubism Editor 環境でも動作を確認済みです。",
    colMinorLine: "マイナーライン",
    colReviewedRange: "レビュー済み範囲",
    colPatchCount: "パッチ数",
    colAdmittedCaps: "許可ケイパビリティ数",
    colGroupSummary: (count) => `ケイパビリティグループ内訳（全 ${count}）`,
    groupSummaryFormat: (full, partial, none) => `完全 ${full} · 部分 ${partial} · 非対応 ${none}`,
    colCapabilityGroup: "ケイパビリティグループ",
    legendText:
      "凡例: ✓ グループ内の全ケイパビリティが利用可能 · ◐ 一部が利用可能 · ✗ そのマイナーラインでは利用不可。利用可否は各 Cubism Editor リリースに対する検証済み互換性に基づきます。",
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
    sourcePinnedNote: (range, count) =>
      `검토된 Cubism Editor ${count}개 버전(${range})을 기준으로 합니다.`,
    colPlugin: "플러그인",
    colSupported: "지원 버전",
    colDeltas: "기능 차이",
    allReviewed: (range) => `모든 검토 버전 (${range})`,
    earlierLackFeature: "이전 Cubism 버전에는 기능 자체가 없음",
    fullFeatureSince: (min) => `전체 기능은 ${min} 이상 필요`,
    onlyOn: "에서만",
    notOn: "제외",
    officialAdded: (version, feature) => `Cubism ${version}에 ${feature} 추가`,
    hostVerified: "실기 확인됨",
    hostVerifiedTitle: (versions) => `실제 Cubism Editor에서 확인됨(${versions})`,
    validationLegend:
      "표시된 모든 지원 버전 범위는 릴리스 전에 검토되었습니다. 「실기 확인됨」 배지가 있는 플러그인은 실제 Cubism Editor 환경에서도 동작을 확인했습니다.",
    colMinorLine: "마이너 라인",
    colReviewedRange: "검토 버전 범위",
    colPatchCount: "패치 수",
    colAdmittedCaps: "허용 capability 수",
    colGroupSummary: (count) => `capability 그룹 요약 (총 ${count}개)`,
    groupSummaryFormat: (full, partial, none) =>
      `전체 허용 ${full} · 부분 허용 ${partial} · 미지원 ${none}`,
    colCapabilityGroup: "capability 그룹",
    legendText:
      "범례: ✓ 그룹 내 모든 capability 사용 가능 · ◐ 일부만 사용 가능 · ✗ 해당 마이너 라인에서 사용 불가. 사용 가능 여부는 각 Cubism Editor 릴리스의 검증된 호환성을 기준으로 합니다.",
    statusFullLabel: "모든 capability 허용",
    statusPartialLabel: "부분 허용",
    statusNoneLabel: "불허",
    colCapabilityId: "capability ID",
    colCapabilityFeature: "기능 표면",
    colAdmittedVersions: "허용 버전",
    colAbsentVersions: "검증된 레코드 없음",
  },
};

export function normalizeLocale(locale) {
  return DOC_LANGUAGE_SET.has(locale) ? locale : "en";
}

export function getCompatibilityData(channel = CHANNEL_STABLE) {
  return channel === CHANNEL_BETA ? betaCompatibilityData : stableCompatibilityData;
}

export function getReleaseChannelName(channel) {
  if (channel === "beta") return "Beta";
  if (channel === "nightly") return "Nightly";
  return "Stable";
}

export function formatCoveragePercent(admitted, total) {
  if (total <= 0) return "0%";
  if (admitted === total) return "100%";
  return `${((admitted / total) * 100).toFixed(1)}%`;
}

export function resolvePartialFeatureParts(note, locale) {
  const safeLocale = normalizeLocale(locale);
  const s = COMPATIBILITY_UI_STRINGS[safeLocale];
  const label = note.label[safeLocale] ?? note.label.en;
  const connector = note.mode === "only" ? s.onlyOn : s.notOn;
  const off = note.officialSource;
  let suffixText = null;
  let suffixUrl = null;

  if (note.boundaryPrefix) {
    if (off) {
      const localizedName =
        safeLocale === "zh"
          ? off.nameZh
          : safeLocale === "ja"
            ? off.nameJa
            : safeLocale === "ko"
              ? off.nameKo
              : off.nameEn;
      const featName = localizedName ?? off.nameEn ?? off.nameZh ?? "";
      suffixText = featName ? s.officialAdded(off.version, featName) : `Cubism ${off.version}`;
      suffixUrl = off.urls?.[safeLocale] ?? off.urls?.en ?? null;
    } else {
      suffixText = s.earlierLackFeature;
    }
  }

  return {
    label,
    connector,
    range: note.range,
    suffixText,
    suffixUrl,
  };
}

export function getInlineListSeparator(index, total, locale) {
  if (index <= 0) return "";
  const safeLocale = normalizeLocale(locale);
  if (safeLocale === "zh" || safeLocale === "ja") {
    return "、";
  }
  if (safeLocale === "ko") {
    return ", ";
  }
  if (total === 2) {
    return " and ";
  }
  if (index === total - 1) {
    return ", and ";
  }
  return ", ";
}

export function getCompatibilityCoverageSummary(dataset) {
  const totalGroups = dataset.capabilityGroups.length;
  const totalCapabilities = dataset.minorLines[0]?.totalCapabilities ?? 0;
  const reviewedCount = dataset.reviewedVersions.length;
  const alwaysAdmittedCapabilities = totalCapabilities - dataset.restrictedCapabilities.length;
  const alwaysFullGroups = dataset.capabilityGroups.filter((group) =>
    dataset.minorLines.every((line) => group.minorCoverage[line.line]?.status === "full"),
  ).length;
  const floorGatedGroups = totalGroups - alwaysFullGroups;
  const linesNewestFirst = [...dataset.minorLines].reverse();

  return {
    totalGroups,
    totalCapabilities,
    reviewedCount,
    alwaysAdmittedCapabilities,
    alwaysFullGroups,
    floorGatedGroups,
    linesNewestFirst,
  };
}
