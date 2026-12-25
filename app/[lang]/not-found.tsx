"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Home } from "lucide-react";
import { docsNotFoundCopy } from "@/components/docs-not-found-copy";
import { useLanguage } from "@/components/language-provider";
import { OpenSearchButton } from "@/components/open-search-button";
import { CHANNEL_BETA, getChannelFromPathname } from "@/lib/channels";

export default function LocaleNotFound() {
  const { language } = useLanguage();
  const pathname = usePathname() ?? "";
  const activeChannel = getChannelFromPathname(pathname);
  const isBeta = activeChannel === CHANNEL_BETA;
  const copy = docsNotFoundCopy[language];

  const currentChannelHomeHref = isBeta ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  const otherChannelHomeHref = isBeta ? `/${language}` : `/${language}/${CHANNEL_BETA}`;
  const currentChannelAction = isBeta ? copy.betaHomeAction : copy.stableHomeAction;
  const otherChannelAction = isBeta ? copy.switchToStableAction : copy.switchToBetaAction;
  const channelBadgeLabel = isBeta ? copy.betaBadgeLabel : copy.stableBadgeLabel;
  const badgeClass = isBeta
    ? "border-amber-300 bg-amber-50 text-amber-950"
    : "border-[var(--tb-border)] bg-[var(--tb-soft)] text-[var(--tb-violet)]";
  const dotClass = isBeta ? "bg-amber-600" : "bg-[var(--tb-violet)]";

  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-localized-not-found=""
      data-active-channel={activeChannel}
      className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-border)] bg-white px-8 py-12 shadow-xs">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <p className="font-mono text-xs font-semibold tracking-widest text-[var(--tb-violet)] uppercase">
            {copy.eyebrow}
          </p>
          <span
            data-not-found-channel-badge=""
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${badgeClass}`}
          >
            <span aria-hidden="true" className={`size-1.5 rounded-full ${dotClass}`} />
            <span>{channelBadgeLabel}</span>
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--tb-ink)]">
          {copy.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--tb-muted-on-soft)]">
          {copy.description}
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={currentChannelHomeHref}
              data-not-found-home-action=""
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
            >
              <Home className="size-4 shrink-0" aria-hidden="true" />
              <span>{currentChannelAction}</span>
            </Link>
            <OpenSearchButton label={copy.searchAction} />
          </div>
          <Link
            href={otherChannelHomeHref}
            data-not-found-switch-channel-action=""
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--tb-muted-on-soft)] transition-colors hover:bg-[var(--tb-soft)]/70 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
          >
            <span>{otherChannelAction}</span>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
