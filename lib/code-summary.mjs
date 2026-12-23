export const LEADING_COMMENT_PATTERN = /^\s*(?:\/\/|#|<!--|\/\*+|\*+)\s*(.*?)\s*(?:-->|\*\/)?$/;
export const MAX_CODE_SUMMARY_LENGTH = 72;

export function extractLeadingCommentSummary(code) {
  const firstLine = code
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);
  const comment = firstLine?.match(LEADING_COMMENT_PATTERN)?.[1]?.trim();

  if (!comment) return "";
  return comment.length > MAX_CODE_SUMMARY_LENGTH
    ? `${comment.slice(0, MAX_CODE_SUMMARY_LENGTH - 3)}…`
    : comment;
}
