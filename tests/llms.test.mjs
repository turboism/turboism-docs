import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "../lib/channel-routing.mjs";
import {
  COMPATIBILITY_UI_STRINGS as SHARED_COMPATIBILITY_UI_STRINGS,
  formatCoveragePercent as sharedFormatCoveragePercent,
  getCompatibilityCoverageSummary,
  getCompatibilityData as sharedGetCompatibilityData,
  getInlineListSeparator,
  getReleaseChannelName as sharedGetReleaseChannelName,
  normalizeLocale as sharedNormalizeLocale,
  resolvePartialFeatureParts as sharedResolvePartialFeatureParts,
} from "../lib/compatibility-shared.mjs";
import {
  COMPATIBILITY_UI_STRINGS,
  SUPPORTED_LLMS_COMPONENTS,
  formatCoveragePercent,
  getCompatibilityData,
  getReleaseChannelName,
  normalizeLocale,
  renderCustomMdxComponent,
  resolvePartialFeatureParts,
} from "../lib/llms-components.mjs";
import {
  LLM_CODING_CONTEXT_SLUG,
  buildLlmsFull,
  buildLlmsIndex,
  buildLlmsMdxStaticParams,
  cleanProcessedMarkdown,
  formatPageMarkdown,
  parseLlmsMdxSlug,
} from "../lib/llms-format.mjs";
import { buildPageMarkdownPath } from "../lib/page-actions.mjs";
import { findDisallowedChannelTerms } from "../scripts/docs-guards.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const CHANNEL_MANIFEST = JSON.parse(
  readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"),
);
const NON_LOCALIZED_ROOT_SEGMENTS = new Set(["sdk", "sdk-beta", "python-sdk", "api", "_next"]);
const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);

function collectMdxFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMdxFiles(fullPath));
    } else if (entry.name.endsWith(".mdx")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripFrontmatter(rawText) {
  const normalized = rawText.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return normalized;
  const endIndex = normalized.indexOf("\n---\n", 4);
  if (endIndex === -1) return normalized;
  return normalized.slice(endIndex + 5);
}

function inferLanguageFromFilename(filePath) {
  const match = filePath.match(/\.(zh|ja|ko)\.mdx$/);
  return match ? match[1] : "en";
}

function stripInlineCode(line) {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (line[i] === "`") {
      let ticks = 0;
      while (i + ticks < line.length && line[i + ticks] === "`") ticks++;
      let j = i + ticks;
      let closed = false;
      while (j < line.length) {
        if (line[j] === "`") {
          let run = 0;
          while (j + run < line.length && line[j + run] === "`") run++;
          if (run === ticks) {
            i = j + run;
            closed = true;
            break;
          }
          j += run;
        } else {
          j++;
        }
      }
      if (!closed) {
        out += line.slice(i, i + ticks);
        i += ticks;
      }
    } else {
      out += line[i];
      i++;
    }
  }
  return out;
}

function findUnexpandedCustomJsxTags(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const findings = [];
  let fenceChar = null;
  let fenceLength = 0;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (fenceChar !== null) {
      const closeMatch = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }

    const openMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (openMatch) {
      fenceChar = openMatch[1][0];
      fenceLength = openMatch[1].length;
      continue;
    }

    const withoutInlineCode = stripInlineCode(line);
    for (const match of withoutInlineCode.matchAll(/<\/?([A-Z][A-Za-z0-9]*)(?:\s[^>]*)?\/?>/g)) {
      findings.push({ line: idx + 1, tag: match[0] });
    }
  }

  return findings;
}

function collectMarkdownLinksOutsideCode(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const links = [];
  let fenceChar = null;
  let fenceLength = 0;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (fenceChar !== null) {
      const closeMatch = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }

    const openMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (openMatch) {
      fenceChar = openMatch[1][0];
      fenceLength = openMatch[1].length;
      continue;
    }

    const withoutInlineCode = stripInlineCode(line);
    for (const match of withoutInlineCode.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)) {
      links.push({ line: idx + 1, href: match[1] });
    }
  }

  return links;
}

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

test("real Stable MDX llms.txt and llms-full.txt obey docs-channels.json disallowedTerms and exclude Beta error codes", () => {
  const stableMeta = CHANNEL_MANIFEST.channels.stable;
  const stableRoot = path.join(REPO_ROOT, stableMeta.contentDir);
  const enFiles = collectMdxFiles(stableRoot).filter((filePath) => {
    const base = path.basename(filePath);
    return !/\.(?:zh|ja|ko)\.mdx$/.test(base);
  });
  assert.ok(enFiles.length > 0, "Expected real English Stable MDX files");

  const pages = enFiles.map((filePath) => {
    const rel = path.relative(stableRoot, filePath).replaceAll("\\", "/");
    const slugString =
      rel === "index.mdx" ? "" : rel.replace(/\/index\.mdx$/, "").replace(/\.mdx$/, "");
    const raw = readFileSync(filePath, "utf8");
    const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    const frontmatter = fmMatch ? fmMatch[1] : "";
    const body = fmMatch ? fmMatch[2] : raw;
    const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
    const descMatch = frontmatter.match(/^description:\s*(.+)$/m);
    const title = titleMatch ? titleMatch[1].trim().replace(/^["']|["']$/g, "") : slugString;
    const description = descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, "") : "";
    const markdownPath = buildPageMarkdownPath({
      language: "en",
      channel: CHANNEL_STABLE,
      docSlug: slugString ? slugString.split("/") : [],
    });
    const formattedMarkdown = formatPageMarkdown({
      title,
      description,
      canonicalUrl: `https://turboism.dev/docs/en${slugString ? `/${slugString}` : ""}`,
      channelLabel: stableMeta.label,
      sourcePath: `content/docs/stable/${rel}`,
      body,
      channel: CHANNEL_STABLE,
      language: "en",
      pagePath: rel,
    });
    return {
      slugString,
      title,
      description,
      markdownUrl: `https://turboism.dev/docs${markdownPath}`,
      formattedMarkdown,
    };
  });

  const indexOutput = buildLlmsIndex({
    stableVersion: stableMeta.version,
    cubismRange: stableMeta.cubismRange,
    docsBaseUrl: "https://turboism.dev/docs",
    pages,
  });
  const fullOutput = buildLlmsFull({
    stableVersion: stableMeta.version,
    cubismRange: stableMeta.cubismRange,
    docsBaseUrl: "https://turboism.dev/docs",
    pages,
  });

  const combined = `${indexOutput}\n${fullOutput}`;
  const disallowedHits = findDisallowedChannelTerms(combined, stableMeta.disallowedTerms, {
    channelId: "stable",
  });
  assert.deepEqual(
    disallowedHits,
    [],
    `Real Stable llms output must not contain disallowedTerms, found: ${JSON.stringify(disallowedHits)}`,
  );
  assert.doesNotMatch(combined, /PYTHON_[A-Z0-9_]+/);
  assert.doesNotMatch(combined, /PythonInterpreterPreflight/);
  assert.doesNotMatch(combined, /ShellResultLocalizer/);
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

  const seoConfig = readFileSync(path.join(REPO_ROOT, "lib", "seo.ts"), "utf8");
  assert.match(seoConfig, /\$\{DOCS_BASE_PATH\}\/llms\.mdx\/\*\/beta/);
  assert.match(seoConfig, /\$\{DOCS_BASE_PATH\}\/\*\/beta\.mdx/);
  assert.match(seoConfig, /\$\{DOCS_BASE_PATH\}\/\*\/beta\/\*\.mdx/);
  assert.match(seoConfig, /\$\{DOCS_BASE_PATH\}\/python-sdk/);
  assert.match(seoConfig, /\$\{DOCS_BASE_PATH\}\/api\/python-sdk/);
});

test("renderCustomMdxComponent expands all 12 registered components across channels and locales", () => {
  assert.equal(SUPPORTED_LLMS_COMPONENTS.length, 12);

  const stableData = getCompatibilityData(CHANNEL_STABLE);
  const betaData = getCompatibilityData(CHANNEL_BETA);

  const currentStable = renderCustomMdxComponent(
    "CompatibilityCurrentVersion",
    {},
    { channel: CHANNEL_STABLE, language: "en" },
  );
  assert.equal(currentStable?.rendered, `\`${stableData.releases[0].version}\``);

  const currentBeta = renderCustomMdxComponent(
    "CompatibilityCurrentVersion",
    {},
    { channel: CHANNEL_BETA, language: "en" },
  );
  assert.equal(currentBeta?.rendered, `\`${betaData.releases[0].version}\``);

  const reviewed = renderCustomMdxComponent(
    "CompatibilityReviewedRange",
    {},
    { channel: CHANNEL_STABLE, language: "en" },
  );
  assert.equal(reviewed?.rendered, `\`${stableData.reviewedRange}\``);

  const minorLine = renderCustomMdxComponent(
    "CompatibilityMinorLineRange",
    { line: "5.3.x" },
    { channel: CHANNEL_STABLE, language: "en" },
  );
  assert.equal(minorLine?.rendered, "`5.3.00–5.3.05`");

  for (const locale of DOC_LANGUAGES) {
    const noticeBeta = renderCustomMdxComponent(
      "SdkApiChannelNotice",
      { locale },
      { channel: CHANNEL_BETA, language: locale },
    );
    assert.ok(noticeBeta?.rendered.startsWith("> "));
    assert.match(noticeBeta.rendered, /\/docs\/sdk-beta\/index\.html/);
    assert.match(noticeBeta.rendered, /\/docs\/python-sdk\/index\.html/);
    assert.match(noticeBeta.rendered, /\/docs\/sdk\/index\.html/);

    const noticeStable = renderCustomMdxComponent(
      "SdkApiChannelNotice",
      { locale },
      { channel: CHANNEL_STABLE, language: locale },
    );
    assert.equal(noticeStable?.rendered, "");
  }

  const bundledPlugins = renderCustomMdxComponent(
    "CompatibilityPluginTable",
    { locale: "en" },
    { channel: CHANNEL_STABLE, language: "en" },
  );
  const allPlugins = renderCustomMdxComponent(
    "CompatibilityPluginTable",
    { locale: "en", includeUnbundled: true },
    { channel: CHANNEL_STABLE, language: "en" },
  );
  assert.ok(bundledPlugins && allPlugins);
  assert.ok(allPlugins.rendered.length > bundledPlugins.rendered.length);
});

test("cleanProcessedMarkdown expands components and rewrites Beta links while preserving code blocks and inline code", () => {
  const input = [
    "Turboism <CompatibilityCurrentVersion /> supports <CompatibilityReviewedRange />.",
    "",
    '<SdkApiChannelNotice locale="en" />',
    "",
    "See [Manifest](/docs/build-a-plugin/manifest#strict-jar), [`PluginManifest`](/docs/build-a-plugin/manifest), [Sibling](./next-step), [Parent](../reference/sdk-api), [Stable Opt-Out](/docs/stable/use/overview), [Beta Javadoc](/docs/sdk-beta/index.html), [Python SDK](/docs/python-sdk/index.html), and [External](https://turboism.dev/download).",
    "",
    "Inline code keeps `<CompatibilityCurrentVersion />` and `[Manifest](/docs/build-a-plugin/manifest)` verbatim.",
    "",
    "```mdx",
    '<CompatibilityPluginTable locale="en" />',
    "[Manifest](/docs/build-a-plugin/manifest)",
    "```",
    "",
    "~~~mdx",
    '<SdkApiChannelNotice locale="zh" />',
    "[Setup](./setup)",
    "~~~",
  ].join("\n");

  const betaOutput = cleanProcessedMarkdown(input, {
    channel: CHANNEL_BETA,
    language: "zh",
    pagePath: "build-a-plugin/first-plugin/setup.zh.mdx",
  });

  const betaVersion = CHANNEL_MANIFEST.channels.beta.version;
  assert.ok(betaOutput.includes(`Turboism \`${betaVersion}\` supports`));
  assert.match(betaOutput, /^> This Beta channel tracks/m);
  assert.ok(betaOutput.includes("[Manifest](/docs/zh/beta/build-a-plugin/manifest#strict-jar)"));
  assert.ok(betaOutput.includes("[`PluginManifest`](/docs/zh/beta/build-a-plugin/manifest)"));
  assert.ok(betaOutput.includes("[Sibling](/docs/zh/beta/build-a-plugin/first-plugin/next-step)"));
  assert.ok(betaOutput.includes("[Parent](/docs/zh/beta/build-a-plugin/reference/sdk-api)"));
  assert.ok(betaOutput.includes("[Stable Opt-Out](/docs/zh/use/overview)"));
  assert.ok(betaOutput.includes("[Beta Javadoc](/docs/sdk-beta/index.html)"));
  assert.ok(betaOutput.includes("[Python SDK](/docs/python-sdk/index.html)"));
  assert.ok(betaOutput.includes("[External](https://turboism.dev/download)"));
  assert.ok(
    betaOutput.includes(
      "Inline code keeps `<CompatibilityCurrentVersion />` and `[Manifest](/docs/build-a-plugin/manifest)` verbatim.",
    ),
  );
  assert.ok(betaOutput.includes('<CompatibilityPluginTable locale="en" />'));
  assert.ok(betaOutput.includes("[Manifest](/docs/build-a-plugin/manifest)"));
  assert.ok(betaOutput.includes('<SdkApiChannelNotice locale="zh" />'));
  assert.ok(betaOutput.includes("[Setup](./setup)"));

  const stableOutput = cleanProcessedMarkdown('<SdkApiChannelNotice locale="en" />\n\nBody.', {
    channel: CHANNEL_STABLE,
    language: "en",
    pagePath: "reference/sdk-api.mdx",
  });
  assert.equal(stableOutput, "Body.");
});

test("real Stable and Beta documentation trees expand all custom JSX components with zero residual tags", () => {
  const channelsToScan = [
    { channel: CHANNEL_STABLE, rootDir: path.join(REPO_ROOT, "content", "docs", "stable") },
    {
      channel: CHANNEL_BETA,
      rootDir: path.join(REPO_ROOT, "content", "docs", ".channels", "beta"),
    },
  ];

  const residualJsxFailures = [];
  const stableExpandedCompatBodies = [];

  for (const { channel, rootDir } of channelsToScan) {
    const files = collectMdxFiles(rootDir);
    assert.ok(files.length > 0, `Expected .mdx files under ${rootDir}`);

    for (const filePath of files) {
      const relativePagePath = path.relative(rootDir, filePath).replaceAll(path.sep, "/");
      const language = inferLanguageFromFilename(relativePagePath);
      const rawBody = stripFrontmatter(readFileSync(filePath, "utf8"));
      const cleaned = cleanProcessedMarkdown(rawBody, {
        channel,
        language,
        pagePath: relativePagePath,
      });

      if (
        channel === CHANNEL_STABLE &&
        (relativePagePath.startsWith("use/compatibility") ||
          relativePagePath.startsWith("reference/compatibility-matrix"))
      ) {
        stableExpandedCompatBodies.push(cleaned);
      }

      const findings = findUnexpandedCustomJsxTags(cleaned);
      for (const finding of findings) {
        residualJsxFailures.push(
          `${channel}:${relativePagePath}:${finding.line} -> ${finding.tag}`,
        );
      }
    }
  }

  assert.deepEqual(
    residualJsxFailures,
    [],
    `Found unexpanded custom JSX tags in exported Markdown:\n${residualJsxFailures.join("\n")}`,
  );

  // Verify Stable expanded compatibility outputs obey docs-channels.json disallowedTerms & prefixes
  const stableMeta = CHANNEL_MANIFEST.channels.stable;
  const combinedStableCompatLower = stableExpandedCompatBodies.join("\n\n").toLowerCase();
  for (const term of stableMeta.disallowedTerms) {
    assert.ok(
      !combinedStableCompatLower.includes(term.toLowerCase()),
      `Expanded Stable compatibility docs must not leak disallowed term "${term}"`,
    );
  }
  for (const prefix of stableMeta.disallowedVersionPrefixes) {
    assert.ok(
      !combinedStableCompatLower.includes(prefix.toLowerCase()),
      `Expanded Stable compatibility docs must not leak disallowed version prefix "${prefix}"`,
    );
  }
});

test("compatibility and Beta SDK API pages render complete table rows and channel notices across all locales", () => {
  const stableData = getCompatibilityData(CHANNEL_STABLE);
  const betaData = getCompatibilityData(CHANNEL_BETA);
  const stableBundled = stableData.plugins.filter((p) => p.bundled);
  const betaBundled = betaData.plugins.filter((p) => p.bundled);

  for (const locale of DOC_LANGUAGES) {
    const suffix = locale === "en" ? ".mdx" : `.${locale}.mdx`;

    for (const [channel, rootDir, expectedBundled, expectedData] of [
      [
        CHANNEL_STABLE,
        path.join(REPO_ROOT, "content", "docs", "stable"),
        stableBundled,
        stableData,
      ],
      [
        CHANNEL_BETA,
        path.join(REPO_ROOT, "content", "docs", ".channels", "beta"),
        betaBundled,
        betaData,
      ],
    ]) {
      const compatPath = `use/compatibility${suffix}`;
      const compatBody = stripFrontmatter(readFileSync(path.join(rootDir, compatPath), "utf8"));
      const compatRendered = cleanProcessedMarkdown(compatBody, {
        channel,
        language: locale,
        pagePath: compatPath,
      });

      assert.ok(
        compatRendered.includes(`\`${expectedData.releases[0].version}\``),
        `${channel}:${compatPath} should include current release version`,
      );
      for (const plugin of expectedBundled) {
        assert.ok(
          compatRendered.includes(`| ${plugin.name} |`),
          `${channel}:${compatPath} should include bundled plugin "${plugin.name}"`,
        );
      }

      const matrixPath = `reference/compatibility-matrix${suffix}`;
      const matrixBody = stripFrontmatter(readFileSync(path.join(rootDir, matrixPath), "utf8"));
      const matrixRendered = cleanProcessedMarkdown(matrixBody, {
        channel,
        language: locale,
        pagePath: matrixPath,
      });

      assert.ok(
        matrixRendered.includes(`\`${expectedData.reviewedRange}\``),
        `${channel}:${matrixPath} should include reviewed Cubism range`,
      );
      assert.ok(
        matrixRendered.includes(`| \`${expectedData.restrictedCapabilities[0].id}\` |`),
        `${channel}:${matrixPath} should include restricted capability table rows`,
      );
    }

    const betaSdkPath = `reference/sdk-api${suffix}`;
    const betaSdkBody = stripFrontmatter(
      readFileSync(
        path.join(REPO_ROOT, "content", "docs", ".channels", "beta", betaSdkPath),
        "utf8",
      ),
    );
    const betaSdkRendered = cleanProcessedMarkdown(betaSdkBody, {
      channel: CHANNEL_BETA,
      language: locale,
      pagePath: betaSdkPath,
    });
    assert.ok(
      betaSdkRendered.includes(`Beta \`${CHANNEL_MANIFEST.channels.beta.sdkVersion}\``),
      `beta:${betaSdkPath} should expand SdkApiChannelNotice with Beta SDK version`,
    );
    assert.ok(
      betaSdkRendered.includes("/docs/sdk-beta/index.html"),
      `beta:${betaSdkPath} should include Beta Javadoc link in notice`,
    );
    assert.ok(
      betaSdkRendered.includes("/docs/python-sdk/index.html"),
      `beta:${betaSdkPath} should include Python SDK link in notice`,
    );
  }
});

test("real Beta documentation tree has zero unrewritten Stable internal links after Markdown export", () => {
  const betaRoot = path.join(REPO_ROOT, "content", "docs", ".channels", "beta");
  const files = collectMdxFiles(betaRoot);
  const leakyLinks = [];

  for (const filePath of files) {
    const relativePagePath = path.relative(betaRoot, filePath).replaceAll(path.sep, "/");
    const language = inferLanguageFromFilename(relativePagePath);
    const rawBody = stripFrontmatter(readFileSync(filePath, "utf8"));

    // Collect explicit cross-channel /docs/stable/... opt-outs and already-localized /docs/<lang>/... links in source
    const rawLinks = collectMarkdownLinksOutsideCode(rawBody).map((entry) => entry.href);
    const explicitStableTargets = new Set(
      rawLinks
        .filter((href) => /^\/docs\/stable(?:\/|\?|#|$)/.test(href))
        .map((href) => {
          const rest = href.slice("/docs/stable".length);
          return rest ? `/docs/${language}${rest}` : `/docs/${language}`;
        }),
    );
    const explicitLocalizedTargets = new Set(
      rawLinks.filter((href) => {
        if (!href.startsWith("/docs/")) return false;
        const firstSeg = href.slice("/docs/".length).split(/[/?#]/)[0];
        return DOC_LANGUAGE_SET.has(firstSeg);
      }),
    );

    const cleaned = cleanProcessedMarkdown(rawBody, {
      channel: CHANNEL_BETA,
      language,
      pagePath: relativePagePath,
    });

    for (const { line, href } of collectMarkdownLinksOutsideCode(cleaned)) {
      if (href.startsWith("./") || href.startsWith("../")) {
        leakyLinks.push(`beta:${relativePagePath}:${line} unresolved relative link -> ${href}`);
        continue;
      }
      if (!href.startsWith("/docs")) continue;

      const pathname = href.split(/[?#]/)[0];
      const stripped = pathname.slice("/docs".length);
      const segments = stripped.split("/").filter(Boolean);
      const firstSegment = segments[0] ?? "";

      if (NON_LOCALIZED_ROOT_SEGMENTS.has(firstSegment) || stripped.includes(".")) {
        continue;
      }
      if (explicitStableTargets.has(href) || explicitLocalizedTargets.has(href)) {
        continue;
      }
      if (firstSegment === language && segments[1] === CHANNEL_BETA) {
        continue;
      }

      leakyLinks.push(`beta:${relativePagePath}:${line} -> ${href}`);
    }
  }

  assert.deepEqual(
    leakyLinks,
    [],
    `Found Beta links that fall back to Stable or remain unrewritten:\n${leakyLinks.join("\n")}`,
  );
});

test("compatibility-shared.mjs serves as the single source of truth for copy, formatting, and coverage stats", () => {
  assert.equal(COMPATIBILITY_UI_STRINGS, SHARED_COMPATIBILITY_UI_STRINGS);
  assert.equal(normalizeLocale, sharedNormalizeLocale);
  assert.equal(getCompatibilityData, sharedGetCompatibilityData);
  assert.equal(getReleaseChannelName, sharedGetReleaseChannelName);
  assert.equal(formatCoveragePercent, sharedFormatCoveragePercent);
  assert.equal(resolvePartialFeatureParts, sharedResolvePartialFeatureParts);

  assert.equal(normalizeLocale("zh"), "zh");
  assert.equal(normalizeLocale("ja"), "ja");
  assert.equal(normalizeLocale("ko"), "ko");
  assert.equal(normalizeLocale("fr"), "en");
  assert.equal(normalizeLocale(undefined), "en");

  assert.equal(getReleaseChannelName("stable"), "Stable");
  assert.equal(getReleaseChannelName("beta"), "Beta");
  assert.equal(getReleaseChannelName("nightly"), "Nightly");

  assert.equal(formatCoveragePercent(0, 0), "0%");
  assert.equal(formatCoveragePercent(10, 10), "100%");
  assert.equal(formatCoveragePercent(3, 4), "75.0%");

  assert.equal(getInlineListSeparator(0, 3, "en"), "");
  assert.equal(getInlineListSeparator(1, 2, "en"), " and ");
  assert.equal(getInlineListSeparator(1, 3, "en"), ", ");
  assert.equal(getInlineListSeparator(2, 3, "en"), ", and ");
  assert.equal(getInlineListSeparator(1, 3, "zh"), "、");
  assert.equal(getInlineListSeparator(1, 3, "ja"), "、");
  assert.equal(getInlineListSeparator(1, 3, "ko"), ", ");

  const stableData = getCompatibilityData(CHANNEL_STABLE);
  const summary = getCompatibilityCoverageSummary(stableData);
  assert.equal(summary.totalGroups, stableData.capabilityGroups.length);
  assert.equal(summary.totalCapabilities, stableData.minorLines[0].totalCapabilities);
  assert.equal(summary.reviewedCount, stableData.reviewedVersions.length);
  assert.equal(
    summary.alwaysAdmittedCapabilities,
    summary.totalCapabilities - stableData.restrictedCapabilities.length,
  );
  assert.equal(summary.alwaysFullGroups + summary.floorGatedGroups, summary.totalGroups);
  assert.deepEqual(
    summary.linesNewestFirst.map((line) => line.line),
    [...stableData.minorLines].reverse().map((line) => line.line),
  );

  const sampleNote = stableData.plugins
    .flatMap((plugin) => plugin.partialFeatures)
    .find((feature) => feature.boundaryPrefix && feature.officialSource);
  assert.ok(sampleNote);
  for (const locale of DOC_LANGUAGES) {
    const parts = resolvePartialFeatureParts(sampleNote, locale);
    assert.equal(parts.label, sampleNote.label[locale]);
    assert.equal(parts.range, sampleNote.range);
    assert.equal(parts.suffixUrl, sampleNote.officialSource.urls[locale]);
    assert.ok(parts.suffixText);
  }
});

test("buildLlmsMdxStaticParams expands root aliases, deduplicates entries, and filters unsupported locales/channels", () => {
  const params = buildLlmsMdxStaticParams([
    { channel: CHANNEL_STABLE, language: "en", docSlug: [] },
    { channel: CHANNEL_STABLE, language: "en", docSlug: [] },
    { channel: CHANNEL_STABLE, language: "zh", docSlug: ["use", "overview"] },
    { channel: CHANNEL_BETA, language: "ja", docSlug: [] },
    { channel: CHANNEL_BETA, language: "ko", docSlug: ["build-a-plugin", "python-sdk"] },
    { channel: CHANNEL_STABLE, language: "fr", docSlug: ["use", "overview"] },
    { channel: "nightly", language: "en", docSlug: ["use", "overview"] },
  ]);

  assert.deepEqual(params, [
    { slug: ["en"] },
    { slug: ["en", "index"] },
    { slug: ["zh", "use", "overview"] },
    { slug: ["ja", "beta"] },
    { slug: ["ja", "beta", "index"] },
    { slug: ["ko", "beta", "build-a-plugin", "python-sdk"] },
  ]);
});

test("llms.mdx static params cover every Stable and Beta document across all 4 locales including root entries", () => {
  function inferDocSlugFromRelativePath(relativePagePath) {
    const withoutExt = relativePagePath.replace(/(?:\.(?:zh|ja|ko))?\.mdx$/, "");
    const segments = withoutExt.split("/").filter(Boolean);
    if (segments.length === 1 && segments[0] === "index") return [];
    if (segments.length > 1 && segments[segments.length - 1] === "index") {
      return segments.slice(0, -1);
    }
    return segments;
  }

  const stableDir = path.join(REPO_ROOT, "content", "docs", "stable");
  const betaDir = path.join(REPO_ROOT, "content", "docs", ".channels", "beta");
  const stableFiles = collectMdxFiles(stableDir);
  const betaFiles = collectMdxFiles(betaDir);

  assert.ok(stableFiles.length > 0, "Expected Stable .mdx files");
  assert.ok(betaFiles.length > 0, "Expected Beta .mdx files");

  const entries = [];
  for (const [channel, rootDir, files] of [
    [CHANNEL_STABLE, stableDir, stableFiles],
    [CHANNEL_BETA, betaDir, betaFiles],
  ]) {
    for (const filePath of files) {
      const relativePagePath = path.relative(rootDir, filePath).replaceAll(path.sep, "/");
      entries.push({
        channel,
        language: inferLanguageFromFilename(relativePagePath),
        docSlug: inferDocSlugFromRelativePath(relativePagePath),
      });
    }
  }

  const staticParams = buildLlmsMdxStaticParams(entries);
  const paramKeys = new Set(staticParams.map((item) => item.slug.join("/")));

  // Every document produces 1 canonical param, plus 1 explicit `index` alias per locale and channel root.
  const expectedTotal = stableFiles.length + betaFiles.length + DOC_LANGUAGES.length * 2;
  assert.equal(staticParams.length, expectedTotal);
  assert.equal(paramKeys.size, expectedTotal);

  for (const lang of DOC_LANGUAGES) {
    assert.ok(paramKeys.has(lang), `Missing Stable root param [${lang}]`);
    assert.ok(paramKeys.has(`${lang}/index`), `Missing Stable root index param [${lang}, "index"]`);
    assert.ok(paramKeys.has(`${lang}/beta`), `Missing Beta root param [${lang}, "beta"]`);
    assert.ok(
      paramKeys.has(`${lang}/beta/index`),
      `Missing Beta root index param [${lang}, "beta", "index"]`,
    );
  }

  for (const entry of entries) {
    const markdownPath = buildPageMarkdownPath(entry);
    const rewrittenKey = markdownPath.replace(/^\//, "").replace(/\.mdx$/, "");
    assert.ok(
      paramKeys.has(rewrittenKey),
      `Missing static param for rewritten markdown path ${markdownPath} (expected ${rewrittenKey})`,
    );
  }

  for (const { slug } of staticParams) {
    const parsed = parseLlmsMdxSlug(slug);
    assert.ok(parsed, `Expected parseLlmsMdxSlug to parse static param ${JSON.stringify(slug)}`);
  }
});

test("app/llms.mdx/[[...slug]]/route.ts enables build-time static prerendering with revalidate and dynamicParams", () => {
  const routeSource = readFileSync(
    path.join(REPO_ROOT, "app", "llms.mdx", "[[...slug]]", "route.ts"),
    "utf8",
  );
  assert.match(routeSource, /export const revalidate = false;/);
  assert.match(routeSource, /export const dynamicParams = false;/);
  assert.match(routeSource, /export function generateStaticParams\(/);
  assert.match(routeSource, /generateLlmsMdxStaticParams\(/);
  assert.match(routeSource, /parseLlmsMdxSlug\(/);
  assert.match(routeSource, /renderDocPageMarkdown\(/);
  assert.match(routeSource, /getMarkdownResponseHeaders\(/);
});
