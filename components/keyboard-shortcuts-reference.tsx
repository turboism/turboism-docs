"use client";

import {
  Fragment,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Check, Keyboard, Printer, RotateCcw, Search, X } from "lucide-react";
import { CHANNEL_STABLE, resolveDocsLinkHref, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import {
  detectPlatformFromNavigator,
  filterKeyboardShortcuts,
  formatKeycapToken,
  getKeyboardShortcutsForChannel,
  getLocalizedShortcutText,
  groupKeyboardShortcuts,
  KEYBOARD_SHORTCUT_ENTRIES,
  KEYBOARD_SHORTCUTS_UI_STRINGS,
  SHORTCUT_GROUPS,
  SHORTCUT_KINDS,
  type KeyboardShortcutEntry,
  type ShortcutGroupId,
  type ShortcutKind,
  type ShortcutPlatform,
} from "@/lib/keyboard-shortcuts-data.mjs";

interface KeyboardShortcutsReferenceProps {
  channel?: DocChannel;
  locale?: Language;
}

const KIND_BADGE_CLASS: Record<ShortcutKind, string> = {
  default: "border-sky-700/30 bg-sky-500/10 text-sky-900 dark:border-sky-400/30 dark:text-sky-200",
  modifier:
    "border-violet-700/30 bg-violet-500/10 text-violet-900 dark:border-violet-400/30 dark:text-violet-200",
  bindable:
    "border-amber-700/30 bg-amber-500/10 text-amber-950 dark:border-amber-400/30 dark:text-amber-200",
};

const KIND_CHIP_ACTIVE_CLASS: Record<ShortcutKind, string> = {
  default:
    "border-sky-700/60 bg-sky-500/15 text-sky-950 ring-1 ring-sky-700/30 dark:border-sky-400/60 dark:text-sky-100 dark:ring-sky-400/30",
  modifier:
    "border-violet-700/60 bg-violet-500/15 text-violet-950 ring-1 ring-violet-700/30 dark:border-violet-400/60 dark:text-violet-100 dark:ring-violet-400/30",
  bindable:
    "border-amber-700/60 bg-amber-500/15 text-amber-950 ring-1 ring-amber-700/30 dark:border-amber-400/60 dark:text-amber-100 dark:ring-amber-400/30",
};

const CHIP_INACTIVE_CLASS =
  "border-fd-border bg-fd-background text-fd-muted-foreground hover:border-fd-primary/50 hover:bg-fd-accent/50 hover:text-fd-foreground";

const KBD_CLASS =
  "inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-fd-border border-b-2 bg-fd-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-fd-foreground shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]";

function subscribeNoop() {
  return () => {};
}

function getClientPlatformSnapshot(): ShortcutPlatform {
  if (typeof navigator === "undefined") return "win-linux";
  return detectPlatformFromNavigator(navigator.platform ?? "", navigator.userAgent ?? "");
}

function getServerPlatformSnapshot(): ShortcutPlatform {
  return "win-linux";
}

function ShortcutKeycaps({
  entry,
  platform,
  locale,
}: {
  entry: KeyboardShortcutEntry;
  platform: ShortcutPlatform;
  locale: Language;
}) {
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
  const combos = platform === "mac" ? entry.keys.mac : entry.keys.winLinux;

  if (combos.length === 0) {
    const label = entry.kind === "modifier" ? s.automaticKeyLabel : s.noDefaultKeyLabel;
    return (
      <span
        data-shortcut-unbound=""
        className="inline-flex items-center rounded-md border border-dashed border-fd-border bg-fd-muted/40 px-2 py-0.5 text-xs text-fd-muted-foreground"
      >
        {label}
      </span>
    );
  }

  return (
    <div data-shortcut-keys="" className="flex flex-wrap items-center gap-1.5">
      {combos.map((combo, comboIdx) => (
        <Fragment key={`${entry.id}-${platform}-${comboIdx}`}>
          {comboIdx > 0 ? (
            <span className="text-[11px] text-fd-muted-foreground">{s.orSeparator}</span>
          ) : null}
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            {combo.map((token, tokenIdx) => (
              <Fragment key={`${entry.id}-${platform}-${comboIdx}-${tokenIdx}`}>
                {tokenIdx > 0 ? (
                  <span aria-hidden="true" className="text-[11px] text-fd-muted-foreground">
                    +
                  </span>
                ) : null}
                <kbd className={KBD_CLASS}>{formatKeycapToken(token, platform)}</kbd>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

export function KeyboardShortcutsReference({
  channel = CHANNEL_STABLE,
  locale = "en",
}: KeyboardShortcutsReferenceProps) {
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const detectedPlatform = useSyncExternalStore(
    subscribeNoop,
    getClientPlatformSnapshot,
    getServerPlatformSnapshot,
  );
  const [manualPlatform, setManualPlatform] = useState<ShortcutPlatform | null>(null);
  const platform: ShortcutPlatform = manualPlatform ?? detectedPlatform;

  const [query, setQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<ShortcutGroupId | "all">("all");
  const [selectedKind, setSelectedKind] = useState<ShortcutKind | "all">("all");

  const channelEntries = useMemo(
    () => getKeyboardShortcutsForChannel(channel, KEYBOARD_SHORTCUT_ENTRIES),
    [channel],
  );

  const filteredEntries = useMemo(
    () =>
      filterKeyboardShortcuts(channelEntries, {
        channel,
        query,
        group: selectedGroup,
        kind: selectedKind,
        locale,
      }),
    [channelEntries, channel, query, selectedGroup, selectedKind, locale],
  );

  const groupedEntries = useMemo(
    () => groupKeyboardShortcuts(filteredEntries, { channel }),
    [filteredEntries, channel],
  );

  const groupTotals = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of channelEntries) {
      counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    }
    return counts;
  }, [channelEntries]);

  const visibleGroups = useMemo(
    () => SHORTCUT_GROUPS.filter((group) => (groupTotals.get(group.id) ?? 0) > 0),
    [groupTotals],
  );

  const hasActiveFilter =
    query.trim().length > 0 || selectedGroup !== "all" || selectedKind !== "all";

  const resetFilters = useCallback(() => {
    setQuery("");
    setSelectedGroup("all");
    setSelectedKind("all");
  }, []);

  const handlePrint = useCallback(() => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  const summary = s.summaryText(
    filteredEntries.length,
    channelEntries.length,
    groupedEntries.length,
  );

  return (
    <div
      data-keyboard-shortcuts-reference=""
      data-shortcut-platform={platform}
      className="not-prose my-6 space-y-6"
    >
      {/* Controls panel (hidden when printing) */}
      <div
        role="search"
        aria-label={s.regionLabel}
        data-shortcuts-controls=""
        className="space-y-3 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground print:hidden"
      >
        {/* Top row: platform switcher + search + print/reset */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div
            role="group"
            aria-label={s.platformLabel}
            data-shortcuts-platform-toggle=""
            className="inline-flex shrink-0 items-center rounded-lg border border-fd-border bg-fd-background p-0.5"
          >
            <button
              type="button"
              aria-pressed={platform === "win-linux"}
              data-platform-option="win-linux"
              onClick={() => setManualPlatform("win-linux")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                platform === "win-linux"
                  ? "bg-fd-primary text-fd-primary-foreground"
                  : "text-fd-muted-foreground hover:text-fd-foreground"
              }`}
            >
              <Keyboard className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{s.platformWinLinux}</span>
            </button>
            <button
              type="button"
              aria-pressed={platform === "mac"}
              data-platform-option="mac"
              onClick={() => setManualPlatform("mac")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                platform === "mac"
                  ? "bg-fd-primary text-fd-primary-foreground"
                  : "text-fd-muted-foreground hover:text-fd-foreground"
              }`}
            >
              <span>{s.platformMac}</span>
            </button>
          </div>

          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              {s.searchLabel}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fd-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id={searchInputId}
              type="text"
              inputMode="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={s.searchPlaceholder}
              data-shortcuts-search-input=""
              className="w-full rounded-lg border border-fd-border bg-fd-background py-2 pr-9 pl-9 text-sm text-fd-foreground placeholder:text-fd-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label={s.clearSearchLabel}
                data-shortcuts-clear-query=""
                className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                data-shortcuts-reset=""
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{s.resetLabel}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={handlePrint}
              data-shortcuts-print=""
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              <span>{s.printLabel}</span>
            </button>
          </div>
        </div>

        {/* Workflow group filter chips */}
        <div
          role="group"
          aria-label={s.groupFilterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedGroup === "all"}
            data-group-filter="all"
            onClick={() => setSelectedGroup("all")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              selectedGroup === "all"
                ? "border-fd-primary bg-fd-primary text-fd-primary-foreground"
                : CHIP_INACTIVE_CLASS
            }`}
          >
            <span>{s.allGroupsLabel}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">
              ({channelEntries.length})
            </span>
          </button>
          {visibleGroups.map((group) => {
            const active = selectedGroup === group.id;
            const total = groupTotals.get(group.id) ?? 0;
            return (
              <button
                key={group.id}
                type="button"
                aria-pressed={active}
                data-group-filter={group.id}
                onClick={() => setSelectedGroup(active ? "all" : group.id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                  active
                    ? "border-fd-primary bg-fd-primary text-fd-primary-foreground"
                    : CHIP_INACTIVE_CLASS
                }`}
              >
                <span>{getLocalizedShortcutText(group.label, locale)}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">({total})</span>
              </button>
            );
          })}
        </div>

        {/* Binding kind filter chips */}
        <div
          role="group"
          aria-label={s.kindFilterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedKind === "all"}
            data-kind-filter="all"
            onClick={() => setSelectedKind("all")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
              selectedKind === "all"
                ? "border-fd-foreground/40 bg-fd-accent text-fd-foreground"
                : CHIP_INACTIVE_CLASS
            }`}
          >
            <span>{s.allKindsLabel}</span>
          </button>
          {SHORTCUT_KINDS.map((kind) => {
            const active = selectedKind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                data-kind-filter={kind}
                onClick={() => setSelectedKind(active ? "all" : kind)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary ${
                  active ? KIND_CHIP_ACTIVE_CLASS[kind] : CHIP_INACTIVE_CLASS
                }`}
              >
                {active ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
                <span>{s.kindLabels[kind]}</span>
              </button>
            );
          })}
        </div>

        {platform === "mac" ? (
          <p
            data-shortcuts-mac-note=""
            className="rounded-lg border border-fd-border bg-fd-muted/40 px-3 py-2 text-xs text-fd-muted-foreground"
          >
            {s.platformNoteMac}
          </p>
        ) : null}

        <div
          data-shortcuts-summary=""
          className="flex flex-wrap items-center justify-between gap-2 border-t border-fd-border pt-2.5 text-xs text-fd-muted-foreground"
        >
          <span className="tabular-nums">{summary}</span>
        </div>
      </div>

      {/* Empty state */}
      {groupedEntries.length === 0 ? (
        <div
          data-shortcuts-empty=""
          className="flex flex-col items-start gap-3 rounded-xl border border-fd-border bg-fd-card p-6 text-fd-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fd-foreground">{s.emptyTitle}</p>
            <p className="text-xs text-fd-muted-foreground">{s.emptyDescription}</p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-fd-border bg-fd-background px-3 py-1.5 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{s.resetLabel}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8 print:space-y-4">
          {groupedEntries.map((group) => (
            <section
              key={group.id}
              data-shortcuts-group={group.id}
              aria-labelledby={group.anchor}
              className="space-y-2.5 print:break-inside-avoid-page"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3
                    id={group.anchor}
                    className="scroll-m-24 text-lg font-semibold text-fd-foreground print:text-base"
                  >
                    {getLocalizedShortcutText(group.label, locale)}
                  </h3>
                  <span className="text-xs tabular-nums text-fd-muted-foreground">
                    {group.entries.length}
                  </span>
                </div>
                <p className="text-xs text-fd-muted-foreground">
                  {getLocalizedShortcutText(group.description, locale)}
                </p>
              </div>

              <div
                role="group"
                aria-labelledby={group.anchor}
                tabIndex={0}
                className="overflow-x-auto rounded-lg border border-fd-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary print:overflow-visible"
              >
                <table className="w-full border-collapse text-left text-sm print:text-xs">
                  <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
                    <tr>
                      <th scope="col" className="w-44 px-3 py-2 font-medium">
                        {s.colShortcut}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {s.colAction}
                      </th>
                      <th scope="col" className="w-48 px-3 py-2 font-medium">
                        {s.colContext}
                      </th>
                      <th scope="col" className="w-44 px-3 py-2 font-medium">
                        {s.colPlugin}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fd-border">
                    {group.entries.map((entry) => {
                      const docHref = resolveDocsLinkHref({
                        href: entry.docHref,
                        language: locale,
                        channel,
                        pagePath: "reference/keyboard-shortcuts",
                      });
                      return (
                        <tr
                          key={entry.id}
                          id={`shortcut-${entry.id}`}
                          data-shortcut-row={entry.id}
                          data-shortcut-kind={entry.kind}
                          className="scroll-m-24 align-top transition-colors hover:bg-fd-muted/20 print:break-inside-avoid"
                        >
                          <td className="px-3 py-2.5">
                            <div className="space-y-1.5">
                              <ShortcutKeycaps entry={entry} platform={platform} locale={locale} />
                              <div>
                                <span
                                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${KIND_BADGE_CLASS[entry.kind]}`}
                                >
                                  {s.kindLabels[entry.kind]}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-fd-foreground">
                            <p className="font-medium leading-snug">
                              {getLocalizedShortcutText(entry.title, locale)}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-fd-muted-foreground">
                              {getLocalizedShortcutText(entry.description, locale)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs leading-relaxed text-fd-muted-foreground">
                            {getLocalizedShortcutText(entry.context, locale)}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <a
                              href={docHref}
                              className="font-medium text-fd-foreground underline decoration-fd-border underline-offset-4 hover:text-fd-primary hover:decoration-fd-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                            >
                              {getLocalizedShortcutText(entry.pluginName, locale)}
                            </a>
                            <div className="mt-1 font-mono text-[11px] text-fd-muted-foreground">
                              {entry.pluginId}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {summary}
      </span>
    </div>
  );
}
