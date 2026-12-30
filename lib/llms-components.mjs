import channelManifest from "../docs-channels.json" with { type: "json" };
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import {
  COMPATIBILITY_UI_STRINGS,
  formatCoveragePercent,
  getCompatibilityCoverageSummary,
  getCompatibilityData,
  getInlineListSeparator,
  getReleaseChannelName,
  normalizeLocale,
  resolvePartialFeatureParts,
} from "./compatibility-shared.mjs";

import { renderKeyboardShortcutsMarkdown } from "./keyboard-shortcuts-data.mjs";
import {
  renderMcpCatalogReferenceMarkdown,
  renderMcpCatalogSummaryMarkdown,
} from "./mcp-catalog-shared.mjs";
export {
  COMPATIBILITY_UI_STRINGS,
  formatCoveragePercent,
  getCompatibilityData,
  getReleaseChannelName,
  normalizeLocale,
  resolvePartialFeatureParts,
};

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
  "McpCatalogSummary",
  "McpCatalogReference",
  "KeyboardShortcutsReference",
]);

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
    .map((value, index) => `${getInlineListSeparator(index, values.length, locale)}\`${value}\``)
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
  const {
    totalGroups,
    totalCapabilities,
    reviewedCount,
    alwaysAdmittedCapabilities,
    alwaysFullGroups,
    floorGatedGroups,
    linesNewestFirst,
  } = getCompatibilityCoverageSummary(activeData);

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
    case "McpCatalogSummary":
      return {
        isBlock: true,
        rendered: renderMcpCatalogSummaryMarkdown({ locale, channel }),
      };
    case "McpCatalogReference":
      return {
        isBlock: true,
        rendered: renderMcpCatalogReferenceMarkdown({ locale, channel }),
      };
    case "KeyboardShortcutsReference":
      return {
        isBlock: true,
        rendered: renderKeyboardShortcutsMarkdown({ locale, channel }),
      };
    default:
      return null;
  }
}
