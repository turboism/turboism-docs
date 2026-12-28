"use client";

import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock";
import type { ComponentProps, ReactNode } from "react";
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, Check, ChevronDown, Clipboard } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { extractLeadingCommentSummary } from "@/lib/code-summary.mjs";
import { copyMarkdownText } from "@/lib/copy-markdown.mjs";
import type { Language } from "@/lib/i18n";

const languageNames: Record<string, string> = {
  bash: "Bash",
  java: "Java",
  javascript: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  markdown: "Markdown",
  plaintext: "Text",
  powershell: "PowerShell",
  properties: "Properties",
  python: "Python",
  text: "Text",
  ts: "TypeScript",
  tsx: "TSX",
  typescript: "TypeScript",
  xml: "XML",
  yaml: "YAML",
};

const languageAliases: Record<string, string> = {
  js: "javascript",
  md: "markdown",
  ps1: "powershell",
  pwsh: "powershell",
  py: "python",
  sh: "bash",
  shell: "bash",
  ts: "typescript",
  yml: "yaml",
};

function normalizeLanguage(language: string): string {
  const lower = language.trim().toLowerCase();
  if (!lower) return "text";
  return languageAliases[lower] ?? lower;
}

type CodeBlockLocaleLabels = {
  code: string;
  lines: string;
  line: string;
  copyCode: string;
  copiedCode: string;
  copyCodeError: string;
  descriptions: Record<string, string>;
};

const codeBlockLabels: Record<Language, CodeBlockLocaleLabels> = {
  ko: {
    code: "코드",
    lines: "줄",
    line: "줄",
    copyCode: "코드 복사",
    copiedCode: "코드가 복사되었습니다",
    copyCodeError: "코드 복사에 실패했습니다",
    descriptions: {
      bash: "셸 명령",
      java: "Java 예제",
      javascript: "JavaScript 예제",
      json: "JSON 설정",
      kotlin: "Kotlin 설정",
      markdown: "Markdown 내용",
      plaintext: "텍스트 예제",
      powershell: "PowerShell 명령",
      properties: "Properties 설정",
      python: "Python 예제",
      text: "텍스트 예제",
      typescript: "TypeScript 예제",
      xml: "XML 설정",
      yaml: "YAML 설정",
    },
  },
  en: {
    code: "Code",
    lines: "lines",
    line: "line",
    copyCode: "Copy code",
    copiedCode: "Code copied",
    copyCodeError: "Failed to copy code",
    descriptions: {
      bash: "Shell command",
      java: "Java example",
      javascript: "JavaScript example",
      json: "JSON configuration",
      kotlin: "Kotlin configuration",
      markdown: "Markdown context",
      plaintext: "Text example",
      powershell: "PowerShell command",
      properties: "Properties configuration",
      python: "Python example",
      text: "Text example",
      typescript: "TypeScript example",
      xml: "XML configuration",
      yaml: "YAML configuration",
    },
  },
  zh: {
    code: "代码",
    lines: "行",
    line: "行",
    copyCode: "复制代码",
    copiedCode: "已复制代码",
    copyCodeError: "复制代码失败",
    descriptions: {
      bash: "命令行示例",
      java: "Java 示例",
      javascript: "JavaScript 示例",
      json: "JSON 配置",
      kotlin: "Kotlin 配置",
      markdown: "Markdown 上下文",
      plaintext: "文本示例",
      powershell: "PowerShell 命令",
      properties: "Properties 配置",
      python: "Python 示例",
      text: "文本示例",
      typescript: "TypeScript 示例",
      xml: "XML 配置",
      yaml: "YAML 配置",
    },
  },
  ja: {
    code: "コード",
    lines: "行",
    line: "行",
    copyCode: "コードをコピー",
    copiedCode: "コードをコピーしました",
    copyCodeError: "コードのコピーに失敗しました",
    descriptions: {
      bash: "コマンド例",
      java: "Java の例",
      javascript: "JavaScript の例",
      json: "JSON 設定",
      kotlin: "Kotlin 設定",
      markdown: "Markdown コンテキスト",
      plaintext: "テキスト例",
      powershell: "PowerShell コマンド",
      properties: "Properties 設定",
      python: "Python の例",
      text: "テキスト例",
      typescript: "TypeScript の例",
      xml: "XML 設定",
      yaml: "YAML 設定",
    },
  },
};

const COPY_RESET_DELAY_MS = 1500;
const COPY_BUTTON_CLASS =
  "inline-flex items-center justify-center rounded-md p-1 text-sm font-medium transition-colors duration-100 hover:text-fd-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring disabled:pointer-events-none disabled:opacity-50 data-checked:text-fd-accent-foreground [&_svg]:size-4";

const EMPTY_METADATA: CodeMetadata = {};

function readText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!isValidElement<{ children?: ReactNode }>(node)) return "";
  return Children.toArray(node.props.children).map(readText).join("");
}

type CodeMetadata = {
  language?: string;
  lineCount?: number;
};

function readCodeMetadata(node: ReactNode, needLanguage = true, needLines = true): CodeMetadata {
  if (
    !isValidElement<{
      className?: string;
      children?: ReactNode;
      "data-code-language"?: string;
      "data-code-lines"?: number | string;
    }>(node)
  )
    return {};

  const classLanguage = node.props.className?.match(/(?:^|\s)language-([^\s]+)/)?.[1];
  const rawLineCount = node.props["data-code-lines"];
  const lineCount =
    rawLineCount !== undefined && rawLineCount !== "" ? Number(rawLineCount) : Number.NaN;
  const ownMetadata: CodeMetadata = {
    language: node.props["data-code-language"] ?? classLanguage,
    lineCount: Number.isFinite(lineCount) ? lineCount : undefined,
  };

  if (
    (!needLanguage || ownMetadata.language) &&
    (!needLines || ownMetadata.lineCount !== undefined)
  )
    return ownMetadata;

  for (const child of Children.toArray(node.props.children)) {
    const childMetadata = readCodeMetadata(
      child,
      needLanguage && !ownMetadata.language,
      needLines && ownMetadata.lineCount === undefined,
    );
    ownMetadata.language ??= childMetadata.language;
    ownMetadata.lineCount ??= childMetadata.lineCount;
    if (
      (!needLanguage || ownMetadata.language) &&
      (!needLines || ownMetadata.lineCount !== undefined)
    )
      break;
  }
  return ownMetadata;
}

function describeCode(
  title: ReactNode,
  language: string,
  code: string | undefined,
  precomputedComment: string | undefined,
  descriptions: Record<string, string>,
  fallback: string,
): string {
  if (title) return typeof title === "string" ? title.trim() : readText(title).trim();

  const comment =
    precomputedComment !== undefined
      ? precomputedComment
      : extractLeadingCommentSummary(code ?? "");

  if (comment) return comment;
  return descriptions[language] ?? fallback;
}

type CopyStatus = "idle" | "copied" | "error";

function extractCodeTextFromFigure(figure: HTMLElement | null): string | null {
  const pre = figure?.getElementsByTagName("pre").item(0);
  if (!pre) return null;
  const clone = pre.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".nd-copy-ignore").forEach((node) => {
    node.replaceWith("\n");
  });
  return clone.textContent ?? "";
}

type CollapsibleCodeBlockContextValue = {
  open: boolean;
  onToggle: () => void;
  summary: string;
  summaryId: string;
  viewportId: string;
  lineCount: number;
  lineLabel: string;
  languageName: string;
  showCopyButton: boolean;
  copyStatus: CopyStatus;
  copyLabel: string;
  copyAnnouncement: string;
  onCopy: () => void;
};

const CollapsibleCodeBlockContext = createContext<CollapsibleCodeBlockContextValue | null>(null);

function CollapsibleCodeBlockToolbar({
  className,
  children: copyButton,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const context = useContext(CollapsibleCodeBlockContext);
  if (!context) return null;

  const isCopied = context.copyStatus === "copied";
  const isError = context.copyStatus === "error";

  return (
    <div className={`code-block-toolbar ${className ?? ""}`}>
      <button
        type="button"
        className="code-block-toggle"
        aria-expanded={context.open}
        aria-controls={context.viewportId}
        onClick={context.onToggle}
      >
        <ChevronDown aria-hidden="true" />
        <span id={context.summaryId} className="code-block-summary">
          {context.summary}
        </span>
        <span className="code-block-meta">
          <span>
            {context.lineCount} {context.lineLabel}
          </span>
          <span>{context.languageName}</span>
        </span>
      </button>
      {context.showCopyButton ? (
        <button
          type="button"
          className={COPY_BUTTON_CLASS}
          aria-label={context.copyLabel}
          data-checked={isCopied ? "true" : undefined}
          data-copy-status={context.copyStatus}
          onClick={context.onCopy}
        >
          {isCopied ? (
            <Check aria-hidden="true" />
          ) : isError ? (
            <AlertCircle aria-hidden="true" />
          ) : (
            <Clipboard aria-hidden="true" />
          )}
        </button>
      ) : (
        copyButton
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {context.copyAnnouncement}
      </span>
    </div>
  );
}

function renderCollapsibleCodeBlockActions(props: { className?: string; children?: ReactNode }) {
  return <CollapsibleCodeBlockToolbar {...props} />;
}

type CollapsibleCodeBlockProps = ComponentProps<typeof CodeBlock> & {
  "data-code-language"?: string;
  "data-code-lines"?: number | string;
  "data-code-comment"?: string;
};

export function CollapsibleCodeBlock({
  ref,
  title,
  allowCopy = true,
  children,
  "data-code-language": sourceLanguage,
  "data-code-lines": sourceLineCount,
  "data-code-comment": sourceComment,
  ...props
}: CollapsibleCodeBlockProps) {
  const { language: pageLanguage } = useLanguage();
  const [open, setOpen] = useState(true);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [copyAnnouncement, setCopyAnnouncement] = useState("");
  const generatedId = useId();
  const figureRef = useRef<HTMLElement | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyRequestIdRef = useRef(0);

  const showCopyButton = allowCopy !== false && allowCopy !== "false";
  const viewportId = props.viewportProps?.id ?? `${generatedId}-viewport`;
  const summaryId = `${generatedId}-summary`;

  const parsedSourceLineCount =
    sourceLineCount !== undefined && sourceLineCount !== "" ? Number(sourceLineCount) : Number.NaN;
  const hasSourceLineCount = Number.isFinite(parsedSourceLineCount);
  const needsMetadata = !sourceLanguage || !hasSourceLineCount;
  const metadata = useMemo(
    () =>
      needsMetadata
        ? readCodeMetadata(children, !sourceLanguage, !hasSourceLineCount)
        : EMPTY_METADATA,
    [children, hasSourceLineCount, needsMetadata, sourceLanguage],
  );
  const resolvedLineCount = hasSourceLineCount ? parsedSourceLineCount : metadata.lineCount;
  const needsCodeText = resolvedLineCount === undefined || (!title && sourceComment === undefined);
  const code = useMemo(
    () => (needsCodeText ? readText(children).replace(/\n$/, "") : undefined),
    [children, needsCodeText],
  );
  const language = sourceLanguage ?? metadata.language ?? "text";
  const normalizedLanguage = normalizeLanguage(language);
  const descriptionLanguage = normalizedLanguage === "tsx" ? "typescript" : normalizedLanguage;
  const lineCount =
    resolvedLineCount ?? (code === undefined || code.length === 0 ? 0 : code.split("\n").length);
  const labels = codeBlockLabels[pageLanguage];
  const summary = useMemo(
    () =>
      describeCode(
        title,
        descriptionLanguage,
        code,
        sourceComment,
        labels.descriptions,
        labels.code,
      ),
    [code, descriptionLanguage, labels.code, labels.descriptions, sourceComment, title],
  );
  const languageName = languageNames[normalizedLanguage] ?? language.toUpperCase();
  const lineLabel = lineCount === 1 ? labels.line : labels.lines;
  const copyLabel =
    copyStatus === "copied"
      ? labels.copiedCode
      : copyStatus === "error"
        ? labels.copyCodeError
        : labels.copyCode;

  useEffect(() => {
    return () => {
      copyRequestIdRef.current += 1;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const mergedFigureRef = useCallback(
    (node: HTMLElement | null) => {
      figureRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref && "current" in ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const handleToggle = useCallback(() => {
    setOpen((value) => !value);
  }, []);

  const handleCopy = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    const requestId = ++copyRequestIdRef.current;
    // Clear first so consecutive copy clicks produce a DOM mutation for screen readers.
    setCopyAnnouncement("");

    const text = extractCodeTextFromFigure(figureRef.current);
    if (text === null) {
      setCopyStatus("error");
      setCopyAnnouncement(labels.copyCodeError);
      return;
    }

    void copyMarkdownText(text).then((result) => {
      if (copyRequestIdRef.current !== requestId) return;

      if (result.ok) {
        setCopyStatus("copied");
        setCopyAnnouncement(labels.copiedCode);
        resetTimerRef.current = setTimeout(() => {
          setCopyStatus((prev) => (prev === "copied" ? "idle" : prev));
          setCopyAnnouncement((prev) => (prev === labels.copiedCode ? "" : prev));
          resetTimerRef.current = null;
        }, COPY_RESET_DELAY_MS);
        return;
      }

      setCopyStatus("error");
      setCopyAnnouncement(labels.copyCodeError);
    });
  }, [labels.copiedCode, labels.copyCodeError]);

  const toolbarContextValue = useMemo(
    () => ({
      open,
      onToggle: handleToggle,
      summary,
      summaryId,
      viewportId,
      lineCount,
      lineLabel,
      languageName,
      showCopyButton,
      copyStatus,
      copyLabel,
      copyAnnouncement,
      onCopy: handleCopy,
    }),
    [
      copyAnnouncement,
      copyLabel,
      copyStatus,
      handleCopy,
      handleToggle,
      languageName,
      lineCount,
      lineLabel,
      open,
      showCopyButton,
      summary,
      summaryId,
      viewportId,
    ],
  );
  const viewportProps = useMemo(
    () => ({
      id: viewportId,
      "aria-labelledby": props.viewportProps?.["aria-label"] ? undefined : summaryId,
      ...props.viewportProps,
      hidden: !open,
      "aria-hidden": !open,
    }),
    [open, props.viewportProps, summaryId, viewportId],
  );

  return (
    <CollapsibleCodeBlockContext.Provider value={toolbarContextValue}>
      <CodeBlock
        {...props}
        ref={mergedFigureRef}
        allowCopy={false}
        data-code-language={sourceLanguage}
        data-code-lines={sourceLineCount}
        title={undefined}
        data-collapsible-code=""
        data-state={open ? "open" : "closed"}
        Actions={renderCollapsibleCodeBlockActions}
        viewportProps={viewportProps}
      >
        {children}
      </CodeBlock>
    </CollapsibleCodeBlockContext.Provider>
  );
}

export function CollapsiblePre(props: ComponentProps<"pre">) {
  return <Pre {...props} />;
}
