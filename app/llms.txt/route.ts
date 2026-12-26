import { CHANNEL_STABLE } from "@/lib/channels";
import { generateStableLlmsIndex, getMarkdownResponseHeaders } from "@/lib/llms";

export const revalidate = false;

export function GET() {
  return new Response(generateStableLlmsIndex(), {
    status: 200,
    headers: getMarkdownResponseHeaders(CHANNEL_STABLE),
  });
}
