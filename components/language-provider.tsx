"use client";

import { createContext, useContext, useEffect } from "react";
import { persistLanguage, type Language } from "@/lib/i18n";

type SearchTopic = {
  id: string;
  label: string;
  query: string;
};

type Copy = {
  language: string;
  nav: {
    home: string;
    docs: string;
    download: string;
    plugins: string;
    learn: string;
    chat: string;
    github: string;
    contact: string;
  };
  home: {
    eyebrow: string;
    title: string;
    description: string;
    useTurboismTitle: string;
    useTurboismDescription: string;
    buildPluginTitle: string;
    buildPluginDescription: string;
    learnMore: string;
    search: {
      sectionLabel: string;
      inputLabel: string;
      placeholder: string;
      clearLabel: string;
      instantBadge: string;
      topicsLabel: string;
      topics: readonly SearchTopic[];
      loading: string;
      emptyTitle: string;
      emptyDescription: string;
      error: string;
      resultsLabel: string;
    };
  };
};

const copy: Record<Language, Copy> = {
  ko: {
    language: "한국어",
    nav: { home: "홈", docs: "문서", download: "다운로드", plugins: "플러그인", learn: "튜토리얼", chat: "채팅", github: "GitHub", contact: "문의" },
    home: {
      eyebrow: "Turboism / 문서",
      title: "더 명확한 경계 위에서 개발하세요",
      description: "Turboism의 기본 사용법과 개발 문서입니다.",
      useTurboismTitle: "기본 사용법",
      useTurboismDescription: "Turboism 설치와 사용, 플러그인 관리, 업데이트, 복구 및 제거 방법을 알아보세요.",
      buildPluginTitle: "개발",
      buildPluginDescription: "Turboism에 기여하거나 Java 플러그인, Python SDK 및 MCP로 개발하세요.",
      learnMore: "자세히 보기",
      search: {
        sectionLabel: "문서 검색",
        inputLabel: "문서 검색",
        placeholder: "문서 검색...",
        clearLabel: "검색어 지우기",
        instantBadge: "즉시 · KO",
        topicsLabel: "빠른 주제 필터",
        topics: [
          { id: "basics", label: "기본", query: "기본" },
          { id: "development", label: "개발", query: "개발" },
          { id: "python-sdk", label: "Python SDK", query: "Python SDK" },
          { id: "mcp", label: "MCP", query: "MCP" },
        ],
        loading: "검색 색인을 불러오는 중...",
        emptyTitle: "일치하는 문서를 찾을 수 없습니다",
        emptyDescription: "다른 키워드를 입력하거나 위의 주제 필터를 선택해 보세요.",
        error: "검색 색인을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
        resultsLabel: "검색 결과",
      },
    },
  },

  en: {
    language: "English",
    nav: { home: "Home", docs: "Docs", download: "Download", plugins: "Plugins", learn: "Learn", chat: "Chat", github: "GitHub", contact: "Contact" },
    home: {
      eyebrow: "Turboism / Documentation",
      title: "Build with a clearer boundary",
      description:
        "Turboism documentation for basic use and development.",
      useTurboismTitle: "Basics",
      useTurboismDescription: "Install and use Turboism, manage plugins, update, recover, or uninstall.",
      buildPluginTitle: "Development",
      buildPluginDescription: "Contribute to Turboism or develop with Java plugins, Python SDK, and MCP.",
      learnMore: "Learn more",
      search: {
        sectionLabel: "Documentation search",
        inputLabel: "Search documentation",
        placeholder: "Search documentation...",
        clearLabel: "Clear search query",
        instantBadge: "Instant · EN",
        topicsLabel: "Quick topic filters",
        topics: [
          { id: "basics", label: "Basics", query: "Basics" },
          { id: "development", label: "Development", query: "Development" },
          { id: "python-sdk", label: "Python SDK", query: "Python SDK" },
          { id: "mcp", label: "MCP", query: "MCP" },
        ],
        loading: "Loading search index...",
        emptyTitle: "No matching documentation found",
        emptyDescription: "Try another keyword or pick one of the topic filters above.",
        error: "Unable to load the search index. Please try again.",
        resultsLabel: "Search results",
      },
    },
  },
  zh: {
    language: "简体中文",
    nav: { home: "首页", docs: "文档", download: "下载", plugins: "插件", learn: "学习", chat: "聊天", github: "GitHub", contact: "联系我们" },
    home: {
      eyebrow: "Turboism / 文档",
      title: "在更清晰的边界上构建",
      description: "Turboism 的基本使用与开发文档。",
      useTurboismTitle: "基本",
      useTurboismDescription: "安装和使用 Turboism，管理插件，并完成更新、恢复或卸载。",
      buildPluginTitle: "开发",
      buildPluginDescription: "参与 Turboism 开发，或使用 Java 插件、Python SDK 与 MCP。",
      learnMore: "了解更多",
      search: {
        sectionLabel: "文档搜索",
        inputLabel: "搜索文档",
        placeholder: "搜索文档...",
        clearLabel: "清除搜索内容",
        instantBadge: "即时 · 中文",
        topicsLabel: "快捷主题筛选",
        topics: [
          { id: "basics", label: "基本", query: "基本" },
          { id: "development", label: "开发", query: "开发" },
          { id: "python-sdk", label: "Python SDK", query: "Python SDK" },
          { id: "mcp", label: "MCP", query: "MCP" },
        ],
        loading: "正在加载搜索索引...",
        emptyTitle: "未找到匹配的文档",
        emptyDescription: "请尝试其他关键词，或点击上方的快捷主题。",
        error: "无法加载搜索索引，请稍后重试。",
        resultsLabel: "搜索结果",
      },
    },
  },
  ja: {
    language: "日本語",
    nav: { home: "ホーム", docs: "ドキュメント", download: "ダウンロード", plugins: "プラグイン", learn: "学ぶ", chat: "チャット", github: "GitHub", contact: "お問い合わせ" },
    home: {
      eyebrow: "Turboism / ドキュメント",
      title: "より明確な境界で構築する",
      description:
        "Turboism の基本利用と開発に関するドキュメントです。",
      useTurboismTitle: "基本",
      useTurboismDescription: "Turboism のインストールと利用、プラグイン管理、更新、復旧、削除を確認します。",
      buildPluginTitle: "開発",
      buildPluginDescription: "Turboism への貢献、または Java プラグイン、Python SDK、MCP を使った開発を確認します。",
      learnMore: "詳しく見る",
      search: {
        sectionLabel: "ドキュメント検索",
        inputLabel: "ドキュメントを検索",
        placeholder: "ドキュメントを検索...",
        clearLabel: "検索キーワードをクリア",
        instantBadge: "即座 · JA",
        topicsLabel: "クイックトピックフィルター",
        topics: [
          { id: "basics", label: "基本", query: "基本" },
          { id: "development", label: "開発", query: "開発" },
          { id: "python-sdk", label: "Python SDK", query: "Python SDK" },
          { id: "mcp", label: "MCP", query: "MCP" },
        ],
        loading: "検索インデックスを読み込み中...",
        emptyTitle: "一致するドキュメントが見つかりません",
        emptyDescription: "別のキーワードを入力するか、上のトピックフィルターを選択してください。",
        error: "検索インデックスを読み込めませんでした。もう一度お試しください。",
        resultsLabel: "検索結果",
      },
    },
  },
};

const LanguageContext = createContext<{ language: Language; copy: Copy }>({
  language: "en",
  copy: copy.en,
});

export function LanguageProvider({
  language,
  children,
}: {
  language: Language;
  children: React.ReactNode;
}) {
  useEffect(() => {
    persistLanguage(language);
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, copy: copy[language] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
