import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkChannelDeletions, findOverlayDuplicates } from "../scripts/compose-channels.mjs";
import {
  checkChannelContentGuards,
  checkChannelManifest,
  checkContentLinks,
  checkContentStructureParity,
  checkInstallerContractDocs,
  checkKnownExceptionsDocumented,
  checkLocaleParity,
  checkRepoConfigInvariants,
  checkRuntimeIndependence,
} from "../scripts/docs-guards.mjs";
import { KNOWN_EXCEPTIONS } from "../scripts/sync-sdk-api.mjs";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_LANGUAGES,
  buildChannelTarget,
  extractDocSlugFromPathname,
  getChannelFromPathname,
  resolveDocsLinkHref,
} from "../lib/channel-routing.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function withTempDir(callback) {
  const dir = mkdtempSync(path.join(tmpdir(), "turboism-docs-guard-"));
  try {
    return callback(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function writeFixtureFile(root, relPath, content) {
  const fullPath = path.join(root, relPath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf8");
}

test("beta channel stores only its own deltas so a version bump never patches two copies", () => {
  assert.deepEqual(findOverlayDuplicates(REPO_ROOT), []);
  assert.deepEqual(checkChannelDeletions(REPO_ROOT), []);
});

test("repository passes all live documentation, runtime, exception, channel, installer, and config invariants", () => {
  const channelManifest = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"),
  );
  for (const channel of ["stable", "beta"]) {
    const contentRoot = path.join(REPO_ROOT, channelManifest.channels[channel].contentDir);
    assert.deepEqual(checkLocaleParity(contentRoot), []);
    assert.deepEqual(checkContentLinks(REPO_ROOT, contentRoot, undefined, { channel }), []);
    assert.deepEqual(checkContentStructureParity(contentRoot), []);
    assert.deepEqual(checkInstallerContractDocs(REPO_ROOT, contentRoot), []);
  }
  assert.deepEqual(checkChannelManifest(REPO_ROOT), []);
  assert.deepEqual(checkChannelContentGuards(REPO_ROOT), []);
  assert.deepEqual(checkRuntimeIndependence(REPO_ROOT), []);
  assert.deepEqual(checkKnownExceptionsDocumented(REPO_ROOT, KNOWN_EXCEPTIONS), []);
  assert.deepEqual(checkRepoConfigInvariants(REPO_ROOT), []);
});

test("checkLocaleParity accepts localized meta links, separators, and dotted filenames", () => {
  withTempDir((dir) => {
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(dir, `v0.67.4${suffix}.mdx`, "# Release\n");
    }
    writeFixtureFile(
      dir,
      "meta.json",
      JSON.stringify({ pages: ["---Guide---", "[LLM Guide](v0.67.4)"] }),
    );
    writeFixtureFile(
      dir,
      "meta.zh.json",
      JSON.stringify({ pages: ["---指南---", "[LLM 指南](v0.67.4)"] }),
    );
    writeFixtureFile(
      dir,
      "meta.ja.json",
      JSON.stringify({ pages: ["---ガイド---", "[LLM ガイド](v0.67.4)"] }),
    );
    writeFixtureFile(
      dir,
      "meta.ko.json",
      JSON.stringify({ pages: ["---가이드---", "[LLM 가이드](v0.67.4)"] }),
    );
    assert.deepEqual(checkLocaleParity(dir), []);
  });
});

test("checkLocaleParity flags missing locales, orphan localized pages, and meta target drift", () => {
  withTempDir((dir) => {
    writeFixtureFile(dir, "intro.mdx", "# Intro\n");
    writeFixtureFile(dir, "intro.zh.mdx", "# Intro\n");
    writeFixtureFile(dir, "intro.ja.mdx", "# Intro\n");
    writeFixtureFile(dir, "orphan.ko.mdx", "# Orphan\n");
    writeFixtureFile(dir, "meta.json", JSON.stringify({ pages: ["[Intro](intro)"] }));
    writeFixtureFile(dir, "meta.zh.json", JSON.stringify({ pages: ["[简介](wrong-target)"] }));
    writeFixtureFile(dir, "meta.ja.json", JSON.stringify({ pages: ["[紹介](intro)"] }));
    writeFixtureFile(dir, "meta.ko.json", JSON.stringify({ pages: ["[소개](intro)"] }));

    const errors = checkLocaleParity(dir);
    assert.ok(errors.some((msg) => msg.includes("Missing ko counterpart")));
    assert.ok(errors.some((msg) => msg.includes("Orphan localized MDX")));
    assert.ok(errors.some((msg) => msg.includes("Navigation pages mismatch")));
  });
});

test("checkRuntimeIndependence allows normal links and blocks sibling or remote brand imports", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "brand/shell.tsx",
      'import "./brand.css";\nexport const link = "https://turboism.dev/thanks";\n',
    );
    writeFixtureFile(dir, "app/page.tsx", 'import "@/brand/shell";\n');
    assert.deepEqual(checkRuntimeIndependence(dir), []);

    writeFixtureFile(
      dir,
      "components/bad.ts",
      'import x from "../../www/src/shared";\nexport { x };\n',
    );
    writeFixtureFile(
      dir,
      "brand/remote.css",
      '@import url("https://cdn.example.com/theme.css");\n',
    );
    const errors = checkRuntimeIndependence(dir);
    assert.ok(errors.some((msg) => msg.includes("Forbidden sibling repo import")));
    assert.ok(errors.some((msg) => msg.includes("Forbidden remote runtime dependency")));
  });
});

test("checkKnownExceptionsDocumented rejects widened patterns and undocumented exceptions", () => {
  withTempDir((dir) => {
    for (const suffix of ["", ".zh", ".ja"]) {
      writeFixtureFile(
        dir,
        `content/docs/reference/generated-api${suffix}.mdx`,
        "Mentions ExampleType",
      );
    }
    writeFixtureFile(dir, "content/docs/reference/generated-api.ko.mdx", "Missing type mention");

    const errors = checkKnownExceptionsDocumented(dir, [
      {
        id: "exact-missing-ko",
        label: "internal contract published as API",
        file: /(?:^|\/)dev\/turboism\/sdk\/ExampleType\.html$/,
        reason: "Reviewed.",
      },
      {
        id: "widened-pattern",
        label: "internal contract published as API",
        file: /(?:^|\/)dev\/turboism\/sdk\/.*\.html$/,
        reason: "Too broad.",
      },
    ]);
    assert.ok(
      errors.some((msg) => msg.includes("not documented") && msg.includes("generated-api.ko.mdx")),
    );
    assert.ok(errors.some((msg) => msg.includes("must pin one exact HTML file")));
  });
});

test("checkRepoConfigInvariants catches missing style scripts, vercel git deploy, and missing locale redirect", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "package.json",
      JSON.stringify({
        scripts: {
          dev: "next dev",
          build: "node scripts/style-sdk-api.mjs && next build",
        },
      }),
    );
    writeFixtureFile(dir, "vercel.json", JSON.stringify({ git: { deploymentEnabled: true } }));
    writeFixtureFile(dir, ".gitignore", "node_modules/\n");
    writeFixtureFile(
      dir,
      "next.config.ts",
      'export default { basePath: "/docs", redirects: () => [{ source: "/:lang(en|zh|ja)/docs" }] };\n',
    );

    const errors = checkRepoConfigInvariants(dir);
    assert.ok(errors.some((msg) => msg.includes("scripts.dev")));
    assert.ok(errors.some((msg) => msg.includes("style-sdk-fonts.mjs")));
    assert.ok(errors.some((msg) => msg.includes("deploymentEnabled")));
    assert.ok(errors.some((msg) => msg.includes(".vercel")));
    assert.ok(errors.some((msg) => msg.includes('missing locale "ko"')));
  });
});

test("checkContentLinks accepts valid routes/SDK links and flags broken or retired hosts", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs");
    writeFixtureFile(dir, "public/api/sdk/index.html", "<html></html>");
    writeFixtureFile(
      contentRoot,
      "guide.mdx",
      "---\ntitle: Guide\ndescription: Guide\n---\n[Other](./other) [SDK](/sdk/index.html)\n",
    );
    writeFixtureFile(
      contentRoot,
      "other.mdx",
      "---\ntitle: Other\ndescription: Other\n---\n[Guide](/docs/guide)\n",
    );
    assert.deepEqual(checkContentLinks(dir, contentRoot), []);

    writeFixtureFile(
      contentRoot,
      "broken.mdx",
      "---\ntitle: Broken\ndescription: Broken\n---\n[Missing](/docs/does-not-exist) [Old](https://chat.turboism.dev/help) [SDK](/sdk/missing.html)\n",
    );
    const errors = checkContentLinks(dir, contentRoot);
    assert.ok(errors.some((msg) => msg.includes("Broken internal docs link")));
    assert.ok(errors.some((msg) => msg.includes("Legacy or retired host URL")));
    assert.ok(errors.some((msg) => msg.includes("Broken SDK link")));
  });
});

test("checkContentStructureParity catches missing headings, version drift, wrong lines attr, and untranslated markdown", () => {
  withTempDir((dir) => {
    const base =
      '---\ntitle: Sample\ndescription: Sample\n---\n## A\nVersion 0.67.4\n## B\n````markdown title="Ctx" lines="2"\n# H\nBody\n````\n';
    writeFixtureFile(dir, "sample.mdx", base);
    writeFixtureFile(
      dir,
      "sample.zh.mdx",
      '---\ntitle: 示例\ndescription: 示例\n---\n## A\n版本 0.67.4\n## B\n````markdown title="上下文" lines="2"\n# 标题\n正文\n````\n',
    );
    writeFixtureFile(
      dir,
      "sample.ja.mdx",
      '---\ntitle: 例\ndescription: 例\n---\n## A\n0.67.2\n````markdown title="文脈" lines="9"\n# 見出し\n本文\n````\n',
    );
    writeFixtureFile(
      dir,
      "sample.ko.mdx",
      '---\ntitle: 예\ndescription: 예\n---\n## A\n0.67.4\n## B\n````markdown title="Ctx" lines="2"\n# English only\nUntranslated\n````\n',
    );

    const errors = checkContentStructureParity(dir);
    assert.ok(
      errors.some((msg) => msg.includes("Heading count mismatch") && msg.includes("sample.ja.mdx")),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes("Version literal mismatch") && msg.includes("sample.ja.mdx"),
      ),
    );
    assert.ok(
      errors.some((msg) => msg.includes('Mismatched lines="9"') && msg.includes("sample.ja.mdx")),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes("Untranslated markdown code block") && msg.includes("sample.ko.mdx"),
      ),
    );
  });
});

test("language switcher aria-label starts with visible displayName in every locale", () => {
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");
  const expected = {
    en: { displayName: "English", prefix: "English" },
    ko: { displayName: "한국어", prefix: "한국어" },
    zh: { displayName: "简体中文", prefix: "简体中文" },
    ja: { displayName: "日本語", prefix: "日本語" },
  };
  for (const [locale, { displayName, prefix }] of Object.entries(expected)) {
    assert.match(
      layoutShared,
      new RegExp(
        `"Choose a language\\(language switcher\\)\\(aria-label\\)"\\s*:\\s*"${prefix}[^"]+"`,
      ),
      `${locale} language switcher aria-label must start with ${displayName}`,
    );
  }
});

test("checkChannelContentGuards fails when Stable MDX cites 0.67.4, 5.3.04, 0.70.17, or unshipped Python APIs", () => {
  withTempDir((dir) => {
    const manifest = {
      format: "turboism-docs.channels/v1",
      retiredVersions: ["0.67.4", "5.3.04"],
      channels: {
        stable: {
          version: "0.70.16",
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: ["0.70.17"],
        },
        beta: {
          version: "0.70.17-beta.3",
          contentDir: "content/docs/beta",
          noindex: true,
          disallowedVersionPrefixes: [],
        },
      },
    };
    writeFixtureFile(dir, "docs-channels.json", JSON.stringify(manifest));
    writeFixtureFile(
      dir,
      "content/docs/stable/stale.mdx",
      "---\ntitle: Stale\ndescription: Stale\n---\nSupports 0.67.4 and Cubism 5.3.04.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/stable/beta-leak.mdx",
      "---\ntitle: Leak\ndescription: Leak\n---\nRequires 0.70.17 and Python SDK (`python-sdk`).\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/python-sdk.mdx",
      "---\ntitle: Python SDK\ndescription: Python SDK\n---\nRequires 0.70.17-beta.3 and Python SDK.\n",
    );

    const errors = checkChannelContentGuards(dir);
    assert.ok(
      errors.some((msg) => msg.includes('Retired version "0.67.4"') && msg.includes("stale.mdx")),
    );
    assert.ok(
      errors.some((msg) => msg.includes('Retired version "5.3.04"') && msg.includes("stale.mdx")),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes('Disallowed version "0.70.17"') && msg.includes("beta-leak.mdx"),
      ),
    );
    assert.ok(
      errors.some((msg) => msg.includes("Unshipped Python term") && msg.includes("beta-leak.mdx")),
    );
    assert.ok(!errors.some((msg) => msg.includes("content/docs/beta/python-sdk.mdx")));
  });
});

test("checkRepoConfigInvariants rejects duplicate redirect entries in next.config.ts", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "package.json",
      JSON.stringify({
        scripts: {
          dev: "node scripts/style-sdk-api.mjs && next dev",
          build: "node scripts/style-sdk-api.mjs && next build && node scripts/style-sdk-fonts.mjs",
        },
      }),
    );
    writeFixtureFile(dir, "vercel.json", JSON.stringify({ git: { deploymentEnabled: false } }));
    writeFixtureFile(dir, ".gitignore", ".vercel\n");
    writeFixtureFile(
      dir,
      "next.config.ts",
      `export default {
        basePath: "/docs",
        redirects: () => [
          { source: "/build-a-plugin/graaljs-scripts", destination: "/build-a-plugin/python-sdk", permanent: true },
          { source: "/build-a-plugin/graaljs-scripts", destination: "/build-a-plugin/python-sdk", permanent: true },
          { source: "/:lang(en|zh|ja|ko)/docs", destination: "https://turboism.dev/docs/:lang", permanent: true },
        ],
      };\n`,
    );

    const errors = checkRepoConfigInvariants(dir);
    assert.ok(errors.some((msg) => msg.includes("Duplicate redirect entry")));
  });
});

test("checkInstallerContractDocs flags omitted launcher flags, GraalVM wizard claims, no-plugin-selection claims, offline GraalJS, and missing uninstall abort state", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs");
    const manifestPath = path.join(dir, "lib", "installer-contract", "data.json");
    const liveManifest = readFileSync(
      path.join(REPO_ROOT, "lib", "installer-contract", "data.json"),
      "utf8",
    );
    writeFixtureFile(dir, "lib/installer-contract/data.json", liveManifest);

    const allFlags = [
      "-HomePath",
      "-CubismRoot",
      "-CubismJava",
      "-ProjectPath",
      "-Variant",
      "-ProbeOnly",
      "-Gui",
      "-NoGui",
      "-ShowLauncher",
      "-SkipAutoDiscovery",
      "-CubismArguments",
    ].join(" ");

    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        contentRoot,
        `use/installation${suffix}.mdx`,
        `---\ntitle: Install\ndescription: Install\n---\ndisabled-plugins.txt POSIX NTFS BUILTIN\\Administrators Win32_Process 3 ${allFlags}\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/installer-modes${suffix}.mdx`,
        `---\ntitle: Modes\ndescription: Modes\n---\ndisabled-plugins.txt SecCheckCubismClosed\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/quick-start${suffix}.mdx`,
        `---\ntitle: Quick Start\ndescription: Quick Start\n---\nSelect First-Party Plugins\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/update-policy${suffix}.mdx`,
        `---\ntitle: Update Policy\ndescription: Update Policy\n---\nOn-demand GraalJS download\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/uninstall${suffix}.mdx`,
        `---\ntitle: Uninstall\ndescription: Uninstall\n---\nAborts if cubism-installations.json remains.\n`,
      );
      writeFixtureFile(
        contentRoot,
        `development-status${suffix}.mdx`,
        `---\ntitle: Status\ndescription: Status\n---\nSelect First-Party Plugins\n`,
      );
    }

    assert.deepEqual(checkInstallerContractDocs(dir, contentRoot, manifestPath), []);

    // Omit one launcher flag in installation.mdx
    writeFixtureFile(
      contentRoot,
      "use/installation.mdx",
      `---\ntitle: Install\ndescription: Install\n---\ndisabled-plugins.txt POSIX NTFS BUILTIN\\Administrators Win32_Process 3 ${allFlags.replace("-SkipAutoDiscovery", "")}\n`,
    );
    // Reintroduce removed GraalVM wizard page in installer-modes.mdx
    writeFixtureFile(
      contentRoot,
      "use/installer-modes.mdx",
      "---\ntitle: Modes\ndescription: Modes\n---\n4. **GraalVM** — download now\ndisabled-plugins.txt SecCheckCubismClosed\n",
    );
    // Reintroduce retired "no per-plugin selection" claim in quick-start.mdx
    writeFixtureFile(
      contentRoot,
      "use/quick-start.mdx",
      "---\ntitle: Quick Start\ndescription: Quick Start\n---\nThere are no per-plugin selection pages.\n",
    );
    // Reintroduce retired "offline GraalJS" claim in update-policy.zh.mdx
    writeFixtureFile(
      contentRoot,
      "use/update-policy.zh.mdx",
      "---\ntitle: 更新策略\ndescription: 更新策略\n---\n包含离线 GraalJS 引擎。\n",
    );
    // Omit cubism-installations.json from uninstall.ja.mdx
    writeFixtureFile(
      contentRoot,
      "use/uninstall.ja.mdx",
      "---\ntitle: アンインストール\ndescription: アンインストール\n---\n競合を報告します。\n",
    );

    const errors = checkInstallerContractDocs(dir, contentRoot, manifestPath);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing launcher CLI parameter "SkipAutoDiscovery"') &&
          msg.includes("use/installation.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Retired GraalVM wizard/component claim") &&
          msg.includes("use/installer-modes.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Retired claim denying plugin selection") &&
          msg.includes("use/quick-start.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Retired offline GraalJS claim") && msg.includes("use/update-policy.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing uninstall abort state file "cubism-installations.json"') &&
          msg.includes("use/uninstall.ja.mdx"),
      ),
    );
  });
});

test("docs do not reference removed Python symbols or nonexistent Gradle commands", () => {
  const contentRoot = path.join(REPO_ROOT, "content", "docs");
  const forbiddenReferences = ["SharedShmArray", "./gradlew focusedTest", ":plugins:hello"];
  const mdxFiles = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.name.endsWith(".mdx")) {
        mdxFiles.push(fullPath);
      }
    }
  };
  visit(contentRoot);

  const violations = [];
  for (const filePath of mdxFiles) {
    const content = readFileSync(filePath, "utf8");
    const relPath = path.relative(contentRoot, filePath).replaceAll("\\", "/");
    for (const forbidden of forbiddenReferences) {
      if (content.includes(forbidden)) {
        violations.push(`${relPath} contains forbidden reference "${forbidden}"`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test("checkChannelManifest rejects wildcard placeholder beta versions", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify({
        format: "turboism-docs.channels/v1",
        retiredVersions: ["0.67.4", "5.3.04"],
        channels: {
          stable: { version: "0.70.16", contentDir: "content/docs/stable" },
          beta: { version: "0.70.17-beta.x", contentDir: "content/docs/beta", noindex: true },
        },
      }),
    );

    const errors = checkChannelManifest(dir);
    assert.ok(
      errors.some((msg) => msg.includes("beta version must be a concrete release version")),
    );
  });
});

test("channel routing helpers resolve basePath-prefixed paths, relative MDX links, and fallback targets", () => {
  assert.equal(getChannelFromPathname("/en/beta/use/overview"), CHANNEL_BETA);
  assert.equal(getChannelFromPathname("/docs/zh/beta/build-a-plugin/python-sdk"), CHANNEL_BETA);
  assert.equal(getChannelFromPathname("/docs/ja/use/overview"), CHANNEL_STABLE);

  assert.deepEqual(extractDocSlugFromPathname("/docs/ko/beta/use/installation"), {
    channel: CHANNEL_BETA,
    docSlug: "use/installation",
  });

  assert.equal(
    resolveDocsLinkHref({
      href: "./use/overview",
      language: "zh",
      channel: CHANNEL_STABLE,
      pagePath: "index.zh.mdx",
    }),
    "/zh/use/overview",
  );
  assert.equal(
    resolveDocsLinkHref({
      href: "./use/overview",
      language: "zh",
      channel: CHANNEL_BETA,
      pagePath: "index.zh.mdx",
    }),
    "/zh/beta/use/overview",
  );
  assert.equal(
    resolveDocsLinkHref({
      href: "../concepts/architecture#layers",
      language: "en",
      channel: CHANNEL_BETA,
      pagePath: "use/overview.mdx",
    }),
    "/en/beta/concepts/architecture#layers",
  );
  assert.equal(
    resolveDocsLinkHref({
      href: "./setup",
      language: "ja",
      channel: CHANNEL_STABLE,
      pagePath: "build-a-plugin/first-plugin/index.ja.mdx",
    }),
    "/ja/build-a-plugin/first-plugin/setup",
  );
  assert.equal(
    resolveDocsLinkHref({
      href: "/docs/sdk/index.html",
      language: "en",
      channel: CHANNEL_STABLE,
      pagePath: "index.mdx",
    }),
    "/sdk/index.html",
  );

  assert.deepEqual(
    buildChannelTarget({
      language: "en",
      targetChannel: CHANNEL_BETA,
      currentDocSlug: "",
      targetChannelSlugs: ["use/overview", "build-a-plugin/python-sdk"],
    }),
    { href: "/en/beta", isFallback: false },
  );
  assert.deepEqual(
    buildChannelTarget({
      language: "en",
      targetChannel: CHANNEL_BETA,
      currentDocSlug: "use/overview",
      targetChannelSlugs: ["use/overview", "build-a-plugin/python-sdk"],
    }),
    { href: "/en/beta/use/overview", isFallback: false },
  );
  assert.deepEqual(
    buildChannelTarget({
      language: "en",
      targetChannel: CHANNEL_BETA,
      currentDocSlug: "build-a-plugin/graaljs-scripts",
      targetChannelSlugs: ["use/overview", "build-a-plugin/python-sdk"],
    }),
    { href: "/en/beta", isFallback: true },
  );
  assert.deepEqual(
    buildChannelTarget({
      language: "ja",
      targetChannel: CHANNEL_STABLE,
      currentDocSlug: "build-a-plugin/python-sdk",
      targetChannelSlugs: ["use/overview", "build-a-plugin/graaljs-scripts"],
    }),
    { href: "/ja", isFallback: true },
  );
});

test("resolveDocsLinkHref localizes internal /docs paths while preserving non-localized and already-localized routes", () => {
  const i18nSource = readFileSync(path.join(REPO_ROOT, "lib", "i18n.ts"), "utf8");
  const i18nLanguagesMatch = i18nSource.match(/export const languages = \[([^\]]+)\]/);
  assert.ok(i18nLanguagesMatch, "Expected languages export in lib/i18n.ts");
  const i18nLanguages = [...i18nLanguagesMatch[1].matchAll(/['"]([a-z-]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual([...DOC_LANGUAGES], i18nLanguages);

  for (const lang of DOC_LANGUAGES) {
    // Stable internal doc links
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/use/plugin-management",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `build-a-plugin/first-plugin/build-and-install.${lang}.mdx`,
      }),
      `/${lang}/use/plugin-management`,
    );

    // Beta internal doc links with hash fragment
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta/build-a-plugin/manifest#permissions",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta/build-a-plugin/manifest#permissions`,
    );

    // Query strings and hash fragments (including dots inside query/hash)
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/use/overview?v=1.0#section.2",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/use/overview?v=1.0#section.2`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta/use/overview?tab=install#steps",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta/use/overview?tab=install#steps`,
    );

    // Bare /docs, /docs/, and /docs/beta links
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs#top",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}#top`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs?q=plugins",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}?q=plugins`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta#overview",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta#overview`,
    );

    // Already-localized links must not duplicate the locale segment
    for (const targetLang of DOC_LANGUAGES) {
      assert.equal(
        resolveDocsLinkHref({
          href: `/docs/${targetLang}/use/overview`,
          language: lang,
          channel: CHANNEL_STABLE,
          pagePath: `index.${lang}.mdx`,
        }),
        `/${targetLang}/use/overview`,
      );
      assert.equal(
        resolveDocsLinkHref({
          href: `/docs/${targetLang}/beta/use/overview#top`,
          language: lang,
          channel: CHANNEL_BETA,
          pagePath: `index.${lang}.mdx`,
        }),
        `/${targetLang}/beta/use/overview#top`,
      );
      assert.equal(
        resolveDocsLinkHref({
          href: `/docs/${targetLang}`,
          language: lang,
          channel: CHANNEL_STABLE,
          pagePath: `index.${lang}.mdx`,
        }),
        `/${targetLang}`,
      );
    }

    // Explicit non-localized routes (SDK, Python SDK, API, static dotted files)
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/sdk",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      "/sdk",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/sdk/index.html",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      "/sdk/index.html",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/python-sdk",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      "/python-sdk",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/python-sdk/index.html",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      "/python-sdk/index.html",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/api/search?query=plugin",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      "/api/search?query=plugin",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/favicon.ico",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      "/favicon.ico",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/assets/diagram.png",
        language: lang,
        channel: CHANNEL_STABLE,
        pagePath: `index.${lang}.mdx`,
      }),
      "/assets/diagram.png",
    );
  }

  // Paths that merely start with /docs- are not /docs routes
  assert.equal(
    resolveDocsLinkHref({
      href: "/docs-archive/legacy",
      language: "ja",
      channel: CHANNEL_STABLE,
      pagePath: "index.ja.mdx",
    }),
    "/docs-archive/legacy",
  );

  // Invalid language falls back to stripped path without bogus locale segment
  assert.equal(
    resolveDocsLinkHref({
      href: "/docs/use/overview",
      language: "invalid",
      channel: CHANNEL_STABLE,
      pagePath: "index.mdx",
    }),
    "/use/overview",
  );
});

test("all /docs links in stable and beta MDX content resolve with active locale or explicit non-localized routes", () => {
  const mdxFiles = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.name.endsWith(".mdx")) {
        mdxFiles.push(fullPath);
      }
    }
  };
  visit(path.join(REPO_ROOT, "content", "docs"));

  const violations = [];
  let checkedLinks = 0;

  for (const filePath of mdxFiles) {
    const relPath = path
      .relative(path.join(REPO_ROOT, "content", "docs"), filePath)
      .replaceAll("\\", "/");
    const channel = relPath.startsWith("beta/") ? CHANNEL_BETA : CHANNEL_STABLE;
    const pagePath = relPath.replace(/^(stable|beta)\//, "");
    const localeMatch = filePath.match(/\.(zh|ja|ko)\.mdx$/);
    const language = localeMatch ? localeMatch[1] : "en";
    const content = readFileSync(filePath, "utf8");

    for (const match of content.matchAll(
      /\]\((\/docs(?:[/?#][^)\s"]*)?)\)|href="(\/docs(?:[/?#][^"]*)?)"/g,
    )) {
      const href = match[1] || match[2];
      checkedLinks += 1;
      const resolved = resolveDocsLinkHref({ href, language, channel, pagePath });
      const isNonLocalized =
        /^\/(sdk|python-sdk|api|_next)(\/|$)/.test(resolved) ||
        resolved.split(/[?#]/)[0].includes(".");
      if (!isNonLocalized && !resolved.startsWith(`/${language}/`) && resolved !== `/${language}`) {
        violations.push(`${relPath}: ${href} -> ${resolved}`);
      }
    }
  }

  assert.ok(checkedLinks > 0, "Expected to inspect internal /docs links in MDX content");
  assert.deepEqual(violations, []);
});

test("channel dropdown switcher exposes accessible controls on sidebar and mobile bar with concrete beta version", () => {
  const switcher = readFileSync(path.join(REPO_ROOT, "components", "channel-switcher.tsx"), "utf8");
  const banner = readFileSync(
    path.join(REPO_ROOT, "components", "beta-prerelease-banner.tsx"),
    "utf8",
  );
  const slugLayout = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "[[...slug]]", "layout.tsx"),
    "utf8",
  );
  const slugPage = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "[[...slug]]", "page.tsx"),
    "utf8",
  );
  const layoutShared = readFileSync(path.join(REPO_ROOT, "lib", "layout.shared.tsx"), "utf8");
  const channelManifest = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"),
  );

  assert.doesNotMatch(channelManifest.channels.beta.version, /beta\.x/i);
  assert.match(channelManifest.channels.beta.version, /^\d+\.\d+\.\d+-beta\.\d+$/);
  assert.match(channelManifest.channels.stable.version, /^\d+\.\d+\.\d+$/);

  assert.match(switcher, /data-channel-trigger=""/);
  assert.match(switcher, /aria-expanded=\{open\}/);
  assert.match(switcher, /aria-controls=\{open \? panelId : undefined\}/);
  assert.doesNotMatch(switcher, /aria-haspopup="true"/);
  assert.doesNotMatch(switcher, /aria-label=\{`\$\{labels\.switcherLabel\}:/);
  assert.match(switcher, /<span className="sr-only">, \{labels\.switcherLabel\}<\/span>/);
  assert.match(switcher, /\{activeMeta\.title\}\s*<\/span>\{" "\}/);
  assert.match(switcher, /\{meta\.title\}\s*<\/span>\{" "\}/);
  assert.match(
    switcher,
    /if \(isActive\) \{[\s\S]*event\.preventDefault\(\);[\s\S]*closeMenu\(\);[\s\S]*triggerRef\.current\?\.focus\(\);/,
  );
  assert.match(switcher, /data-channel-menu=""/);
  assert.doesNotMatch(switcher, /outline-blue-600|bg-blue-600|backdrop-blur/);
  assert.doesNotMatch(banner, /outline-blue-600/);

  assert.match(slugLayout, /<ChannelSwitcher\b/);
  assert.match(slugPage, /<ChannelSwitcher\b[\s\S]*variant="compact"/);

  for (const key of ["stableSummary", "betaSummary"]) {
    const matches = [...layoutShared.matchAll(new RegExp(`\\b${key}:`, "g"))];
    assert.equal(matches.length, 5, `Expected interface + 4 localized entries for ${key}`);
  }
});
