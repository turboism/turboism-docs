import { Languages } from "lucide-react";
import type { Language } from "@/lib/i18n";

type FallbackLanguage = Exclude<Language, "en">;

export const translationFallbackCopy: Record<FallbackLanguage, string> = {
  zh: "该文档暂未提供简体中文翻译，当前显示英文原文。",
  ja: "このドキュメントの日本語訳はまだ提供されていないため、英語の原文を表示しています。",
  ko: "이 문서의 한국어 번역은 아직 제공되지 않아 영어 원문을 표시합니다.",
};

export function TranslationFallbackCallout({ language }: { language: FallbackLanguage }) {
  return (
    <aside
      role="note"
      data-language-fallback="en"
      lang={language === "zh" ? "zh-CN" : language}
      className="mb-6 flex items-start gap-3 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--tb-muted-on-soft)]"
    >
      <Languages
        className="mt-0.5 size-[18px] shrink-0 text-[var(--tb-violet)]"
        aria-hidden="true"
      />
      <p className="m-0">{translationFallbackCopy[language]}</p>
    </aside>
  );
}
