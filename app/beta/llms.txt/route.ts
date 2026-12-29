import { CHANNEL_BETA } from "@/lib/channels";
import { generateLlmsIndex, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export function GET() {
  return new Response(generateLlmsIndex(CHANNEL_BETA, "en"), {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_BETA),
  });
}
