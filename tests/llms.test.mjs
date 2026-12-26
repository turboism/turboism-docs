import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import {
  LLM_CODING_CONTEXT_SLUG,
  buildLlmsFull,
  buildLlmsIndex,
  cleanProcessedMarkdown,
  formatPageMarkdown,
  parseLlmsMdxSlug,
} from "../lib/llms-format.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const CHANNEL_MANIFEST = JSON.parse(
  readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"),
);

test("parseLlmsMdxSlug parses Stable and Beta root, index, and nested slugs across all locales", () => {
  assert.deepEqual(parseLlmsMdxSlug(["en"]), {
    language: "en",
    channel: CHANNEL_STABLE,
    docSlug: [],
  });
  assert.deepEqual(parseLlmsMdxSlug(["en", "index"]), {
    language: "en",
    channel: CHANNEL_STABLE,
    docSlug: [],
  });
  assert.deepEqual(parseLlmsMdxSlug(["zh", "use", "overview.mdx"]), {
    language: "zh",
    channel: CHANNEL_STABLE,
    docSlug: ["use", "overview"],
  });
  assert.deepEqual(parseLlmsMdxSlug(["ja", "beta"]), {
    language: "ja",
    channel: CHANNEL_BETA,
    docSlug: [],
  });
  assert.deepEqual(parseLlmsMdxSlug(["ja", "beta", "index"]), {
    language: "ja",
    channel: CHANNEL_BETA,
    docSlug: [],
  });
  assert.deepEqual(parseLlmsMdxSlug(["ko", "beta", "build-a-plugin", "manifest"]), {
    language: "ko",
    channel: CHANNEL_BETA,
    docSlug: ["build-a-plugin", "manifest"],
  });
  assert.equal(parseLlmsMdxSlug([]), null);
  assert.equal(parseLlmsMdxSlug(["fr", "use", "overview"]), null);
});

test("cleanProcessedMarkdown strips ESM/JSX wrapper noise while preserving fenced code blocks", () => {
  const input = [
    'import { Callout } from "fumadocs-ui/components/callout";',
    "",
    "<Callout>",
    "Important note.",
    "</Callout>",
    "",
    "```tsx",
    'import { Example } from "./example";',
    "<Callout>Keep inside fence</Callout>",
    "```",
    "",
    "",
    "",
    "Tail paragraph.",
  ].join("\n");

  const cleaned = cleanProcessedMarkdown(input);
  assert.doesNotMatch(cleaned, /^import \{ Callout \}/m);
  assert.doesNotMatch(cleaned, /^<Callout>$/m);
  assert.match(cleaned, /Important note\./);
  assert.match(cleaned, /import \{ Example \} from "\.\/example";/);
  assert.match(cleaned, /<Callout>Keep inside fence<\/Callout>/);
  assert.doesNotMatch(cleaned, /\n{3,}/);
});

test("formatPageMarkdown includes title, description, canonical URL, channel, source path, and body", () => {
  const output = formatPageMarkdown({
    title: "Overview",
    description: "Start here with Turboism.",
    canonicalUrl: "https://turboism.dev/docs/en/use/overview",
    channelLabel: "Stable 0.70.16",
    sourcePath: "content/docs/stable/use/overview.mdx",
    body: "## Getting started\n\nInstall Turboism.",
  });

  assert.match(output, /^# Overview\n/);
  assert.match(output, /> Start here with Turboism\./);
  assert.match(output, /URL: https:\/\/turboism\.dev\/docs\/en\/use\/overview/);
  assert.match(output, /Channel: Stable 0\.70\.16/);
  assert.match(output, /Source: content\/docs\/stable\/use\/overview\.mdx/);
  assert.match(output, /## Getting started/);
});

test("buildLlmsIndex and buildLlmsFull highlight llm-coding-context and exclude Beta disallowed terms", () => {
  const stableMeta = CHANNEL_MANIFEST.channels.stable;
  const pages = [
    {
      slugString: "",
      title: "Turboism Docs",
      description: "Documentation home.",
      markdownUrl: "https://turboism.dev/docs/en/index.mdx",
      formattedMarkdown: "# Turboism Docs\n\nWelcome.",
    },
    {
      slugString: "use/overview",
      title: "Overview",
      description: "Use Turboism.",
      markdownUrl: "https://turboism.dev/docs/en/use/overview.mdx",
      formattedMarkdown: "# Overview\n\nUse Turboism.",
    },
    {
      slugString: LLM_CODING_CONTEXT_SLUG,
      title: "Developing with LLMs",
      description: "A vendor-neutral, copyable development context for using LLMs with Turboism.",
      markdownUrl: "https://turboism.dev/docs/en/build-a-plugin/llm-coding-context.mdx",
      formattedMarkdown: "# Developing with LLMs\n\nCore LLM guidance.",
    },
  ];

  const indexOutput = buildLlmsIndex({
    stableVersion: stableMeta.version,
    cubismRange: stableMeta.cubismRange,
    docsBaseUrl: "https://turboism.dev/docs",
    pages,
  });

  assert.match(indexOutput, /\[llms-full\.txt\]\(https:\/\/turboism\.dev\/docs\/llms-full\.txt\)/);
  assert.match(indexOutput, /## Recommended LLM Development Context/);
  assert.match(
    indexOutput,
    /\[Developing with LLMs\]\(https:\/\/turboism\.dev\/docs\/en\/build-a-plugin\/llm-coding-context\.mdx\)/,
  );

  const fullOutput = buildLlmsFull({
    stableVersion: stableMeta.version,
    cubismRange: stableMeta.cubismRange,
    docsBaseUrl: "https://turboism.dev/docs",
    pages,
  });

  const codingCtxPos = fullOutput.indexOf("# Developing with LLMs");
  const overviewPos = fullOutput.indexOf("# Overview");
  assert.ok(codingCtxPos > 0 && overviewPos > codingCtxPos);

  const combinedLower = `${indexOutput}\n${fullOutput}`.toLowerCase();
  for (const term of stableMeta.disallowedTerms) {
    assert.ok(
      !combinedLower.includes(term.toLowerCase()),
      `Stable llms output must not contain disallowed term "${term}"`,
    );
  }
  for (const prefix of stableMeta.disallowedVersionPrefixes) {
    assert.ok(
      !combinedLower.includes(prefix.toLowerCase()),
      `Stable llms output must not contain disallowed version prefix "${prefix}"`,
    );
  }
});

test("next.config.ts, proxy.ts, and llms route handlers preserve dot-extension bypass and Beta noindex headers", () => {
  const nextConfig = readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  assert.match(nextConfig, /source:\s*"\/:lang\(en\|zh\|ja\|ko\)\.mdx"/);
  assert.match(nextConfig, /source:\s*"\/:lang\(en\|zh\|ja\|ko\)\/:path\*\.mdx"/);
  assert.match(nextConfig, /source:\s*"\/:lang\(en\|zh\|ja\|ko\)\/beta\/:path\*\.mdx"/);
  assert.match(nextConfig, /source:\s*"\/llms\.mdx\/:lang\(en\|zh\|ja\|ko\)\/beta\/:path\*"/);

  const proxy = readFileSync(path.join(REPO_ROOT, "proxy.ts"), "utf8");
  assert.match(proxy, /\.\*\\\\\.\.\*/);

  const llmsHelper = readFileSync(path.join(REPO_ROOT, "lib", "llms.ts"), "utf8");
  assert.match(llmsHelper, /text\/markdown; charset=utf-8/);
  assert.match(llmsHelper, /X-Robots-Tag/);
  assert.match(llmsHelper, /noindex, nofollow/);
});
