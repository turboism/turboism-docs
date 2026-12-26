import type { DocChannel } from "./channel-routing.mjs";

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
}): boolean;

export function buildOppositeChannelSearchUrl(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  origin?: string;
}): string;

export function probeOppositeChannel(params: {
  api?: string;
  query: string;
  locale?: string;
  targetChannel: DocChannel;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  origin?: string;
}): Promise<OppositeChannelProbeResult>;
