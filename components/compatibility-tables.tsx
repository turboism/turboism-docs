import type { ReactNode } from "react";
import type { DocChannel } from "@/lib/channels";
import {
  COMPATIBILITY_UI_STRINGS,
  formatCoveragePercent,
  getCompatibilityCoverageSummary,
  getCompatibilityData,
  getInlineListSeparator,
  getReleaseChannelName,
  normalizeLocale,
  resolvePartialFeatureParts,
  type MinorCoverageCell,
  type MinorLineEntry,
  type PartialFeature,
  type ReleaseEntry,
} from "@/lib/compatibility-shared.mjs";
import type { Language } from "@/lib/i18n";

function renderPartialFeatureNote(note: PartialFeature, locale: Language) {
  const { label, connector, range, suffixText, suffixUrl } = resolvePartialFeatureParts(
    note,
    locale,
  );

  return (
    <span key={note.key}>
      {label} {connector} <code>{range}</code>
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

function joinInlineCodeList(values: string[], locale: Language): ReactNode {
  return values.map((value, index) => {
    const separator = getInlineListSeparator(index, values.length, locale);
    return (
      <span key={value}>
        {separator || null}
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
  const {
    totalGroups,
    totalCapabilities,
    reviewedCount,
    alwaysAdmittedCapabilities,
    alwaysFullGroups,
    floorGatedGroups,
    linesNewestFirst,
  } = getCompatibilityCoverageSummary(activeData);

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
  const s = COMPATIBILITY_UI_STRINGS[normalizeLocale(locale)];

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
                    <span className="text-[var(--tb-muted-on-soft)] text-xs">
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
      <p className="text-[var(--tb-muted-on-soft)] text-xs">
        {s.sourcePinnedNote(activeData.reviewedRange, activeData.reviewedVersions.length)}
      </p>
    </div>
  );
}

export function CompatibilityPluginTable({
  locale = "en",
  channel = "stable",
  includeUnbundled = false,
}: {
  locale?: Language;
  channel?: DocChannel;
  includeUnbundled?: boolean;
}) {
  const activeData = getCompatibilityData(channel);
  const s = COMPATIBILITY_UI_STRINGS[normalizeLocale(locale)];
  const visiblePlugins = includeUnbundled
    ? activeData.plugins
    : activeData.plugins.filter((plugin) => plugin.bundled);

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
            </tr>
          </thead>
          <tbody>
            {visiblePlugins.map((plugin) => {
              const hasDeltas =
                Boolean(plugin.fullFeatureSince) || plugin.partialFeatures.length > 0;

              return (
                <tr key={plugin.directory}>
                  <th scope="row" className="bg-transparent font-medium">
                    {plugin.name}
                  </th>
                  <td>
                    {plugin.supportedRange === "all" ? (
                      s.allReviewed(activeData.reviewedRange)
                    ) : (
                      <>
                        <code>{plugin.supportedRange}</code>
                        {plugin.supportedBoundaryPrefix ? (
                          <span className="text-[var(--tb-muted-on-soft)] text-xs">
                            {" "}
                            ({s.earlierLackFeature})
                          </span>
                        ) : null}
                      </>
                    )}
                    {plugin.hostValidation.verified ? (
                      <span
                        title={s.hostVerifiedTitle(plugin.hostValidation.verified)}
                        className="ms-2 inline-flex items-center rounded-full border border-[var(--tb-border)] bg-[var(--tb-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--tb-ink)]"
                      >
                        {s.hostVerified}
                      </span>
                    ) : null}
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
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollableTableRegion>
      <p className="text-[var(--tb-muted-on-soft)] text-xs">{s.validationLegend}</p>
    </div>
  );
}

function renderCoverageCell(cell: MinorCoverageCell, locale: Language) {
  const s = COMPATIBILITY_UI_STRINGS[normalizeLocale(locale)];
  if (cell.status === "full") {
    return (
      <span title={s.statusFullLabel}>
        <span aria-hidden="true">✓</span>
        <span className="sr-only">{s.statusFullLabel}</span>{" "}
        <span className="text-[var(--tb-muted-on-soft)] text-xs">
          ({cell.total}/{cell.total})
        </span>
      </span>
    );
  }
  if (cell.status === "none") {
    return (
      <span className="text-[var(--tb-muted-on-soft)]" title={s.statusNoneLabel}>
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
        <span className="text-[var(--tb-muted-on-soft)] text-xs">
          ({cell.minAdmitted}–{cell.maxAdmitted}/{cell.total})
        </span>
      </span>
    );
  }
  return (
    <span title={s.statusPartialLabel}>
      <span aria-hidden="true">◐</span>
      <span className="sr-only">{s.statusPartialLabel}</span>{" "}
      <span className="text-[var(--tb-muted-on-soft)] text-xs">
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
  const s = COMPATIBILITY_UI_STRINGS[normalizeLocale(locale)];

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

      <p className="text-[var(--tb-muted-on-soft)] text-xs">{s.legendText}</p>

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
