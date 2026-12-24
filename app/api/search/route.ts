import { createFromSource } from "fumadocs-core/search/server";
import { createChannelSearchHandler } from "@/lib/search-route.mjs";
import { createSearchLocaleMap } from "@/lib/search-tokenizer.mjs";
import { betaSource, stableSource } from "@/lib/source";

export const GET = createChannelSearchHandler({
  createStableHandler: () =>
    createFromSource(stableSource, {
      localeMap: createSearchLocaleMap(),
    }),
  createBetaHandler: () =>
    createFromSource(betaSource, {
      localeMap: createSearchLocaleMap(),
    }),
});
