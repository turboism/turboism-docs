import { CHANNEL_BETA } from "@/lib/channels";
import { generateMcpLlmsSummary, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export function GET() {
  return new Response(generateMcpLlmsSummary(CHANNEL_BETA, "en"), {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_BETA),
  });
}
