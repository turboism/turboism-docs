import { CHANNEL_BETA, CHANNEL_MANIFEST, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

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
  checkingPrefix: string;
  checkingSuffix: string;
  foundEyebrowPrefix: string;
  foundEyebrowSuffix: string;
  noResultsTitle: string;
  noResultsBothChannels: string;
  noResultsFallbackHint: string;
  searchErrorTitle: string;
  searchErrorDescription: string;
  retryAction: string;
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
    checkingPrefix: "Checking ",
    checkingSuffix: "…",
    foundEyebrowPrefix: "Available in ",
    foundEyebrowSuffix: "",
    noResultsTitle: "No results found",
    noResultsBothChannels: "No matching documents were found in Stable or Beta.",
    noResultsFallbackHint: "Try another keyword or switch documentation channels below.",
    searchErrorTitle: "Search is temporarily unavailable",
    searchErrorDescription:
      "Could not reach the search service. Check your connection and try again.",
    retryAction: "Try again",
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
    checkingPrefix: "正在检查 ",
    checkingSuffix: " 通道…",
    foundEyebrowPrefix: "在 ",
    foundEyebrowSuffix: " 中找到结果",
    noResultsTitle: "未找到结果",
    noResultsBothChannels: "稳定版与 Beta 通道均未找到匹配的文档。",
    noResultsFallbackHint: "请尝试其他关键词，或在下方切换文档通道。",
    searchErrorTitle: "搜索暂时不可用",
    searchErrorDescription: "未能连接到搜索服务，请检查网络连接后重试。",
    retryAction: "重试",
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
    checkingPrefix: "",
    checkingSuffix: " チャンネルを確認中…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: " で見つかりました",
    noResultsTitle: "結果が見つかりません",
    noResultsBothChannels:
      "安定版とベータ版のどちらのチャンネルでも一致するドキュメントは見つかりませんでした。",
    noResultsFallbackHint: "別のキーワードを試すか、下のチャンネルを切り替えてください。",
    searchErrorTitle: "検索を一時的に利用できません",
    searchErrorDescription:
      "検索サービスに接続できませんでした。接続を確認してもう一度お試しください。",
    retryAction: "再試行",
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
    checkingPrefix: "",
    checkingSuffix: " 채널 확인 중…",
    foundEyebrowPrefix: "",
    foundEyebrowSuffix: "에서 결과를 찾았습니다",
    noResultsTitle: "검색 결과가 없습니다",
    noResultsBothChannels: "안정판과 베타 채널 모두에서 일치하는 문서를 찾지 못했습니다.",
    noResultsFallbackHint: "다른 키워드를 입력하거나 아래에서 문서 채널을 전환해 보세요.",
    searchErrorTitle: "검색을 일시적으로 사용할 수 없습니다",
    searchErrorDescription:
      "검색 서비스에 연결할 수 없습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
    retryAction: "다시 시도",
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
