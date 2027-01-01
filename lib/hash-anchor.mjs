/**
 * Pure hash-anchor parsing helpers shared by interactive reference pages and tests.
 */

/**
 * Strips a single leading `#` from `rawHash` and URI-decodes the remainder.
 * Returns `""` for empty inputs or `"#"`, and falls back to the trimmed string
 * when `rawHash` contains malformed percent-encoding.
 */
export function decodeHashAnchor(rawHash) {
  if (typeof rawHash !== "string") return "";
  const trimmed = rawHash.replace(/^#/, "");
  if (!trimmed) return "";
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

/**
 * Extracts a non-empty in-page hash `href` (for example `"#exit-code-6"`) from
 * the closest `a[href^="#"]` ancestor of a DOM event target.
 * Returns `null` when the target is not an element, is outside a hash link,
 * or points to an empty `"#"` anchor.
 */
export function extractHashHrefFromTarget(target) {
  if (!target || typeof target !== "object" || typeof target.closest !== "function") {
    return null;
  }
  const link = target.closest('a[href^="#"]');
  if (!link || typeof link.getAttribute !== "function") {
    return null;
  }
  const href = link.getAttribute("href");
  if (!href || href === "#" || !href.startsWith("#")) {
    return null;
  }
  return href;
}
