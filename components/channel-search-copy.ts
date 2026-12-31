import { CHANNEL_BETA, CHANNEL_MANIFEST, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import type { ErrorCodeSearchKind, McpSearchKind, SdkSymbolKind } from "@/lib/search-scope.mjs";

const STABLE_VERSION = CHANNEL_MANIFEST.channels.stable.version;
const BETA_VERSION = CHANNEL_MANIFEST.channels.beta.version;

export interface ChannelSearchCopy {
  dialogTitle: string;
  searchInputLabel: string;
  channelFilterGroupLabel: string;
  loadingLabel: string;
  closeLabel: string;
  stableLabel: string;
  betaLabel: string;
  stableVersion: string;
  betaVersion: string;
  scopeFilterLabel: string;
  scopeAll: string;
  scopeDocs: string;
  scopeJava: string;
  scopePython: string;
  scopeMcp: string;
  sourceDocs: string;
  sourceJava: string;
  sourcePython: string;
  sourceMcp: string;
  sourceErrorCode: string;
  errorCodeBlockingPrefix: string;
  symbolKinds: Record<SdkSymbolKind, string>;
  mcpKinds: Record<McpSearchKind, string>;
  errorCodeKinds: Record<ErrorCodeSearchKind, string>;
  checkingPrefix: string;
  checkingSuffix: string;
  foundEyebrowPrefix: string;
  foundEyebrowSuffix: string;
  noResultsTitle: string;
  noResultsBothChannels: string;
  noResultsFallbackHint: string;
  resetScopeAction: string;
  formatNoResultsInScope: (scopeLabel: string) => string;
  formatNoResultsInScopeBothChannels: (scopeLabel: string) => string;
  searchErrorTitle: string;
  searchErrorDescription: string;
  retryAction: string;
  formatResultCount: (count: number) => string;
  formatFoundSummary: (targetName: string, targetVersion: string, count: number) => string;
  formatSwitchAction: (targetName: string, targetVersion: string, count: number) => string;
}

export const channelSearchCopy: Record<Language, ChannelSearchCopy> = {
  en: {
    dialogTitle: "Search documentation",
    searchInputLabel: "Search documentation",
    channelFilterGroupLabel: "Documentation channel filter",
    loadingLabel: "Loading search…",
    closeLabel: "Close search",
    stableLabel: "Stable",
    betaLabel: "Beta",
    stableVersion: STABLE_VERSION,
    betaVersion: BETA_VERSION,
    scopeFilterLabel: "Filter search scope",
    scopeAll: "All",
    scopeDocs: "Docs",
    scopeJava: "Java SDK",
    scopePython: "Python SDK",
    scopeMcp: "MCP",
    sourceDocs: "Docs",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    sourceMcp: "MCP",
    sourceErrorCode: "Error Code",
    errorCodeBlockingPrefix: "Blocking:",
    symbolKinds: {
      package: "Package",
      type: "Type",
      member: "Member",
      module: "Module",
      class: "Class",
      function: "Function",
      variable: "Variable",
    },
    mcpKinds: {
      tool: "Tool",
      resource: "Resource",
      template: "Template",
      prompt: "Prompt",
    },
    errorCodeKinds: {
      runtime: "Error Code",
      "exit-code": "Exit Code",
    },
    checkingPrefix: "Checking ",
    checkingSuffix: "…",
    foundEyebrowPrefix: "Available in ",
    foundEyebrowSuffix: "",
    noResultsTitle: "No results found",
    noResultsBothChannels: "No matching documents or SDK symbols were found in Stable or Beta.",
    noResultsFallbackHint: "Try another keyword or switch scope and documentation channels below.",
    resetScopeAction: "Search all sources",
    formatNoResultsInScope: (scopeLabel) =>
      `No matching results were found in ${scopeLabel}. Try searching all sources or another keyword.`,
    formatNoResultsInScopeBothChannels: (scopeLabel) =>
      `No matching results were found in ${scopeLabel} across Stable or Beta.`,
    searchErrorTitle: "Search is temporarily unavailable",
    searchErrorDescription:
      "Could not reach the search service. Check your connection and try again.",
    retryAction: "Try again",
    formatResultCount: (count) => `${count} ${count === 1 ? "result" : "results"} found.`,
    formatFoundSummary: (targetName, targetVersion, count) =>
      `${count} ${count === 1 ? "result" : "results"} found in ${targetName} ${targetVersion}.`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `Switch to ${targetName} ${targetVersion} (${count})`,
  },
  zh: {
    dialogTitle: "搜索文档",
    searchInputLabel: "搜索文档",
    channelFilterGroupLabel: "文档通道筛选",
    loadingLabel: "正在加载搜索…",
    closeLabel: "关闭搜索",
    stableLabel: "稳定版",
    betaLabel: "Beta 测试版",
    stableVersion: STABLE_VERSION,
    betaVersion: BETA_VERSION,
    scopeFilterLabel: "按来源筛选搜索范围",
    scopeAll: "全部",
    scopeDocs: "文档",
    scopeJava: "Java SDK",
    scopePython: "Python SDK",
    scopeMcp: "MCP",
    sourceDocs: "文档",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    sourceMcp: "MCP",
    sourceErrorCode: "错误码",
    errorCodeBlockingPrefix: "阻断：",
    symbolKinds: {
      package: "包",
      type: "类型",
      member: "成员",
      module: "模块",
      class: "类",
      function: "函数",
      variable: "变量",
    },
    mcpKinds: {
      tool: "工具",
      resource: "资源",
      template: "模板",
      prompt: "Prompt",
    },
    errorCodeKinds: {
      runtime: "错误码",
      "exit-code": "退出码",
    },
    checkingPrefix: "正在检查 ",
    checkingSuffix: " 通道…",
    foundEyebrowPrefix: "在 ",
    foundEyebrowSuffix: " 中找到结果",
    noResultsTitle: "未找到结果",
    noResultsBothChannels: "稳定版与 Beta 通道均未找到匹配的文档或 SDK 符号。",
    noResultsFallbackHint: "请尝试其他关键词，或切换搜索范围与下方文档通道。",
    resetScopeAction: "搜索全部范围",
    formatNoResultsInScope: (scopeLabel) =>
      `在「${scopeLabel}」范围内未找到匹配结果，可尝试搜索全部范围或更换关键词。`,
    formatNoResultsInScopeBothChannels: (scopeLabel) =>
      `稳定版与 Beta 通道的「${scopeLabel}」范围内均未找到匹配结果。`,
    searchErrorTitle: "搜索暂时不可用",
    searchErrorDescription: "未能连接到搜索服务，请检查网络连接后重试。",
    retryAction: "重试",
    formatResultCount: (count) => `找到 ${count} 条结果。`,
    formatFoundSummary: (targetName, targetVersion, count) =>
      `当前通道暂无结果，但在 ${targetName} ${targetVersion} 中找到 ${count} 条匹配结果。`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `切换到 ${targetName} ${targetVersion} 查看（${count}）`,
  },
  ja: {
    dialogTitle: "ドキュメントを検索",
    searchInputLabel: "ドキュメントを検索",
    channelFilterGroupLabel: "ドキュメントチャンネル絞り込み",
    loadingLabel: "検索を読み込み中…",
    closeLabel: "検索を閉じる",
    stableLabel: "安定版",
    betaLabel: "ベータ版",
    stableVersion: STABLE_VERSION,
    betaVersion: BETA_VERSION,
    scopeFilterLabel: "検索対象を絞り込む",
    scopeAll: "すべて",
    scopeDocs: "ドキュメント",
    scopeJava: "Java SDK",
    scopePython: "Python SDK",
    scopeMcp: "MCP",
    sourceDocs: "ドキュメント",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    sourceMcp: "MCP",
    sourceErrorCode: "エラーコード",
    errorCodeBlockingPrefix: "中断:",
    symbolKinds: {
      package: "パッケージ",
      type: "型",
      member: "メンバー",
      module: "モジュール",
      class: "クラス",
      function: "関数",
      variable: "変数",
    },
    mcpKinds: {
      tool: "ツール",
      resource: "リソース",
      template: "テンプレート",
      prompt: "プロンプト",
    },
    errorCodeKinds: {
      runtime: "エラーコード",
      "exit-code": "終了コード",
    },
    checkingPrefix: "",
    checkingSuffix: " チャンネルを確認中…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: " で見つかりました",
    noResultsTitle: "結果が見つかりません",
    noResultsBothChannels:
      "安定版とベータ版のどちらのチャンネルでも一致するドキュメントや SDK シンボルは見つかりませんでした。",
    noResultsFallbackHint: "別のキーワードを試すか、検索対象や下のチャンネルを切り替えてください。",
    resetScopeAction: "すべての対象を検索",
    formatNoResultsInScope: (scopeLabel) =>
      `「${scopeLabel}」では一致する結果が見つかりませんでした。すべての対象を検索するか、別のキーワードをお試しください。`,
    formatNoResultsInScopeBothChannels: (scopeLabel) =>
      `安定版とベータ版のどちらの「${scopeLabel}」でも一致する結果は見つかりませんでした。`,
    searchErrorTitle: "検索を一時的に利用できません",
    searchErrorDescription:
      "検索サービスに接続できませんでした。接続を確認してもう一度お試しください。",
    retryAction: "再試行",
    formatResultCount: (count) => `${count} 件の結果が見つかりました。`,
    formatFoundSummary: (targetName, targetVersion, count) =>
      `現在のチャンネルには一致がありませんが、${targetName} ${targetVersion} で ${count} 件見つかりました。`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `${targetName} ${targetVersion} に切り替える（${count}件）`,
  },
  ko: {
    dialogTitle: "문서 검색",
    searchInputLabel: "문서 검색",
    channelFilterGroupLabel: "문서 채널 필터",
    loadingLabel: "검색을 불러오는 중…",
    closeLabel: "검색 닫기",
    stableLabel: "안정판",
    betaLabel: "베타",
    stableVersion: STABLE_VERSION,
    betaVersion: BETA_VERSION,
    scopeFilterLabel: "검색 범위 필터",
    scopeAll: "전체",
    scopeDocs: "문서",
    scopeJava: "Java SDK",
    scopePython: "Python SDK",
    scopeMcp: "MCP",
    sourceDocs: "문서",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    sourceMcp: "MCP",
    sourceErrorCode: "오류 코드",
    errorCodeBlockingPrefix: "차단:",
    symbolKinds: {
      package: "패키지",
      type: "타입",
      member: "멤버",
      module: "모듈",
      class: "클래스",
      function: "함수",
      variable: "변수",
    },
    mcpKinds: {
      tool: "도구",
      resource: "리소스",
      template: "템플릿",
      prompt: "프롬프트",
    },
    errorCodeKinds: {
      runtime: "오류 코드",
      "exit-code": "종료 코드",
    },
    checkingPrefix: "",
    checkingSuffix: " 채널 확인 중…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: "에서 결과를 찾았습니다",
    noResultsTitle: "검색 결과가 없습니다",
    noResultsBothChannels:
      "안정판과 베타 채널 모두에서 일치하는 문서나 SDK 심볼을 찾지 못했습니다.",
    noResultsFallbackHint: "다른 키워드를 입력하거나 검색 범위와 아래 문서 채널을 전환해 보세요.",
    resetScopeAction: "전체 범위에서 검색",
    formatNoResultsInScope: (scopeLabel) =>
      `'${scopeLabel}' 범위에서 일치하는 결과를 찾지 못했습니다. 전체 범위에서 검색하거나 다른 키워드를 입력해 보세요.`,
    formatNoResultsInScopeBothChannels: (scopeLabel) =>
      `안정판과 베타 채널 모두의 '${scopeLabel}' 범위에서 일치하는 결과를 찾지 못했습니다.`,
    searchErrorTitle: "검색을 일시적으로 사용할 수 없습니다",
    searchErrorDescription:
      "검색 서비스에 연결할 수 없습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
    retryAction: "다시 시도",
    formatResultCount: (count) => `${count}개의 결과를 찾았습니다.`,
    formatFoundSummary: (targetName, targetVersion, count) =>
      `현재 채널에는 결과가 없지만 ${targetName} ${targetVersion}에서 ${count}개의 결과를 찾았습니다.`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `${targetName} ${targetVersion}으로 전환 (${count})`,
  },
};

export function getChannelSearchDisplay(copy: ChannelSearchCopy, channel: DocChannel) {
  if (channel === CHANNEL_BETA) {
    return { name: copy.betaLabel, version: copy.betaVersion };
  }
  return { name: copy.stableLabel, version: copy.stableVersion };
}
