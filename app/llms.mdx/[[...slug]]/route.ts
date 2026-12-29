import type { NextRequest } from "next/server";
import { parseLlmsMdxSlug } from "@/lib/llms-format.mjs";
import {
  generateLlmsMdxStaticParams,
  getMarkdownResponseHeaders,
  renderDocPageMarkdown,
} from "@/lib/llms";

export const revalidate = false;
export const dynamicParams = false;

export function generateStaticParams() {
  return generateLlmsMdxStaticParams();
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug?: string[] }> },
) {
  const { slug } = await context.params;
  const parsed = parseLlmsMdxSlug(slug);
  if (!parsed) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const markdown = await renderDocPageMarkdown(parsed.channel, parsed.language, parsed.docSlug);
  if (!markdown) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(markdown, {
    status: 200,
    headers: getMarkdownResponseHeaders(parsed.channel),
  });
}
