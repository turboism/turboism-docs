import { CHANNEL_MANIFEST } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

const STABLE_VERSION = CHANNEL_MANIFEST.channels.stable.version;
const BETA_VERSION = CHANNEL_MANIFEST.channels.beta.version;

export interface DocsNotFoundCopy {
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  stableBadgeLabel: string;
  betaBadgeLabel: string;
  stableHomeAction: string;
  betaHomeAction: string;
  switchToStableAction: string;
  switchToBetaAction: string;
  searchAction: string;
}

export const docsNotFoundCopy: Record<Language, DocsNotFoundCopy> = {
  en: {
    eyebrow: "404",
    title: "That document is not here.",
    description: "It may not have been published yet, or the link may be out of date.",
    action: "Return to documentation",
    stableBadgeLabel: `Stable ${STABLE_VERSION}`,
    betaBadgeLabel: `Beta ${BETA_VERSION}`,
    stableHomeAction: `Return to Stable ${STABLE_VERSION} home`,
    betaHomeAction: `Return to Beta ${BETA_VERSION} home`,
    switchToStableAction: `Switch to Stable ${STABLE_VERSION} home`,
    switchToBetaAction: `Switch to Beta ${BETA_VERSION} home`,
    searchAction: "Search documentation",
  },
  zh: {
    eyebrow: "404",
    title: "未找到该文档。",
    description: "该页面可能尚未发布，或链接已过期。",
    action: "返回文档首页",
    stableBadgeLabel: `稳定版 ${STABLE_VERSION}`,
    betaBadgeLabel: `Beta 测试版 ${BETA_VERSION}`,
    stableHomeAction: `返回稳定版 ${STABLE_VERSION} 文档首页`,
    betaHomeAction: `返回 Beta ${BETA_VERSION} 文档首页`,
    switchToStableAction: `切换到稳定版 ${STABLE_VERSION} 首页`,
    switchToBetaAction: `切换到 Beta ${BETA_VERSION} 首页`,
    searchAction: "搜索文档",
  },
  ja: {
    eyebrow: "404",
    title: "そのドキュメントは見つかりませんでした。",
    description: "まだ公開されていないか、リンクが古くなっている可能性があります。",
    action: "ドキュメントトップへ戻る",
    stableBadgeLabel: `安定版 ${STABLE_VERSION}`,
    betaBadgeLabel: `ベータ版 ${BETA_VERSION}`,
    stableHomeAction: `安定版 ${STABLE_VERSION} トップへ戻る`,
    betaHomeAction: `ベータ版 ${BETA_VERSION} トップへ戻る`,
    switchToStableAction: `安定版 ${STABLE_VERSION} トップへ切り替える`,
    switchToBetaAction: `ベータ版 ${BETA_VERSION} トップへ切り替える`,
    searchAction: "ドキュメントを検索",
  },
  ko: {
    eyebrow: "404",
    title: "해당 문서를 찾을 수 없습니다.",
    description: "아직 게시되지 않았거나 링크가 오래되었을 수 있습니다.",
    action: "문서 홈으로 돌아가기",
    stableBadgeLabel: `안정판 ${STABLE_VERSION}`,
    betaBadgeLabel: `베타 ${BETA_VERSION}`,
    stableHomeAction: `안정판 ${STABLE_VERSION} 문서 홈으로 돌아가기`,
    betaHomeAction: `베타 ${BETA_VERSION} 문서 홈으로 돌아가기`,
    switchToStableAction: `안정판 ${STABLE_VERSION} 홈으로 전환`,
    switchToBetaAction: `베타 ${BETA_VERSION} 홈으로 전환`,
    searchAction: "문서 검색",
  },
};
