import channelManifest from "../docs-channels.json" with { type: "json" };
import betaCompatibilityData from "./compatibility/beta-data.json" with { type: "json" };
import stableCompatibilityData from "./compatibility/data.json" with { type: "json" };
import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "./channel-routing.mjs";

const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);

export const SUPPORTED_LLMS_COMPONENTS = Object.freeze([
  "CompatibilityCurrentVersion",
  "CompatibilityReviewedRange",
  "CompatibilityMinorLineRange",
  "CompatibilityReleaseSummary",
  "CompatibilityCoverageSummary",
  "CompatibilityReleaseTable",
  "CompatibilityPluginTable",
  "CompatibilityCapabilityTable",
  "SdkApiChannelNotice",
]);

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

function escapeTableCell(value) {
  return String(value ?? "")
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("|", "\\|")
    .trim();
}

function renderMarkdownTable(headers, rows) {
  const headerLine = `| ${headers.map(escapeTableCell).join(" | ")} |`;
  const separatorLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const bodyLines = rows.map((row) => `| ${row.map(escapeTableCell).join(" | ")} |`);
  return [headerLine, separatorLine, ...bodyLines].join("\n");
}

function joinInlineCodeListMarkdown(values, locale) {
  return values
    .map((value, index) => {
      let separator = "";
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
      return `${separator}\`${value}\``;
    })
    .join("");
}

function renderPartialFeatureNoteMarkdown(note, locale) {
  const { label, connector, range, suffixText, suffixUrl } = resolvePartialFeatureParts(
    note,
    locale,
  );
  const base = `${label} ${connector} \`${range}\``;
  if (!suffixText) return base;
  const suffix = suffixUrl ? `[${suffixText}](${suffixUrl})` : suffixText;
  return `${base} (${suffix})`;
}

export function renderCompatibilityCurrentVersionMarkdown({ channel = CHANNEL_STABLE } = {}) {
  const activeData = getCompatibilityData(channel);
  const current = activeData.releases[0];
  return `\`${current?.version ?? "—"}\``;
}

export function renderCompatibilityReviewedRangeMarkdown({ channel = CHANNEL_STABLE } = {}) {
  const activeData = getCompatibilityData(channel);
  return `\`${activeData.reviewedRange}\``;
}

export function renderCompatibilityMinorLineRangeMarkdown({
  line = "",
  channel = CHANNEL_STABLE,
} = {}) {
  const activeData = getCompatibilityData(channel);
  const entry = activeData.minorLines.find((item) => item.line === line);
  return `\`${entry?.range ?? line}\``;
}

export function renderCompatibilityReleaseSummaryMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  const safeLocale = normalizeLocale(locale);
  const activeData = getCompatibilityData(channel);
  const current = activeData.releases[0];
  const otherReleases = activeData.releases.slice(1);
  const companionCurrent = otherReleases.filter((rel) => rel.version !== "0.44.0");
  const historical = otherReleases.filter((rel) => rel.version === "0.44.0");
  const firstReviewed = activeData.reviewedVersions[0] ?? "";
  const lastReviewed = activeData.reviewedVersions[activeData.reviewedVersions.length - 1] ?? "";
  const minorRanges = activeData.minorLines.map((line) => line.range);
  const minorRangesMd = joinInlineCodeListMarkdown(minorRanges, safeLocale);

  const renderActiveReleaseBullet = (rel) => {
    const channelName = getReleaseChannelName(rel.channel);
    const relFirst = rel.cubismVersions[0] ?? firstReviewed;
    const relLast = rel.cubismVersions[rel.cubismVersions.length - 1] ?? lastReviewed;
    const relCount = rel.cubismVersions.length;

    if (safeLocale === "zh") {
      return `- 当前 **${channelName} \`${rel.version}\`** 支持 Windows x64 上 **从 ${relFirst} 到 ${relLast} 的全部 ${relCount} 个已审核 Cubism Editor 版本**（涵盖 ${minorRangesMd}）。`;
    }
    if (safeLocale === "ja") {
      return `- 現在の **${channelName} \`${rel.version}\`** は、 Windows x64 上の **${relFirst} から ${relLast} までのレビュー済み全 ${relCount} の Cubism Editor バージョン**（${minorRangesMd}）に対応しています。`;
    }
    if (safeLocale === "ko") {
      return `- 현재 **${channelName} \`${rel.version}\`**는 Windows x64에서 **${relFirst}부터 ${relLast}까지의 검토된 Cubism Editor ${relCount}개 버전 전체**(${minorRangesMd})를 지원합니다.`;
    }
    return `- The current **${channelName} \`${rel.version}\`** supports all **${relCount} reviewed Cubism Editor versions from ${relFirst} to ${relLast}** (${minorRangesMd}) on Windows x64.`;
  };

  const renderHistoricalBullet = (rel) => {
    const versionsMd = joinInlineCodeListMarkdown(rel.cubismVersions, safeLocale);
    if (safeLocale === "zh") {
      return `- 历史稳定版 \`${rel.version}\` 仅支持精确版本 ${versionsMd}，此处仅作历史记录列出。`;
    }
    if (safeLocale === "ja") {
      return `- 以前の安定版 \`${rel.version}\` は、正確なバージョン ${versionsMd} のみに対応していました。履歴としてのみ記載しています。`;
    }
    if (safeLocale === "ko") {
      return `- 이전 안정판 \`${rel.version}\`은 정확한 버전 ${versionsMd}만 지원했습니다. 이력 참고용으로만 표시합니다.`;
    }
    return `- The earlier Stable release, \`${rel.version}\`, supported only the exact versions ${versionsMd}. It is listed for history only.`;
  };

  const bullets = [
    renderActiveReleaseBullet(current),
    ...companionCurrent.map(renderActiveReleaseBullet),
    ...historical.map(renderHistoricalBullet),
  ];

  return bullets.join("\n");
}

export function renderCompatibilityCoverageSummaryMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  const safeLocale = normalizeLocale(locale);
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

  const coverageList = linesNewestFirst
    .map((line, index) => {
      const pct = formatCoveragePercent(line.admittedCapabilitiesEnd, line.totalCapabilities);
      const isRange = line.admittedCapabilitiesStart !== line.admittedCapabilitiesEnd;
      const isLast = index === linesNewestFirst.length - 1;

      if (safeLocale === "zh") {
        return `${index > 0 ? "，" : ""}\`${line.line}\` 上${isRange ? "最高为 " : "为 "}**${pct}**`;
      }
      if (safeLocale === "ja") {
        return `${index > 0 ? "、" : ""}\`${line.line}\` で${isRange ? "最大 " : ""}**${pct}**`;
      }
      if (safeLocale === "ko") {
        return `${index > 0 ? ", " : ""}\`${line.line}\`에서 ${isRange ? "최대 " : ""}**${pct}**`;
      }
      const prefix = index > 0 ? (isLast ? ", and " : ", ") : "";
      return `${prefix}${isRange ? "up to " : ""}**${pct}** on \`${line.line}\``;
    })
    .join("");

  if (safeLocale === "zh") {
    return `Turboism 将宿主能力划分为 **${totalGroups} 个能力组**（共 **${totalCapabilities} 项能力**）。在全部 ${reviewedCount} 个已审核版本（\`${activeData.reviewedRange}\`）中，**${totalCapabilities} 项中的 ${alwaysAdmittedCapabilities} 项能力**在每个已审核版本上均准入。覆盖率在 ${coverageList}。**${totalGroups} 个能力组中的 ${alwaysFullGroups} 个**在所有已审核版本上均完整准入，其余 **${floorGatedGroups} 个能力组**则因 Cubism Editor 在特定版本才引入相应底层子系统而存在版本下限。因此，版本受支持并不意味着每项功能在每个版本上都可用。`;
  }
  if (safeLocale === "ja") {
    return `Turboism はホスト機能を **${totalGroups} 個のケイパビリティグループ**（合計 **${totalCapabilities} 個のケイパビリティ**）に分類しています。レビュー済み全 ${reviewedCount} バージョン（\`${activeData.reviewedRange}\`）のうち、**${totalCapabilities} 個中 ${alwaysAdmittedCapabilities} 個のケイパビリティ**はすべてのバージョンで許可されています。カバレッジは ${coverageList} です。**${totalGroups} グループ中 ${alwaysFullGroups} グループ**はすべてのバージョンで完全に許可されており、残りの **${floorGatedGroups} グループ**には Cubism Editor が該当サブシステムを導入したバージョンに応じた下限があります。したがって、バージョンが対応していても、すべての機能がすべてのバージョンで利用できるわけではありません。`;
  }
  if (safeLocale === "ko") {
    return `Turboism은 호스트 기능을 **${totalGroups}개 capability 그룹**(총 **${totalCapabilities}개 capability**)으로 구성합니다. 검토된 ${reviewedCount}개 버전(\`${activeData.reviewedRange}\`) 전체에서 **${totalCapabilities}개 중 ${alwaysAdmittedCapabilities}개 capability**가 모든 버전에서 허용됩니다. 커버리지는 ${coverageList}입니다. **${totalGroups}개 그룹 중 ${alwaysFullGroups}개**는 모든 버전에서 완전히 허용되며, 나머지 **${floorGatedGroups}개 그룹**은 Cubism Editor가 해당 하위 시스템을 도입한 버전에 따른 하한선을 가집니다. 따라서 버전이 지원된다고 해서 모든 기능을 모든 버전에서 사용할 수 있는 것은 아닙니다.`;
  }
  return `Turboism organizes host capabilities into **${totalGroups} capability groups** (**${totalCapabilities} capabilities** total). Across the ${reviewedCount} reviewed versions (\`${activeData.reviewedRange}\`), **${alwaysAdmittedCapabilities} of ${totalCapabilities} capabilities** are admitted on every reviewed version. Coverage is ${coverageList}. **${alwaysFullGroups} of ${totalGroups} groups** are fully admitted on every reviewed version, while **${floorGatedGroups} groups** have version floors where Cubism Editor introduced the underlying subsystem. Version support therefore does not mean every feature is available on every version.`;
}

export function renderCompatibilityReleaseTableMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  const safeLocale = normalizeLocale(locale);
  const activeData = getCompatibilityData(channel);
  const s = COMPATIBILITY_UI_STRINGS[safeLocale];

  const headers = [
    s.releaseColRelease,
    s.releaseColChannel,
    s.releaseColVersions,
    s.releaseColPlatform,
  ];
  const rows = activeData.releases.map((rel) => {
    const isAll = rel.cubismVersions.length === activeData.reviewedVersions.length;
    const versionNote = isAll
      ? s.allReviewedVersionsNote(rel.cubismVersions.length)
      : s.exactVersionsNote(rel.cubismVersions.length);
    return [
      `\`${rel.version}\``,
      s.channelLabels[rel.channel],
      `\`${rel.cubismRange}\` (${versionNote})`,
      rel.platforms.map((p) => s.platformLabels[p] ?? p).join(", "),
    ];
  });

  return [
    renderMarkdownTable(headers, rows),
    "",
    s.sourcePinnedNote(activeData.reviewedRange, activeData.reviewedVersions.length),
  ].join("\n");
}

export function renderCompatibilityPluginTableMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
  includeUnbundled = false,
} = {}) {
  const safeLocale = normalizeLocale(locale);
  const activeData = getCompatibilityData(channel);
  const s = COMPATIBILITY_UI_STRINGS[safeLocale];
  const visiblePlugins = includeUnbundled
    ? activeData.plugins
    : activeData.plugins.filter((plugin) => plugin.bundled);

  const headers = [s.colPlugin, s.colSupported, s.colDeltas];
  const rows = visiblePlugins.map((plugin) => {
    let supportedCell =
      plugin.supportedRange === "all"
        ? s.allReviewed(activeData.reviewedRange)
        : `\`${plugin.supportedRange}\`${plugin.supportedBoundaryPrefix ? ` (${s.earlierLackFeature})` : ""}`;
    if (plugin.hostValidation.verified) {
      supportedCell = `${supportedCell} [${s.hostVerified}]`;
    }

    const deltaParts = [];
    if (plugin.fullFeatureSince) {
      deltaParts.push(`**${s.fullFeatureSince(plugin.fullFeatureSince)}**`);
    }
    for (const note of plugin.partialFeatures) {
      deltaParts.push(renderPartialFeatureNoteMarkdown(note, safeLocale));
    }
    const deltaCell = deltaParts.length > 0 ? deltaParts.join("; ") : "—";

    return [plugin.name, supportedCell, deltaCell];
  });

  return [renderMarkdownTable(headers, rows), "", s.validationLegend].join("\n");
}

function renderCoverageCellMarkdown(cell) {
  if (cell.status === "full") {
    return `✓ (${cell.total}/${cell.total})`;
  }
  if (cell.status === "none") {
    return `✗ (0/${cell.total})`;
  }
  if (cell.fullFrom) {
    return `◐ → ✓ \`${cell.fullFrom}+\` (${cell.minAdmitted}–${cell.maxAdmitted}/${cell.total})`;
  }
  return `◐ (${cell.maxAdmitted}/${cell.total})`;
}

export function renderCompatibilityCapabilityTableMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  const safeLocale = normalizeLocale(locale);
  const activeData = getCompatibilityData(channel);
  const s = COMPATIBILITY_UI_STRINGS[safeLocale];

  const minorSummaryHeaders = [
    s.colMinorLine,
    s.colReviewedRange,
    s.colPatchCount,
    s.colAdmittedCaps,
    s.colGroupSummary(activeData.capabilityGroups.length),
  ];
  const minorSummaryRows = activeData.minorLines.map((line) => {
    const capCount =
      line.admittedCapabilitiesStart === line.admittedCapabilitiesEnd
        ? `${line.admittedCapabilitiesEnd} / ${line.totalCapabilities}`
        : `${line.admittedCapabilitiesStart}–${line.admittedCapabilitiesEnd} / ${line.totalCapabilities}`;
    return [
      `\`${line.line}\``,
      `\`${line.range}\``,
      String(line.count),
      `\`${capCount}\``,
      s.groupSummaryFormat(line.fullGroups, line.partialGroups, line.noneGroups),
    ];
  });

  const groupMatrixHeaders = [
    s.colCapabilityGroup,
    ...activeData.minorLines.map((line) => `\`${line.line}\` (${line.range})`),
  ];
  const groupMatrixRows = activeData.capabilityGroups.map((group) => [
    group.label[safeLocale] ?? group.label.en,
    ...activeData.minorLines.map((line) =>
      renderCoverageCellMarkdown(group.minorCoverage[line.line]),
    ),
  ]);

  const restrictedHeaders = [
    s.colCapabilityId,
    s.colCapabilityFeature,
    s.colAdmittedVersions,
    s.colAbsentVersions,
  ];
  const restrictedRows = activeData.restrictedCapabilities.map((cap) => [
    `\`${cap.id}\``,
    cap.label[safeLocale] ?? cap.label.en,
    `\`${cap.admittedRange}\``,
    `\`${cap.missingRange}\``,
  ]);

  return [
    renderMarkdownTable(minorSummaryHeaders, minorSummaryRows),
    "",
    s.legendText,
    "",
    renderMarkdownTable(groupMatrixHeaders, groupMatrixRows),
    "",
    renderMarkdownTable(restrictedHeaders, restrictedRows),
  ].join("\n");
}

export function renderSdkApiChannelNoticeMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  if (channel !== CHANNEL_BETA) return "";

  const safeLocale = normalizeLocale(locale);
  const stableVersion = channelManifest.channels.stable.sdkVersion;
  const betaVersion = channelManifest.channels.beta.sdkVersion;

  if (safeLocale === "zh") {
    return `> 当前 Beta 通道目标为 **Beta \`${betaVersion}\`**（Java Beta Javadoc：[\`/docs/sdk-beta/index.html\`](/docs/sdk-beta/index.html)，Python SDK：[\`/docs/python-sdk/index.html\`](/docs/python-sdk/index.html)），与 **Stable \`${stableVersion}\`** Javadoc（[\`/docs/sdk/index.html\`](/docs/sdk/index.html)）隔离发布。`;
  }
  if (safeLocale === "ja") {
    return `> 現在の Beta チャンネル対象は **Beta \`${betaVersion}\`**（Java Beta Javadoc: [\`/docs/sdk-beta/index.html\`](/docs/sdk-beta/index.html)、Python SDK: [\`/docs/python-sdk/index.html\`](/docs/python-sdk/index.html)）であり、 **Stable \`${stableVersion}\`** Javadoc（[\`/docs/sdk/index.html\`](/docs/sdk/index.html)）とは分離して公開されます。`;
  }
  if (safeLocale === "ko") {
    return `> 현재 Beta 채널 대상은 **Beta \`${betaVersion}\`**(Java Beta Javadoc: [\`/docs/sdk-beta/index.html\`](/docs/sdk-beta/index.html), Python SDK: [\`/docs/python-sdk/index.html\`](/docs/python-sdk/index.html))이며, **Stable \`${stableVersion}\`** Javadoc([\`/docs/sdk/index.html\`](/docs/sdk/index.html))과 분리되어 게시됩니다.`;
  }
  return `> This Beta channel tracks **Beta \`${betaVersion}\`** (Java Beta Javadoc: [\`/docs/sdk-beta/index.html\`](/docs/sdk-beta/index.html), Python SDK: [\`/docs/python-sdk/index.html\`](/docs/python-sdk/index.html)) alongside isolated **Stable \`${stableVersion}\`** Javadoc ([\`/docs/sdk/index.html\`](/docs/sdk/index.html)).`;
}

/**
 * Renders a registered custom MDX component into Markdown using channel and locale context.
 * Returns `null` when the component name is not registered.
 */
export function renderCustomMdxComponent(name, attrs = {}, context = {}) {
  const channel = attrs.channel ?? context.channel ?? CHANNEL_STABLE;
  const locale = normalizeLocale(attrs.locale ?? context.language ?? "en");

  switch (name) {
    case "CompatibilityCurrentVersion":
      return {
        isBlock: false,
        rendered: renderCompatibilityCurrentVersionMarkdown({ channel }),
      };
    case "CompatibilityReviewedRange":
      return {
        isBlock: false,
        rendered: renderCompatibilityReviewedRangeMarkdown({ channel }),
      };
    case "CompatibilityMinorLineRange":
      return {
        isBlock: false,
        rendered: renderCompatibilityMinorLineRangeMarkdown({
          line: String(attrs.line ?? ""),
          channel,
        }),
      };
    case "CompatibilityReleaseSummary":
      return {
        isBlock: true,
        rendered: renderCompatibilityReleaseSummaryMarkdown({ locale, channel }),
      };
    case "CompatibilityCoverageSummary":
      return {
        isBlock: true,
        rendered: renderCompatibilityCoverageSummaryMarkdown({ locale, channel }),
      };
    case "CompatibilityReleaseTable":
      return {
        isBlock: true,
        rendered: renderCompatibilityReleaseTableMarkdown({ locale, channel }),
      };
    case "CompatibilityPluginTable":
      return {
        isBlock: true,
        rendered: renderCompatibilityPluginTableMarkdown({
          locale,
          channel,
          includeUnbundled: Boolean(attrs.includeUnbundled),
        }),
      };
    case "CompatibilityCapabilityTable":
      return {
        isBlock: true,
        rendered: renderCompatibilityCapabilityTableMarkdown({ locale, channel }),
      };
    case "SdkApiChannelNotice":
      return {
        isBlock: true,
        rendered: renderSdkApiChannelNoticeMarkdown({ locale, channel }),
      };
    default:
      return null;
  }
}
