import { CHANNEL_STABLE } from "@/lib/channels";
import { generateMcpLlmsSummary, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export function GET() {
  return new Response(generateMcpLlmsSummary(CHANNEL_STABLE, "en"), {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_STABLE),
  });
}
