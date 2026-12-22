import { createFromSource } from "fumadocs-core/search/server";
import { createSearchLocaleMap } from "@/lib/search-tokenizer.mjs";
import { source } from "@/lib/source";

export const { GET } = createFromSource(source, {
  localeMap: createSearchLocaleMap(),
});
