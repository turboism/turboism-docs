import defaultMdxComponents from "fumadocs-ui/mdx";
import { Check } from "lucide-react";
import type { MDXComponents } from "mdx/types";
import type { ComponentProps, ReactElement } from "react";
import { CollapsibleCodeBlock, CollapsiblePre } from "@/components/collapsible-code-block";
import {
  CompatibilityCapabilityTable,
  CompatibilityCoverageSummary,
  CompatibilityCurrentVersion,
  CompatibilityMinorLineRange,
  CompatibilityPluginTable,
  CompatibilityReleaseSummary,
  CompatibilityReleaseTable,
  CompatibilityReviewedRange,
} from "@/components/compatibility-tables";
import { ErrorCodesInteractive } from "@/components/error-codes";
import { KeyboardShortcutsReference } from "@/components/keyboard-shortcuts-reference";
import { McpCatalogReference, McpCatalogSummary } from "@/components/mcp-catalog";
import { SdkApiChannelNotice } from "@/components/sdk-api-channel-notice";
import { resolveDocsLinkHref, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

const DefaultLink = defaultMdxComponents.a;
const HEADING_FOCUS_CLASS =
  "[&_button]:focus-visible:opacity-100 [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2";
const SCROLLABLE_TABLE_CLASS =
  "relative my-6 overflow-auto prose-no-margin focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary";
const SCROLLABLE_TABLE_LABELS: Record<Language, string> = {
  en: "Scrollable table",
  zh: "可滚动表格",
  ja: "スクロール可能な表",
  ko: "스크롤 가능한 표",
};
const TASK_LIST_COMPLETED_LABELS: Record<Language, string> = {
  en: "Completed:",
  zh: "已完成：",
  ja: "完了：",
  ko: "완료됨:",
};
const TASK_LIST_CHECKBOX_BASE_CLASS =
  "mr-2 inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border align-[-0.1875em]";

type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
type HeadingProps = ComponentProps<typeof defaultMdxComponents.h1>;

export interface MdxLinkContext {
  language: Language;
  channel: DocChannel;
  pagePath: string;
}

function createAccessibleHeading(tag: HeadingTag) {
  const DefaultHeading = defaultMdxComponents[tag];
  return function AccessibleHeading(props: HeadingProps) {
    const className = props.className
      ? `${props.className} ${HEADING_FOCUS_CLASS}`
      : HEADING_FOCUS_CLASS;
    return <DefaultHeading {...props} className={className} />;
  };
}

const headingComponents = {
  h1: createAccessibleHeading("h1"),
  h2: createAccessibleHeading("h2"),
  h3: createAccessibleHeading("h3"),
  h4: createAccessibleHeading("h4"),
  h5: createAccessibleHeading("h5"),
  h6: createAccessibleHeading("h6"),
};

/** Returns MDX component overrides with channel-aware relative link resolution. */
export function getMDXComponents(components?: MDXComponents, linkContext?: MdxLinkContext) {
  const activeChannel: DocChannel = linkContext?.channel ?? "stable";
  const activeLanguage: Language = linkContext?.language ?? "en";
  const tableLabel = SCROLLABLE_TABLE_LABELS[activeLanguage];
  const taskCompletedLabel = TASK_LIST_COMPLETED_LABELS[activeLanguage];
  return {
    ...defaultMdxComponents,
    ...headingComponents,
    CompatibilityReleaseTable: (props: ComponentProps<typeof CompatibilityReleaseTable>) => (
      <CompatibilityReleaseTable channel={activeChannel} {...props} />
    ),
    CompatibilityReleaseSummary: (props: ComponentProps<typeof CompatibilityReleaseSummary>) => (
      <CompatibilityReleaseSummary channel={activeChannel} {...props} />
    ),
    CompatibilityCurrentVersion: (props: ComponentProps<typeof CompatibilityCurrentVersion>) => (
      <CompatibilityCurrentVersion channel={activeChannel} {...props} />
    ),
    CompatibilityReviewedRange: (props: ComponentProps<typeof CompatibilityReviewedRange>) => (
      <CompatibilityReviewedRange channel={activeChannel} {...props} />
    ),
    CompatibilityMinorLineRange: (props: ComponentProps<typeof CompatibilityMinorLineRange>) => (
      <CompatibilityMinorLineRange channel={activeChannel} {...props} />
    ),
    CompatibilityCoverageSummary: (props: ComponentProps<typeof CompatibilityCoverageSummary>) => (
      <CompatibilityCoverageSummary channel={activeChannel} {...props} />
    ),
    CompatibilityPluginTable: (props: ComponentProps<typeof CompatibilityPluginTable>) => (
      <CompatibilityPluginTable channel={activeChannel} {...props} />
    ),
    CompatibilityCapabilityTable: (props: ComponentProps<typeof CompatibilityCapabilityTable>) => (
      <CompatibilityCapabilityTable channel={activeChannel} {...props} />
    ),
    SdkApiChannelNotice: (props: ComponentProps<typeof SdkApiChannelNotice>) => (
      <SdkApiChannelNotice channel={activeChannel} {...props} />
    ),
    McpCatalogSummary: (props: ComponentProps<typeof McpCatalogSummary>) => (
      <McpCatalogSummary channel={activeChannel} locale={activeLanguage} {...props} />
    ),
    McpCatalogReference: (props: ComponentProps<typeof McpCatalogReference>) => (
      <McpCatalogReference channel={activeChannel} locale={activeLanguage} {...props} />
    ),
    KeyboardShortcutsReference: (props: ComponentProps<typeof KeyboardShortcutsReference>) => (
      <KeyboardShortcutsReference channel={activeChannel} locale={activeLanguage} {...props} />
    ),
    ErrorCodesInteractive: (props: ComponentProps<typeof ErrorCodesInteractive>) => (
      <ErrorCodesInteractive channel={activeChannel} locale={activeLanguage} {...props} />
    ),
    a: (props) => {
      const href = linkContext
        ? resolveDocsLinkHref({
            href: props.href,
            language: linkContext.language,
            channel: linkContext.channel,
            pagePath: linkContext.pagePath,
          })
        : typeof props.href === "string" && props.href.startsWith("/docs/")
          ? props.href.slice("/docs".length)
          : props.href;
      return DefaultLink ? <DefaultLink {...props} href={href} /> : <a {...props} href={href} />;
    },
    pre: (props) => {
      const codeProps = props as typeof props & {
        "data-code-language"?: string;
        "data-code-lines"?: number | string;
        "data-code-comment"?: string;
      };
      const code = props.children as ReactElement<{ className?: string }>;
      const classLanguage = code.props?.className?.match(/(?:^|\s)language-([^\s]+)/)?.[1];
      const sourceLanguage = codeProps["data-code-language"] ?? classLanguage;
      const sourceLineCount = codeProps["data-code-lines"];
      const sourceComment = codeProps["data-code-comment"];

      return (
        <CollapsibleCodeBlock
          {...props}
          data-code-language={sourceLanguage}
          data-code-lines={sourceLineCount}
          data-code-comment={sourceComment}
        >
          <CollapsiblePre>{props.children}</CollapsiblePre>
        </CollapsibleCodeBlock>
      );
    },
    input: (props: ComponentProps<"input">) => {
      if (props.type === "checkbox" && props.disabled) {
        const isChecked = Boolean(props.checked ?? props.defaultChecked);
        return (
          <>
            <span
              aria-hidden="true"
              data-task-checkbox=""
              data-checked={isChecked ? "true" : "false"}
              className={
                isChecked
                  ? `${TASK_LIST_CHECKBOX_BASE_CLASS} border-fd-primary bg-fd-primary text-fd-primary-foreground`
                  : `${TASK_LIST_CHECKBOX_BASE_CLASS} border-fd-muted-foreground/60 bg-fd-background`
              }
            >
              {isChecked ? <Check className="size-3" strokeWidth={2.75} /> : null}
            </span>
            {isChecked ? <span className="sr-only">{taskCompletedLabel}</span> : null}
          </>
        );
      }
      return <input {...props} />;
    },
    table: (props: ComponentProps<"table">) => (
      <div role="group" aria-label={tableLabel} tabIndex={0} className={SCROLLABLE_TABLE_CLASS}>
        <table {...props} />
      </div>
    ),
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
