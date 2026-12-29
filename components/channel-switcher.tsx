"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildChannelTargetsFromMissingSlugs,
  extractDocSlugFromPathname,
  type DocChannel,
} from "@/lib/channels";
import type { Language } from "@/lib/i18n";

const VARIANT_SIDEBAR = "sidebar";
const VARIANT_COMPACT = "compact";
const OPTION_SELECTOR = "[data-channel-option]";

const KEY_ESCAPE = "Escape";
const KEY_ARROW_DOWN = "ArrowDown";
const KEY_ARROW_UP = "ArrowUp";
const KEY_HOME = "Home";
const KEY_END = "End";

type SwitcherVariant = typeof VARIANT_SIDEBAR | typeof VARIANT_COMPACT;

export interface ChannelSwitcherLabels {
  switcherLabel: string;
  stableTitle: string;
  stableBadge: string;
  stableSummary: string;
  betaTitle: string;
  betaBadge: string;
  betaSummary: string;
  fallbackToStableRoot: string;
  fallbackToBetaRoot: string;
}

const EMPTY_MISSING_SLUGS: readonly string[] = [];

const ChannelMissingSlugsContext = createContext<readonly string[]>(EMPTY_MISSING_SLUGS);
const ChannelSwitcherLabelsContext = createContext<ChannelSwitcherLabels | null>(null);

export function ChannelSwitcherProvider({
  missingTargetSlugs,
  labels,
  children,
}: {
  missingTargetSlugs: readonly string[];
  labels: ChannelSwitcherLabels;
  children: ReactNode;
}) {
  return (
    <ChannelMissingSlugsContext.Provider value={missingTargetSlugs}>
      <ChannelSwitcherLabelsContext.Provider value={labels}>
        {children}
      </ChannelSwitcherLabelsContext.Provider>
    </ChannelMissingSlugsContext.Provider>
  );
}

export interface ChannelSwitcherProps {
  variant?: SwitcherVariant;
  language: Language;
  initialChannel: DocChannel;
  missingTargetSlugs?: readonly string[];
  labels?: ChannelSwitcherLabels;
  hideFallbackNotice?: boolean;
}

interface ChannelAppearance {
  dotClass: string;
  badgeClass: string;
  activeItemClass: string;
  checkClass: string;
}

const CHANNEL_APPEARANCE: Record<DocChannel, ChannelAppearance> = {
  [CHANNEL_STABLE]: {
    dotClass: "bg-[var(--tb-violet)]",
    badgeClass: "border-[var(--tb-border)] bg-[var(--tb-soft)] text-[var(--tb-violet)]",
    activeItemClass: "bg-[var(--tb-soft)] text-[var(--tb-ink)]",
    checkClass: "text-[var(--tb-violet)]",
  },
  [CHANNEL_BETA]: {
    dotClass: "bg-amber-600",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    activeItemClass: "bg-amber-50 text-amber-950",
    checkClass: "text-amber-700",
  },
};

const PANEL_POSITION_BY_VARIANT: Record<SwitcherVariant, string> = {
  [VARIANT_SIDEBAR]: "left-0 right-0 mt-1.5",
  [VARIANT_COMPACT]: "right-0 mt-1.5 w-64 max-w-[calc(100vw-2rem)]",
};

const CONTAINER_CLASS_BY_VARIANT: Record<SwitcherVariant, string> = {
  [VARIANT_SIDEBAR]: "mb-3",
  [VARIANT_COMPACT]: "flex min-w-0 flex-col items-end",
};

const TRIGGER_BASE_CLASS =
  "inline-flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--tb-border)] bg-white text-left text-[var(--tb-ink)] shadow-xs transition-[background-color,border-color,box-shadow] hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

const TRIGGER_SIZE_BY_VARIANT: Record<SwitcherVariant, string> = {
  [VARIANT_SIDEBAR]: "min-h-11 w-full px-3 py-2",
  [VARIANT_COMPACT]: "min-h-11 max-w-full px-2.5 py-2 sm:px-3",
};

const OPTION_BASE_CLASS =
  "flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

/** Renders an accessible Violet V4 dropdown to inspect and switch Stable/Beta docs channels. */
export function ChannelSwitcher({
  language,
  initialChannel,
  missingTargetSlugs,
  labels: labelsProp,
  variant = VARIANT_SIDEBAR,
  hideFallbackNotice = false,
}: ChannelSwitcherProps) {
  const pathname = usePathname() ?? "";
  const contextMissingSlugs = useContext(ChannelMissingSlugsContext);
  const contextLabels = useContext(ChannelSwitcherLabelsContext);
  const resolvedMissingSlugs = missingTargetSlugs ?? contextMissingSlugs;
  const missingSlugSet = useMemo(() => new Set(resolvedMissingSlugs), [resolvedMissingSlugs]);
  const labels = labelsProp ?? contextLabels;
  if (!labels) {
    throw new Error(
      "ChannelSwitcher must be rendered within a ChannelSwitcherProvider or receive a labels prop.",
    );
  }
  const triggerId = useId();
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [openAtPathname, setOpenAtPathname] = useState<string | null>(null);

  const open = openAtPathname !== null && openAtPathname === pathname;
  const closeMenu = useCallback(() => setOpenAtPathname(null), []);
  const toggleMenu = useCallback(() => {
    setOpenAtPathname((current) => (current === pathname ? null : pathname));
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, closeMenu]);

  const focusOptionAt = useCallback((index: number) => {
    const items = containerRef.current?.querySelectorAll<HTMLElement>(OPTION_SELECTOR);
    if (!items || items.length === 0) return;
    const bounded = ((index % items.length) + items.length) % items.length;
    items[bounded]?.focus();
  }, []);

  const handleContainerBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (!open) return;
      const nextTarget = event.relatedTarget as Node | null;
      if (nextTarget && !containerRef.current?.contains(nextTarget)) {
        closeMenu();
      }
    },
    [open, closeMenu],
  );

  const handleTriggerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === KEY_ARROW_DOWN || event.key === KEY_ARROW_UP) {
        event.preventDefault();
        setOpenAtPathname(pathname);
        const targetIndex = event.key === KEY_ARROW_UP ? DOC_CHANNELS.length - 1 : 0;
        requestAnimationFrame(() => focusOptionAt(targetIndex));
        return;
      }
      if (event.key === KEY_ESCAPE && open) {
        event.preventDefault();
        closeMenu();
      }
    },
    [pathname, open, closeMenu, focusOptionAt],
  );

  const handlePanelKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === KEY_ESCAPE) {
        event.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
        return;
      }

      const items = Array.from(
        containerRef.current?.querySelectorAll<HTMLElement>(OPTION_SELECTOR) ?? [],
      );
      if (items.length === 0) return;
      const currentIndex = items.indexOf(document.activeElement as HTMLElement);

      if (event.key === KEY_ARROW_DOWN) {
        event.preventDefault();
        focusOptionAt(currentIndex + 1);
      } else if (event.key === KEY_ARROW_UP) {
        event.preventDefault();
        focusOptionAt(currentIndex - 1);
      } else if (event.key === KEY_HOME) {
        event.preventDefault();
        focusOptionAt(0);
      } else if (event.key === KEY_END) {
        event.preventDefault();
        focusOptionAt(items.length - 1);
      }
    },
    [closeMenu, focusOptionAt],
  );

  const { channel: activeChannel, docSlug } = pathname
    ? extractDocSlugFromPathname(pathname)
    : { channel: initialChannel, docSlug: "" };

  const targets = useMemo(
    () =>
      buildChannelTargetsFromMissingSlugs({
        language,
        activeChannel,
        currentDocSlug: docSlug,
        missingTargetSlugs: missingSlugSet,
      }),
    [language, activeChannel, docSlug, missingSlugSet],
  );

  const inactiveFallbackNote =
    activeChannel === CHANNEL_STABLE
      ? targets[CHANNEL_BETA].isFallback
        ? labels.fallbackToBetaRoot
        : null
      : targets[CHANNEL_STABLE].isFallback
        ? labels.fallbackToStableRoot
        : null;

  const channelMeta: Record<
    DocChannel,
    { title: string; badge: string; summary: string; fallbackNote: string }
  > = {
    [CHANNEL_STABLE]: {
      title: labels.stableTitle,
      badge: labels.stableBadge,
      summary: labels.stableSummary,
      fallbackNote: labels.fallbackToStableRoot,
    },
    [CHANNEL_BETA]: {
      title: labels.betaTitle,
      badge: labels.betaBadge,
      summary: labels.betaSummary,
      fallbackNote: labels.fallbackToBetaRoot,
    },
  };

  const activeMeta = channelMeta[activeChannel];
  const activeAppearance = CHANNEL_APPEARANCE[activeChannel];

  return (
    <div
      ref={containerRef}
      data-channel-switcher=""
      data-channel-variant={variant}
      data-active-channel={activeChannel}
      onBlur={handleContainerBlur}
      className={CONTAINER_CLASS_BY_VARIANT[variant]}
    >
      {variant === VARIANT_SIDEBAR && (
        <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--tb-muted-on-soft)]">
          {labels.switcherLabel}
        </p>
      )}

      <div className="relative max-w-full">
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          data-channel-trigger=""
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={toggleMenu}
          onKeyDown={handleTriggerKeyDown}
          className={`${TRIGGER_BASE_CLASS} ${TRIGGER_SIZE_BY_VARIANT[variant]}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${activeAppearance.dotClass}`}
            />
            <span className="truncate text-xs font-semibold leading-tight text-[var(--tb-ink)]">
              {activeMeta.title}
            </span>{" "}
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${activeAppearance.badgeClass}`}
            >
              {activeMeta.badge}
            </span>
            <span className="sr-only">, {labels.switcherLabel}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 shrink-0 text-[var(--tb-muted)] transition-transform duration-150 ${
              open ? "rotate-180 text-[var(--tb-violet)]" : ""
            }`}
          />
        </button>

        {open && (
          <div
            id={panelId}
            data-channel-menu=""
            onKeyDown={handlePanelKeyDown}
            className={`absolute z-40 rounded-xl border border-[var(--tb-border)] bg-white p-1.5 shadow-lg ${PANEL_POSITION_BY_VARIANT[variant]}`}
          >
            <nav aria-label={labels.switcherLabel} className="flex flex-col gap-1">
              {DOC_CHANNELS.map((channel) => {
                const meta = channelMeta[channel];
                const appearance = CHANNEL_APPEARANCE[channel];
                const isActive = channel === activeChannel;
                const target = targets[channel];
                const itemClass = `${OPTION_BASE_CLASS} ${
                  isActive
                    ? appearance.activeItemClass
                    : "text-[var(--tb-ink)] hover:bg-[var(--tb-soft)]/60"
                }`;

                return (
                  <Link
                    key={channel}
                    href={target.href}
                    data-channel-option={channel}
                    data-channel-fallback={target.isFallback ? "true" : "false"}
                    aria-current={isActive ? "page" : undefined}
                    onClick={(event) => {
                      if (isActive) {
                        event.preventDefault();
                        closeMenu();
                        triggerRef.current?.focus();
                        return;
                      }
                      closeMenu();
                    }}
                    className={itemClass}
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`size-2 shrink-0 rounded-full ${appearance.dotClass}`}
                        />
                        <span className="text-xs font-semibold leading-tight">{meta.title}</span>{" "}
                        <span
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${appearance.badgeClass}`}
                        >
                          {meta.badge}
                        </span>
                      </span>
                      <span className="pl-4 text-[11px] leading-snug text-[var(--tb-muted-on-soft)]">
                        {target.isFallback ? meta.fallbackNote : meta.summary}
                      </span>
                    </span>
                    {isActive && (
                      <Check
                        aria-hidden="true"
                        className={`mt-0.5 size-4 shrink-0 ${appearance.checkClass}`}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {!hideFallbackNotice && inactiveFallbackNote && (
        <p
          data-channel-fallback-notice=""
          className={
            variant === VARIANT_COMPACT
              ? `mt-1.5 max-w-[260px] rounded-lg border px-2.5 py-1 text-right text-[11px] leading-snug ${
                  activeChannel === CHANNEL_BETA
                    ? "border-amber-300/90 bg-amber-50/90 text-amber-950"
                    : "border-[var(--tb-border)] bg-[var(--tb-soft)] text-[var(--tb-muted-on-soft)]"
                }`
              : "mt-1.5 px-1 text-[11px] leading-snug text-[var(--tb-muted-on-soft)]"
          }
        >
          {inactiveFallbackNote}
        </p>
      )}
    </div>
  );
}
