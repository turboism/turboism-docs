import Link from "next/link";
import { ArrowRight, BookOpen, Home } from "lucide-react";
import { DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { OpenSearchButton } from "@/components/open-search-button";
import { CHANNEL_BETA, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import { channelUiLabels } from "@/lib/layout.shared";

interface CrossChannelRecoveryProps {
  language: Language;
  activeChannel: DocChannel;
  targetChannel: DocChannel;
  targetTitle: string;
  targetDescription?: string;
  targetHref: string;
  currentChannelHomeHref: string;
}

/** Renders an inline recovery view when a requested slug exists in the opposite docs channel. */
export function CrossChannelRecovery({
  language,
  activeChannel,
  targetChannel,
  targetTitle,
  targetDescription,
  targetHref,
  currentChannelHomeHref,
}: CrossChannelRecoveryProps) {
  const labels = channelUiLabels[language];
  const isTargetBeta = targetChannel === CHANNEL_BETA;

  const eyebrow = isTargetBeta ? labels.recoveryEyebrowToBeta : labels.recoveryEyebrowToStable;
  const heading = isTargetBeta ? labels.recoveryTitleToBeta : labels.recoveryTitleToStable;
  const body = isTargetBeta ? labels.recoveryBodyToBeta : labels.recoveryBodyToStable;
  const primaryAction = isTargetBeta
    ? labels.recoveryPrimaryToBeta
    : labels.recoveryPrimaryToStable;
  const returnHomeAction =
    activeChannel === CHANNEL_BETA
      ? labels.recoveryReturnBetaHome
      : labels.recoveryReturnStableHome;
  const targetChannelTitle = isTargetBeta ? labels.betaTitle : labels.stableTitle;
  const targetChannelBadge = isTargetBeta ? labels.betaBadge : labels.stableBadge;

  const cardSurfaceClass = isTargetBeta
    ? "border-amber-300/90 bg-amber-50/70"
    : "border-[var(--tb-border)] bg-[var(--tb-soft)]/70";
  const badgeClass = isTargetBeta
    ? "border-amber-300 bg-amber-50 text-amber-950"
    : "border-[var(--tb-border)] bg-[var(--tb-soft)] text-[var(--tb-violet)]";
  const dotClass = isTargetBeta ? "bg-amber-600" : "bg-[var(--tb-violet)]";

  return (
    <section
      data-cross-channel-recovery=""
      data-active-channel={activeChannel}
      data-target-channel={targetChannel}
      className="flex flex-col gap-6 py-2"
    >
      <div className="space-y-3">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${badgeClass}`}
        >
          <span aria-hidden="true" className={`size-2 rounded-full ${dotClass}`} />
          <span>{eyebrow}</span>
        </span>
        <DocsTitle className="text-[var(--tb-ink)]">{heading}</DocsTitle>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--tb-muted-on-soft)]">{body}</p>
      </div>

      <div className={`rounded-2xl border p-5 shadow-xs ${cardSurfaceClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--tb-muted-on-soft)] uppercase">
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span>{labels.recoveryTargetLabel}</span>
          </span>
          <span
            data-target-channel-badge=""
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${badgeClass}`}
          >
            <span>{targetChannelTitle}</span>
            <span>{targetChannelBadge}</span>
          </span>
        </div>

        <p
          data-target-doc-title=""
          className="mt-3 text-lg font-semibold tracking-tight text-[var(--tb-ink)]"
        >
          {targetTitle}
        </p>
        {targetDescription && (
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--tb-muted-on-soft)]">
            {targetDescription}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href={targetHref}
            data-cross-channel-primary-action=""
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--tb-violet)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--tb-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
          >
            <span>{primaryAction}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>

          <Link
            href={currentChannelHomeHref}
            data-cross-channel-home-action=""
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--tb-border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--tb-ink)] shadow-xs transition-colors hover:border-[var(--tb-violet)] hover:bg-[var(--tb-soft)]/60 hover:text-[var(--tb-violet)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)]"
          >
            <Home className="size-4 shrink-0" aria-hidden="true" />
            <span>{returnHomeAction}</span>
          </Link>

          <OpenSearchButton label={labels.recoverySearchAction} />
        </div>
      </div>
    </section>
  );
}
