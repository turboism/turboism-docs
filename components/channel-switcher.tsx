"use client";

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_CHANNELS,
  buildChannelTarget,
  extractDocSlugFromPathname,
  type DocChannel,
} from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import { channelUiLabels } from "@/lib/layout.shared";

const VARIANT_SIDEBAR = "sidebar";
const VARIANT_COMPACT = "compact";
const VARIANT_HOME = "home";
const MODE_SELECT = "select";
const OPTION_SELECTOR = "[data-channel-option]";

const KEY_ESCAPE = "Escape";
const KEY_ARROW_DOWN = "ArrowDown";
const KEY_ARROW_UP = "ArrowUp";
const KEY_HOME = "Home";
const KEY_END = "End";

type SwitcherVariant = typeof VARIANT_SIDEBAR | typeof VARIANT_COMPACT | typeof VARIANT_HOME;

interface NavigateChannelSwitcherProps {
  mode?: "navigate";
  variant?: SwitcherVariant;
  language: Language;
  initialChannel: DocChannel;
  stableSlugs: string[];
  betaSlugs: string[];
}

interface SelectChannelSwitcherProps {
  mode: typeof MODE_SELECT;
  variant?: SwitcherVariant;
  language: Language;
  activeChannel: DocChannel;
  onSelectChannel: (channel: DocChannel) => void;
}

export type ChannelSwitcherProps =
  | NavigateChannelSwitcherProps
  | SelectChannelSwitcherProps;

interface ChannelAppearance {
  dotClass: string;
  badgeClass: string;
  activeItemClass: string;
  checkClass: string;
}

const CHANNEL_APPEARANCE: Record<DocChannel, ChannelAppearance> = {
  [CHANNEL_STABLE]: {
    dotClass: "bg-[var(--tb-violet)]",
    badgeClass:
      "border-[var(--tb-border)] bg-[var(--tb-soft)] text-[var(--tb-violet)]",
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
  [VARIANT_HOME]: "left-1/2 mt-2 w-72 max-w-[calc(100vw-2rem)] -translate-x-1/2",
};

const CONTAINER_CLASS_BY_VARIANT: Record<SwitcherVariant, string> = {
  [VARIANT_SIDEBAR]: "relative mb-3",
  [VARIANT_COMPACT]: "relative",
  [VARIANT_HOME]: "relative inline-flex flex-col items-center",
};

const TRIGGER_BASE_CLASS =
  "inline-flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--tb-border)] bg-white text-left text-[var(--tb-ink)] shadow-xs transition-[background-color,border-color,box-shadow] hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

const TRIGGER_SIZE_BY_VARIANT: Record<SwitcherVariant, string> = {
  [VARIANT_SIDEBAR]: "min-h-11 w-full px-3 py-2",
  [VARIANT_COMPACT]: "min-h-11 px-3 py-2",
  [VARIANT_HOME]: "min-h-11 px-3.5 py-2",
};

const OPTION_BASE_CLASS =
  "flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]";

/** Renders an accessible Violet V4 dropdown to inspect and switch Stable/Beta docs channels. */
export function ChannelSwitcher(props: ChannelSwitcherProps) {
  const { language, variant = VARIANT_SIDEBAR } = props;
  const pathname = usePathname() ?? "";
  const labels = channelUiLabels[language];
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

  const isSelectMode = props.mode === MODE_SELECT;
  const parsedRoute =
    !isSelectMode && pathname
      ? extractDocSlugFromPathname(pathname)
      : {
          channel: isSelectMode ? props.activeChannel : props.initialChannel,
          docSlug: "",
        };

  const activeChannel: DocChannel = isSelectMode
    ? props.activeChannel
    : parsedRoute.channel;

  const navigationTargets = isSelectMode
    ? null
    : {
        [CHANNEL_STABLE]: buildChannelTarget({
          language,
          targetChannel: CHANNEL_STABLE,
          currentDocSlug: parsedRoute.docSlug,
          targetChannelSlugs: props.stableSlugs,
        }),
        [CHANNEL_BETA]: buildChannelTarget({
          language,
          targetChannel: CHANNEL_BETA,
          currentDocSlug: parsedRoute.docSlug,
          targetChannelSlugs: props.betaSlugs,
        }),
      };

  const inactiveFallbackNote =
    navigationTargets === null
      ? null
      : activeChannel === CHANNEL_STABLE
        ? navigationTargets[CHANNEL_BETA].isFallback
          ? labels.fallbackToBetaRoot
          : null
        : navigationTargets[CHANNEL_STABLE].isFallback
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

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        data-channel-trigger=""
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${labels.switcherLabel}: ${activeMeta.title} ${activeMeta.badge}`}
        onClick={toggleMenu}
        onKeyDown={handleTriggerKeyDown}
        className={`${TRIGGER_BASE_CLASS} ${TRIGGER_SIZE_BY_VARIANT[variant]}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${activeAppearance.dotClass}`}
          />
          {variant === VARIANT_HOME && (
            <span className="hidden text-xs font-medium text-[var(--tb-muted)] sm:inline">
              {labels.switcherLabel}
            </span>
          )}
          <span className="truncate text-xs font-semibold leading-tight text-[var(--tb-ink)]">
            {activeMeta.title}
          </span>
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${activeAppearance.badgeClass}`}
          >
            {activeMeta.badge}
          </span>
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
              const target = navigationTargets?.[channel] ?? null;
              const itemClass = `${OPTION_BASE_CLASS} ${
                isActive
                  ? appearance.activeItemClass
                  : "text-[var(--tb-ink)] hover:bg-[var(--tb-soft)]/60"
              }`;

              const itemBody = (
                <>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ${appearance.dotClass}`}
                      />
                      <span className="text-xs font-semibold leading-tight">
                        {meta.title}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${appearance.badgeClass}`}
                      >
                        {meta.badge}
                      </span>
                    </span>
                    <span className="pl-4 text-[11px] leading-snug text-[var(--tb-muted-on-soft)]">
                      {target?.isFallback ? meta.fallbackNote : meta.summary}
                    </span>
                  </span>
                  {isActive && (
                    <Check
                      aria-hidden="true"
                      className={`mt-0.5 size-4 shrink-0 ${appearance.checkClass}`}
                    />
                  )}
                </>
              );

              if (isSelectMode) {
                return (
                  <button
                    key={channel}
                    type="button"
                    data-channel-option={channel}
                    aria-pressed={isActive}
                    onClick={() => {
                      props.onSelectChannel(channel);
                      closeMenu();
                      triggerRef.current?.focus();
                    }}
                    className={itemClass}
                  >
                    {itemBody}
                  </button>
                );
              }

              return (
                <Link
                  key={channel}
                  href={target?.href ?? `/${language}`}
                  data-channel-option={channel}
                  data-channel-fallback={target?.isFallback ? "true" : "false"}
                  aria-current={isActive ? "page" : undefined}
                  onClick={closeMenu}
                  className={itemClass}
                >
                  {itemBody}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {variant === VARIANT_SIDEBAR && inactiveFallbackNote && (
        <p
          data-channel-fallback-notice=""
          className="mt-1.5 px-1 text-[11px] leading-snug text-[var(--tb-muted-on-soft)]"
        >
          {inactiveFallbackNote}
        </p>
      )}
    </div>
  );
}
