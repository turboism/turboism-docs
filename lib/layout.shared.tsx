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
    nav: { enabled: false, title: "Turboism Docs", url: `/${language}` },
    links: [
      {
        type: "icon",
        url: "https://github.com/turboism/turboism-docs",
        text: "GitHub",
        label: "GitHub",
        external: true,
        icon: (
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
        ),
      },
    ],
  };
}
