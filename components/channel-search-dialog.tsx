"use client";

import { usePathname } from "next/navigation";
import DefaultSearchDialog, {
  type DefaultSearchDialogProps,
} from "fumadocs-ui/components/dialog/search-default";
import { getChannelFromPathname } from "@/lib/channels";

/** Scopes search queries to the active docs channel and exposes a channel tag selector. */
export function ChannelSearchDialog(props: DefaultSearchDialogProps) {
  const pathname = usePathname() ?? "";
  const activeChannel = getChannelFromPathname(pathname);

  return <DefaultSearchDialog key={activeChannel} {...props} defaultTag={activeChannel} />;
}
