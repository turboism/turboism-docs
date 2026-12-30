import { redirect } from "next/navigation";

export default async function JaLegacyNestedDocsRedirect({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  redirect(`/ja${slug?.length ? `/${slug.join("/")}` : ""}`);
}
