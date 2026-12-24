const CJK_RUN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u30FC]+/gu;
const CJK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u30FC]/u;
const NON_CJK_WORD = /[\p{L}\p{N}]+/gu;

/** @type {Map<string, Intl.Segmenter | null>} */
const segmenterCache = new Map();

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
 *   word boundaries.
 * - Non-CJK runs (Latin words, identifiers, version numbers) are segmented with
 *   Intl.Segmenter (falling back to Unicode word matching) and lowercased.
 *
 * @param {string} locale
 */
export function createCjkTokenizer(locale) {
  /** @type {Intl.Segmenter | null | undefined} */
  let segmenter;

  return {
    language: "multilingual",
    normalizationCache: new Map(),
    tokenize(raw) {
      if (typeof raw !== "string") return [String(raw)];

      const normalized = raw.toLowerCase();
      const tokens = [];
      const seen = new Set();
      const push = (token) => {
        if (token && !seen.has(token)) {
          seen.add(token);
          tokens.push(token);
        }
      };

      for (const match of normalized.matchAll(CJK_RUN)) {
        const chars = Array.from(match[0]);
        if (chars.length === 1) {
          push(chars[0]);
          continue;
        }
        for (let i = 0; i < chars.length - 1; i++) {
          push(chars[i] + chars[i + 1]);
        }
        push(chars[chars.length - 1]);
      }

      if (segmenter === undefined) {
        segmenter = getWordSegmenter(locale);
      }

      if (segmenter) {
        for (const { segment, isWordLike } of segmenter.segment(normalized)) {
          if (isWordLike && !CJK_CHAR.test(segment)) {
            push(segment);
          }
        }
      } else {
        for (const match of normalized.matchAll(NON_CJK_WORD)) {
          if (!CJK_CHAR.test(match[0])) {
            push(match[0]);
          }
        }
      }

      return tokens;
    },
  };
}

export function createSearchLocaleMap() {
  return {
    en: { language: "english" },
    // fumadocs-core defaults `language` to "multilingual" when undefined, which
    // triggers zbsearch's NO_LANGUAGE_WITH_CUSTOM_TOKENIZER guard unless cleared.
    zh: { language: "", tokenizer: createCjkTokenizer("zh") },
    ja: { language: "", tokenizer: createCjkTokenizer("ja") },
    ko: { language: "", tokenizer: createCjkTokenizer("ko") },
  };
}
