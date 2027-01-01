import { normalizeLocale } from "./compatibility-shared.mjs";
import {
  ERROR_CODE_BLOCKING_VALUES,
  formatErrorCodesSummary,
  formatErrorCodeTemplate,
} from "./error-codes-filter-runtime.mjs";

export { ERROR_CODE_BLOCKING_VALUES };

const ERROR_CODES_CLIENT_STRINGS_BY_LOCALE = Object.freeze({
  en: Object.freeze({
    filterRegionLabel: "Filter error codes and exit codes",
    filterSearchLabel: "Search error codes, exit codes, triggers, or recovery steps",
    filterSearchPlaceholder: "Filter by code (e.g. HASH_MISMATCH, 6), source, or keyword...",
    filterClearSearchLabel: "Clear search",
    filterGroupLabel: "Filter by domain",
    filterBlockingLabel: "Filter by blocking status",
    filterBlockingPrefix: "Blocking:",
    filterResetLabel: "Reset filters",
    filterResultsSummaryTemplate:
      "Showing {matchedEntries} of {totalEntries} entries across {matchedGroups} of {totalGroups} domains",
    filterEmptyTitle: "No matching error codes",
    filterEmptyDescription:
      "Try adjusting your search keyword, domain chips, or blocking status filter.",
    copyCodeLabelTemplate: "Copy code {code}",
    copiedCodeStatusTemplate: "Copied code {code}",
    copyCodeFailedStatusTemplate: "Unable to copy {code}. Copy it manually from the table.",
    copyLinkLabelTemplate: "Copy link to {code}",
    copiedLinkStatusTemplate: "Copied link to {code}",
    copyLinkFailedStatusTemplate:
      "Unable to copy link for {code}. Copy the URL from the address bar.",
  }),
  zh: Object.freeze({
    filterRegionLabel: "筛选错误码与退出码",
    filterSearchLabel: "搜索错误码、退出码、触发场景或恢复步骤",
    filterSearchPlaceholder: "按错误码（如 HASH_MISMATCH、6）、来源脚本或关键词筛选…",
    filterClearSearchLabel: "清空搜索词",
    filterGroupLabel: "按业务域筛选",
    filterBlockingLabel: "按阻断状态筛选",
    filterBlockingPrefix: "阻断：",
    filterResetLabel: "重置筛选",
    filterResultsSummaryTemplate:
      "已匹配 {matchedEntries} / {totalEntries} 条（{matchedGroups} / {totalGroups} 个业务域）",
    filterEmptyTitle: "没有匹配的错误码",
    filterEmptyDescription: "请尝试调整关键词、业务域或阻断状态筛选条件。",
    copyCodeLabelTemplate: "复制错误码 {code}",
    copiedCodeStatusTemplate: "已复制错误码 {code}",
    copyCodeFailedStatusTemplate: "无法自动复制 {code}，请手动从表格复制。",
    copyLinkLabelTemplate: "复制 {code} 的锚点链接",
    copiedLinkStatusTemplate: "已复制 {code} 的锚点链接",
    copyLinkFailedStatusTemplate: "无法自动复制 {code} 的链接，请从地址栏复制。",
  }),
  ja: Object.freeze({
    filterRegionLabel: "エラーコード・終了コードを絞り込む",
    filterSearchLabel: "エラーコード、終了コード、発生条件、復旧手順を検索",
    filterSearchPlaceholder: "コード（例: HASH_MISMATCH、6）・発生元・キーワードで絞り込み...",
    filterClearSearchLabel: "検索をクリア",
    filterGroupLabel: "ドメインで絞り込み",
    filterBlockingLabel: "処理中断で絞り込み",
    filterBlockingPrefix: "中断:",
    filterResetLabel: "フィルターをリセット",
    filterResultsSummaryTemplate:
      "{totalEntries} 件中 {matchedEntries} 件を表示（{totalGroups} ドメイン中 {matchedGroups} 件）",
    filterEmptyTitle: "一致するエラーコードがありません",
    filterEmptyDescription: "キーワード、ドメイン、または処理中断フィルターを変更してください。",
    copyCodeLabelTemplate: "コード {code} をコピー",
    copiedCodeStatusTemplate: "コード {code} をコピーしました",
    copyCodeFailedStatusTemplate:
      "{code} をコピーできませんでした。表から手動でコピーしてください。",
    copyLinkLabelTemplate: "{code} へのリンクをコピー",
    copiedLinkStatusTemplate: "{code} へのリンクをコピーしました",
    copyLinkFailedStatusTemplate:
      "{code} のリンクをコピーできませんでした。アドレスバーからコピーしてください。",
  }),
  ko: Object.freeze({
    filterRegionLabel: "오류 코드 및 종료 코드 필터",
    filterSearchLabel: "오류 코드, 종료 코드, 발생 조건 또는 복구 절차 검색",
    filterSearchPlaceholder: "코드(예: HASH_MISMATCH, 6), 스크립트 또는 키워드로 필터링...",
    filterClearSearchLabel: "검색어 지우기",
    filterGroupLabel: "도메인별 필터",
    filterBlockingLabel: "차단 여부별 필터",
    filterBlockingPrefix: "차단:",
    filterResetLabel: "필터 초기화",
    filterResultsSummaryTemplate:
      "전체 {totalEntries}개 중 {matchedEntries}개 표시 ({totalGroups}개 도메인 중 {matchedGroups}개)",
    filterEmptyTitle: "일치하는 오류 코드가 없습니다",
    filterEmptyDescription: "키워드, 도메인 또는 차단 여부 필터를 조정해 보세요.",
    copyCodeLabelTemplate: "코드 {code} 복사",
    copiedCodeStatusTemplate: "코드 {code} 복사됨",
    copyCodeFailedStatusTemplate: "{code}을(를) 복사할 수 없습니다. 표에서 직접 복사해 주세요.",
    copyLinkLabelTemplate: "{code} 링크 복사",
    copiedLinkStatusTemplate: "{code} 링크 복사됨",
    copyLinkFailedStatusTemplate:
      "{code} 링크를 복사할 수 없습니다. 주소 표시줄에서 복사해 주세요.",
  }),
});

const EXIT_CODE_DISPLAY_PREFIX_BY_LOCALE = Object.freeze({
  en: "Exit Code",
  zh: "退出码",
  ja: "終了コード",
  ko: "종료 코드",
});

function buildUiStringsForLocale(locale) {
  const templates = ERROR_CODES_CLIENT_STRINGS_BY_LOCALE[locale];
  return Object.freeze({
    filterRegionLabel: templates.filterRegionLabel,
    filterSearchLabel: templates.filterSearchLabel,
    filterSearchPlaceholder: templates.filterSearchPlaceholder,
    filterClearSearchLabel: templates.filterClearSearchLabel,
    filterGroupLabel: templates.filterGroupLabel,
    filterBlockingLabel: templates.filterBlockingLabel,
    filterBlockingPrefix: templates.filterBlockingPrefix,
    filterResetLabel: templates.filterResetLabel,
    filterResultsSummary: (matchedEntries, totalEntries, matchedGroups, totalGroups) =>
      formatErrorCodesSummary(
        templates.filterResultsSummaryTemplate,
        matchedEntries,
        totalEntries,
        matchedGroups,
        totalGroups,
      ),
    filterEmptyTitle: templates.filterEmptyTitle,
    filterEmptyDescription: templates.filterEmptyDescription,
    copyCodeLabel: (code) => formatErrorCodeTemplate(templates.copyCodeLabelTemplate, code),
    copiedCodeStatus: (code) => formatErrorCodeTemplate(templates.copiedCodeStatusTemplate, code),
    copyCodeFailedStatus: (code) =>
      formatErrorCodeTemplate(templates.copyCodeFailedStatusTemplate, code),
    copyLinkLabel: (code) => formatErrorCodeTemplate(templates.copyLinkLabelTemplate, code),
    copiedLinkStatus: (code) => formatErrorCodeTemplate(templates.copiedLinkStatusTemplate, code),
    copyLinkFailedStatus: (code) =>
      formatErrorCodeTemplate(templates.copyLinkFailedStatusTemplate, code),
    exitCodeDisplayPrefix: EXIT_CODE_DISPLAY_PREFIX_BY_LOCALE[locale],
  });
}

/**
 * Returns a serializable single-locale template strings object for the client component
 * so only the active locale's copy is serialized across the RSC boundary.
 */
export function getErrorCodesClientStrings(locale = "en") {
  const safeLocale = normalizeLocale(locale);
  return (
    ERROR_CODES_CLIENT_STRINGS_BY_LOCALE[safeLocale] ?? ERROR_CODES_CLIENT_STRINGS_BY_LOCALE.en
  );
}

export const ERROR_CODES_UI_STRINGS = Object.freeze({
  en: buildUiStringsForLocale("en"),
  zh: buildUiStringsForLocale("zh"),
  ja: buildUiStringsForLocale("ja"),
  ko: buildUiStringsForLocale("ko"),
});
