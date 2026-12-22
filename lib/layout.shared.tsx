import { uiTranslations, i18nProvider } from "fumadocs-ui/i18n";
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { i18n, type Language } from "@/lib/i18n";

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

export interface ChannelUiLabels {
  switcherLabel: string;
  stableTitle: string;
  stableBadge: string;
  betaTitle: string;
  betaBadge: string;
  fallbackToStableRoot: string;
  fallbackToBetaRoot: string;
  prereleaseTitle: string;
  prereleaseBody: string;
  prereleaseAction: string;
}

export const channelUiLabels: Record<Language, ChannelUiLabels> = {
  en: {
    switcherLabel: "Documentation channel",
    stableTitle: "Stable",
    stableBadge: "0.70.16",
    betaTitle: "Beta",
    betaBadge: "0.70.17-beta.x",
    fallbackToStableRoot: "This page is Beta-only. Switching opens the Stable docs home.",
    fallbackToBetaRoot: "This page is Stable-only. Switching opens the Beta docs home.",
    prereleaseTitle: "Beta prerelease documentation (0.70.17-beta.x)",
    prereleaseBody:
      "You are reading prerelease documentation for Turboism 0.70.17 Beta. Behavior and APIs may differ from Stable 0.70.16.",
    prereleaseAction: "Switch to Stable 0.70.16",
  },
  zh: {
    switcherLabel: "文档通道",
    stableTitle: "稳定版",
    stableBadge: "0.70.16",
    betaTitle: "Beta 测试版",
    betaBadge: "0.70.17-beta.x",
    fallbackToStableRoot: "此页面仅存在于 Beta 通道，切换后将打开稳定版文档首页。",
    fallbackToBetaRoot: "此页面仅存在于稳定版通道，切换后将打开 Beta 文档首页。",
    prereleaseTitle: "Beta 预发布文档（0.70.17-beta.x）",
    prereleaseBody:
      "您正在阅读 Turboism 0.70.17 Beta 预发布文档。部分行为与 API 可能与稳定版 0.70.16 不同。",
    prereleaseAction: "切换到稳定版 0.70.16",
  },
  ja: {
    switcherLabel: "ドキュメントチャンネル",
    stableTitle: "安定版",
    stableBadge: "0.70.16",
    betaTitle: "ベータ版",
    betaBadge: "0.70.17-beta.x",
    fallbackToStableRoot: "このページは Beta 専用です。切り替えると安定版ドキュメントのトップへ移動します。",
    fallbackToBetaRoot: "このページは安定版専用です。切り替えると Beta ドキュメントのトップへ移動します。",
    prereleaseTitle: "ベータ先行公開ドキュメント（0.70.17-beta.x）",
    prereleaseBody:
      "現在 Turboism 0.70.17 Beta のプレリリースドキュメントを閲覧しています。動作や API は安定版 0.70.16 と異なる場合があります。",
    prereleaseAction: "安定版 0.70.16 に切り替える",
  },
  ko: {
    switcherLabel: "문서 채널",
    stableTitle: "안정판",
    stableBadge: "0.70.16",
    betaTitle: "베타",
    betaBadge: "0.70.17-beta.x",
    fallbackToStableRoot: "이 페이지는 Beta 전용입니다. 전환하면 안정판 문서 홈으로 이동합니다.",
    fallbackToBetaRoot: "이 페이지는 안정판 전용입니다. 전환하면 Beta 문서 홈으로 이동합니다.",
    prereleaseTitle: "베타 사전 릴리스 문서 (0.70.17-beta.x)",
    prereleaseBody:
      "현재 Turboism 0.70.17 Beta 사전 릴리스 문서를 보고 있습니다. 동작과 API는 안정판 0.70.16과 다를 수 있습니다.",
    prereleaseAction: "안정판 0.70.16으로 전환",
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
      "Choose a language(language switcher)(aria-label)": "English — Choose a language",
    },
    ko: {"displayName":"한국어","Search(search trigger)":searchTriggerLabels.ko,"Search(search dialog)":"검색","No results found(search dialog)":"검색 결과가 없습니다","On this page(table of contents)":"이 페이지의 목차","Previous Page(pagination)":"이전 페이지","Next Page(pagination)":"다음 페이지","Open Sidebar(sidebar)(aria-label)":sidebarTriggerLabels.ko,"Close Sidebar(sidebar)(aria-label)":"탐색 사이드바 닫기","Choose a language(language switcher)":"언어 선택","Choose a language(language switcher)(aria-label)":"한국어 — 언어 선택"},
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
      "Choose a language(language switcher)": "言語を選択",
      "Choose a language(language switcher)(aria-label)": "日本語 — 言語を選択",
    },
  });

export function providerOptions(language: Language) {
  return i18nProvider(translations, language);
}

export function baseOptions(language: Language): BaseLayoutProps {
  return {
    nav: { title: "Turboism Docs", url: `/${language}` },
    githubUrl: "https://github.com/turboism/turboism-docs",
  };
}
