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
