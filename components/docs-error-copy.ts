import { CHANNEL_MANIFEST } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

const STABLE_VERSION = CHANNEL_MANIFEST.channels.stable.version;
const BETA_VERSION = CHANNEL_MANIFEST.channels.beta.version;

export interface DocsErrorCopy {
  eyebrow: string;
  title: string;
  description: string;
  retryAction: string;
  homeAction: string;
  stableBadgeLabel: string;
  betaBadgeLabel: string;
  stableHomeAction: string;
  betaHomeAction: string;
  searchAction: string;
  digestLabel: string;
}

export const docsErrorCopy: Record<Language, DocsErrorCopy> = {
  en: {
    eyebrow: "Error",
    title: "Something went wrong.",
    description:
      "This documentation page encountered an unexpected error. Try reloading the section or return to the documentation home.",
    retryAction: "Try again",
    homeAction: "Return to documentation",
    stableBadgeLabel: `Stable ${STABLE_VERSION}`,
    betaBadgeLabel: `Beta ${BETA_VERSION}`,
    stableHomeAction: `Return to Stable ${STABLE_VERSION} home`,
    betaHomeAction: `Return to Beta ${BETA_VERSION} home`,
    searchAction: "Search documentation",
    digestLabel: "Error ID:",
  },
  zh: {
    eyebrow: "错误",
    title: "页面加载出现异常。",
    description: "当前文档页面遇到意外错误。请尝试重新加载，或返回文档首页继续浏览。",
    retryAction: "重试",
    homeAction: "返回文档首页",
    stableBadgeLabel: `稳定版 ${STABLE_VERSION}`,
    betaBadgeLabel: `Beta 测试版 ${BETA_VERSION}`,
    stableHomeAction: `返回稳定版 ${STABLE_VERSION} 文档首页`,
    betaHomeAction: `返回 Beta ${BETA_VERSION} 文档首页`,
    searchAction: "搜索文档",
    digestLabel: "错误编号：",
  },
  ja: {
    eyebrow: "エラー",
    title: "ページの読み込み中に問題が発生しました。",
    description:
      "このドキュメントページで予期しないエラーが発生しました。再試行するか、ドキュメントトップへ戻ってください。",
    retryAction: "再試行",
    homeAction: "ドキュメントトップへ戻る",
    stableBadgeLabel: `安定版 ${STABLE_VERSION}`,
    betaBadgeLabel: `ベータ版 ${BETA_VERSION}`,
    stableHomeAction: `安定版 ${STABLE_VERSION} トップへ戻る`,
    betaHomeAction: `ベータ版 ${BETA_VERSION} トップへ戻る`,
    searchAction: "ドキュメントを検索",
    digestLabel: "エラー ID:",
  },
  ko: {
    eyebrow: "오류",
    title: "페이지를 불러오는 중 문제가 발생했습니다.",
    description:
      "이 문서 페이지에서 예기치 않은 오류가 발생했습니다. 다시 시도하거나 문서 홈으로 돌아가 주세요.",
    retryAction: "다시 시도",
    homeAction: "문서 홈으로 돌아가기",
    stableBadgeLabel: `안정판 ${STABLE_VERSION}`,
    betaBadgeLabel: `베타 ${BETA_VERSION}`,
    stableHomeAction: `안정판 ${STABLE_VERSION} 문서 홈으로 돌아가기`,
    betaHomeAction: `베타 ${BETA_VERSION} 문서 홈으로 돌아가기`,
    searchAction: "문서 검색",
    digestLabel: "오류 ID:",
  },
};
