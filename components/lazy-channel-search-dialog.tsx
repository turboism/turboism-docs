"use client";

import dynamic from "next/dynamic";
import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default";

const DynamicChannelSearchDialog = dynamic<DefaultSearchDialogProps>(
  () => import("@/components/channel-search-dialog").then((mod) => mod.ChannelSearchDialog),
  { ssr: false },
);

/** Lazily loads the channel-scoped search dialog on demand when search is opened. */
export function LazyChannelSearchDialog(props: DefaultSearchDialogProps) {
  return <DynamicChannelSearchDialog {...props} />;
}
