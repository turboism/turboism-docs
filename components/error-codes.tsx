import type { ReactNode } from "react";
import { ErrorCodesInteractiveClient } from "@/components/error-codes-interactive";
import { CHANNEL_STABLE, type DocChannel } from "@/lib/channels";
import { buildErrorCodesFilterIndex } from "@/lib/error-codes-filter.mjs";
import { getErrorCodesClientStrings } from "@/lib/error-codes-ui-strings.mjs";
import type { Language } from "@/lib/i18n";

interface ErrorCodesInteractiveProps {
  channel?: DocChannel;
  locale?: Language;
  children: ReactNode;
}

export function ErrorCodesInteractive({
  channel = CHANNEL_STABLE,
  locale = "en",
  children,
}: ErrorCodesInteractiveProps) {
  const filterIndex = buildErrorCodesFilterIndex({ channel, locale });
  const strings = getErrorCodesClientStrings(locale);
  return (
    <ErrorCodesInteractiveClient filterIndex={filterIndex} strings={strings}>
      {children}
    </ErrorCodesInteractiveClient>
  );
}
