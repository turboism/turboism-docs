import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import type { Language } from "@/lib/i18n";
import { channelUiLabels } from "@/lib/layout.shared";

interface BetaPrereleaseBannerProps {
  language: Language;
  stableHref: string;
  isFallback: boolean;
}

export function BetaPrereleaseBanner({
  language,
  stableHref,
  isFallback,
}: BetaPrereleaseBannerProps) {
  const labels = channelUiLabels[language];
  const actionLabel = isFallback ? labels.prereleaseFallbackAction : labels.prereleaseAction;

  return (
    <aside
      role="note"
      data-beta-prerelease-banner=""
      data-channel-fallback={isFallback ? "true" : "false"}
      aria-label={labels.prereleaseTitle}
      className="mb-4 flex flex-col gap-2 rounded-2xl border border-amber-300/90 bg-amber-50/90 p-4 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-amber-950">{labels.prereleaseTitle}</p>
          <p className="text-xs leading-relaxed text-amber-900">{labels.prereleaseBody}</p>
          {isFallback && (
            <p
              data-beta-fallback-note=""
              className="text-xs font-medium leading-relaxed text-amber-950"
            >
              {labels.fallbackToStableRoot}
            </p>
          )}
        </div>
      </div>
      <Link
        href={stableHref}
        data-channel-fallback={isFallback ? "true" : "false"}
        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-amber-400/80 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-xs transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tb-violet)] sm:self-center"
      >
        <span>{actionLabel}</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </aside>
  );
}
