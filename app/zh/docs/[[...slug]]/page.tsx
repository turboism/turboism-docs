import { redirect } from "next/navigation";

export default async function ZhLegacyNestedDocsRedirect({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  redirect(`/zh${slug?.length ? `/${slug.join("/")}` : ""}`);
}
