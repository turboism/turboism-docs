import { createFromSource } from "fumadocs-core/search/server";
import { createSearchLocaleMap } from "@/lib/search-tokenizer.mjs";
import { betaSource, stableSource } from "@/lib/source";

const stableSearch = createFromSource(stableSource, {
  localeMap: createSearchLocaleMap(),
});

const betaSearch = createFromSource(betaSource, {
  localeMap: createSearchLocaleMap(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedChannel =
    url.searchParams.get("channel") ?? url.searchParams.get("tag");
  const isBeta = requestedChannel === "beta";

  url.searchParams.delete("channel");
  url.searchParams.delete("tag");

  const scopedRequest = new Request(url, {
    method: request.method,
    headers: request.headers,
  });

  return isBeta ? betaSearch.GET(scopedRequest) : stableSearch.GET(scopedRequest);
}
