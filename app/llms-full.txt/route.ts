import { CHANNEL_STABLE } from "@/lib/channels";
import { generateStableLlmsFull, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export async function GET() {
  const body = await generateStableLlmsFull();
  return new Response(body, {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_STABLE),
  });
}
