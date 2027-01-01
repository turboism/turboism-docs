import { uiTranslations, i18nProvider } from "fumadocs-ui/i18n";
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { docsNotFoundCopy, type DocsNotFoundCopy } from "@/components/docs-not-found-copy";
import type { PageActionLabels } from "@/components/docs-page-actions";
import { CHANNEL_MANIFEST } from "@/lib/channels";
import { i18n, type Language } from "@/lib/i18n";

export { docsNotFoundCopy, type DocsNotFoundCopy, type PageActionLabels };

const STABLE_VERSION = CHANNEL_MANIFEST.channels.stable.version;
const BETA_VERSION = CHANNEL_MANIFEST.channels.beta.version;

export const searchTriggerLabels: Record<Language, string> = {
  en: "Search documentation",
  zh: "搜索文档",
  ja: "ドキュメントを検索",
  ko: "문서 검색",
};

export const sidebarTriggerLabels: Record<Language, string> = {
  en: "Open navigation sidebar",
  zh: "打开导航侧边栏",
  ja: "ナビゲーションサイドバーを開く",
  ko: "탐색 사이드바 열기",
};

export const sidebarDialogLabels: Record<Language, string> = {
  en: "Navigation sidebar",
  zh: "导航侧边栏",
  ja: "ナビゲーションサイドバー",
  ko: "탐색 사이드바",
};

export const sidebarCollapseLabels: Record<Language, { collapse: string; expand: string }> = {
  en: {
    collapse: "Collapse navigation sidebar",
    expand: "Expand navigation sidebar",
  },
  zh: {
    collapse: "收起导航侧边栏",
    expand: "展开导航侧边栏",
  },
  ja: {
    collapse: "ナビゲーションサイドバーを折りたたむ",
    expand: "ナビゲーションサイドバーを展開する",
  },
  ko: {
    collapse: "탐색 사이드바 접기",
    expand: "탐색 사이드바 펼치기",
  },
};

export const pageActionLabels: Record<Language, PageActionLabels> = {
  en: {
    toolbarLabel: "Page actions",
    copyMarkdown: "Copy Markdown",
    copyingMarkdown: "Copying Markdown…",
    copiedMarkdown: "Markdown copied",
    copyMarkdownError: "Failed to copy Markdown",
    copyMarkdownErrorHint: "Copy failed. Open the raw Markdown directly or try again.",
    viewMarkdown: "View Markdown",
    openRawMarkdown: "Open raw Markdown",
    retryCopyMarkdown: "Retry",
    dismissError: "Dismiss",
    llmsIndex: "llms.txt",
    copyLlmsUrl: "Copy llms.txt URL",
    copiedLlmsUrl: "llms.txt URL copied",
    editOnGithub: "Edit on GitHub",
    reportIssue: "Report docs issue",
  },
  zh: {
    toolbarLabel: "页面操作",
    copyMarkdown: "复制 Markdown",
    copyingMarkdown: "正在复制 Markdown…",
    copiedMarkdown: "已复制 Markdown",
    copyMarkdownError: "复制 Markdown 失败",
    copyMarkdownErrorHint: "复制失败。您可以直接打开原始 Markdown，或点击重试。",
    viewMarkdown: "查看 Markdown",
    openRawMarkdown: "打开原始 Markdown",
    retryCopyMarkdown: "重试",
    dismissError: "关闭",
    llmsIndex: "llms.txt",
    copyLlmsUrl: "复制 llms.txt 链接",
    copiedLlmsUrl: "已复制 llms.txt 链接",
    editOnGithub: "在 GitHub 上编辑",
    reportIssue: "报告文档问题",
  },
  ja: {
    toolbarLabel: "ページ操作",
    copyMarkdown: "Markdown をコピー",
    copyingMarkdown: "Markdown をコピー中…",
    copiedMarkdown: "Markdown をコピーしました",
    copyMarkdownError: "Markdown のコピーに失敗しました",
    copyMarkdownErrorHint:
      "コピーに失敗しました。生の Markdown を直接開くか、もう一度お試しください。",
    viewMarkdown: "Markdown を表示",
    openRawMarkdown: "生の Markdown を開く",
    retryCopyMarkdown: "再試行",
    dismissError: "閉じる",
    llmsIndex: "llms.txt",
    copyLlmsUrl: "llms.txt URL をコピー",
    copiedLlmsUrl: "llms.txt URL をコピーしました",
    editOnGithub: "GitHub で編集",
    reportIssue: "ドキュメントの問題を報告",
  },
  ko: {
    toolbarLabel: "페이지 작업",
    copyMarkdown: "Markdown 복사",
    copyingMarkdown: "Markdown 복사 중…",
    copiedMarkdown: "Markdown이 복사되었습니다",
    copyMarkdownError: "Markdown 복사에 실패했습니다",
    copyMarkdownErrorHint: "복사에 실패했습니다. 원본 Markdown을 직접 열거나 다시 시도해 주세요.",
    viewMarkdown: "Markdown 보기",
    openRawMarkdown: "원본 Markdown 열기",
    retryCopyMarkdown: "다시 시도",
    dismissError: "닫기",
    llmsIndex: "llms.txt",
    copyLlmsUrl: "llms.txt URL 복사",
    copiedLlmsUrl: "llms.txt URL이 복사되었습니다",
    editOnGithub: "GitHub에서 편집",
    reportIssue: "문서 문제 신고",
  },
};

export interface ChannelUiLabels {
  switcherLabel: string;
  stableTitle: string;
  stableBadge: string;
  stableSummary: string;
  betaTitle: string;
  betaBadge: string;
  betaSummary: string;
  fallbackToStableRoot: string;
  fallbackToBetaRoot: string;
  prereleaseTitle: string;
  prereleaseBody: string;
  prereleaseAction: string;
  prereleaseFallbackAction: string;
  recoveryEyebrowToBeta: string;
  recoveryEyebrowToStable: string;
  recoveryTitleToBeta: string;
  recoveryTitleToStable: string;
  recoveryBodyToBeta: string;
  recoveryBodyToStable: string;
  recoveryTargetLabel: string;
  recoveryPrimaryToBeta: string;
  recoveryPrimaryToStable: string;
  recoveryReturnStableHome: string;
  recoveryReturnBetaHome: string;
  recoverySearchAction: string;
}

export const channelUiLabels: Record<Language, ChannelUiLabels> = {
  en: {
    switcherLabel: "Documentation channel",
    stableTitle: "Stable",
    stableBadge: STABLE_VERSION,
    stableSummary: "Current release",
    betaTitle: "Beta",
    betaBadge: BETA_VERSION,
    betaSummary: "Prerelease preview",
    fallbackToStableRoot: "This page is Beta-only. Switching opens the Stable docs home.",
    fallbackToBetaRoot: "This page is Stable-only. Switching opens the Beta docs home.",
    prereleaseTitle: `Beta prerelease documentation (${BETA_VERSION})`,
    prereleaseBody: `You are reading prerelease documentation for Turboism ${BETA_VERSION}. Behavior and APIs may differ from Stable ${STABLE_VERSION}.`,
    prereleaseAction: `Switch to Stable ${STABLE_VERSION}`,
    prereleaseFallbackAction: `Go to Stable ${STABLE_VERSION} home`,
    recoveryEyebrowToBeta: `Available in Beta ${BETA_VERSION}`,
    recoveryEyebrowToStable: `Available in Stable ${STABLE_VERSION}`,
    recoveryTitleToBeta: `This document is only in Beta ${BETA_VERSION}`,
    recoveryTitleToStable: `This document is only in Stable ${STABLE_VERSION}`,
    recoveryBodyToBeta: `The page you requested is not part of Stable ${STABLE_VERSION}, but it is published in the Beta ${BETA_VERSION} channel.`,
    recoveryBodyToStable: `The page you requested is not part of Beta ${BETA_VERSION}, but it is still published in the Stable ${STABLE_VERSION} channel.`,
    recoveryTargetLabel: "Matching document",
    recoveryPrimaryToBeta: `Open in Beta ${BETA_VERSION}`,
    recoveryPrimaryToStable: `Open in Stable ${STABLE_VERSION}`,
    recoveryReturnStableHome: `Return to Stable ${STABLE_VERSION} home`,
    recoveryReturnBetaHome: `Return to Beta ${BETA_VERSION} home`,
    recoverySearchAction: "Search documentation",
  },
  zh: {
    switcherLabel: "文档通道",
    stableTitle: "稳定版",
    stableBadge: STABLE_VERSION,
    stableSummary: "当前稳定版本",
    betaTitle: "Beta 测试版",
    betaBadge: BETA_VERSION,
    betaSummary: "预发布测试版本",
    fallbackToStableRoot: "此页面仅存在于 Beta 通道，切换后将打开稳定版文档首页。",
    fallbackToBetaRoot: "此页面仅存在于稳定版通道，切换后将打开 Beta 文档首页。",
    prereleaseTitle: `Beta 预发布文档（${BETA_VERSION}）`,
    prereleaseBody: `您正在阅读 Turboism ${BETA_VERSION} 预发布文档。部分行为与 API 可能与稳定版 ${STABLE_VERSION} 不同。`,
    prereleaseAction: `切换到稳定版 ${STABLE_VERSION}`,
    prereleaseFallbackAction: `前往稳定版 ${STABLE_VERSION} 首页`,
    recoveryEyebrowToBeta: `仅存在于 Beta ${BETA_VERSION}`,
    recoveryEyebrowToStable: `仅存在于稳定版 ${STABLE_VERSION}`,
    recoveryTitleToBeta: `该文档仅存在于 Beta ${BETA_VERSION} 通道`,
    recoveryTitleToStable: `该文档仅存在于稳定版 ${STABLE_VERSION} 通道`,
    recoveryBodyToBeta: `您访问的页面不在稳定版 ${STABLE_VERSION} 文档中，但已在 Beta ${BETA_VERSION} 通道发布。`,
    recoveryBodyToStable: `您访问的页面不在 Beta ${BETA_VERSION} 文档中，但仍保留在稳定版 ${STABLE_VERSION} 通道。`,
    recoveryTargetLabel: "对应文档",
    recoveryPrimaryToBeta: `前往 Beta ${BETA_VERSION} 阅读`,
    recoveryPrimaryToStable: `前往稳定版 ${STABLE_VERSION} 阅读`,
    recoveryReturnStableHome: `返回稳定版 ${STABLE_VERSION} 首页`,
    recoveryReturnBetaHome: `返回 Beta ${BETA_VERSION} 首页`,
    recoverySearchAction: "搜索文档",
  },
  ja: {
    switcherLabel: "ドキュメントチャンネル",
    stableTitle: "安定版",
    stableBadge: STABLE_VERSION,
    stableSummary: "現在の安定リリース",
    betaTitle: "ベータ版",
    betaBadge: BETA_VERSION,
    betaSummary: "プレリリース版",
    fallbackToStableRoot:
      "このページは Beta 専用です。切り替えると安定版ドキュメントのトップへ移動します。",
    fallbackToBetaRoot:
      "このページは安定版専用です。切り替えると Beta ドキュメントのトップへ移動します。",
    prereleaseTitle: `ベータ先行公開ドキュメント（${BETA_VERSION}）`,
    prereleaseBody: `現在 Turboism ${BETA_VERSION} のプレリリースドキュメントを閲覧しています。動作や API は安定版 ${STABLE_VERSION} と異なる場合があります。`,
    prereleaseAction: `安定版 ${STABLE_VERSION} に切り替える`,
    prereleaseFallbackAction: `安定版 ${STABLE_VERSION} トップへ`,
    recoveryEyebrowToBeta: `ベータ版 ${BETA_VERSION} 専用`,
    recoveryEyebrowToStable: `安定版 ${STABLE_VERSION} 専用`,
    recoveryTitleToBeta: `このドキュメントはベータ版 ${BETA_VERSION} にのみ存在します`,
    recoveryTitleToStable: `このドキュメントは安定版 ${STABLE_VERSION} にのみ存在します`,
    recoveryBodyToBeta: `リクエストされたページは安定版 ${STABLE_VERSION} には含まれていませんが、ベータ版 ${BETA_VERSION} チャンネルで公開されています。`,
    recoveryBodyToStable: `リクエストされたページはベータ版 ${BETA_VERSION} には含まれていませんが、安定版 ${STABLE_VERSION} チャンネルで引き続き公開されています。`,
    recoveryTargetLabel: "該当ドキュメント",
    recoveryPrimaryToBeta: `ベータ版 ${BETA_VERSION} で開く`,
    recoveryPrimaryToStable: `安定版 ${STABLE_VERSION} で開く`,
    recoveryReturnStableHome: `安定版 ${STABLE_VERSION} トップへ戻る`,
    recoveryReturnBetaHome: `ベータ版 ${BETA_VERSION} トップへ戻る`,
    recoverySearchAction: "ドキュメントを検索",
  },
  ko: {
    switcherLabel: "문서 채널",
    stableTitle: "안정판",
    stableBadge: STABLE_VERSION,
    stableSummary: "현재 안정 릴리스",
    betaTitle: "베타",
    betaBadge: BETA_VERSION,
    betaSummary: "사전 릴리스 미리보기",
    fallbackToStableRoot: "이 페이지는 Beta 전용입니다. 전환하면 안정판 문서 홈으로 이동합니다.",
    fallbackToBetaRoot: "이 페이지는 안정판 전용입니다. 전환하면 Beta 문서 홈으로 이동합니다.",
    prereleaseTitle: `베타 사전 릴리스 문서 (${BETA_VERSION})`,
    prereleaseBody: `현재 Turboism ${BETA_VERSION} 사전 릴리스 문서를 보고 있습니다. 동작과 API는 안정판 ${STABLE_VERSION}과 다를 수 있습니다.`,
    prereleaseAction: `안정판 ${STABLE_VERSION}으로 전환`,
    prereleaseFallbackAction: `안정판 ${STABLE_VERSION} 홈으로 이동`,
    recoveryEyebrowToBeta: `베타 ${BETA_VERSION} 전용`,
    recoveryEyebrowToStable: `안정판 ${STABLE_VERSION} 전용`,
    recoveryTitleToBeta: `이 문서는 베타 ${BETA_VERSION} 채널에만 있습니다`,
    recoveryTitleToStable: `이 문서는 안정판 ${STABLE_VERSION} 채널에만 있습니다`,
    recoveryBodyToBeta: `요청하신 페이지는 안정판 ${STABLE_VERSION} 문서에 없지만 베타 ${BETA_VERSION} 채널에 게시되어 있습니다.`,
    recoveryBodyToStable: `요청하신 페이지는 베타 ${BETA_VERSION} 문서에 없지만 안정판 ${STABLE_VERSION} 채널에서 확인할 수 있습니다.`,
    recoveryTargetLabel: "해당 문서",
    recoveryPrimaryToBeta: `베타 ${BETA_VERSION}에서 열기`,
    recoveryPrimaryToStable: `안정판 ${STABLE_VERSION}에서 열기`,
    recoveryReturnStableHome: `안정판 ${STABLE_VERSION} 홈으로 돌아가기`,
    recoveryReturnBetaHome: `베타 ${BETA_VERSION} 홈으로 돌아가기`,
    recoverySearchAction: "문서 검색",
  },
};

export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .add({
    en: {
      displayName: "English",
      "Search(search trigger)": searchTriggerLabels.en,
      "Open Sidebar(sidebar)(aria-label)": sidebarTriggerLabels.en,
      "Close Sidebar(sidebar)(aria-label)": "Close navigation sidebar",
      "Collapse Sidebar(sidebar)(aria-label)": sidebarCollapseLabels.en.collapse,
      "Choose a language(language switcher)(aria-label)": "English — Choose a language",
    },
    ko: {
      displayName: "한국어",
      "Search(search trigger)": searchTriggerLabels.ko,
      "Search(search dialog)": "검색",
      "No results found(search dialog)": "검색 결과가 없습니다",
      "On this page(table of contents)": "이 페이지의 목차",
      "Previous Page(pagination)": "이전 페이지",
      "Next Page(pagination)": "다음 페이지",
      "Open Sidebar(sidebar)(aria-label)": sidebarTriggerLabels.ko,
      "Close Sidebar(sidebar)(aria-label)": "탐색 사이드바 닫기",
      "Collapse Sidebar(sidebar)(aria-label)": sidebarCollapseLabels.ko.collapse,
      "Choose a language(language switcher)": "언어 선택",
      "Choose a language(language switcher)(aria-label)": "한국어 — 언어 선택",
    },
    zh: {
      displayName: "简体中文",
      "Search(search trigger)": searchTriggerLabels.zh,
      "Search(search dialog)": "搜索",
      "No results found(search dialog)": "未找到结果",
      "On this page(table of contents)": "本页目录",
      "Previous Page(pagination)": "上一页",
      "Next Page(pagination)": "下一页",
      "Open Sidebar(sidebar)(aria-label)": sidebarTriggerLabels.zh,
      "Close Sidebar(sidebar)(aria-label)": "关闭导航侧边栏",
      "Collapse Sidebar(sidebar)(aria-label)": sidebarCollapseLabels.zh.collapse,
      "Choose a language(language switcher)": "选择语言",
      "Choose a language(language switcher)(aria-label)": "简体中文 — 选择语言",
    },
    ja: {
      displayName: "日本語",
      "Search(search trigger)": searchTriggerLabels.ja,
      "Search(search dialog)": "検索",
      "No results found(search dialog)": "結果が見つかりません",
      "On this page(table of contents)": "このページ",
      "Previous Page(pagination)": "前のページ",
      "Next Page(pagination)": "次のページ",
      "Open Sidebar(sidebar)(aria-label)": sidebarTriggerLabels.ja,
      "Close Sidebar(sidebar)(aria-label)": "ナビゲーションサイドバーを閉じる",
      "Collapse Sidebar(sidebar)(aria-label)": sidebarCollapseLabels.ja.collapse,
      "Choose a language(language switcher)": "言語を選択",
      "Choose a language(language switcher)(aria-label)": "日本語 — 言語を選択",
    },
  });

export function providerOptions(language: Language) {
  return i18nProvider(translations, language);
}

export function baseOptions(language: Language): BaseLayoutProps {
  return {
    nav: { enabled: false, title: "Turboism Docs", url: `/${language}` },
    links: [
      {
        type: "icon",
        url: "https://github.com/turboism/turboism-docs",
        text: "GitHub",
        label: "GitHub",
        external: true,
        icon: (
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
        ),
      },
    ],
  };
}
