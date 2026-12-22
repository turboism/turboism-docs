"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { CHANNEL_STABLE, type DocChannel } from "@/lib/channels";

interface DocsChannelContextValue {
  homeChannel: DocChannel;
  setHomeChannel: (channel: DocChannel) => void;
}

const DocsChannelContext = createContext<DocsChannelContextValue>({
  homeChannel: CHANNEL_STABLE,
  setHomeChannel: () => {},
});

/** Shares the selected docs home channel with sibling widgets such as search. */
export function DocsChannelProvider({ children }: { children: ReactNode }) {
  const [homeChannel, setHomeChannel] = useState<DocChannel>(CHANNEL_STABLE);
  const value = useMemo(
    () => ({ homeChannel, setHomeChannel }),
    [homeChannel],
  );

  return (
    <DocsChannelContext.Provider value={value}>
      {children}
    </DocsChannelContext.Provider>
  );
}

/** Reads the selected docs home channel and updater from context. */
export function useDocsChannel() {
  return useContext(DocsChannelContext);
}
