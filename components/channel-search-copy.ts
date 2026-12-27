import { CHANNEL_BETA, CHANNEL_MANIFEST, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import type { SdkSymbolKind } from "@/lib/search-scope.mjs";

const STABLE_VERSION = CHANNEL_MANIFEST.channels.stable.version;
const BETA_VERSION = CHANNEL_MANIFEST.channels.beta.version;

export interface ChannelSearchCopy {
  dialogTitle: string;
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
  sourceDocs: string;
  sourceJava: string;
  sourcePython: string;
  symbolKinds: Record<SdkSymbolKind, string>;
  checkingPrefix: string;
  checkingSuffix: string;
  foundEyebrowPrefix: string;
  foundEyebrowSuffix: string;
  noResultsTitle: string;
  noResultsBothChannels: string;
  noResultsFallbackHint: string;
  formatFoundSummary: (targetName: string, targetVersion: string, count: number) => string;
  formatSwitchAction: (targetName: string, targetVersion: string, count: number) => string;
}

export const channelSearchCopy: Record<Language, ChannelSearchCopy> = {
  en: {
    dialogTitle: "Search documentation",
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
    sourceDocs: "Docs",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    symbolKinds: {
      package: "Package",
      type: "Type",
      member: "Member",
      module: "Module",
      class: "Class",
      function: "Function",
      variable: "Variable",
    },
    checkingPrefix: "Checking ",
    checkingSuffix: "…",
    foundEyebrowPrefix: "Available in ",
    foundEyebrowSuffix: "",
    noResultsTitle: "No results found",
    noResultsBothChannels: "No matching documents or SDK symbols were found in Stable or Beta.",
    noResultsFallbackHint: "Try another keyword or switch scope and documentation channels below.",
    formatFoundSummary: (targetName, targetVersion, count) =>
      `${count} ${count === 1 ? "result" : "results"} found in ${targetName} ${targetVersion}.`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `Switch to ${targetName} ${targetVersion} (${count})`,
  },
  zh: {
    dialogTitle: "搜索文档",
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
    sourceDocs: "文档",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    symbolKinds: {
      package: "包",
      type: "类型",
      member: "成员",
      module: "模块",
      class: "类",
      function: "函数",
      variable: "变量",
    },
    checkingPrefix: "正在检查 ",
    checkingSuffix: " 通道…",
    foundEyebrowPrefix: "在 ",
    foundEyebrowSuffix: " 中找到结果",
    noResultsTitle: "未找到结果",
    noResultsBothChannels: "稳定版与 Beta 通道均未找到匹配的文档或 SDK 符号。",
    noResultsFallbackHint: "请尝试其他关键词，或切换搜索范围与下方文档通道。",
    formatFoundSummary: (targetName, targetVersion, count) =>
      `当前通道暂无结果，但在 ${targetName} ${targetVersion} 中找到 ${count} 条匹配结果。`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `切换到 ${targetName} ${targetVersion} 查看（${count}）`,
  },
  ja: {
    dialogTitle: "ドキュメントを検索",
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
    sourceDocs: "ドキュメント",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    symbolKinds: {
      package: "パッケージ",
      type: "型",
      member: "メンバー",
      module: "モジュール",
      class: "クラス",
      function: "関数",
      variable: "変数",
    },
    checkingPrefix: "",
    checkingSuffix: " チャンネルを確認中…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: " で見つかりました",
    noResultsTitle: "結果が見つかりません",
    noResultsBothChannels:
      "安定版とベータ版のどちらのチャンネルでも一致するドキュメントや SDK シンボルは見つかりませんでした。",
    noResultsFallbackHint: "別のキーワードを試すか、検索対象や下のチャンネルを切り替えてください。",
    formatFoundSummary: (targetName, targetVersion, count) =>
      `現在のチャンネルには一致がありませんが、${targetName} ${targetVersion} で ${count} 件見つかりました。`,
    formatSwitchAction: (targetName, targetVersion, count) =>
      `${targetName} ${targetVersion} に切り替える（${count}件）`,
  },
  ko: {
    dialogTitle: "문서 검색",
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
    sourceDocs: "문서",
    sourceJava: "Java SDK",
    sourcePython: "Python SDK",
    symbolKinds: {
      package: "패키지",
      type: "타입",
      member: "멤버",
      module: "모듈",
      class: "클래스",
      function: "함수",
      variable: "변수",
    },
    checkingPrefix: "",
    checkingSuffix: " 채널 확인 중…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: "에서 결과를 찾았습니다",
    noResultsTitle: "검색 결과가 없습니다",
    noResultsBothChannels:
      "안정판과 베타 채널 모두에서 일치하는 문서나 SDK 심볼을 찾지 못했습니다.",
    noResultsFallbackHint: "다른 키워드를 입력하거나 검색 범위와 아래 문서 채널을 전환해 보세요.",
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
