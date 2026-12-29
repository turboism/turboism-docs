const CJK_RUN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u30FC]+/gu;
const HAS_NON_CJK_WORD = /[\p{L}\p{N}]/u;
const NON_CJK_WORD = /[\p{L}\p{N}_]+/gu;
const ASCII_UNDERSCORE_IDENTIFIER = /^[a-z0-9_]+$/;

export const DEFAULT_NORMALIZATION_CACHE_MAX_SIZE = 4096;

/** @type {Map<string, Intl.Segmenter | null>} */
const segmenterCache = new Map();

/**
 * Bounded LRU Map used for tokenizer normalization caching so long-lived
 * serverless instances cannot accumulate unbounded entries.
 *
 * @extends {Map<string, string>}
 */
class BoundedNormalizationCache extends Map {
  /**
   * @param {number} [maxSize]
   */
  constructor(maxSize = DEFAULT_NORMALIZATION_CACHE_MAX_SIZE) {
    super();
    this.maxSize = maxSize;
  }

  /**
   * @param {string} key
   * @returns {string | undefined}
   */
  get(key) {
    if (!super.has(key)) {
      return undefined;
    }
    const value = super.get(key);
    super.delete(key);
    super.set(key, /** @type {string} */ (value));
    return value;
  }

  /**
   * @param {string} key
   * @param {string} value
   */
  set(key, value) {
    if (this.maxSize <= 0) {
      return this;
    }
    if (super.has(key)) {
      super.delete(key);
    } else if (this.size >= this.maxSize) {
      const oldestKey = this.keys().next().value;
      if (oldestKey !== undefined) {
        super.delete(oldestKey);
      }
    }
    return super.set(key, value);
  }
}

/**
 * Lazily construct and reuse a single Intl.Segmenter per locale across channels.
 *
 * @param {string} locale
 */
function getWordSegmenter(locale) {
  if (segmenterCache.has(locale)) {
    return segmenterCache.get(locale) ?? null;
  }
  const segmenter =
    typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(locale, { granularity: "word" })
      : null;
  segmenterCache.set(locale, segmenter);
  return segmenter;
}

/**
 * Create a CJK-capable tokenizer compatible with Fumadocs's Orama/ZBSearch engine.
 *
 * - CJK runs (Han, Hiragana, Katakana, Hangul, and Katakana prolonged sound mark)
 *   are indexed as overlapping bigrams plus the trailing character (or the single
 *   character for 1-char runs) so both word and substring queries match across
 *   word boundaries, while stripping matched runs in the same pass.
 * - Non-CJK runs (Latin words, identifiers, version numbers) are segmented with
 *   Intl.Segmenter (falling back to Unicode word matching) only when non-CJK
 *   word characters remain.
 *
 * @param {string} locale
 * @param {{ maxCacheSize?: number }} [options]
 */
export function createCjkTokenizer(locale, options = {}) {
  /** @type {Intl.Segmenter | null | undefined} */
  let segmenter;
  const maxCacheSize = options.maxCacheSize ?? DEFAULT_NORMALIZATION_CACHE_MAX_SIZE;

  return {
    language: "multilingual",
    normalizationCache: new BoundedNormalizationCache(maxCacheSize),
    /**
     * @param {unknown} raw
     * @returns {string[]}
     */
    tokenize(raw) {
      if (typeof raw !== "string") return [String(raw)];

      const normalized = raw.toLowerCase();
      /** @type {string[]} */
      const tokens = [];
      /** @type {Set<string>} */
      const seen = new Set();
      /** @param {string} token */
      const push = (token) => {
        if (token && !seen.has(token)) {
          seen.add(token);
          tokens.push(token);
        }
      };

      const nonCjkText = normalized.replace(CJK_RUN, (run) => {
        const chars = Array.from(run);
        if (chars.length === 1) {
          push(chars[0]);
        } else {
          for (let i = 0; i < chars.length - 1; i++) {
            push(chars[i] + chars[i + 1]);
          }
          push(chars[chars.length - 1]);
        }
        return " ";
      });

      if (!HAS_NON_CJK_WORD.test(nonCjkText)) {
        return tokens;
      }

      if (segmenter === undefined) {
        segmenter = getWordSegmenter(locale);
      }

      /** @param {string} token */
      const pushWord = (token) => {
        push(token);
        if (token.includes("_") && ASCII_UNDERSCORE_IDENTIFIER.test(token)) {
          for (const part of token.split("_")) {
            push(part);
          }
        }
      };

      if (segmenter) {
        for (const { segment, isWordLike } of segmenter.segment(nonCjkText)) {
          if (isWordLike) {
            pushWord(segment);
          }
        }
      } else {
        for (const match of nonCjkText.matchAll(NON_CJK_WORD)) {
          pushWord(match[0]);
        }
      }

      return tokens;
    },
  };
}

/**
 * Returns the single-locale zbsearch tokenizer options for the given locale.
 *
 * @param {string} locale
 */
export function createSearchLocaleOptions(locale) {
  if (locale === "zh" || locale === "ja" || locale === "ko") {
    // fumadocs-core defaults `language` to "multilingual" when undefined, which
    // triggers zbsearch's NO_LANGUAGE_WITH_CUSTOM_TOKENIZER guard unless cleared.
    return { language: "", tokenizer: createCjkTokenizer(locale) };
  }
  return { language: "english" };
}

export function createSearchLocaleMap() {
  return {
    en: createSearchLocaleOptions("en"),
    zh: createSearchLocaleOptions("zh"),
    ja: createSearchLocaleOptions("ja"),
    ko: createSearchLocaleOptions("ko"),
  };
}
