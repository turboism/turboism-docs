"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { HomeSearch } from "@/components/home-search";
import { useLanguage } from "@/components/language-provider";

const audienceLinks = [
  { key: "use", href: "/use/overview", title: "useTurboismTitle", description: "useTurboismDescription" },
  { key: "plugin", href: "/build-a-plugin/overview", title: "buildPluginTitle", description: "buildPluginDescription" },
] as const;

export default function HomePage() {
  const { language, copy } = useLanguage();

  return (
    <div className="relative overflow-hidden">
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-12 md:px-8 md:py-16">
        <section className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">
            {copy.home.eyebrow}
          </p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900 md:text-4xl">
            {copy.home.title}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-slate-600 md:text-lg">
            {copy.home.description}
          </p>
        </section>

        <HomeSearch />

        <section
          aria-label={copy.home.eyebrow}
          className="grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          {audienceLinks.map((audience) => {
            const href = `/${language}${audience.href}`;
            return (
              <Link
                key={audience.key}
                href={href}
                className="group flex flex-col items-start justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-[border-color,box-shadow] hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <span className="flex flex-col items-start gap-2">
                  <span className="text-xl font-semibold tracking-tight text-slate-900">
                    {copy.home[audience.title]}
                  </span>
                  <span className="text-sm leading-relaxed text-slate-600">
                    {copy.home[audience.description]}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 transition-colors group-hover:text-blue-700">
                  {copy.home.learnMore}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </section>
      </div>
    </div>
  );
}
