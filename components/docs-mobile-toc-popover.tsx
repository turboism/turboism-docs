"use client";

import { type ComponentProps, type Ref, type RefObject, useEffect, useRef, useState } from "react";
import { useTranslations } from "@fuma-translate/react";
import { TOCScrollArea, useItems, useTOCItems } from "fumadocs-ui/components/toc";
import * as ClerkTOC from "fumadocs-ui/components/toc/clerk";
import * as DefaultTOC from "fumadocs-ui/components/toc/default";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "fumadocs-ui/components/ui/collapsible";
import { useTreePath } from "fumadocs-ui/contexts/tree";
import { useDocsLayout } from "fumadocs-ui/layouts/docs";
import type { TOCPopoverProps } from "fumadocs-ui/layouts/docs/page/slots/toc";
import { ChevronDown } from "lucide-react";

function joinClasses(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

function clamp(input: number, min: number, max: number): number {
  if (input < min) return min;
  if (input > max) return max;
  return input;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (!ref) return;
  if (typeof ref === "function") {
    ref(value);
    return;
  }
  (ref as RefObject<T | null>).current = value;
}

export interface TocPopoverDismissOptions {
  container: Pick<HTMLElement, "contains">;
  trigger: Pick<HTMLElement, "focus"> | null;
  win: Pick<Window, "addEventListener" | "removeEventListener">;
  doc: Pick<Document, "addEventListener" | "removeEventListener">;
  onClose: () => void;
}

/**
 * Attaches outside-click and Escape-key dismissal listeners while the mobile
 * TOC popover is open. Pressing Escape closes the popover, stops propagation
 * to avoid conflicts with outer handlers, and restores focus to the trigger.
 */
export function attachTocPopoverDismissHandlers({
  container,
  trigger,
  win,
  doc,
  onClose,
}: TocPopoverDismissOptions): () => void {
  const handleOutsideClick = (event: Event) => {
    const target = event.target as Node | null;
    if (target && !container.contains(target)) {
      onClose();
    }
  };

  const handleKeyDown = (event: Event) => {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.key !== "Escape" || keyboardEvent.defaultPrevented) {
      return;
    }
    keyboardEvent.preventDefault();
    keyboardEvent.stopPropagation();
    onClose();
    trigger?.focus();
  };

  win.addEventListener("click", handleOutsideClick);
  doc.addEventListener("keydown", handleKeyDown);

  return () => {
    win.removeEventListener("click", handleOutsideClick);
    doc.removeEventListener("keydown", handleKeyDown);
  };
}

interface ProgressCircleProps extends ComponentProps<"svg"> {
  value: number;
  strokeWidth?: number;
  size?: number;
  min?: number;
  max?: number;
}

function DecorativeProgressCircle({
  value,
  strokeWidth = 1.5,
  size = 18,
  min = 0,
  max = 100,
  style,
  ...restSvgProps
}: ProgressCircleProps) {
  const normalizedValue = clamp(value, min, max);
  const radius = size / 2 - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const progress = (normalizedValue / max) * circumference;
  const circleProps = {
    cx: size / 2,
    cy: size / 2,
    r: radius,
    fill: "none",
    strokeWidth,
  };

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${size} ${size}`}
      style={{
        width: size,
        height: size,
        ...style,
      }}
      {...restSvgProps}
    >
      <circle {...circleProps} className="stroke-current/25" />
      <circle
        {...circleProps}
        stroke="currentColor"
        strokeDasharray={circumference}
        strokeDashoffset={circumference - progress}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className="transition-all"
      />
    </svg>
  );
}

interface MobileTocTriggerProps extends ComponentProps<"button"> {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
}

function MobileTocTrigger({ open, triggerRef, className, ref, ...props }: MobileTocTriggerProps) {
  const t = useTranslations({ note: "table of contents" });
  const items = useItems();
  const selectedIdx = items.findIndex((item) => item.active);
  const path = useTreePath().at(-1);
  const showItem = selectedIdx !== -1 && !open;

  return (
    <CollapsibleTrigger
      ref={(node) => {
        triggerRef.current = node;
        assignRef(ref, node);
      }}
      data-toc-popover-trigger=""
      {...props}
      className={joinClasses(
        "flex w-full h-10 items-center text-sm text-fd-muted-foreground gap-2.5 px-4 py-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--tb-violet)] [&_svg]:size-4 md:px-6",
        className,
      )}
    >
      <DecorativeProgressCircle
        value={(items.findLastIndex((item) => item.active) + 1) / Math.max(1, items.length)}
        max={1}
        className={joinClasses("shrink-0", open && "text-fd-primary")}
      />
      <span className="grid flex-1 *:my-auto *:row-start-1 *:col-start-1">
        <span
          className={joinClasses(
            "truncate transition-[opacity,translate,color]",
            open && "text-fd-foreground",
            showItem && "opacity-0 -translate-y-full pointer-events-none",
          )}
        >
          {path?.name ?? t("On this page")}
        </span>
        <span
          className={joinClasses(
            "truncate transition-[opacity,translate]",
            !showItem && "opacity-0 translate-y-full pointer-events-none",
          )}
        >
          {items[selectedIdx]?.original.title}
        </span>
      </span>
      <ChevronDown
        aria-hidden="true"
        focusable="false"
        className={joinClasses("shrink-0 transition-transform mx-0.5", open && "rotate-180")}
      />
    </CollapsibleTrigger>
  );
}

export function DocsMobileTocPopover(props: TOCPopoverProps) {
  const { container, trigger, content, header, footer } = props;
  const items = useTOCItems();
  const t = useTranslations({ note: "table of contents" });
  const navRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const { isNavTransparent } = useDocsLayout();

  const onClickItem = () => {
    setOpen(false);
  };

  useEffect(() => {
    if (!open || !navRef.current) return;

    return attachTocPopoverDismissHandlers({
      container: navRef.current,
      trigger: triggerRef.current,
      win: window,
      doc: document,
      onClose: () => setOpen(false),
    });
  }, [open]);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      data-toc-popover=""
      {...container}
      className={joinClasses(
        "sticky top-(--fd-docs-row-2) z-10 [grid-area:toc-popover] h-(--fd-toc-popover-height) xl:hidden max-xl:layout:[--fd-toc-popover-height:--spacing(10)]",
        container?.className,
      )}
    >
      <nav
        ref={navRef}
        aria-label={t("On this page")}
        className={joinClasses(
          "border-b backdrop-blur-sm transition-colors",
          (!isNavTransparent || open) && "bg-fd-background/80",
          open && "shadow-lg",
        )}
      >
        <MobileTocTrigger {...trigger} open={open} triggerRef={triggerRef} />
        <CollapsibleContent data-toc-popover-content="" {...content}>
          <div className="flex flex-col px-4 max-h-[50vh] md:px-6">
            {header}
            <TOCScrollArea>
              {props.style === "clerk" ? (
                <ClerkTOC.TOCItems {...props.list}>
                  {items.length === 0 && <ClerkTOC.TOCEmpty />}
                  {items.map((item) => (
                    <ClerkTOC.TOCItem key={item.url} item={item} onClick={onClickItem} />
                  ))}
                </ClerkTOC.TOCItems>
              ) : (
                <DefaultTOC.TOCItems {...props.list}>
                  {items.length === 0 && <DefaultTOC.TOCEmpty />}
                  {items.map((item) => (
                    <DefaultTOC.TOCItem key={item.url} item={item} onClick={onClickItem} />
                  ))}
                </DefaultTOC.TOCItems>
              )}
            </TOCScrollArea>
            {footer}
          </div>
        </CollapsibleContent>
      </nav>
    </Collapsible>
  );
}
