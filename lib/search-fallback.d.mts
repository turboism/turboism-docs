import type { DocChannel } from "./channel-routing.mjs";
import type { SearchScope } from "./search-scope.mjs";

export const DEFAULT_OPPOSITE_PROBE_DELAY_MS: number;

export interface OppositeChannelProbeResult {
  status: "found" | "empty" | "error" | "aborted";
  targetChannel: DocChannel;
  hitCount: number;
}

export function getOppositeChannel(channel: DocChannel): DocChannel;

export function shouldProbeOppositeChannel(params: {
  open: boolean;
  query: string;
  isLoading: boolean;
  results: unknown;
  error?: unknown;
  activeChannel: string | undefined;
  scope?: SearchScope;
}): boolean;

export function buildOppositeChannelSearchUrl(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  scope?: SearchScope;
  origin?: string;
}): string;

export function probeOppositeChannel(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  scope?: SearchScope;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  origin?: string;
}): Promise<OppositeChannelProbeResult>;
