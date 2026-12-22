"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  buildChannelTarget,
  extractDocSlugFromPathname,
  type DocChannel,
} from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import { channelUiLabels } from "@/lib/layout.shared";

interface ChannelSwitcherProps {
  language: Language;
  initialChannel: DocChannel;
  stableSlugs: string[];
  betaSlugs: string[];
}

export function ChannelSwitcher({
  language,
  initialChannel,
  stableSlugs,
  betaSlugs,
}: ChannelSwitcherProps) {
  const pathname = usePathname();
  const labels = channelUiLabels[language];

  const parsed = pathname
    ? extractDocSlugFromPathname(pathname)
    : { channel: initialChannel, docSlug: "" };
  const activeChannel = parsed.channel;
  const currentDocSlug = parsed.docSlug;

  const stableTarget = buildChannelTarget({
    language,
    targetChannel: "stable",
    currentDocSlug,
    targetChannelSlugs: stableSlugs,
  });

  const betaTarget = buildChannelTarget({
    language,
    targetChannel: "beta",
    currentDocSlug,
    targetChannelSlugs: betaSlugs,
  });

  const inactiveFallbackNote =
    activeChannel === "stable"
      ? betaTarget.isFallback
        ? labels.fallbackToBetaRoot
        : null
      : stableTarget.isFallback
        ? labels.fallbackToStableRoot
        : null;

  return (
    <div
      data-channel-switcher=""
      data-active-channel={activeChannel}
      className="mb-3 rounded-xl border border-slate-200/80 bg-white/80 p-2 shadow-xs"
    >
      <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {labels.switcherLabel}
      </p>
      <nav
        aria-label={labels.switcherLabel}
        className="grid grid-cols-2 gap-1"
      >
        <Link
          href={stableTarget.href}
          data-channel-option="stable"
          data-channel-fallback={stableTarget.isFallback ? "true" : "false"}
          aria-current={activeChannel === "stable" ? "page" : undefined}
          className={`flex flex-col items-start rounded-lg px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            activeChannel === "stable"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <span className="text-xs font-semibold leading-tight">
            {labels.stableTitle}
          </span>
          <span
            className={`font-mono text-[10px] leading-tight ${
              activeChannel === "stable" ? "text-blue-100" : "text-slate-500"
            }`}
          >
            {labels.stableBadge}
          </span>
        </Link>

        <Link
          href={betaTarget.href}
          data-channel-option="beta"
          data-channel-fallback={betaTarget.isFallback ? "true" : "false"}
          aria-current={activeChannel === "beta" ? "page" : undefined}
          className={`flex flex-col items-start rounded-lg px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            activeChannel === "beta"
              ? "bg-amber-600 text-white shadow-xs"
              : "text-slate-700 hover:bg-amber-50"
          }`}
        >
          <span className="text-xs font-semibold leading-tight">
            {labels.betaTitle}
          </span>
          <span
            className={`font-mono text-[10px] leading-tight ${
              activeChannel === "beta" ? "text-amber-100" : "text-slate-500"
            }`}
          >
            {labels.betaBadge}
          </span>
        </Link>
      </nav>
      {inactiveFallbackNote && (
        <p
          data-channel-fallback-notice=""
          className="mt-1.5 px-1 text-[11px] leading-snug text-slate-500"
        >
          {inactiveFallbackNote}
        </p>
      )}
    </div>
  );
}
