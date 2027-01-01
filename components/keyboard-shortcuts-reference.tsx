import { Fragment } from "react";
import Link from "next/link";
import { AlertCircle, Check, Copy, Link2 } from "lucide-react";
import { KeyboardShortcutsInteractive } from "@/components/keyboard-shortcuts-interactive";
import { CHANNEL_STABLE, resolveDocsLinkHref, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import {
  buildKeyboardShortcutsFilterIndex,
  formatKeycapToken,
  getKeyboardShortcutsClientStrings,
  getKeyboardShortcutsForChannel,
  getLocalizedShortcutText,
  groupKeyboardShortcuts,
  KEYBOARD_SHORTCUT_ENTRIES,
  KEYBOARD_SHORTCUTS_UI_STRINGS,
  type KeyboardShortcutEntry,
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

const KBD_CLASS =
  "inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-fd-border border-b-2 bg-fd-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-fd-foreground shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]";

function PlatformKeycapsList({
  entry,
  platform,
  orSeparator,
  unboundLabel,
}: {
  entry: KeyboardShortcutEntry;
  platform: ShortcutPlatform;
  orSeparator: string;
  unboundLabel: string;
}) {
  const combos = platform === "mac" ? entry.keys.mac : entry.keys.winLinux;
  if (combos.length === 0) {
    return (
      <div data-shortcut-keys={platform} className="flex flex-wrap items-center gap-1.5">
        <span
          data-shortcut-unbound=""
          className="inline-flex items-center rounded-md border border-dashed border-fd-border bg-fd-muted/40 px-2 py-0.5 text-xs text-fd-muted-foreground"
        >
          {unboundLabel}
        </span>
      </div>
    );
  }
  return (
    <div data-shortcut-keys={platform} className="flex flex-wrap items-center gap-1.5">
      {combos.map((combo, comboIdx) => (
        <Fragment key={`${entry.id}-${platform}-${comboIdx}`}>
          {comboIdx > 0 ? (
            <span className="text-[11px] text-fd-muted-foreground">{orSeparator}</span>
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

function ShortcutKeycaps({
  entry,
  orSeparator,
  automaticKeyLabel,
  noDefaultKeyLabel,
}: {
  entry: KeyboardShortcutEntry;
  orSeparator: string;
  automaticKeyLabel: string;
  noDefaultKeyLabel: string;
}) {
  const unboundLabel = entry.kind === "modifier" ? automaticKeyLabel : noDefaultKeyLabel;
  if (entry.keys.winLinux.length === 0 && entry.keys.mac.length === 0) {
    return (
      <span
        data-shortcut-unbound=""
        className="inline-flex items-center rounded-md border border-dashed border-fd-border bg-fd-muted/40 px-2 py-0.5 text-xs text-fd-muted-foreground"
      >
        {unboundLabel}
      </span>
    );
  }

  return (
    <>
      <PlatformKeycapsList
        entry={entry}
        platform="win-linux"
        orSeparator={orSeparator}
        unboundLabel={unboundLabel}
      />
      <PlatformKeycapsList
        entry={entry}
        platform="mac"
        orSeparator={orSeparator}
        unboundLabel={unboundLabel}
      />
    </>
  );
}

export function KeyboardShortcutsReference({
  channel = CHANNEL_STABLE,
  locale = "en",
}: KeyboardShortcutsReferenceProps) {
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale] ?? KEYBOARD_SHORTCUTS_UI_STRINGS.en;
  const channelEntries = getKeyboardShortcutsForChannel(channel, KEYBOARD_SHORTCUT_ENTRIES);
  const groupedEntries = groupKeyboardShortcuts(channelEntries, { channel });
  const filterIndex = buildKeyboardShortcutsFilterIndex(channelEntries, locale);
  const clientStrings = getKeyboardShortcutsClientStrings(locale);

  return (
    <KeyboardShortcutsInteractive filterIndex={filterIndex} strings={clientStrings}>
      <div data-shortcuts-groups="" className="space-y-8 print:space-y-4">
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
                <span
                  data-shortcuts-group-count=""
                  className="text-xs tabular-nums text-fd-muted-foreground"
                >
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
                    const docHref =
                      resolveDocsLinkHref({
                        href: entry.docHref,
                        language: locale,
                        channel,
                        pagePath: "reference/keyboard-shortcuts",
                      }) ?? entry.docHref;
                    const entryTitle = getLocalizedShortcutText(entry.title, locale);
                    const rowAnchor = `shortcut-${entry.id}`;
                    const copyButtonLabel = s.copyLinkLabel(entryTitle);
                    return (
                      <tr
                        key={entry.id}
                        id={rowAnchor}
                        data-shortcut-row={entry.id}
                        data-shortcut-kind={entry.kind}
                        className="group/shortcut-row scroll-m-24 align-top transition-colors hover:bg-fd-muted/20 target:bg-fd-primary/10 target:ring-1 target:ring-inset target:ring-fd-primary/40 data-[shortcut-highlighted=true]:bg-fd-primary/10 data-[shortcut-highlighted=true]:ring-1 data-[shortcut-highlighted=true]:ring-inset data-[shortcut-highlighted=true]:ring-fd-primary/40 print:break-inside-avoid"
                      >
                        <td className="px-3 py-2.5">
                          <div className="space-y-1.5">
                            <ShortcutKeycaps
                              entry={entry}
                              orSeparator={s.orSeparator}
                              automaticKeyLabel={s.automaticKeyLabel}
                              noDefaultKeyLabel={s.noDefaultKeyLabel}
                            />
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
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium leading-snug">{entryTitle}</p>
                            <div className="flex shrink-0 items-center gap-1 print:hidden">
                              <a
                                href={`#${rowAnchor}`}
                                aria-label={s.anchorLinkLabel(entryTitle)}
                                title={s.anchorLinkLabel(entryTitle)}
                                data-shortcut-anchor-link={entry.id}
                                className="inline-flex size-6 items-center justify-center rounded border border-transparent text-fd-muted-foreground opacity-70 transition-colors hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary group-hover/shortcut-row:opacity-100"
                              >
                                <Link2 className="size-3.5" aria-hidden="true" />
                              </a>
                              <button
                                type="button"
                                aria-label={copyButtonLabel}
                                title={copyButtonLabel}
                                data-shortcut-copy-link={entry.id}
                                data-shortcut-title={entryTitle}
                                data-copy-state="idle"
                                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border border-transparent text-fd-muted-foreground opacity-70 transition-colors hover:border-fd-border hover:bg-fd-accent hover:text-fd-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary group-hover/shortcut-row:opacity-100 data-[copy-state=copied]:border-emerald-700/30 data-[copy-state=copied]:bg-emerald-500/10 data-[copy-state=copied]:text-emerald-800 data-[copy-state=copied]:opacity-100 dark:data-[copy-state=copied]:border-emerald-400/30 dark:data-[copy-state=copied]:text-emerald-200 data-[copy-state=error]:border-red-700/30 data-[copy-state=error]:bg-red-500/10 data-[copy-state=error]:text-red-800 data-[copy-state=error]:opacity-100 dark:data-[copy-state=error]:border-red-400/30 dark:data-[copy-state=error]:text-red-200"
                              >
                                <Copy
                                  data-copy-icon="idle"
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <Check
                                  data-copy-icon="copied"
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <AlertCircle
                                  data-copy-icon="error"
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-fd-muted-foreground">
                            {getLocalizedShortcutText(entry.description, locale)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-xs leading-relaxed text-fd-muted-foreground">
                          {getLocalizedShortcutText(entry.context, locale)}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          <Link
                            href={docHref}
                            className="font-medium text-fd-foreground underline decoration-fd-border underline-offset-4 hover:text-fd-primary hover:decoration-fd-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                          >
                            {getLocalizedShortcutText(entry.pluginName, locale)}
                          </Link>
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
    </KeyboardShortcutsInteractive>
  );
}
