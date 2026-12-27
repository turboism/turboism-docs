export type CopyMarkdownMethod = "clipboard" | "execCommand" | "none";
export type CopyMarkdownFailureReason = "fetch" | "clipboard";

export type CopyMarkdownResult =
  | { ok: true; method: Exclude<CopyMarkdownMethod, "none"> }
  | { ok: false; method?: CopyMarkdownMethod; reason: CopyMarkdownFailureReason };

export declare function copyMarkdownText(
  text: string,
  deps?: {
    navigator?: Pick<Navigator, "clipboard">;
    document?: Document;
  },
): Promise<CopyMarkdownResult>;

export declare function fetchAndCopyMarkdown(options: {
  markdownUrl: string;
  cache?: Map<string, string>;
  fetchImpl?: typeof fetch;
  copyImpl?: (text: string) => Promise<CopyMarkdownResult>;
}): Promise<CopyMarkdownResult>;
