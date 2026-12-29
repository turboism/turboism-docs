import { CHANNEL_BETA } from "@/lib/channels";
import { generateLlmsFull, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export async function GET() {
  const body = await generateLlmsFull(CHANNEL_BETA, "en");
  return new Response(body, {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_BETA),
  });
}
