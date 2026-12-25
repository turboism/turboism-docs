import type { AdvancedOptions } from "fumadocs-core/search/server";
import type { Language } from "@/lib/i18n";

export declare const DEFAULT_NORMALIZATION_CACHE_MAX_SIZE: number;

export interface CjkTokenizerOptions {
  maxCacheSize?: number;
}

export interface CjkTokenizer {
  language: string;
  normalizationCache: Map<string, string>;
  tokenize: (raw: string, language?: string, prop?: string, withCache?: boolean) => string[];
}

export function createCjkTokenizer(locale: string, options?: CjkTokenizerOptions): CjkTokenizer;

export function createSearchLocaleOptions(locale: string): Partial<AdvancedOptions>;

export function createSearchLocaleMap(): Record<Language, Partial<AdvancedOptions>>;
