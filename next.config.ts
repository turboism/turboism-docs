import type { NextConfig } from "next";
import { createMDX } from "fumadocs-mdx/next";

const nextConfig: NextConfig = {
  basePath: "/docs",
  reactStrictMode: true,
  allowedDevOrigins: ["localhost", "*.trycloudflare.com"],
  outputFileTracingIncludes: {
    "/api/search": [
      "./lib/generated/docs-search-*.json",
      "./lib/generated/sdk-symbols-*.json",
      "./lib/generated/mcp-catalog-*.json",
    ],
  },
  async rewrites() {
    return [
      {
        source: "/sdk/:path*",
        destination: "/api/sdk/:path*",
      },
      {
        source: "/sdk-beta/:path*",
        destination: "/api/sdk-beta/:path*",
      },
      {
        source: "/python-sdk/:path*",
        destination: "/api/python-sdk/:path*",
      },
      {
        source: "/:lang(en|zh|ja|ko).mdx",
        destination: "/llms.mdx/:lang",
      },
      {
        source: "/:lang(en|zh|ja|ko)/:path*.mdx",
        destination: "/llms.mdx/:lang/:path*",
      },
    ];
  },
  async headers() {
    const noindexHeaders = [
      {
        key: "X-Robots-Tag",
        value: "noindex, nofollow",
      },
    ];
    const sdkAssetCacheHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    ];
    const sdkHtmlCacheHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    ];
    return [
      {
        source: "/sdk/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/api/sdk/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/sdk-beta/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/api/sdk-beta/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/python-sdk/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/api/python-sdk/:path+.:ext(css|js)",
        headers: sdkAssetCacheHeaders,
      },
      {
        source: "/sdk/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/api/sdk/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/sdk-beta/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/api/sdk-beta/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/python-sdk/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/api/python-sdk/:path*.html",
        headers: sdkHtmlCacheHeaders,
      },
      {
        source: "/sdk-beta/:path*",
        headers: noindexHeaders,
      },
      {
        source: "/api/sdk-beta/:path*",
        headers: noindexHeaders,
      },
      {
        source: "/python-sdk/:path*",
        headers: noindexHeaders,
      },
      {
        source: "/api/python-sdk/:path*",
        headers: noindexHeaders,
      },
      {
        source: "/:lang(en|zh|ja|ko)/beta.mdx",
        headers: noindexHeaders,
      },
      {
        source: "/:lang(en|zh|ja|ko)/beta/:path*.mdx",
        headers: noindexHeaders,
      },
      {
        source: "/llms.mdx/:lang(en|zh|ja|ko)/beta",
        headers: noindexHeaders,
      },
      {
        source: "/llms.mdx/:lang(en|zh|ja|ko)/beta/:path*",
        headers: noindexHeaders,
      },
      {
        source: "/beta/llms.txt",
        headers: noindexHeaders,
      },
      {
        source: "/beta/llms-full.txt",
        headers: noindexHeaders,
      },
      {
        source: "/beta/mcp-llms.txt",
        headers: noindexHeaders,
      },
    ];
  },
  async redirects() {
    const legacyRequest = {
      type: "host" as const,
      value: "docs.turboism.dev",
    };
    const gatewayRequest = {
      type: "query" as const,
      key: "__turboism_gateway",
      value: "1",
    };
    const legacyConditions = {
      basePath: false as const,
      has: [legacyRequest],
      missing: [gatewayRequest],
      permanent: true,
    };

    return [
      {
        source: "/sdk",
        destination: "/sdk/index.html",
        permanent: true,
      },
      {
        source: "/sdk-beta",
        destination: "/sdk-beta/index.html",
        permanent: true,
      },
      {
        source: "/python-sdk",
        destination: "/python-sdk/index.html",
        permanent: true,
      },
      {
        source: "/api/python-sdk/:path*",
        destination: "/python-sdk/:path*",
        permanent: true,
      },
      {
        source: "/api/sdk-beta/:path*",
        destination: "/sdk-beta/:path*",
        permanent: true,
      },
      {
        source: "/api/sdk/:path*",
        destination: "/sdk/:path*",
        permanent: true,
      },
      {
        source: "/api/sdk/:path*",
        destination: "https://turboism.dev/sdk/:path*",
        ...legacyConditions,
      },
      {
        source: "/docs",
        destination: "https://turboism.dev/docs",
        ...legacyConditions,
      },
      {
        source: "/docs/:path*",
        destination: "https://turboism.dev/docs/:path*",
        ...legacyConditions,
      },
      {
        source: "/:lang(en|zh|ja|ko)/docs",
        destination: "https://turboism.dev/docs/:lang",
        ...legacyConditions,
      },
      {
        source: "/:lang(en|zh|ja|ko)/docs/:path*",
        destination: "https://turboism.dev/docs/:lang/:path*",
        ...legacyConditions,
      },
      {
        source: "/:lang(en|zh|ja|ko)",
        destination: "https://turboism.dev/docs/:lang",
        ...legacyConditions,
      },
      {
        source: "/:lang(en|zh|ja|ko)/:path*",
        destination: "https://turboism.dev/docs/:lang/:path*",
        ...legacyConditions,
      },
      {
        source: "/",
        destination: "https://turboism.dev/docs",
        ...legacyConditions,
      },
      {
        source: "/:path*",
        destination: "https://turboism.dev/docs/:path*",
        ...legacyConditions,
      },
    ];
  },
  turbopack: { root: __dirname },
};

const withMDX = createMDX();

export default withMDX(nextConfig);
