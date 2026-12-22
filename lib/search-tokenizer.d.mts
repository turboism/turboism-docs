import type { AdvancedOptions } from "fumadocs-core/search/server";
import type { Language } from "@/lib/i18n";

export interface CjkTokenizer {
  language: string;
  normalizationCache: Map<string, string>;
  tokenize: (raw: string, language?: string, prop?: string, withCache?: boolean) => string[];
}

export function createCjkTokenizer(locale: string): CjkTokenizer;

export function createSearchLocaleMap(): Record<Language, Partial<AdvancedOptions>>;
