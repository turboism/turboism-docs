import type { Language } from "@/lib/i18n";

export interface DocsNotFoundCopy {
  eyebrow: string;
  title: string;
  description: string;
  action: string;
}

export const docsNotFoundCopy: Record<Language, DocsNotFoundCopy> = {
  en: {
    eyebrow: "404",
    title: "That document is not here.",
    description: "It may not have been published yet, or the link may be out of date.",
    action: "Return to documentation",
  },
  zh: {
    eyebrow: "404",
    title: "未找到该文档。",
    description: "该页面可能尚未发布，或链接已过期。",
    action: "返回文档首页",
  },
  ja: {
    eyebrow: "404",
    title: "そのドキュメントは見つかりませんでした。",
    description: "まだ公開されていないか、リンクが古くなっている可能性があります。",
    action: "ドキュメントトップへ戻る",
  },
  ko: {
    eyebrow: "404",
    title: "해당 문서를 찾을 수 없습니다.",
    description: "아직 게시되지 않았거나 링크가 오래되었을 수 있습니다.",
    action: "문서 홈으로 돌아가기",
  },
};
