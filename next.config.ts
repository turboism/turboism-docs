import type { NextConfig } from "next";
import { createMDX } from "fumadocs-mdx/next";

const nextConfig: NextConfig = {
  basePath: "/docs",
  reactStrictMode: true,
  allowedDevOrigins: ["localhost", "*.trycloudflare.com"],
  async rewrites() {
    return [
      {
        source: "/sdk/:path*",
        destination: "/api/sdk/:path*",
      },
      {
        source: "/python-sdk/:path*",
        destination: "/api/python-sdk/:path*",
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
        source: "/build-a-plugin/graaljs-scripts",
        destination: "/build-a-plugin/python-sdk",
        permanent: true,
      },
      {
        source: "/:lang(en|zh|ja|ko)/build-a-plugin/graaljs-scripts",
        destination: "/:lang/build-a-plugin/python-sdk",
        permanent: true,
      },
      {
        source: "/build-a-plugin/graaljs-scripts",
        destination: "/build-a-plugin/python-sdk",
        permanent: true,
      },
      {
        source: "/:lang(en|zh|ja|ko)/build-a-plugin/graaljs-scripts",
        destination: "/:lang/build-a-plugin/python-sdk",
        permanent: true,
      },
      {
        source: "/sdk",
        destination: "/sdk/index.html",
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
