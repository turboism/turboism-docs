import { isLanguage, languages } from "@/lib/i18n";
import { createLocaleSearchServer } from "@/lib/search";

export const revalidate = false;

export function generateStaticParams() {
  return languages.map((lang) => ({ lang }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lang: string }> },
) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    return new Response("Not Found", { status: 404 });
  }
  return createLocaleSearchServer(lang).staticGET();
}
