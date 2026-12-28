"use client";

import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock";
import type { ComponentProps, ReactNode } from "react";
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { extractLeadingCommentSummary } from "@/lib/code-summary.mjs";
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
  descriptions: Record<string, string>;
};

const codeBlockLabels: Record<Language, CodeBlockLocaleLabels> = {
  ko: {
    code: "코드",
    lines: "줄",
    line: "줄",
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

type CollapsibleCodeBlockContextValue = {
  open: boolean;
  onToggle: () => void;
  summary: string;
  lineCount: number;
  lineLabel: string;
  languageName: string;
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

  return (
    <div className={`code-block-toolbar ${className ?? ""}`}>
      <button
        type="button"
        className="code-block-toggle"
        aria-expanded={context.open}
        onClick={context.onToggle}
      >
        <ChevronDown aria-hidden="true" />
        <span className="code-block-summary">{context.summary}</span>
        <span className="code-block-meta">
          <span>
            {context.lineCount} {context.lineLabel}
          </span>
          <span>{context.languageName}</span>
        </span>
      </button>
      {copyButton}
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
  title,
  children,
  "data-code-language": sourceLanguage,
  "data-code-lines": sourceLineCount,
  "data-code-comment": sourceComment,
  ...props
}: CollapsibleCodeBlockProps) {
  const { language: pageLanguage } = useLanguage();
  const [open, setOpen] = useState(true);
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
  const handleToggle = useCallback(() => {
    setOpen((value) => !value);
  }, []);
  const toolbarContextValue = useMemo(
    () => ({
      open,
      onToggle: handleToggle,
      summary,
      lineCount,
      lineLabel,
      languageName,
    }),
    [handleToggle, languageName, lineCount, lineLabel, open, summary],
  );
  const viewportProps = useMemo(
    () => ({
      ...props.viewportProps,
      hidden: !open,
      "aria-hidden": !open,
    }),
    [open, props.viewportProps],
  );

  return (
    <CollapsibleCodeBlockContext.Provider value={toolbarContextValue}>
      <CodeBlock
        {...props}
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
