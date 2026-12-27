/**
 * Attempts to copy plain text to the clipboard.
 *
 * 1. If `navigator.clipboard.writeText` is available, uses it directly. If it rejects
 *    (for example, clipboard permission denied), returns a structured clipboard failure
 *    so callers can surface a persistent recovery path.
 * 2. If `navigator.clipboard.writeText` is unavailable (for example, non-HTTPS previews),
 *    attempts a safe off-screen `<textarea>` + `document.execCommand("copy")` fallback.
 */
export async function copyMarkdownText(text, deps = {}) {
  const nav = deps.navigator ?? (typeof navigator !== "undefined" ? navigator : undefined);
  const doc = deps.document ?? (typeof document !== "undefined" ? document : undefined);

  if (typeof nav?.clipboard?.writeText === "function") {
    try {
      await nav.clipboard.writeText(text);
      return { ok: true, method: "clipboard" };
    } catch {
      return { ok: false, method: "clipboard", reason: "clipboard" };
    }
  }

  if (
    typeof doc?.createElement === "function" &&
    doc.body &&
    typeof doc.execCommand === "function"
  ) {
    const previousActive = doc.activeElement;
    const textarea = doc.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute?.("readonly", "");
    textarea.setAttribute?.("aria-hidden", "true");
    textarea.tabIndex = -1;
    if (textarea.style) {
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      textarea.style.left = "-9999px";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
    }

    doc.body.appendChild(textarea);
    try {
      textarea.focus?.({ preventScroll: true });
      textarea.select?.();
      textarea.setSelectionRange?.(0, text.length);
      const copied = Boolean(doc.execCommand("copy"));
      if (copied) {
        return { ok: true, method: "execCommand" };
      }
      return { ok: false, method: "execCommand", reason: "clipboard" };
    } catch {
      return { ok: false, method: "execCommand", reason: "clipboard" };
    } finally {
      textarea.remove?.();
      if (typeof previousActive?.focus === "function") {
        previousActive.focus({ preventScroll: true });
      }
    }
  }

  return { ok: false, method: "none", reason: "clipboard" };
}

/**
 * Fetches (or reads from cache) the raw Markdown document at `markdownUrl` and copies it.
 * Never throws; returns `{ ok: true, method }` or `{ ok: false, reason }`.
 */
export async function fetchAndCopyMarkdown({
  markdownUrl,
  cache = new Map(),
  fetchImpl = typeof fetch === "function" ? fetch : undefined,
  copyImpl = copyMarkdownText,
}) {
  let markdown = cache.get(markdownUrl);
  if (markdown === undefined) {
    if (typeof fetchImpl !== "function") {
      return { ok: false, reason: "fetch" };
    }
    try {
      const response = await fetchImpl(markdownUrl, {
        headers: { Accept: "text/markdown, text/plain;q=0.9" },
      });
      if (!response?.ok) {
        return { ok: false, reason: "fetch" };
      }
      markdown = await response.text();
      cache.set(markdownUrl, markdown);
    } catch {
      return { ok: false, reason: "fetch" };
    }
  }

  const copyResult = await copyImpl(markdown);
  if (!copyResult?.ok) {
    return { ok: false, reason: "clipboard" };
  }
  return { ok: true, method: copyResult.method };
}
