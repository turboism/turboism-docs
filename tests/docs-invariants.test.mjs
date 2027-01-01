import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildChannelSdkSymbolIndexes } from "../scripts/build-sdk-symbol-index.mjs";
import { checkChannelDeletions, findOverlayDuplicates } from "../scripts/compose-channels.mjs";
import {
  checkBetaCompatibilityAndPluginDocs,
  checkBetaJavadocLinks,
  checkBetaPublishDocs,
  checkBetaPythonParityDocs,
  checkChannelContentGuards,
  checkChannelManifest,
  checkContentLinks,
  checkContentStructureParity,
  checkErrorCodesDocs,
  checkGeneratedApiVersionParity,
  checkInstallerContractDocs,
  checkKeyboardShortcutsDocs,
  checkKnownExceptionsDocumented,
  checkLocaleParity,
  checkPythonSdkSnippets,
  checkRepoConfigInvariants,
  checkRuntimeIndependence,
  checkSourceSdkLinks,
  checkStablePublishDocs,
  extractHeadingSlugs,
} from "../scripts/docs-guards.mjs";
import {
  REQUIRED_ROOT_PYTHON_EXPORTS,
  buildLightweightPythonSearchScript,
  requiresStrictPythonRootExports,
  validatePythonRootExports,
} from "../scripts/sync-python-sdk-api.mjs";
import { KNOWN_EXCEPTIONS } from "../scripts/sync-sdk-api.mjs";
import {
  CHANNEL_BETA,
  CHANNEL_STABLE,
  DOC_LANGUAGES,
  buildChannelTarget,
  buildChannelTargetsFromMissingSlugs,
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

test("findOverlayDuplicates flags byte-identical and link-only /docs/beta overlay duplicates while keeping genuine deltas", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "content/docs/stable/identical.mdx",
      "---\ntitle: Same\ndescription: Same\n---\nBody\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/identical.mdx",
      "---\ntitle: Same\ndescription: Same\n---\nBody\n",
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/link-only.mdx",
      "---\ntitle: Links\ndescription: Links\n---\nSee [Overview](/docs/use/overview) and [Home](/docs) and [Top](/docs#top).\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/link-only.mdx",
      "---\ntitle: Links\ndescription: Links\n---\nSee [Overview](/docs/beta/use/overview) and [Home](/docs/beta) and [Top](/docs/beta#top).\n",
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/delta.mdx",
      "---\ntitle: Delta\ndescription: Delta\n---\nStable wording with [Overview](/docs/use/overview).\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/delta.mdx",
      "---\ntitle: Delta\ndescription: Delta\n---\nBeta wording with [Overview](/docs/beta/use/overview).\n",
    );

    assert.deepEqual(findOverlayDuplicates(dir), ["identical.mdx", "link-only.mdx"]);
  });
});

test("findOverlayDuplicates catches table-padding-only diffs while preserving real table and fenced-code deltas", () => {
  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "content/docs/stable/table-padding.mdx",
      [
        "---",
        "title: Table",
        "description: Table",
        "---",
        "| File | Role |",
        "| ---- | :--- |",
        "| `a` | See [Manifest](/docs/build-a-plugin/manifest). |",
        "| `b` | Plain text. |",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/table-padding.mdx",
      [
        "---",
        "title: Table",
        "description: Table",
        "---",
        "| File | Role                                                  |",
        "| ---- | :---------------------------------------------------- |",
        "| `a`  | See [Manifest](/docs/beta/build-a-plugin/manifest).   |",
        "| `b`  | Plain text.                                           |",
        "",
      ].join("\n"),
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/table-delta.mdx",
      [
        "---",
        "title: Table Delta",
        "description: Table Delta",
        "---",
        "| File | Role |",
        "| ---- | ---- |",
        "| `a` | Stable wording. |",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/table-delta.mdx",
      [
        "---",
        "title: Table Delta",
        "description: Table Delta",
        "---",
        "| File | Role |",
        "| ---- | ---- |",
        "| `a`  | Beta wording. |",
        "",
      ].join("\n"),
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/fenced-pipes.mdx",
      [
        "---",
        "title: Fenced",
        "description: Fenced",
        "---",
        "```text",
        "| col1 | col2 |",
        "| ---- | ---- |",
        "```",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/fenced-pipes.mdx",
      [
        "---",
        "title: Fenced",
        "description: Fenced",
        "---",
        "```text",
        "| col1    | col2    |",
        "| ------- | ------- |",
        "```",
        "",
      ].join("\n"),
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/tilde-fenced-pipes.mdx",
      [
        "---",
        "title: Tilde Fenced",
        "description: Tilde Fenced",
        "---",
        "~~~text",
        "| col1 | col2 |",
        "~~~",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/tilde-fenced-pipes.mdx",
      [
        "---",
        "title: Tilde Fenced",
        "description: Tilde Fenced",
        "---",
        "~~~text",
        "| col1   | col2   |",
        "~~~",
        "",
      ].join("\n"),
    );

    writeFixtureFile(
      dir,
      "content/docs/stable/alignment-delta.mdx",
      [
        "---",
        "title: Align",
        "description: Align",
        "---",
        "| Col |",
        "| --- |",
        "| Val |",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/alignment-delta.mdx",
      [
        "---",
        "title: Align",
        "description: Align",
        "---",
        "| Col |",
        "| --: |",
        "| Val |",
        "",
      ].join("\n"),
    );

    assert.deepEqual(findOverlayDuplicates(dir), ["table-padding.mdx"]);
  });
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
    assert.deepEqual(
      checkInstallerContractDocs(REPO_ROOT, contentRoot, undefined, undefined, { channel }),
      [],
    );
    assert.deepEqual(
      checkErrorCodesDocs(REPO_ROOT, contentRoot, undefined, undefined, { channel }),
      [],
    );
    if (channel === "stable") {
      assert.deepEqual(checkStablePublishDocs(contentRoot), []);
    }
    if (channel === "beta") {
      assert.deepEqual(checkPythonSdkSnippets(REPO_ROOT, contentRoot), []);
      assert.deepEqual(checkBetaPublishDocs(contentRoot), []);
      assert.deepEqual(
        checkBetaPythonParityDocs(contentRoot, undefined, { repoRoot: REPO_ROOT }),
        [],
      );
      assert.deepEqual(checkBetaCompatibilityAndPluginDocs(REPO_ROOT, contentRoot), []);
      assert.deepEqual(checkBetaJavadocLinks(contentRoot), []);
    }
  }
  assert.deepEqual(checkChannelManifest(REPO_ROOT), []);
  assert.deepEqual(checkChannelContentGuards(REPO_ROOT), []);
  assert.deepEqual(checkSourceSdkLinks(REPO_ROOT), []);
  assert.deepEqual(checkGeneratedApiVersionParity(REPO_ROOT), []);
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

test("checkContentLinks rejects deleted templates/python-plugin-template path and allows standalone repo", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs");
    writeFixtureFile(
      contentRoot,
      "valid.mdx",
      "---\ntitle: Valid\ndescription: Valid\n---\nUse [`turboism/turboism-python-plugin-template`](https://github.com/turboism/turboism-python-plugin-template).\n",
    );
    assert.deepEqual(checkContentLinks(dir, contentRoot), []);

    writeFixtureFile(
      contentRoot,
      "stale-template.mdx",
      "---\ntitle: Stale\ndescription: Stale\n---\nUse [`turboism/Turboism`](https://github.com/turboism/Turboism/tree/main/templates/python-plugin-template).\n",
    );
    const errors = checkContentLinks(dir, contentRoot);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("templates/python-plugin-template") && msg.includes("stale-template.mdx"),
      ),
    );
  });
});

test("checkContentLinks enforces composed Beta routes, channel deletions, and channel link rules", () => {
  withTempDir((dir) => {
    const stableRoot = path.join(dir, "content", "docs", "stable");
    const betaRoot = path.join(dir, "content", "docs", ".channels", "beta");

    writeFixtureFile(
      stableRoot,
      "build-a-plugin/graaljs-scripts.mdx",
      "---\ntitle: GraalJS\ndescription: GraalJS\n---\nStable only.\n",
    );
    writeFixtureFile(
      stableRoot,
      "use/overview.mdx",
      "---\ntitle: Overview\ndescription: Overview\n---\nOverview.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/channel-deletions.json",
      JSON.stringify({
        format: "turboism-docs.channel-deletions/v1",
        channels: {
          beta: ["build-a-plugin/graaljs-scripts.mdx"],
        },
      }),
    );

    writeFixtureFile(
      betaRoot,
      "use/overview.mdx",
      "---\ntitle: Overview\ndescription: Overview\n---\n[Self](/docs/use/overview) [Prefixed](/docs/beta/use/overview) [Root](/docs) [BetaRoot](/docs/beta) [StableOptOut](/docs/stable/build-a-plugin/graaljs-scripts)\n",
    );
    assert.deepEqual(checkContentLinks(dir, betaRoot, undefined, { channel: "beta" }), []);

    writeFixtureFile(
      betaRoot,
      "bad-links.mdx",
      [
        "---",
        "title: Bad",
        "description: Bad",
        "---",
        "[DeletedUnprefixed](/docs/build-a-plugin/graaljs-scripts)",
        "[DeletedPrefixed](/docs/beta/build-a-plugin/graaljs-scripts)",
        "[Missing](/docs/use/missing-page)",
        "[DoubleBeta](/docs/beta/beta/use/overview)",
        "[LeakingLocale](/docs/en/use/overview)",
        "[RedundantLocale](/docs/en/beta/use/overview)",
        "[BrokenStableOptOut](/docs/stable/does-not-exist)",
      ].join("\n"),
    );

    const betaErrors = checkContentLinks(dir, betaRoot, undefined, { channel: "beta" });
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Broken internal docs link") &&
          msg.includes("/docs/build-a-plugin/graaljs-scripts"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Broken internal docs link") &&
          msg.includes("/docs/beta/build-a-plugin/graaljs-scripts"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Broken internal docs link") && msg.includes("/docs/use/missing-page"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Redundant beta prefix") && msg.includes("/docs/beta/beta/use/overview"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Channel-leaking localized docs link") &&
          msg.includes("/docs/en/use/overview"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Redundant locale prefix") && msg.includes("/docs/en/beta/use/overview"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Broken stable docs link") && msg.includes("/docs/stable/does-not-exist"),
      ),
    );

    writeFixtureFile(
      stableRoot,
      "bad-stable.mdx",
      "---\ntitle: BadStable\ndescription: BadStable\n---\n[RedundantStable](/docs/stable/use/overview) [BetaLeak](/docs/beta/use/overview)\n",
    );
    const stableErrors = checkContentLinks(dir, stableRoot, undefined, { channel: "stable" });
    assert.ok(
      stableErrors.some(
        (msg) =>
          msg.includes("Redundant stable prefix") && msg.includes("/docs/stable/use/overview"),
      ),
    );
    assert.ok(
      stableErrors.some(
        (msg) =>
          msg.includes("Broken internal docs link") && msg.includes("/docs/beta/use/overview"),
      ),
    );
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

test("checkChannelContentGuards allows Beta historical 0.70.17 context while rejecting 0.70.17-beta.3 and non-historical 0.70.17", () => {
  withTempDir((dir) => {
    const manifest = {
      format: "turboism-docs.channels/v1",
      retiredVersions: ["0.67.4", "5.3.04"],
      channels: {
        stable: {
          version: "0.70.16",
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: ["0.70.17", "0.70.18"],
        },
        beta: {
          version: "0.70.18-beta.1",
          contentDir: "content/docs/beta",
          noindex: true,
          disallowedVersionPrefixes: ["0.70.17"],
        },
      },
    };
    writeFixtureFile(dir, "docs-channels.json", JSON.stringify(manifest));
    writeFixtureFile(
      dir,
      "content/docs/stable/ok.mdx",
      "---\ntitle: Stable\ndescription: Stable\n---\nSupports 0.70.16.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/ok.mdx",
      "---\ntitle: Beta OK\ndescription: Beta OK\n---\nIntroduced in 0.70.17 Beta (`[0.70.17,)`) and current Beta is 0.70.18-beta.1.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/bad.mdx",
      "---\ntitle: Beta Bad\ndescription: Beta Bad\n---\nBuilt from `0.70.17-beta.3` or install `0.70.17`.\n",
    );

    const errors = checkChannelContentGuards(dir);
    assert.ok(!errors.some((msg) => msg.includes("content/docs/beta/ok.mdx")));
    assert.ok(
      errors.some(
        (msg) => msg.includes('Disallowed version "0.70.17-beta.3"') && msg.includes("bad.mdx"),
      ),
    );
    assert.ok(
      errors.some((msg) => msg.includes('Disallowed version "0.70.17"') && msg.includes("bad.mdx")),
    );
  });
});

test("checkChannelContentGuards enforces Beta release-tag feature gates for turboism-plugin CLI and Python root cubism-versions.json without false positives on Java sidecars", () => {
  withTempDir((dir) => {
    const betaFeatureGates = {
      pythonPluginCli: {
        minVersion: "0.70.19-beta.2",
        blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
      },
      pythonRootCubismVersionsSidecar: {
        minVersion: "0.70.19-beta.2",
        blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
      },
    };
    const makeManifest = (betaVersion) => ({
      format: "turboism-docs.channels/v1",
      retiredVersions: ["0.67.4", "5.3.04"],
      channels: {
        stable: {
          version: "0.70.16",
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: ["0.70.17", "0.70.18", "0.70.19"],
        },
        beta: {
          version: betaVersion,
          contentDir: "content/docs/beta",
          noindex: true,
          disallowedVersionPrefixes: ["0.70.17", "0.70.18"],
          featureGates: betaFeatureGates,
        },
      },
    });

    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify(makeManifest("0.70.19-beta.1"), null, 2),
    );
    writeFixtureFile(
      dir,
      "lib/compatibility/beta-data.json",
      JSON.stringify({ sourceCommitFull: "2b475824707265681f384c9e9502f0c43e5097f5" }, null, 2),
    );
    writeFixtureFile(
      dir,
      "content/docs/stable/ok.mdx",
      "---\ntitle: Stable\ndescription: Stable\n---\nSupports 0.70.16.\n",
    );
    // Allowed Java sidecar, templates, and Java JAR filenames
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/manifest.mdx",
      "---\ntitle: Manifest\ndescription: Manifest\n---\nJava JARs place version metadata at `META-INF/turboism/cubism-versions.json`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/quick-start.mdx",
      "---\ntitle: Quick Start\ndescription: Quick Start\n---\nUse `turboism-plugin-template` or `turboism-python-plugin-template` to build `myplugin-turboism-plugin-0.1.0.jar` with `META-INF/turboism/cubism-versions.json`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/first-plugin/read-the-model.mdx",
      '---\ntitle: Read Model\ndescription: Java tutorial\n---\nOpen `src/main/resources/META-INF/turboism/cubism-versions.json`.\n```json title="cubism-versions.json"\n{}\n```\n',
    );
    // Blocked unreleased CLI and Python root sidecar
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/cli-leak.mdx",
      "---\ntitle: CLI Leak\ndescription: CLI Leak\n---\nRun `turboism-plugin validate .` before shipping.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/module-cli-leak.mdx",
      "---\ntitle: Module CLI Leak\ndescription: Module CLI Leak\n---\nRun `python -m turboism.plugin_cli package .`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/python-sidecar-leak.mdx",
      "---\ntitle: Sidecar Leak\ndescription: Sidecar Leak\n---\nPlace `cubism-versions.json` next to `plugin.json` in your Python plugin ZIP.\n",
    );

    const beta1Errors = checkChannelContentGuards(dir);
    assert.ok(!beta1Errors.some((msg) => msg.includes("manifest.mdx")), beta1Errors.join("\n"));
    assert.ok(!beta1Errors.some((msg) => msg.includes("quick-start.mdx")), beta1Errors.join("\n"));
    assert.ok(
      !beta1Errors.some((msg) => msg.includes("read-the-model.mdx")),
      beta1Errors.join("\n"),
    );
    assert.ok(
      beta1Errors.some(
        (msg) =>
          msg.includes("pythonPluginCli") &&
          msg.includes("turboism-plugin") &&
          msg.includes("cli-leak.mdx"),
      ),
      beta1Errors.join("\n"),
    );
    assert.ok(
      beta1Errors.some(
        (msg) =>
          msg.includes("pythonPluginCli") &&
          msg.includes("turboism.plugin_cli") &&
          msg.includes("module-cli-leak.mdx"),
      ),
      beta1Errors.join("\n"),
    );
    assert.ok(
      beta1Errors.some(
        (msg) =>
          msg.includes("pythonRootCubismVersionsSidecar") &&
          msg.includes("cubism-versions.json") &&
          msg.includes("python-sidecar-leak.mdx"),
      ),
      beta1Errors.join("\n"),
    );

    // Bumping Beta version to 0.70.19-beta.2 while beta-data.json still points to the v0.70.19-beta.1 commit stays blocked.
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify(makeManifest("0.70.19-beta.2"), null, 2),
    );
    const staleCommitErrors = checkChannelContentGuards(dir);
    assert.ok(
      staleCommitErrors.some(
        (msg) =>
          msg.includes("2b475824707265681f384c9e9502f0c43e5097f5") && msg.includes("cli-leak.mdx"),
      ),
      staleCommitErrors.join("\n"),
    );
    assert.ok(
      staleCommitErrors.some(
        (msg) =>
          msg.includes("2b475824707265681f384c9e9502f0c43e5097f5") &&
          msg.includes("python-sidecar-leak.mdx"),
      ),
      staleCommitErrors.join("\n"),
    );

    // Upgrading both Beta version (>= 0.70.19-beta.2) and beta-data.json sourceCommitFull unblocks the features.
    writeFixtureFile(
      dir,
      "lib/compatibility/beta-data.json",
      JSON.stringify({ sourceCommitFull: "f09cf8bf7e10587cd1e2c01c477649925dc39bfc" }, null, 2),
    );
    assert.deepEqual(checkChannelContentGuards(dir), []);
  });
});

test("checkChannelContentGuards enforces Beta release-tag feature gates for @subscribe_event failure boundaries and entrypoint pre-discovery across all 4 locales", () => {
  withTempDir((dir) => {
    const betaFeatureGates = {
      pythonSubscribeEventFailureBoundary: {
        minVersion: "0.70.19-beta.2",
        blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
        upstreamCommits: ["16e29851e9faf537d5bb83b0f8e935f397a61d34"],
      },
      pythonEntrypointEventPrediscovery: {
        minVersion: "0.70.19-beta.2",
        blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
        upstreamCommits: ["16e29851e9faf537d5bb83b0f8e935f397a61d34"],
      },
    };
    const makeManifest = (betaVersion) => ({
      format: "turboism-docs.channels/v1",
      retiredVersions: ["0.67.4", "5.3.04"],
      channels: {
        stable: {
          version: "0.70.16",
          contentDir: "content/docs/stable",
          disallowedVersionPrefixes: ["0.70.17", "0.70.18", "0.70.19"],
        },
        beta: {
          version: betaVersion,
          contentDir: "content/docs/beta",
          noindex: true,
          disallowedVersionPrefixes: ["0.70.17", "0.70.18"],
          featureGates: betaFeatureGates,
        },
      },
    });

    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify(makeManifest("0.70.19-beta.1"), null, 2),
    );
    writeFixtureFile(
      dir,
      "lib/compatibility/beta-data.json",
      JSON.stringify({ sourceCommitFull: "2b475824707265681f384c9e9502f0c43e5097f5" }, null, 2),
    );
    writeFixtureFile(
      dir,
      "content/docs/stable/ok.mdx",
      "---\ntitle: Stable\ndescription: Stable\n---\nSupports 0.70.16.\n",
    );

    // Allowed 0.70.19-beta.1 Python PL_ENABLE wording and Java @SubscribeEvent prose
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/valid-beta1.mdx",
      "---\ntitle: Valid Beta 1\ndescription: Valid\n---\nDuring `PL_ENABLE`, the Python worker calls `register_event_subscribers` on the entrypoint for `@subscribe_event` methods and closes them on `PL_DISABLE` / `PL_SHUTDOWN`. Java entrypoints use `@SubscribeEvent` with `turboism-event-processor`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/valid-beta1.zh.mdx",
      "---\ntitle: 有效文档\ndescription: 有效\n---\n在 `PL_ENABLE` 阶段，Python 工作进程自动对入口点调用 `register_event_subscribers` 注册 `@subscribe_event` 方法，并在 `PL_DISABLE` 时关闭。\n",
    );

    // Blocked leaks across all 4 locales
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/failure-boundary-leak.mdx",
      "---\ntitle: Failure Boundary\ndescription: Leak\n---\nPass `failure_boundary='demo'` to `@subscribe_event`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/no-interception-leak.zh.mdx",
      "---\ntitle: No Interception\ndescription: Leak\n---\n传入 `no_failure_interception=True` 可跳过集中式故障拦截。\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/bridge-leak.mdx",
      "---\ntitle: Bridge\ndescription: Leak\n---\nThe kernel discovers handlers through `PythonPluginBridge`.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/prediscover-en.mdx",
      "---\ntitle: EN Leak\ndescription: Leak\n---\nBefore `init(ctx)` executes, the kernel pre-discovers all `@subscribe_event` methods on the entrypoint.\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/prediscover-zh.zh.mdx",
      "---\ntitle: ZH Leak\ndescription: Leak\n---\n在 `init(ctx)` 执行前，内核会自动预发现入口点上的 `@subscribe_event` 方法。\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/prediscover-ja.ja.mdx",
      "---\ntitle: JA Leak\ndescription: Leak\n---\n`init(ctx)` の実行前に、カーネルはエントリポイント上の `@subscribe_event` メソッドを事前検出します。\n",
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/build-a-plugin/prediscover-ko.ko.mdx",
      "---\ntitle: KO Leak\ndescription: Leak\n---\n`init(ctx)`가 실행되기 전에 커널이 진입점의 `@subscribe_event` 메서드를 자동으로 사전 검색합니다.\n",
    );

    const beta1Errors = checkChannelContentGuards(dir);
    assert.ok(!beta1Errors.some((msg) => msg.includes("valid-beta1")), beta1Errors.join("\n"));
    assert.ok(
      beta1Errors.some(
        (msg) =>
          msg.includes("pythonSubscribeEventFailureBoundary") &&
          msg.includes("failure_boundary") &&
          msg.includes("failure-boundary-leak.mdx"),
      ),
      beta1Errors.join("\n"),
    );
    assert.ok(
      beta1Errors.some(
        (msg) =>
          msg.includes("pythonSubscribeEventFailureBoundary") &&
          msg.includes("no_failure_interception") &&
          msg.includes("no-interception-leak.zh.mdx"),
      ),
      beta1Errors.join("\n"),
    );
    for (const file of [
      "bridge-leak.mdx",
      "prediscover-en.mdx",
      "prediscover-zh.zh.mdx",
      "prediscover-ja.ja.mdx",
      "prediscover-ko.ko.mdx",
    ]) {
      assert.ok(
        beta1Errors.some(
          (msg) => msg.includes("pythonEntrypointEventPrediscovery") && msg.includes(file),
        ),
        `Expected pythonEntrypointEventPrediscovery error for ${file}, got:\n${beta1Errors.join("\n")}`,
      );
    }

    // Bumping Beta version to 0.70.19-beta.2 while beta-data.json still points to the v0.70.19-beta.1 commit stays blocked.
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify(makeManifest("0.70.19-beta.2"), null, 2),
    );
    const staleCommitErrors = checkChannelContentGuards(dir);
    assert.ok(
      staleCommitErrors.some(
        (msg) =>
          msg.includes("2b475824707265681f384c9e9502f0c43e5097f5") &&
          msg.includes("failure-boundary-leak.mdx"),
      ),
      staleCommitErrors.join("\n"),
    );
    assert.ok(
      staleCommitErrors.some(
        (msg) =>
          msg.includes("2b475824707265681f384c9e9502f0c43e5097f5") &&
          msg.includes("prediscover-ko.ko.mdx"),
      ),
      staleCommitErrors.join("\n"),
    );

    // Upgrading both Beta version (>= 0.70.19-beta.2) and beta-data.json sourceCommitFull unblocks both gates.
    writeFixtureFile(
      dir,
      "lib/compatibility/beta-data.json",
      JSON.stringify({ sourceCommitFull: "16e29851e9faf537d5bb83b0f8e935f397a61d34" }, null, 2),
    );
    assert.deepEqual(checkChannelContentGuards(dir), []);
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
        `---\ntitle: Modes\ndescription: Modes\n---\ndisabled-plugins.txt SecCheckCubismClosed exit code 6 block-scoped\n`,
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
        `---\ntitle: Uninstall\ndescription: Uninstall\n---\nUninstall is block-scoped (rem TURBOISM MANAGED BEGIN). Aborts if cubism-installations.json remains.\n`,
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
      "---\ntitle: Modes\ndescription: Modes\n---\n4. **GraalVM** — download now\ndisabled-plugins.txt SecCheckCubismClosed exit code 6 block-scoped\n",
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

test("checkInstallerContractDocs enforces channel-specific storage rules, BAT exit code 6, block-scoped uninstall, and rejects retired BAT conflict phrasing", () => {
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
        `---\ntitle: Install\ndescription: Install\n---\ndisabled-plugins.txt Ed25519 SHA-256 BUILTIN\\Administrators Win32_Process 3 ${allFlags}\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/installer-modes${suffix}.mdx`,
        `---\ntitle: Modes\ndescription: Modes\n---\ndisabled-plugins.txt SecCheckCubismClosed exit code 6 block-scoped\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/quick-start${suffix}.mdx`,
        `---\ntitle: Quick Start\ndescription: Quick Start\n---\nSelect First-Party Plugins\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/update-policy${suffix}.mdx`,
        `---\ntitle: Update Policy\ndescription: Update Policy\n---\nUpdate Policy\n`,
      );
      writeFixtureFile(
        contentRoot,
        `use/uninstall${suffix}.mdx`,
        `---\ntitle: Uninstall\ndescription: Uninstall\n---\nUninstall is block-scoped (rem TURBOISM MANAGED BEGIN). Aborts if cubism-installations.json remains.\n`,
      );
      writeFixtureFile(
        contentRoot,
        `development-status${suffix}.mdx`,
        `---\ntitle: Status\ndescription: Status\n---\nSelect First-Party Plugins\n`,
      );
    }

    // Beta channel passes with Ed25519 + SHA-256 + BUILTIN\Administrators
    assert.deepEqual(
      checkInstallerContractDocs(dir, contentRoot, manifestPath, undefined, { channel: "beta" }),
      [],
    );

    // Same beta content fails stable channel because POSIX/NTFS is missing
    const stableErrors = checkInstallerContractDocs(dir, contentRoot, manifestPath, undefined, {
      channel: "stable",
    });
    assert.ok(
      stableErrors.some(
        (msg) =>
          msg.includes("Missing private storage POSIX/NTFS/BUILTIN\\Administrators rules") &&
          msg.includes("use/installation.mdx"),
      ),
    );

    // Reintroduce retired FAT32/exFAT fail-closed claim in beta installation.zh.mdx
    writeFixtureFile(
      contentRoot,
      "use/installation.zh.mdx",
      `---\ntitle: 安装\ndescription: 安装\n---\ndisabled-plugins.txt Ed25519 SHA-256 BUILTIN\\Administrators Win32_Process 3 ${allFlags}\n在不支持 POSIX 权限或 ACL 的文件系统（例如 FAT32 或 exFAT）上，私有更新回执与缓存会安全地失败关闭（fail closed）。\n`,
    );
    // Omit Ed25519 in beta installation.mdx
    writeFixtureFile(
      contentRoot,
      "use/installation.mdx",
      `---\ntitle: Install\ndescription: Install\n---\ndisabled-plugins.txt SHA-256 BUILTIN\\Administrators Win32_Process 3 ${allFlags}\n`,
    );
    // Omit exit code 6 and block-scoped semantics in installer-modes.mdx
    writeFixtureFile(
      contentRoot,
      "use/installer-modes.mdx",
      "---\ntitle: Modes\ndescription: Modes\n---\ndisabled-plugins.txt SecCheckCubismClosed\n",
    );
    // Reintroduce retired BAT conflict-aborts-uninstall claim in uninstall.mdx and uninstall.ko.mdx
    writeFixtureFile(
      contentRoot,
      "use/uninstall.mdx",
      "---\ntitle: Uninstall\ndescription: Uninstall\n---\nIf edited, cleanup reports a conflict. Aborts if cubism-installations.json remains.\n",
    );
    writeFixtureFile(
      contentRoot,
      "use/uninstall.ko.mdx",
      "---\ntitle: 제거\ndescription: 제거\n---\n블록 단위 rem TURBOISM MANAGED BEGIN cubism-installations.json 정리는 충돌을 보고합니다.\n",
    );

    const betaErrors = checkInstallerContractDocs(dir, contentRoot, manifestPath, undefined, {
      channel: "beta",
    });
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Missing beta storage Ed25519/SHA-256/BUILTIN\\Administrators rules") &&
          msg.includes("use/installation.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Retired beta ACL fail-closed storage claim") &&
          msg.includes("use/installation.zh.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Missing BAT attention exit code 6") &&
          msg.includes("use/installer-modes.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Missing block-scoped BAT uninstall semantics") &&
          msg.includes("use/installer-modes.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Missing block-scoped BAT uninstall semantics") &&
          msg.includes("use/uninstall.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes('Missing BAT managed block marker "rem TURBOISM MANAGED BEGIN"') &&
          msg.includes("use/uninstall.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Retired BAT conflict/abort claim") && msg.includes("use/uninstall.mdx"),
      ),
    );
    assert.ok(
      betaErrors.some(
        (msg) =>
          msg.includes("Retired BAT conflict/abort claim") && msg.includes("use/uninstall.ko.mdx"),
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

  assert.deepEqual(
    buildChannelTargetsFromMissingSlugs({
      language: "en",
      activeChannel: CHANNEL_STABLE,
      currentDocSlug: "",
      missingTargetSlugs: ["build-a-plugin/graaljs-scripts"],
    }),
    {
      [CHANNEL_STABLE]: { href: "/en", isFallback: false },
      [CHANNEL_BETA]: { href: "/en/beta", isFallback: false },
    },
  );
  assert.deepEqual(
    buildChannelTargetsFromMissingSlugs({
      language: "en",
      activeChannel: CHANNEL_STABLE,
      currentDocSlug: "use/overview",
      missingTargetSlugs: ["build-a-plugin/graaljs-scripts"],
    }),
    {
      [CHANNEL_STABLE]: { href: "/en/use/overview", isFallback: false },
      [CHANNEL_BETA]: { href: "/en/beta/use/overview", isFallback: false },
    },
  );
  assert.deepEqual(
    buildChannelTargetsFromMissingSlugs({
      language: "en",
      activeChannel: CHANNEL_STABLE,
      currentDocSlug: "build-a-plugin/graaljs-scripts",
      missingTargetSlugs: ["build-a-plugin/graaljs-scripts"],
    }),
    {
      [CHANNEL_STABLE]: { href: "/en/build-a-plugin/graaljs-scripts", isFallback: false },
      [CHANNEL_BETA]: { href: "/en/beta", isFallback: true },
    },
  );
  assert.deepEqual(
    buildChannelTargetsFromMissingSlugs({
      language: "ja",
      activeChannel: CHANNEL_BETA,
      currentDocSlug: "build-a-plugin/python-sdk",
      missingTargetSlugs: ["build-a-plugin/python-sdk"],
    }),
    {
      [CHANNEL_STABLE]: { href: "/ja", isFallback: true },
      [CHANNEL_BETA]: { href: "/ja/beta/build-a-plugin/python-sdk", isFallback: false },
    },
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

    // Beta internal doc links (both unprefixed /docs/... and explicit /docs/beta/...)
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/use/overview",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `introduction.${lang}.mdx`,
      }),
      `/${lang}/beta/use/overview`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta/use/overview",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `introduction.${lang}.mdx`,
      }),
      `/${lang}/beta/use/overview`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/beta-notes",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta/beta-notes`,
    );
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
        href: "/docs/use/overview?v=1.0#section.2",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta/use/overview?v=1.0#section.2`,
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
        href: "/docs",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs#top",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta#top`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs?q=plugins",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/beta?q=plugins`,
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

    // Explicit opt-out from Beta to Stable via /docs/stable/...
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/stable",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}`,
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/stable/use/overview?v=1.0#top",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      `/${lang}/use/overview?v=1.0#top`,
    );

    // Already-localized links must not duplicate the locale segment or inject /beta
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
          href: `/docs/${targetLang}/use/overview`,
          language: lang,
          channel: CHANNEL_BETA,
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
        href: "/docs/sdk/index.html",
        language: lang,
        channel: CHANNEL_BETA,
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
        href: "/docs/api/search?query=plugin",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      "/api/search?query=plugin",
    );
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/_next/static/chunk.js",
        language: lang,
        channel: CHANNEL_BETA,
        pagePath: `index.${lang}.mdx`,
      }),
      "/_next/static/chunk.js",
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
    assert.equal(
      resolveDocsLinkHref({
        href: "/docs/assets/diagram.png",
        language: lang,
        channel: CHANNEL_BETA,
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
    const channel =
      relPath.startsWith("beta/") || relPath.startsWith(".channels/beta/")
        ? CHANNEL_BETA
        : CHANNEL_STABLE;
    const pagePath = relPath.replace(/^(?:stable|beta|\.channels\/beta)\//, "");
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
      const expectedPrefix =
        channel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
      if (
        !isNonLocalized &&
        !resolved.startsWith(`${expectedPrefix}/`) &&
        resolved !== expectedPrefix &&
        !resolved.startsWith(`${expectedPrefix}?`) &&
        !resolved.startsWith(`${expectedPrefix}#`)
      ) {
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
  const channelLayout = readFileSync(
    path.join(REPO_ROOT, "components", "docs-channel-layout.tsx"),
    "utf8",
  );
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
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

  for (const [label, source] of [
    ["lib/docs-page.tsx", docsPage],
    ["components/docs-channel-layout.tsx", channelLayout],
  ]) {
    assert.doesNotMatch(
      source,
      /\b(?:text|bg|border|ring|outline)-blue-\d+/,
      `${label} must use Violet V4 tokens instead of legacy blue-* classes`,
    );
    // A blurred sidebar is only acceptable behind the opaque mobile drawer surface that
    // keeps WCAG AA contrast for active links (see tests/contrast.test.mjs).
    if (source.includes("backdrop-blur")) {
      assert.match(
        source,
        /bg-white\/95 lg:bg-white\/60 backdrop-blur-md/,
        `${label} may only blur the sidebar behind the opaque mobile drawer surface`,
      );
    }
  }
  assert.equal(
    existsSync(path.join(REPO_ROOT, "app", "[lang]", "docs", "layout.tsx")),
    false,
    "unused app/[lang]/docs/layout.tsx must be removed",
  );
  assert.equal(
    existsSync(path.join(REPO_ROOT, "components", "thanks-star-link.tsx")),
    false,
    "unused components/thanks-star-link.tsx must be removed",
  );
  assert.match(docsPage, /<TranslationFallbackCallout\b/);

  assert.match(channelLayout, /<ChannelSwitcher\b/);
  assert.match(docsPage, /<ChannelSwitcher\b[\s\S]*variant="compact"/);

  for (const key of ["stableSummary", "betaSummary"]) {
    const matches = [...layoutShared.matchAll(new RegExp(`\\b${key}:`, "g"))];
    assert.equal(matches.length, 5, `Expected interface + 4 localized entries for ${key}`);
  }
});

test("channel layouts hoist DocsLayout above catch-all slugs and pass compact missing-slug diffs instead of full slug arrays", () => {
  const stableLayout = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "(stable)", "layout.tsx"),
    "utf8",
  );
  const betaLayout = readFileSync(
    path.join(REPO_ROOT, "app", "[lang]", "beta", "layout.tsx"),
    "utf8",
  );
  const channelLayout = readFileSync(
    path.join(REPO_ROOT, "components", "docs-channel-layout.tsx"),
    "utf8",
  );
  const docsPage = readFileSync(path.join(REPO_ROOT, "lib", "docs-page.tsx"), "utf8");
  const switcher = readFileSync(path.join(REPO_ROOT, "components", "channel-switcher.tsx"), "utf8");
  const sourceModule = readFileSync(path.join(REPO_ROOT, "lib", "source.ts"), "utf8");

  for (const [label, source] of [
    ["app/[lang]/(stable)/layout.tsx", stableLayout],
    ["app/[lang]/beta/layout.tsx", betaLayout],
    ["components/docs-channel-layout.tsx", channelLayout],
  ]) {
    assert.doesNotMatch(
      source,
      /\bslug\b/,
      `${label} must not depend on dynamic slug params so DocsLayout stays hoisted across intra-channel navigation`,
    );
    assert.doesNotMatch(
      source,
      /\b(stableSlugs|betaSlugs)\b/,
      `${label} must not serialize full stableSlugs or betaSlugs arrays`,
    );
  }

  assert.match(channelLayout, /\bgetMissingChannelSlugs\b/);
  assert.match(channelLayout, /<ChannelSwitcherProvider\b[\s\S]*missingTargetSlugs=\{/);
  assert.doesNotMatch(
    docsPage,
    /\b(stableSlugs|betaSlugs|getChannelSlugs|getMissingChannelSlugs)\b/,
    "lib/docs-page.tsx must not serialize slug arrays per page",
  );
  assert.match(
    docsPage,
    /channel === CHANNEL_BETA \? resolveChannelTargets\(lang, docSlug\)/,
    "lib/docs-page.tsx should only call resolveChannelTargets for BetaPrereleaseBanner on Beta pages",
  );
  assert.match(
    switcher,
    /\bbuildChannelTargetsFromMissingSlugs\b/,
    "components/channel-switcher.tsx must derive targets client-side from pathname and missingTargetSlugs",
  );
  assert.match(
    switcher,
    /\bextractDocSlugFromPathname\b/,
    "components/channel-switcher.tsx must extract the current doc slug from usePathname()",
  );
  assert.match(
    sourceModule,
    /\bcache\(/,
    "lib/source.ts must memoize channel target lookups with React cache()",
  );
});

test("checkPythonSdkSnippets validates turboism.* imports against generated HTML and rejects broken Action imports", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism.html",
      '<section id="authoring_transaction"></section><section id="subscribe_event"></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/action.html",
      '<section id="ActionRegistry"><div id="ActionRegistry.Action"></div></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/cubism/id.html",
      '<section id="ParameterId"></section>',
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.mdx",
      [
        "---",
        "title: Python SDK",
        "description: Python SDK",
        "---",
        '```python title="main.py"',
        "from turboism import authoring_transaction, subscribe_event",
        "from turboism.action import ActionRegistry",
        "from turboism.cubism.id import ParameterId",
        "```",
        "",
      ].join("\n"),
    );

    assert.deepEqual(checkPythonSdkSnippets(dir, contentRoot), []);

    writeFixtureFile(
      contentRoot,
      "build-a-plugin/broken.mdx",
      [
        "---",
        "title: Broken",
        "description: Broken",
        "---",
        "```python",
        "from turboism.action import Action",
        "from turboism.cubism.id import MissingSymbol",
        "from turboism.nonexistent import Foo",
        "```",
        "",
      ].join("\n"),
    );

    const errors = checkPythonSdkSnippets(dir, contentRoot);
    assert.ok(
      errors.some(
        (msg) => msg.includes("ActionRegistry.Action") && msg.includes("build-a-plugin/broken.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Unknown Python SDK symbol "MissingSymbol"') &&
          msg.includes("build-a-plugin/broken.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Unknown Python SDK module "turboism.nonexistent"') &&
          msg.includes("build-a-plugin/broken.mdx"),
      ),
    );
  });
});

test("checkStablePublishDocs enforces 32 MiB / 128 MiB directory limits, 16 MiB Stable desktop verifier cap, and shipped directory capabilities across all locales", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "stable");
    const reservedSlugs =
      "`submit` `dashboard` `publishers` `api` `admin` `auth` `login` `logout` `not-found` `sitemap.xml` `robots.txt` /publishers/<publisherSlug>";
    const sharedCapabilities = `POST /api/media/upload 2 MiB 64x64 4096x4096 altText META-INF/turboism/changelog/CHANGELOG.md 64 KiB 82 isKnownPermissionId needs-security-review evaluateAutoMergeEligibility missing_security_audit 3 MiB localStorage java.awt.Desktop SocketFactory ServerSocketFactory HttpServer URL.getContent AsynchronousFileChannel AsynchronousSocketChannel FileInputStream FileReader FileSystemProvider Formatter ZipFile JarFile ImageIO loadLibrary Expression Statement XMLDecoder ToolProvider javax.naming.* /api/submissions/ci-release trustedWorkflows id-token: write dryRun autoMerge.manualReviewReasons ${reservedSlugs}`;
    const validPages = {
      "": `Normalized Java \`.jar\` up to 32 MiB compressed / 128 MiB uncompressed. Stable (\`<= 0.70.16\`) desktop catalog verifier cap is 16 MiB. Enforces **82** canonical SDK permission IDs. ${sharedCapabilities}`,
      ".zh": `规范化 Java \`.jar\` 压缩上限 32 MiB、解压上限 128 MiB。Stable（\`<= 0.70.16\`）桌面端目录校验器上限为 16 MiB。严格校验 **82** 项规范 SDK 权限 ID。${sharedCapabilities}`,
      ".ja": `正規化 Java \`.jar\` は圧縮後 32 MiB、展開後 128 MiB。Stable（\`<= 0.70.16\`）デスクトップカタログ検証器は 16 MiB。**82** 種類の正規 SDK permission ID を検証。${sharedCapabilities}`,
      ".ko": `정규화 Java \`.jar\` 압축 32 MiB, 비압축 128 MiB. Stable(\`<= 0.70.16\`) 데스크톱 카탈로그 검증기 상한은 16 MiB. **82**개 표준 SDK 권한 ID를 검증. ${sharedCapabilities}`,
    };
    for (const [suffix, body] of Object.entries(validPages)) {
      writeFixtureFile(contentRoot, `build-a-plugin/publish${suffix}.mdx`, body);
    }
    assert.deepEqual(checkStablePublishDocs(contentRoot), []);

    const stalePermissionPhrases = {
      "": "Normalized Java `.jar` up to 100 MiB compressed / 400 MiB uncompressed. Enforces **55** canonical SDK permission IDs, **60** canonical SDK permission IDs, **72** canonical SDK permission IDs, and **80** canonical SDK permission IDs. skipped-python pathlib.Path.open",
      ".zh":
        "Normalized Java `.jar` up to 100 MiB compressed / 400 MiB uncompressed. 严格校验 **55** 项规范 SDK 权限 ID、**60** 项规范 SDK 权限 ID、**72** 项规范 SDK 权限 ID 与 **80** 项规范 SDK 权限 ID。skipped-python pathlib.Path.open",
      ".ja":
        "Normalized Java `.jar` up to 100 MiB compressed / 400 MiB uncompressed. **55** 種類の正規 SDK permission ID、**60** 種類の正規 SDK permission ID、**72** 種類の正規 SDK permission ID、**80** 種類の正規 SDK permission ID を検証。skipped-python pathlib.Path.open",
      ".ko":
        "Normalized Java `.jar` up to 100 MiB compressed / 400 MiB uncompressed. **55**개 표준 SDK 권한 ID, **60**개 표준 SDK 권한 ID, **72**개 표준 SDK 권한 ID, **80**개 표준 SDK 권한 ID를 검증. skipped-python pathlib.Path.open",
    };
    for (const [suffix, body] of Object.entries(stalePermissionPhrases)) {
      writeFixtureFile(contentRoot, `build-a-plugin/publish${suffix}.mdx`, body);
    }
    const errors = checkStablePublishDocs(contentRoot);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      assert.ok(errors.some((msg) => msg.includes("100 MiB") && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes("400 MiB") && msg.includes(pubFile)));
      assert.ok(
        errors.some((msg) => msg.includes("55 canonical SDK permissions") && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some((msg) => msg.includes("60 canonical SDK permissions") && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some((msg) => msg.includes("72 canonical SDK permissions") && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some((msg) => msg.includes("80 canonical SDK permissions") && msg.includes(pubFile)),
      );
      assert.ok(errors.some((msg) => msg.includes('"32 MiB"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"0.70.16"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"82"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"java.awt.Desktop"') && msg.includes(pubFile)));
      assert.ok(
        errors.some((msg) => msg.includes('"FileSystemProvider"') && msg.includes(pubFile)),
      );
      assert.ok(errors.some((msg) => msg.includes('"`publishers`"') && msg.includes(pubFile)));
      assert.ok(
        errors.some((msg) => msg.includes('"missing_security_audit"') && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some((msg) => msg.includes('"POST /api/media/upload"') && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some(
          (msg) =>
            msg.includes('"META-INF/turboism/changelog/CHANGELOG.md"') && msg.includes(pubFile),
        ),
      );
      assert.ok(
        errors.some((msg) => msg.includes('"isKnownPermissionId"') && msg.includes(pubFile)),
      );
      assert.ok(
        errors.some((msg) => msg.includes('"needs-security-review"') && msg.includes(pubFile)),
      );
      assert.ok(errors.some((msg) => msg.includes('"localStorage"') && msg.includes(pubFile)));
      assert.ok(
        errors.some(
          (msg) => msg.includes('"/api/submissions/ci-release"') && msg.includes(pubFile),
        ),
      );
      assert.ok(errors.some((msg) => msg.includes('"trustedWorkflows"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"id-token: write"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"dryRun"') && msg.includes(pubFile)));
      assert.ok(
        errors.some(
          (msg) => msg.includes('"autoMerge.manualReviewReasons"') && msg.includes(pubFile),
        ),
      );
      assert.ok(errors.some((msg) => msg.includes('"skipped-python"') && msg.includes(pubFile)));
      assert.ok(errors.some((msg) => msg.includes('"pathlib.Path.open"') && msg.includes(pubFile)));
    }
  });
});

test("checkBetaPublishDocs flags stale Java/Python archive limits, Beta 16 MiB verifier caps, requiresCubism default false, schemaVersion 2-only claims, skipped audits, missing capability docs, and .jar-only GitHub Release claims across all locales", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    const reservedSlugs =
      "`submit` `dashboard` `publishers` `api` `admin` `auth` `login` `logout` `not-found` `sitemap.xml` `robots.txt` /publishers/<publisherSlug>";
    const sharedCapabilities = `POST /api/media/upload 2 MiB 64x64 4096x4096 altText META-INF/turboism/changelog/CHANGELOG.md 64 KiB 82 isKnownPermissionId needs-security-review evaluateAutoMergeEligibility missing_security_audit 3 MiB localStorage java.awt.Desktop SocketFactory ServerSocketFactory HttpServer URL.getContent AsynchronousFileChannel AsynchronousSocketChannel FileInputStream FileReader FileSystemProvider Formatter ZipFile JarFile ImageIO loadLibrary Expression Statement XMLDecoder ToolProvider javax.naming.* /api/submissions/ci-release trustedWorkflows id-token: write dryRun autoMerge.manualReviewReasons ${reservedSlugs} skipped-python skipped_python_audit NFKC SENSITIVE_DUNDER_ATTRS MAX_ALIAS_PASSES MAX_ALIAS_HOPS 14 __dict__ PEP 263 vars globals locals filesystemModules (16 modules) _codecs _bz2 _lzma _dbm _gdbm sqlite3 _sqlite3 zipfile dynamicModules (26 modules) importlib _imp _frozen_importlib zipimport pkgutil pydoc _pickle _operator.attrgetter timeit processModules asyncio.subprocess _multiprocessing osProcessAttrs networkModules _socket _ssl webbrowser pathlibReadMethods pathlibWriteMethods pathlib.Path.open turboism.host.unsafe 1,024 32 MiB .py .pyw`;
    const pythonPreflightTokens = "100 .pyc .pyo .whl .egg .so .pyd .dll .dylib";
    const validPublishPages = {
      "": [
        "## Prepare a Java plugin JAR",
        "- Normalized Java JAR up to 32 MiB compressed / 128 MiB uncompressed; Beta (`>= 0.70.19-beta.1`) desktop verifier accepts 32 MiB, Stable (`<= 0.70.16`) accepts 16 MiB.",
        "## Prepare a Python plugin ZIP",
        `- Directory preflight rules: ${pythonPreflightTokens}`,
        '- Put `plugin.json` (`schemaVersion` `2`–`5`, `language: "py"` or `"python"`, at most 64 KiB) at root with `i18n` `.properties` bundles and `CHANGELOG.md`.',
        "- Both local runtime and Plugin Directory enforce 32 MiB / 128 MiB / 2,048 entries.",
        '- Preflight and runtime default `environment.requiresCubism` to `true`; set `"environment": { "requiresCubism": false }` for non-Cubism plugins and run scanPythonZip.',
        "## Submit through the Plugin Directory wizard",
        `- **GitHub Release Import** links one Java \`.jar\` (32 MiB) or Python \`.zip\` (32 MiB) asset. ${sharedCapabilities}`,
        "### Automate releases with GitHub Actions (OIDC)",
        "- Supports Java `.jar` and Python `.zip` assets via `/api/submissions/ci-release`, `trustedWorkflows`, `id-token: write`, `dryRun`, `autoMerge.manualReviewReasons`, and `skipped_python_audit`.",
      ].join("\n"),
      ".zh": [
        "## 准备 Java 插件 JAR",
        "- 规范化 Java JAR 上限 32 MiB / 128 MiB；Beta（`>= 0.70.19-beta.1`）校验器为 32 MiB，Stable（`<= 0.70.16`）为 16 MiB。",
        "## 准备 Python 插件 ZIP",
        `- 插件目录预检规则：${pythonPreflightTokens}`,
        "- 将 `plugin.json`（`schemaVersion` `2`–`5`）放在根目录，支持 `i18n` `.properties` 与 `CHANGELOG.md`。",
        "- 本地运行时与插件目录均限制 32 MiB / 128 MiB / 2,048。",
        "- 预检与运行时均将 `environment.requiresCubism` 默认设为 `true`，并运行 scanPythonZip。",
        "## 通过插件目录向导提交",
        `- **GitHub Release 导入** 关联 Java \`.jar\`（32 MiB）或 Python \`.zip\`（32 MiB）资产。${sharedCapabilities}`,
        "### 使用 GitHub Actions (OIDC) 自动发布",
        "- 支持 Java `.jar` 与 Python `.zip` 资产，覆盖 `/api/submissions/ci-release`、`trustedWorkflows`、`id-token: write`、`dryRun`、`autoMerge.manualReviewReasons` 与 `skipped_python_audit`。",
      ].join("\n"),
      ".ja": [
        "## Java プラグイン JAR を準備する",
        "- 正規化 Java JAR は 32 MiB / 128 MiB。Beta（`>= 0.70.19-beta.1`）検証器は 32 MiB、Stable（`<= 0.70.16`）は 16 MiB。",
        "## Python プラグイン ZIP を準備する",
        `- ディレクトリプリフライト規則：${pythonPreflightTokens}`,
        "- `plugin.json`（`schemaVersion` `2`–`5`）をルートに置き、`i18n` の `.properties` と `CHANGELOG.md` を含めます。",
        "- ローカルと Plugin Directory はどちらも 32 MiB / 128 MiB / 2,048。",
        "- プリフライトとランタイムは `environment.requiresCubism` を既定で `true` とし scanPythonZip を実行します。",
        "## Plugin Directory ウィザードで提出する",
        `- **GitHub Release Import** は Java \`.jar\`（32 MiB）または Python \`.zip\`（32 MiB）アセットをリンクします。${sharedCapabilities}`,
        "### GitHub Actions (OIDC) でリリースを自動化する",
        "- Java `.jar` と Python `.zip` の両方をサポートし、`/api/submissions/ci-release`、`trustedWorkflows`、`id-token: write`、`dryRun`、`autoMerge.manualReviewReasons`、`skipped_python_audit` を検証します。",
      ].join("\n"),
      ".ko": [
        "## Java 플러그인 JAR 준비",
        "- 정규화 Java JAR은 32 MiB / 128 MiB. Beta(`>= 0.70.19-beta.1`) 검증기는 32 MiB, Stable(`<= 0.70.16`)은 16 MiB.",
        "## Python 플러그인 ZIP 준비",
        `- 디렉터리 사전 검사 규칙: ${pythonPreflightTokens}`,
        "- `plugin.json`(`schemaVersion` `2`–`5`)을 루트에 두고 `i18n` `.properties`와 `CHANGELOG.md`를 포함합니다.",
        "- 로컬과 플러그인 디렉터리 모두 32 MiB / 128 MiB / 2,048.",
        "- 사전 검사와 런타임 모두 `environment.requiresCubism` 기본값을 `true`로 처리하며 scanPythonZip을 실행합니다.",
        "## 플러그인 디렉터리 마법사로 제출",
        `- **GitHub Release 가져오기**는 Java \`.jar\`(32 MiB) 또는 Python \`.zip\`(32 MiB) 자산을 연결합니다. ${sharedCapabilities}`,
        "### GitHub Actions (OIDC)로 릴리스 자동화",
        "- Java `.jar` 및 Python `.zip` 자산을 지원하며 `/api/submissions/ci-release`, `trustedWorkflows`, `id-token: write`, `dryRun`, `autoMerge.manualReviewReasons`, `skipped_python_audit`를 다룹니다.",
      ].join("\n"),
    };
    const validPythonSdkPages = {
      "": "Both runtime and Plugin Directory preflight accept `schemaVersion` `2` through `5`, default `environment.requiresCubism` to `true`, and enforce **32 MiB** compressed (128 MiB uncompressed, 2,048 entries) with Beta (`>= 0.70.19-beta.1`) desktop verifier.",
      ".zh":
        "运行时与插件目录预检均接受 `schemaVersion` `2` 至 `5`，默认 `environment.requiresCubism` 为 `true`，Beta（`>= 0.70.19-beta.1`）与目录均执行 **32 MiB** 压缩（128 MiB 解压、2,048 个条目）上限。",
      ".ja":
        "ランタイムと Plugin Directory プリフライトはどちらも `schemaVersion` `2`〜`5` を受理し、`environment.requiresCubism` を既定 `true` とし、Beta（`>= 0.70.19-beta.1`）を含め **32 MiB**（展開後 128 MiB、2,048 エントリ）を適用します。",
      ".ko":
        "런타임과 플러그인 디렉터리 사전 검사 모두 `schemaVersion` `2`–`5`를 허용하며 `environment.requiresCubism` 기본값은 `true`, Beta(`>= 0.70.19-beta.1`)를 포함해 **32 MiB**(압축 해제 128 MiB, 항목 2,048개)를 적용합니다.",
    };
    const validTroubleshootingPages = {
      "": "Python `.zip` limits for local, Plugin Directory, and Beta (`>= 0.70.19-beta.1`) desktop verifier are 32 MiB compressed and 128 MiB uncompressed.",
      ".zh":
        "本地、插件目录与 Beta（`>= 0.70.19-beta.1`）桌面端目录校验器上限为压缩后 32 MiB、解压后 128 MiB。",
      ".ja":
        "ローカル、Plugin Directory、Beta（`>= 0.70.19-beta.1`）デスクトップカタログ検証器の上限は圧縮後 32 MiB、展開後 128 MiB。",
      ".ko":
        "로컬, 플러그인 디렉터리, Beta(`>= 0.70.19-beta.1`) 데스크톱 카탈로그 검증기 제한은 압축 32 MiB, 비압축 128 MiB.",
    };

    for (const [suffix, body] of Object.entries(validPublishPages)) {
      writeFixtureFile(contentRoot, `build-a-plugin/publish${suffix}.mdx`, body);
    }
    for (const [suffix, body] of Object.entries(validPythonSdkPages)) {
      writeFixtureFile(contentRoot, `build-a-plugin/python-sdk${suffix}.mdx`, body);
      writeFixtureFile(contentRoot, `build-a-plugin/overview${suffix}.mdx`, body);
      writeFixtureFile(contentRoot, `build-a-plugin/llm-coding-context${suffix}.mdx`, body);
      writeFixtureFile(contentRoot, `concepts/automation${suffix}.mdx`, body);
    }
    for (const [suffix, body] of Object.entries(validTroubleshootingPages)) {
      writeFixtureFile(contentRoot, `troubleshooting${suffix}.mdx`, body);
    }
    assert.deepEqual(checkBetaPublishDocs(contentRoot), []);

    writeFixtureFile(
      contentRoot,
      "build-a-plugin/publish.mdx",
      [
        "## Prepare a Python plugin ZIP",
        '- Put `plugin.json` (`schemaVersion: 2`, `language: "py"`) at root. Enforces **55** canonical SDK permission IDs, **60** canonical SDK permission IDs, **72** canonical SDK permission IDs, and **80** canonical SDK permission IDs. Checks **13** sensitive dunder attributes.',
        "- Keep the ZIP at or below 16 MiB, uncompressed content at or below 64 MiB, and entries at or below 512.",
        "- Plugin Directory accepts up to 100 MiB compressed, 400 MiB uncompressed, and 65,536 entries.",
        "- Records requiresCubism: false, preflight defaults `requiresCubism` to `false`, and skips the JVM bytecode audit.",
        "- Keep catalog-distributed ZIPs at or below 16 MiB until the desktop verifier cap rises.",
        "## Submit through the Plugin Directory wizard",
        "- **GitHub Release Import** links one `.jar` asset of at most 16 MiB. The current picker lists `.jar` assets only.",
      ].join("\n"),
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/publish.zh.mdx",
      [
        "## 准备 Python 插件 ZIP",
        "- 将 `plugin.json`（`schemaVersion: 2`）放在根目录；插件目录允许 100 MiB / 400 MiB / 65,536，严格校验 **55** 项规范 SDK 权限 ID、**60** 项规范 SDK 权限 ID、**72** 项规范 SDK 权限 ID 与 **80** 项规范 SDK 权限 ID，检测 **13** 个敏感 dunder 属性。",
        "- 插件目录预检缺省时会将 `requiresCubism` 默认设为 `false`，并跳过 JVM 字节码审计。",
        "- 在桌面端校验器上限提高前保持 16 MiB 以内。",
        "## 通过插件目录向导提交",
        "- 当前选择器只列出 `.jar` 资产。",
      ].join("\n"),
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/publish.ja.mdx",
      [
        "## Python プラグイン ZIP を準備する",
        "- `plugin.json`（`schemaVersion: 2`）、Plugin Directory では 100 MiB / 400 MiB / 65,536、**55** 種類の正規 SDK permission ID、**60** 種類の正規 SDK permission ID、**72** 種類の正規 SDK permission ID、**80** 種類の正規 SDK permission ID を検証、**13** 個の機密 dunder 属性。",
        "- Plugin Directory プリフライトは省略時に `requiresCubism` を `false` に設定し、JVM バイトコード監査はスキップします。",
        "- デスクトップ検証器の上限が引き上げられるまで 16 MiB 以下。",
        "## Plugin Directory ウィザードで提出する",
        "- 現在の選択一覧は `.jar` アセットのみを表示します。",
      ].join("\n"),
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/publish.ko.mdx",
      [
        "## Python 플러그인 ZIP 준비",
        "- `plugin.json`(`schemaVersion: 2`), 플러그인 디렉터리는 100 MiB / 400 MiB / 65,536, **55**개 표준 SDK 권한 ID, **60**개 표준 SDK 권한 ID, **72**개 표준 SDK 권한 ID, **80**개 표준 SDK 권한 ID를 검증, **13**개 민감 dunder 속성.",
        "- 플러그인 디렉터리 사전 검사는 생략 시 `requiresCubism`을 `false`로 기본 설정하고 JVM 바이트코드 감사는 건너뜁니다.",
        "- 데스크톱 검증기 상한이 올라갈 때까지 16 MiB 이하로 유지하세요.",
        "## 플러그인 디렉터리 마법사로 제출",
        "- 현재 선택기는 `.jar` 자산만 표시합니다.",
      ].join("\n"),
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.mdx",
      "Plugin Directory preflight currently requires `schemaVersion` `2`, defaults `requiresCubism` to `false`, and enforces **100 MiB** and **16 MiB** until the desktop verifier cap rises.",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.zh.mdx",
      "插件目录预检目前要求 Python 提交使用 `schemaVersion` `2`，预检缺省时会将 `requiresCubism` 默认设为 `false`，规范化插件目录产物为 **100 MiB**，在桌面端校验器上限提高前为 16 MiB。",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.ja.mdx",
      "Plugin Directory のプリフライトは現在 Python 提出に対して `schemaVersion` `2` を要求し、プリフライトは省略時に `requiresCubism` を `false` に設定します。正規化済み Plugin Directory 成果物は **100 MiB**、デスクトップ検証器の上限が引き上げられるまで 16 MiB。",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.ko.mdx",
      "플러그인 디렉터리 사전 검사는 현재 Python 제출에 `schemaVersion` `2`를 요구하며 사전 검사는 생략 시 `requiresCubism`을 `false`로 기본 설정합니다. 정규화된 플러그인 디렉터리 아티팩트는 **100 MiB**, 데스크톱 검증기 상한이 올라갈 때까지 16 MiB.",
    );
    writeFixtureFile(
      contentRoot,
      "troubleshooting.mdx",
      "Plugin Directory limits (100 MiB normalized; keep catalog-distributed artifacts at or below 16 MiB for the current desktop verifier).",
    );
    writeFixtureFile(
      contentRoot,
      "troubleshooting.zh.mdx",
      "插件目录上限（归一化后 100 MiB；当前桌面端目录校验器上限为 16 MiB）。",
    );
    writeFixtureFile(
      contentRoot,
      "troubleshooting.ja.mdx",
      "Plugin Directory の上限（正規化後 100 MiB、現行デスクトップ検証器向けは 16 MiB 以下）。",
    );
    writeFixtureFile(
      contentRoot,
      "troubleshooting.ko.mdx",
      "플러그인 디렉터리 제한(정규화 100 MiB, 현재 데스크톱 카탈로그 검증기 기준 16 MiB 이하).",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/overview.mdx",
      "| Manifest | `schemaVersion` `2`–`5` (`2` required by Plugin Directory preflight) |",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/overview.zh.mdx",
      "| 清单 | `schemaVersion` `2`–`5`（插件目录预检要求 `2`） |",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/overview.ja.mdx",
      "| マニフェスト | `schemaVersion` `2`–`5`（Plugin Directory preflight では `2` が必須） |",
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/overview.ko.mdx",
      "| 매니페스트 | `schemaVersion` `2`–`5`(플러그인 디렉터리 사전 검사에서는 `2` 필수) |",
    );
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        contentRoot,
        `build-a-plugin/llm-coding-context${suffix}.mdx`,
        "Python plugins use `schemaVersion: 2`.",
      );
      writeFixtureFile(
        contentRoot,
        `concepts/automation${suffix}.mdx`,
        "Full-lifecycle Python plugins live under `plugins/<dir>/plugin.json` (`schemaVersion: 2`).",
      );
    }

    const errors = checkBetaPublishDocs(contentRoot);
    assert.ok(errors.some((msg) => msg.includes("16 MiB") && msg.includes("publish.mdx")));
    assert.ok(errors.some((msg) => msg.includes("64 MiB") && msg.includes("publish.mdx")));
    assert.ok(errors.some((msg) => msg.includes("512") && msg.includes("publish.mdx")));
    assert.ok(
      errors.some((msg) => msg.includes("requiresCubism: false") && msg.includes("publish.mdx")),
    );
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      const sdkFile = `build-a-plugin/python-sdk${suffix}.mdx`;
      const trbFile = `troubleshooting${suffix}.mdx`;
      const overviewFile = `build-a-plugin/overview${suffix}.mdx`;
      const llmFile = `build-a-plugin/llm-coding-context${suffix}.mdx`;
      const automationFile = `concepts/automation${suffix}.mdx`;
      assert.ok(
        errors.some((msg) => msg.includes("100 MiB") && msg.includes(pubFile)),
        `Expected stale 100 MiB violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("400 MiB") && msg.includes(pubFile)),
        `Expected stale 400 MiB violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("65,536") && msg.includes(pubFile)),
        `Expected stale 65,536 violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("schemaVersion: 2") && msg.includes(pubFile)),
        `Expected stale schemaVersion: 2 violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("skipped-audit") && msg.includes(pubFile)),
        `Expected skipped-audit violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes(".jar-only") && msg.includes(pubFile)),
        `Expected .jar-only violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("16 MiB Beta desktop verifier") && msg.includes(pubFile)),
        `Expected stale Beta 16 MiB verifier violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("requiresCubism default false") && msg.includes(pubFile)),
        `Expected stale preflight requiresCubism default false violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("55 canonical SDK permissions") && msg.includes(pubFile)),
        `Expected stale 55 canonical SDK permissions violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("60 canonical SDK permissions") && msg.includes(pubFile)),
        `Expected stale 60 canonical SDK permissions violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("72 canonical SDK permissions") && msg.includes(pubFile)),
        `Expected stale 72 canonical SDK permissions violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("80 canonical SDK permissions") && msg.includes(pubFile)),
        `Expected stale 80 canonical SDK permissions violation in ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes("13 sensitive dunder attributes") && msg.includes(pubFile),
        ),
        `Expected stale 13 sensitive dunder attributes violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"82"') && msg.includes(pubFile)),
        `Expected missing 82 permission count violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"`publishers`"') && msg.includes(pubFile)),
        `Expected missing publishers reserved route slug violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"pathlib.Path.open"') && msg.includes(pubFile)),
        `Expected missing pathlib.Path.open violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"filesystemModules"') && msg.includes(pubFile)),
        `Expected missing filesystemModules violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"dynamicModules"') && msg.includes(pubFile)),
        `Expected missing dynamicModules violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"__dict__"') && msg.includes(pubFile)),
        `Expected missing __dict__ token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"PEP 263"') && msg.includes(pubFile)),
        `Expected missing PEP 263 token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"java.awt.Desktop"') && msg.includes(pubFile)),
        `Expected missing java.awt.Desktop token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"1,024"') && msg.includes(pubFile)),
        `Expected missing 1,024 vendor quota violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"missing_security_audit"') && msg.includes(pubFile)),
        `Expected missing missing_security_audit violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"SENSITIVE_DUNDER_ATTRS"') && msg.includes(pubFile)),
        `Expected missing SENSITIVE_DUNDER_ATTRS violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"MAX_ALIAS_PASSES"') && msg.includes(pubFile)),
        `Expected missing MAX_ALIAS_PASSES violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"MAX_ALIAS_HOPS"') && msg.includes(pubFile)),
        `Expected missing MAX_ALIAS_HOPS violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('".pyc"') && msg.includes(pubFile)),
        `Expected missing .pyc violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"POST /api/media/upload"') && msg.includes(pubFile)),
        `Expected missing media upload capability token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"isKnownPermissionId"') && msg.includes(pubFile)),
        `Expected missing permission allowlist token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"needs-security-review"') && msg.includes(pubFile)),
        `Expected missing auto-merge security label token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"skipped-python"') && msg.includes(pubFile)),
        `Expected missing skipped-python token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('".properties"') && msg.includes(pubFile)),
        `Expected missing .properties i18n token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"CHANGELOG.md"') && msg.includes(pubFile)),
        `Expected missing Python ZIP CHANGELOG.md token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes('"/api/submissions/ci-release"') && msg.includes(pubFile),
        ),
        `Expected missing OIDC ci-release endpoint token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"trustedWorkflows"') && msg.includes(pubFile)),
        `Expected missing OIDC trustedWorkflows token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"id-token: write"') && msg.includes(pubFile)),
        `Expected missing OIDC id-token: write token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"dryRun"') && msg.includes(pubFile)),
        `Expected missing OIDC dryRun token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes('"autoMerge.manualReviewReasons"') && msg.includes(pubFile),
        ),
        `Expected missing OIDC autoMerge.manualReviewReasons token violation in ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) =>
            msg.includes("Missing GitHub Actions OIDC release section") && msg.includes(pubFile),
        ),
        `Expected missing OIDC release section violation in ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("100 MiB") && msg.includes(sdkFile)),
        `Expected stale 100 MiB violation in ${sdkFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("schemaVersion 2 only") && msg.includes(sdkFile)),
        `Expected stale schemaVersion 2 only violation in ${sdkFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("16 MiB Beta desktop verifier") && msg.includes(sdkFile)),
        `Expected stale Beta 16 MiB verifier violation in ${sdkFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("requiresCubism default false") && msg.includes(sdkFile)),
        `Expected stale preflight requiresCubism default false violation in ${sdkFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("100 MiB") && msg.includes(trbFile)),
        `Expected stale 100 MiB violation in ${trbFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("16 MiB Beta desktop verifier") && msg.includes(trbFile)),
        `Expected stale Beta 16 MiB verifier violation in ${trbFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("schemaVersion 2 only") && msg.includes(overviewFile)),
        `Expected stale schemaVersion 2 only violation in ${overviewFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("schemaVersion: 2") && msg.includes(llmFile)),
        `Expected stale schemaVersion: 2 violation in ${llmFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes("schemaVersion: 2") && msg.includes(automationFile)),
        `Expected stale schemaVersion: 2 violation in ${automationFile}`,
      );
    }
  });
});

test("checkBetaPublishDocs rejects Beta OIDC sections that omit Python .zip coverage or core OIDC contract tokens", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    const reservedSlugs =
      "`submit` `dashboard` `publishers` `api` `admin` `auth` `login` `logout` `not-found` `sitemap.xml` `robots.txt` /publishers/<publisherSlug>";
    const sharedWithoutOidc = `POST /api/media/upload 2 MiB 64x64 4096x4096 altText META-INF/turboism/changelog/CHANGELOG.md 64 KiB 82 isKnownPermissionId needs-security-review evaluateAutoMergeEligibility missing_security_audit 3 MiB localStorage java.awt.Desktop SocketFactory ServerSocketFactory HttpServer URL.getContent AsynchronousFileChannel AsynchronousSocketChannel FileInputStream FileReader FileSystemProvider Formatter ZipFile JarFile ImageIO loadLibrary Expression Statement XMLDecoder ToolProvider javax.naming.* ${reservedSlugs} skipped-python skipped_python_audit NFKC SENSITIVE_DUNDER_ATTRS MAX_ALIAS_PASSES MAX_ALIAS_HOPS 14 __dict__ PEP 263 vars globals locals filesystemModules (16 modules) _codecs _bz2 _lzma _dbm _gdbm sqlite3 _sqlite3 zipfile dynamicModules (26 modules) importlib _imp _frozen_importlib zipimport pkgutil pydoc _pickle _operator.attrgetter timeit processModules asyncio.subprocess _multiprocessing osProcessAttrs networkModules _socket _ssl webbrowser pathlibReadMethods pathlibWriteMethods pathlib.Path.open turboism.host.unsafe 1,024 32 MiB .py .pyw`;
    const pythonPreflightTokens = "100 .pyc .pyo .whl .egg .so .pyd .dll .dylib";
    const basePublishPrefix = [
      "## Prepare a Java plugin JAR",
      "- Normalized Java JAR up to 32 MiB compressed / 128 MiB uncompressed; Beta (`>= 0.70.19-beta.1`) desktop verifier accepts 32 MiB, Stable (`<= 0.70.16`) accepts 16 MiB.",
      "## Prepare a Python plugin ZIP",
      `- Directory preflight rules: ${pythonPreflightTokens}`,
      '- Put `plugin.json` (`schemaVersion` `2`–`5`, `language: "py"` or `"python"`, at most 64 KiB) at root with `i18n` `.properties` bundles and `CHANGELOG.md`.',
      `- Both local runtime and Plugin Directory enforce 32 MiB / 128 MiB / 2,048 entries. ${sharedWithoutOidc}`,
    ].join("\n");

    const validOther =
      "Both runtime and Plugin Directory preflight accept `schemaVersion` `2` through `5`, default `environment.requiresCubism` to `true`, and enforce **32 MiB** compressed (128 MiB uncompressed, 2,048 entries) with Beta (`>= 0.70.19-beta.1`) desktop verifier.";
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(contentRoot, `build-a-plugin/python-sdk${suffix}.mdx`, validOther);
      writeFixtureFile(contentRoot, `build-a-plugin/overview${suffix}.mdx`, validOther);
      writeFixtureFile(contentRoot, `build-a-plugin/llm-coding-context${suffix}.mdx`, validOther);
      writeFixtureFile(contentRoot, `concepts/automation${suffix}.mdx`, validOther);
      writeFixtureFile(contentRoot, `troubleshooting${suffix}.mdx`, validOther);
    }

    // Fixture 1: .jar-only OIDC section (missing Python, .zip, and skipped_python_audit inside OIDC section)
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        contentRoot,
        `build-a-plugin/publish${suffix}.mdx`,
        [
          basePublishPrefix,
          "### Automate releases with GitHub Actions (OIDC)",
          "- Uses `/api/submissions/ci-release`, `trustedWorkflows`, `id-token: write`, `dryRun`, and `autoMerge.manualReviewReasons` for Java `.jar` releases only.",
        ].join("\n"),
      );
    }
    const jarOnlyErrors = checkBetaPublishDocs(contentRoot);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      assert.ok(
        jarOnlyErrors.some((msg) => msg.includes('".zip"') && msg.includes(pubFile)),
        `Expected missing .zip Beta OIDC token error in ${pubFile}`,
      );
      assert.ok(
        jarOnlyErrors.some((msg) => msg.includes('"Python"') && msg.includes(pubFile)),
        `Expected missing Python Beta OIDC token error in ${pubFile}`,
      );
      assert.ok(
        jarOnlyErrors.some(
          (msg) => msg.includes('"skipped_python_audit"') && msg.includes(pubFile),
        ),
        `Expected missing skipped_python_audit Beta OIDC token error in ${pubFile}`,
      );
    }

    // Fixture 2: OIDC section missing trustedWorkflows and /api/submissions/ci-release
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        contentRoot,
        `build-a-plugin/publish${suffix}.mdx`,
        [
          basePublishPrefix,
          "### Automate releases with GitHub Actions (OIDC)",
          "- Uses `id-token: write`, `dryRun`, `autoMerge.manualReviewReasons`, Java `.jar`, Python `.zip`, and `skipped_python_audit`.",
        ].join("\n"),
      );
    }
    const missingContractErrors = checkBetaPublishDocs(contentRoot);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      assert.ok(
        missingContractErrors.some(
          (msg) => msg.includes('"trustedWorkflows"') && msg.includes(pubFile),
        ),
        `Expected missing trustedWorkflows error in ${pubFile}`,
      );
      assert.ok(
        missingContractErrors.some(
          (msg) => msg.includes('"/api/submissions/ci-release"') && msg.includes(pubFile),
        ),
        `Expected missing /api/submissions/ci-release error in ${pubFile}`,
      );
    }

    // Fixture 3: Complete Beta OIDC section covering both Java .jar and Python .zip passes cleanly
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        contentRoot,
        `build-a-plugin/publish${suffix}.mdx`,
        [
          basePublishPrefix,
          "### Automate releases with GitHub Actions (OIDC)",
          "- Uses `/api/submissions/ci-release`, `trustedWorkflows`, `id-token: write`, `dryRun`, `autoMerge.manualReviewReasons`, Java `.jar`, Python `.zip`, and `skipped_python_audit`.",
        ].join("\n"),
      );
    }
    assert.deepEqual(checkBetaPublishDocs(contentRoot), []);
  });
});

test("checkPythonSdkSnippets resolves 0.70.19 Python SDK exports from generated HTML while rejecting unknown symbols and duplicate entrypoint registration", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism.html",
      '<section id="SdkFuture"></section><section id="SdkInputStream"></section><section id="subscribe_event"></section><section id="register_event_subscribers"></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/event.html",
      '<section id="EventBus"></section><section id="PluginCustomEvent"></section>',
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.mdx",
      [
        "---",
        "title: Python SDK",
        "description: Python SDK",
        "---",
        "```python",
        "from turboism import SdkFuture, SdkInputStream, register_event_subscribers, subscribe_event",
        "from turboism.event import PluginCustomEvent",
        "",
        "class Helper:",
        "    @subscribe_event(PluginCustomEvent)",
        "    def on_custom(self, event):",
        "        pass",
        "",
        "helper = Helper()",
        "register_event_subscribers(ctx, helper)",
        "```",
        "",
      ].join("\n"),
    );

    assert.deepEqual(checkPythonSdkSnippets(dir, contentRoot), []);

    writeFixtureFile(
      contentRoot,
      "build-a-plugin/bad-pending.mdx",
      [
        "---",
        "title: Bad",
        "description: Bad",
        "---",
        "```python",
        "from turboism.event import TotallyUnknownEvent",
        "```",
        "",
      ].join("\n"),
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/bad-duplicate-subscriber.mdx",
      [
        "---",
        "title: Bad Duplicate",
        "description: Bad Duplicate",
        "---",
        "```python",
        "from turboism import register_event_subscribers, subscribe_event",
        "from turboism.event import PluginCustomEvent",
        "",
        "class MyPlugin:",
        "    def start(self):",
        "        register_event_subscribers(self.ctx, self)",
        "",
        "    @subscribe_event(PluginCustomEvent)",
        "    def on_custom(self, event):",
        "        pass",
        "```",
        "",
      ].join("\n"),
    );

    const errors = checkPythonSdkSnippets(dir, contentRoot);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Unknown Python SDK symbol "TotallyUnknownEvent"') &&
          msg.includes("build-a-plugin/bad-pending.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Duplicate entrypoint event subscriber registration") &&
          msg.includes("build-a-plugin/bad-duplicate-subscriber.mdx"),
      ),
    );
  });
});

test("checkPythonSdkSnippets fails when a referenced top-level runtime helper is missing from turboism.html (no static fallback)", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism.html",
      '<section id="SdkFuture"></section><section id="subscribe_event"></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/event.html",
      '<section id="PluginCustomEvent"></section>',
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.mdx",
      [
        "---",
        "title: Python SDK",
        "description: Python SDK",
        "---",
        "```python",
        "from turboism import authoring_transaction, SdkInputStream",
        "```",
        "",
      ].join("\n"),
    );

    const errors = checkPythonSdkSnippets(dir, contentRoot);
    assert.ok(
      errors.some((msg) => msg.includes('Unknown Python SDK symbol "authoring_transaction"')),
      `Expected missing authoring_transaction error, got: ${errors.join("; ")}`,
    );
    assert.ok(
      errors.some((msg) => msg.includes('Unknown Python SDK symbol "SdkInputStream"')),
      `Expected missing SdkInputStream error, got: ${errors.join("; ")}`,
    );
  });
});

test("checkPythonSdkSnippets enforces same-page plugin.json permissions and cubism-versions.json consistency", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism.html",
      '<section id="subscribe_event"></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/event.html",
      '<section id="PluginCustomEvent"></section>',
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/storage.html",
      '<section id="StoragePath"></section><section id="StorageRoot"></section>',
    );

    const samplePythonPlugin = [
      '```python title="main.py"',
      "from turboism import subscribe_event",
      "from turboism.event import PluginCustomEvent",
      "from turboism.storage import StoragePath, StorageRoot",
      "",
      "class DemoPlugin:",
      "    @subscribe_event(PluginCustomEvent)",
      "    def on_event(self, event):",
      "        pass",
      "",
      "    def enable(self):",
      '        self.ctx.storage().write_utf8_atomic(StoragePath(StorageRoot.STATE, "s.txt"), "ok")',
      '        self.ctx.event_bus().publish(PluginCustomEvent("dev.example.demo", "evt", "1.0.0", {}))',
      "```",
    ].join("\n");

    // 1. Complete canonical schema v4 tutorial with all permissions and cubism-versions.json passes.
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/valid-v4.mdx",
      [
        "---",
        "title: Valid v4",
        "description: Valid v4",
        "---",
        '```json title="plugin.json"',
        JSON.stringify(
          {
            schemaVersion: 4,
            id: "dev.example.demo",
            language: "py",
            entry: "main.py:DemoPlugin",
            environment: { requiresCubism: true, ui: "swing" },
            permissions: [
              { id: "turboism.event.subscribe", scope: "application", reason: "Subscribe." },
              { id: "turboism.event.publish", scope: "application", reason: "Publish." },
              { id: "turboism.file.write", scope: "application", reason: "Write state." },
            ],
          },
          null,
          2,
        ),
        "```",
        '```json title="cubism-versions.json"',
        JSON.stringify(
          {
            format: "turboism.plugin-cubism-versions/v1",
            plugin: "dev.example.demo",
            supportedVersions: ["5.3.05"],
            fullFeatureVersions: ["5.3.05"],
          },
          null,
          2,
        ),
        "```",
        samplePythonPlugin,
        "Run `.venv/bin/python scripts/build.py` and see [Publishing Plugins](./publish).",
        "",
      ].join("\n"),
    );

    // 2. Legacy schema v2 string permission array and requiresCubism: false pass without cubism-versions.json.
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/valid-v2-no-cubism.mdx",
      [
        "---",
        "title: Valid v2",
        "description: Valid v2",
        "---",
        '```json title="plugin.json"',
        JSON.stringify(
          {
            schemaVersion: 2,
            id: "dev.example.demo-v2",
            language: "py",
            entry: "main.py:DemoPlugin",
            environment: { requiresCubism: false },
            permissions: [
              "turboism.event.subscribe",
              "turboism.event.publish",
              "turboism.file.write",
            ],
          },
          null,
          2,
        ),
        "```",
        samplePythonPlugin,
        "Run `.venv/bin/python scripts/build.py`.",
        "",
      ].join("\n"),
    );

    // 3. Partial excerpt without full plugin.json does not trigger false positives.
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/partial-excerpt.mdx",
      [
        "---",
        "title: Excerpt",
        "description: Excerpt",
        "---",
        '```json title="plugin.json (excerpt)"',
        JSON.stringify({ python: { requiresPython: ">=3.10", vendorDir: "vendor" } }, null, 2),
        "```",
        samplePythonPlugin,
        "Run `.venv/bin/python scripts/build.py`.",
        "",
      ].join("\n"),
    );

    assert.deepEqual(checkPythonSdkSnippets(dir, contentRoot), []);

    // 4. Negative cases: missing event.subscribe, event.publish, file.write, and gated cubism-versions.json (explicit & default).
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/missing-permissions-and-sidecar.mdx",
      [
        "---",
        "title: Missing Perms",
        "description: Missing Perms",
        "---",
        '```json title="plugin.json"',
        JSON.stringify(
          {
            schemaVersion: 4,
            id: "dev.example.broken",
            language: "py",
            entry: "main.py:DemoPlugin",
            environment: { requiresCubism: true, ui: "swing" },
            permissions: [
              { id: "turboism.action.register", scope: "application", reason: "Action only." },
            ],
          },
          null,
          2,
        ),
        "```",
        samplePythonPlugin,
        "Run `.venv/bin/python scripts/build.py` and see [Publishing Plugins](./publish).",
        "",
      ].join("\n"),
    );

    writeFixtureFile(
      contentRoot,
      "build-a-plugin/missing-default-cubism-sidecar.mdx",
      [
        "---",
        "title: Default Cubism",
        "description: Default Cubism",
        "---",
        '```json title="plugin.json"',
        JSON.stringify(
          {
            schemaVersion: 4,
            id: "dev.example.default-cubism",
            language: "py",
            entry: "main.py:DemoPlugin",
            permissions: [
              { id: "turboism.event.subscribe", scope: "application", reason: "Subscribe." },
              { id: "turboism.event.publish", scope: "application", reason: "Publish." },
              { id: "turboism.file.write", scope: "application", reason: "Write state." },
            ],
          },
          null,
          2,
        ),
        "```",
        samplePythonPlugin,
        "Run `.venv/bin/python scripts/build.py`.",
        "",
      ].join("\n"),
    );

    // Under 0.70.19-beta.1 (sidecar feature gate disabled), permissions are still enforced while cubism-versions.json is not required.
    const gatedErrors = checkPythonSdkSnippets(dir, contentRoot);
    assert.ok(
      gatedErrors.some(
        (msg) =>
          msg.includes("turboism.event.subscribe") &&
          msg.includes("build-a-plugin/missing-permissions-and-sidecar.mdx"),
      ),
    );
    assert.ok(
      gatedErrors.some(
        (msg) =>
          msg.includes("turboism.event.publish") &&
          msg.includes("build-a-plugin/missing-permissions-and-sidecar.mdx"),
      ),
    );
    assert.ok(
      gatedErrors.some(
        (msg) =>
          msg.includes("turboism.file.write") &&
          msg.includes("build-a-plugin/missing-permissions-and-sidecar.mdx"),
      ),
    );
    assert.ok(!gatedErrors.some((msg) => msg.includes("cubism-versions.json")));

    // When the Beta channel enables pythonRootCubismVersionsSidecar (>= 0.70.19-beta.2), missing cubism-versions.json is flagged.
    const enabledManifest = {
      channels: {
        beta: {
          version: "0.70.19-beta.2",
          featureGates: {
            pythonRootCubismVersionsSidecar: {
              minVersion: "0.70.19-beta.2",
              blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
            },
          },
        },
      },
    };
    const errors = checkPythonSdkSnippets(dir, contentRoot, { manifest: enabledManifest });
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("cubism-versions.json") &&
          msg.includes("build-a-plugin/missing-permissions-and-sidecar.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("cubism-versions.json") &&
          msg.includes("build-a-plugin/missing-default-cubism-sidecar.mdx"),
      ),
    );
  });
});

test("checkBetaPythonParityDocs enforces schema v3-v5, runtime parity, tutorial, key-mechanisms, and 0.70.19 SDK coverage across locales", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    const validContent = {
      "build-a-plugin/python-sdk":
        "format category tags resources i18n capabilities lifecycle eventExports eventImports eventContracts normalizeLegacyV2 PluginCustomEvent SdkInputStream PluginPaths configDir dataDir cacheDir stateDir bake_physics_async bake_motion_sync_async IllegalStateException README_ja.md README_ko.md",
      "build-a-plugin/python-first-plugin":
        "schemaVersion lifecycle PluginPaths PluginCustomEvent SdkInputStream bake_physics_async scripts/build.py",
      "build-a-plugin/overview": "lifecycle.hotReload ./python-first-plugin",
      "build-a-plugin/local-development": "lifecycle.hotReload schemaVersion",
      "build-a-plugin/manifest":
        "META-INF/turboism/cubism-versions.json turboism.plugin-cubism-versions/v1",
      "build-a-plugin/plugin-interfaces": "@subscribe_event PluginCustomEvent",
      "build-a-plugin/key-mechanisms/lifecycle-and-cleanup":
        "PythonHostManager @subscribe_event ctx.disposable_scope() lifecycle.hotReload",
      "build-a-plugin/key-mechanisms/permissions-and-availability":
        "PythonWorkerSandbox turboism.file.write turboism.network.fetch turboism.process.run /docs/python-sdk/index.html",
      "build-a-plugin/key-mechanisms/threads-and-tasks":
        "submit(PluginTaskRequest) SdkFuture bake_physics_async bake_motion_sync_async\nNote: scheduleWithFixedDelay(FixedDelayTaskRequest) is deprecated; do not use it in new plugins.",
      "reference/sdk-api":
        "`Plugins` /docs/python-sdk/index.html PluginCustomEvent SdkInputStream PluginPaths bakePhysicsAsync 0.70.19 dev.turboism.sdk.cubism.expressionpose dev.turboism.sdk.ui.surface",
    };

    for (const [base, body] of Object.entries(validContent)) {
      for (const suffix of ["", ".zh", ".ja", ".ko"]) {
        writeFixtureFile(contentRoot, `${base}${suffix}.mdx`, body);
      }
    }
    assert.deepEqual(checkBetaPythonParityDocs(contentRoot), []);

    // When pythonSubscribeEventFailureBoundary is unlocked (>= 0.70.19-beta.2), missing failure_boundary / no_failure_interception are flagged.
    const unlockedManifest = {
      channels: {
        beta: {
          version: "0.70.19-beta.2",
          featureGates: {
            pythonSubscribeEventFailureBoundary: {
              minVersion: "0.70.19-beta.2",
              blockedSourceCommits: ["2b475824707265681f384c9e9502f0c43e5097f5"],
            },
          },
        },
      },
    };
    const gatedErrors = checkBetaPythonParityDocs(contentRoot, undefined, {
      repoRoot: dir,
      manifest: unlockedManifest,
    });
    assert.ok(
      gatedErrors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "failure_boundary"') &&
          msg.includes("build-a-plugin/python-sdk.mdx"),
      ),
      gatedErrors.join("\n"),
    );
    assert.ok(
      gatedErrors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "no_failure_interception"') &&
          msg.includes("reference/sdk-api.ko.mdx"),
      ),
      gatedErrors.join("\n"),
    );

    writeFixtureFile(contentRoot, "build-a-plugin/python-sdk.ko.mdx", "incomplete");
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/manifest.zh.mdx",
      "META-INF/turboism/cubism-versions.json only",
    );
    writeFixtureFile(contentRoot, "reference/sdk-api.ja.mdx", "0.70.18-beta.1 only");
    writeFixtureFile(contentRoot, "build-a-plugin/plugin-interfaces.zh.mdx", "Java only");
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/key-mechanisms/threads-and-tasks.mdx",
      "submit(PluginTaskRequest) SdkFuture bake_physics_async bake_motion_sync_async\nUse scheduleWithFixedDelay(FixedDelayTaskRequest) for periodic tasks.",
    );
    rmSync(path.join(contentRoot, "build-a-plugin/python-first-plugin.zh.mdx"));
    rmSync(path.join(contentRoot, "build-a-plugin/key-mechanisms/lifecycle-and-cleanup.ja.mdx"));

    const errors = checkBetaPythonParityDocs(contentRoot);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "SdkInputStream"') &&
          msg.includes("build-a-plugin/python-sdk.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "README_ja.md"') &&
          msg.includes("build-a-plugin/python-sdk.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "README_ko.md"') &&
          msg.includes("build-a-plugin/python-sdk.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes(
            'Missing required Python parity term "turboism.plugin-cubism-versions/v1"',
          ) && msg.includes("build-a-plugin/manifest.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "`Plugins`"') &&
          msg.includes("reference/sdk-api.ja.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "/docs/python-sdk/index.html"') &&
          msg.includes("reference/sdk-api.ja.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "dev.turboism.sdk.ui.surface"') &&
          msg.includes("reference/sdk-api.ja.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python parity term "@subscribe_event"') &&
          msg.includes("build-a-plugin/plugin-interfaces.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("non-deprecated scheduleWithFixedDelay recommendation") &&
          msg.includes("build-a-plugin/key-mechanisms/threads-and-tasks.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Python parity guide") &&
          msg.includes("build-a-plugin/python-first-plugin.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Python parity guide") &&
          msg.includes("build-a-plugin/key-mechanisms/lifecycle-and-cleanup.ja.mdx"),
      ),
    );
  });
});

test("checkContentLinks blocks retired turboism.dev/learn URLs including subpaths and http variants", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs");
    writeFixtureFile(
      contentRoot,
      "learn-root.mdx",
      "---\ntitle: Learn\ndescription: Learn\n---\n[Learn](https://turboism.dev/learn)\n",
    );
    writeFixtureFile(
      contentRoot,
      "learn-subpath.mdx",
      "---\ntitle: Sub\ndescription: Sub\n---\n[Guide](http://turboism.dev/learn/getting-started#intro)\n",
    );
    writeFixtureFile(
      contentRoot,
      "ok.mdx",
      "---\ntitle: OK\ndescription: OK\n---\n[Home](https://turboism.dev)\n",
    );

    const errors = checkContentLinks(dir, contentRoot);
    assert.ok(
      errors.some(
        (msg) => msg.includes("Legacy or retired host URL") && msg.includes("learn-root.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes("Legacy or retired host URL") && msg.includes("learn-subpath.mdx"),
      ),
    );
    assert.ok(!errors.some((msg) => msg.includes("ok.mdx")));
  });
});

test("checkContentLinks validates same-page, relative, internal, CJK, duplicate, custom, and cross-channel anchors", () => {
  withTempDir((dir) => {
    const stableRoot = path.join(dir, "content", "docs", "stable");
    const betaRoot = path.join(dir, "content", "docs", ".channels", "beta");

    writeFixtureFile(dir, "public/api/sdk/index.html", "<html></html>");
    writeFixtureFile(dir, "public/api/python-sdk/index.html", "<html></html>");

    writeFixtureFile(
      stableRoot,
      "reference/compat.mdx",
      [
        "---",
        "title: Compat",
        "description: Compat",
        "---",
        "### Querying availability at runtime",
        "## Repeated",
        "## Repeated",
        "## Repeated",
        "## Custom Heading [#my-custom-id]",
        "```md",
        "## Heading Inside Fence",
        "```",
      ].join("\n"),
    );
    writeFixtureFile(
      stableRoot,
      "reference/compat.zh.mdx",
      "---\ntitle: 兼容\ndescription: 兼容\n---\n### 运行时能力查询\n",
    );
    writeFixtureFile(
      stableRoot,
      "reference/compat.ja.mdx",
      "---\ntitle: 互換性\ndescription: 互換性\n---\n### 実行時のケイパビリティ照会\n",
    );
    writeFixtureFile(
      stableRoot,
      "reference/compat.ko.mdx",
      "---\ntitle: 호환성\ndescription: 호환성\n---\n### 런타임 capability 조회\n",
    );

    const extracted = extractHeadingSlugs(
      readFileSync(path.join(stableRoot, "reference/compat.mdx"), "utf8"),
    );
    assert.ok(extracted.has("querying-availability-at-runtime"));
    assert.ok(extracted.has("repeated"));
    assert.ok(extracted.has("repeated-1"));
    assert.ok(extracted.has("repeated-2"));
    assert.ok(extracted.has("my-custom-id"));
    assert.ok(!extracted.has("heading-inside-fence"));

    writeFixtureFile(
      betaRoot,
      "overview.zh.mdx",
      "---\ntitle: 概览\ndescription: 概览\n---\n## 比较 Java 与 Python 插件\n",
    );
    writeFixtureFile(
      betaRoot,
      "overview.ja.mdx",
      "---\ntitle: 概要\ndescription: 概要\n---\n## Java プラグインと Python プラグインを比較する\n",
    );
    writeFixtureFile(
      betaRoot,
      "overview.ko.mdx",
      "---\ntitle: 개요\ndescription: 개요\n---\n## Java와 Python 플러그인 비교\n",
    );
    writeFixtureFile(
      betaRoot,
      "overview.mdx",
      "---\ntitle: Overview\ndescription: Overview\n---\n## Compare `Java` and **Python** plugins\n",
    );

    writeFixtureFile(
      betaRoot,
      "valid.mdx",
      [
        "---",
        "title: Valid",
        "description: Valid",
        "---",
        "## Local Section",
        "[Same](#local-section)",
        "[Rel](./overview#compare-java-and-python-plugins)",
        "[Stable](/docs/stable/reference/compat#querying-availability-at-runtime)",
        "[StableDup](/docs/stable/reference/compat#repeated-2)",
        "[StableCustom](/docs/stable/reference/compat#my-custom-id)",
        "[SdkAnchor](/docs/sdk/index.html#some-java-method)",
        "[PySdkAnchor](/docs/python-sdk/index.html#some-py-symbol)",
      ].join("\n"),
    );
    writeFixtureFile(
      betaRoot,
      "valid.zh.mdx",
      [
        "---",
        "title: 有效",
        "description: 有效",
        "---",
        "## 本地章节",
        "[同页](#本地章节)",
        "[相对](./overview#比较-java-与-python-插件)",
        "[编码](./overview#%E6%AF%94%E8%BE%83-java-%E4%B8%8E-python-%E6%8F%92%E4%BB%B6)",
        "[跨渠道](/docs/stable/reference/compat#运行时能力查询)",
      ].join("\n"),
    );
    writeFixtureFile(
      betaRoot,
      "valid.ja.mdx",
      [
        "---",
        "title: 有効",
        "description: 有効",
        "---",
        "[相対](./overview#java-プラグインと-python-プラグインを比較する)",
        "[クロス](/docs/stable/reference/compat#実行時のケイパビリティ照会)",
      ].join("\n"),
    );
    writeFixtureFile(
      betaRoot,
      "valid.ko.mdx",
      [
        "---",
        "title: 유효",
        "description: 유효",
        "---",
        "[상대](./overview#java와-python-플러그인-비교)",
        "[크로스](/docs/stable/reference/compat#런타임-capability-조회)",
      ].join("\n"),
    );

    assert.deepEqual(checkContentLinks(dir, betaRoot, undefined, { channel: "beta" }), []);

    writeFixtureFile(
      betaRoot,
      "broken-anchors.mdx",
      [
        "---",
        "title: Broken",
        "description: Broken",
        "---",
        "## Existing",
        "[BadSame](#does-not-exist)",
        "[BadRel](./overview#missing-section)",
        "[BadInternal](/docs/overview#also-missing)",
        "[BadStable](/docs/stable/reference/compat#missing-stable-anchor)",
        "[BadFence](/docs/stable/reference/compat#heading-inside-fence)",
        "[BadPercent](#%E0%A4%A)",
      ].join("\n"),
    );

    const errors = checkContentLinks(dir, betaRoot, undefined, { channel: "beta" });
    assert.ok(
      errors.some(
        (msg) => msg.includes("Broken in-page anchor") && msg.includes("#does-not-exist"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Broken relative docs anchor") && msg.includes("./overview#missing-section"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Broken internal docs anchor") &&
          msg.includes("/docs/overview#also-missing"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Broken stable docs anchor") &&
          msg.includes("/docs/stable/reference/compat#missing-stable-anchor"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Broken stable docs anchor") &&
          msg.includes("/docs/stable/reference/compat#heading-inside-fence"),
      ),
    );
    assert.ok(
      errors.some((msg) => msg.includes("Broken in-page anchor") && msg.includes("#%E0%A4%A")),
    );
  });
});

test("checkContentLinks fails when public/api/sdk-beta, public/api/sdk, or public/api/python-sdk directory is missing", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      contentRoot,
      "api-links.mdx",
      [
        "---",
        "title: API Links",
        "description: API Links",
        "---",
        "[Beta Javadoc](/docs/sdk-beta/index.html)",
        "[Stable Javadoc](/docs/sdk/index.html)",
        "[Python SDK](/docs/python-sdk/index.html)",
      ].join("\n"),
    );

    const errors = checkContentLinks(dir, contentRoot, undefined, { channel: "beta" });
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta SDK directory") && msg.includes("/docs/sdk-beta/index.html"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes("Missing SDK directory") && msg.includes("/docs/sdk/index.html"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Python SDK directory") &&
          msg.includes("/docs/python-sdk/index.html"),
      ),
    );
  });
});

test("checkSourceSdkLinks validates static <a> and <Link> SDK links in components/ and app/ and flags missing dirs or files", () => {
  withTempDir((dir) => {
    writeFixtureFile(dir, "public/api/sdk/index.html", "<html></html>");
    writeFixtureFile(dir, "public/api/python-sdk/index.html", "<html></html>");
    writeFixtureFile(
      dir,
      "components/sdk-api-channel-notice.tsx",
      [
        "export function Notice() {",
        '  return (<><a href="/docs/sdk-beta/index.html">Beta</a><a href="/docs/sdk/index.html">Stable</a><a href="/docs/python-sdk/index.html">Py</a></>);',
        "}",
      ].join("\n"),
    );

    // Missing public/api/sdk-beta directory must fail
    const missingDirErrors = checkSourceSdkLinks(dir);
    assert.ok(
      missingDirErrors.some(
        (msg) =>
          msg.includes("Missing Beta SDK directory") &&
          msg.includes("components/sdk-api-channel-notice.tsx"),
      ),
    );

    // Once public/api/sdk-beta/index.html exists, valid links pass
    writeFixtureFile(dir, "public/api/sdk-beta/index.html", "<html></html>");
    assert.deepEqual(checkSourceSdkLinks(dir), []);

    // Broken /docs/sdk-beta target in JSX <Link> or <a> must fail
    writeFixtureFile(
      dir,
      "app/broken-link.tsx",
      'import Link from "next/link";\nexport const C = () => <Link href="/docs/sdk-beta/nonexistent.html">Broken</Link>;\n',
    );
    const brokenLinkErrors = checkSourceSdkLinks(dir);
    assert.ok(
      brokenLinkErrors.some(
        (msg) =>
          msg.includes("Broken Beta SDK link") &&
          msg.includes("app/broken-link.tsx") &&
          msg.includes("/docs/sdk-beta/nonexistent.html"),
      ),
    );
  });
});

test("checkGeneratedApiVersionParity flags 4-locale generated-api version drift against python-sdk publication.json", () => {
  withTempDir((dir) => {
    const rev = "2b475824707265681f384c9e9502f0c43e5097f5";
    writeFixtureFile(
      dir,
      "public/api/python-sdk/publication.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", sourceRevision: rev }),
    );
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", commitSha: rev }),
    );
    writeFixtureFile(
      dir,
      "public/api/sdk-beta/publication.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1" }),
    );
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify({
        channels: { beta: { version: "0.70.19-beta.1", sdkVersion: "0.70.19-beta.1" } },
      }),
    );

    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `content/docs/beta/reference/generated-api${suffix}.mdx`,
        "## Python SDK API reference\n\nBuilt from `0.70.19-beta.1`.\n",
      );
    }
    assert.deepEqual(checkGeneratedApiVersionParity(dir), []);

    // Introduce drift across all 4 locales
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `content/docs/beta/reference/generated-api${suffix}.mdx`,
        "## Python SDK API reference\n\nBuilt from `0.70.17-beta.3`.\n",
      );
    }
    const errors = checkGeneratedApiVersionParity(dir);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const file = `content/docs/beta/reference/generated-api${suffix}.mdx`;
      assert.ok(
        errors.some(
          (msg) =>
            msg.includes("Python SDK version drift") &&
            msg.includes(file) &&
            msg.includes("0.70.19-beta.1") &&
            msg.includes("0.70.17-beta.3"),
        ),
        `Expected version drift violation for ${file}`,
      );
    }
  });
});

test("checkKnownExceptionsDocumented enforces Stable and Beta generated-api pages across all 4 locales", () => {
  withTempDir((dir) => {
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `content/docs/stable/reference/generated-api${suffix}.mdx`,
        "Documents ExampleType\n",
      );
      writeFixtureFile(
        dir,
        `content/docs/beta/reference/generated-api${suffix}.mdx`,
        "Documents ExampleType\n",
      );
    }
    const exceptions = [
      {
        id: "exact-beta-check",
        label: "internal contract published as API",
        file: /(?:^|\/)dev\/turboism\/sdk\/ExampleType\.html$/,
        reason: "Reviewed.",
      },
    ];
    assert.deepEqual(checkKnownExceptionsDocumented(dir, exceptions), []);

    writeFixtureFile(
      dir,
      "content/docs/beta/reference/generated-api.ja.mdx",
      "Missing type mention\n",
    );
    const errors = checkKnownExceptionsDocumented(dir, exceptions);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("not documented") &&
          msg.includes("content/docs/beta/reference/generated-api.ja.mdx"),
      ),
    );
  });
});

test("checkGeneratedApiVersionParity validates Beta Javadoc link, version, counts, and Stable metadata cross-check", () => {
  withTempDir((dir) => {
    const rev = "2b475824707265681f384c9e9502f0c43e5097f5";
    writeFixtureFile(
      dir,
      "public/api/python-sdk/publication.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", sourceRevision: rev }),
    );
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", commitSha: rev }),
    );
    writeFixtureFile(
      dir,
      "public/api/sdk-beta/publication.json",
      JSON.stringify({
        version: "0.70.19-beta.1",
        tag: "v0.70.19-beta.1",
        metadataFile: "sdk-beta-metadata.json",
      }),
    );
    writeFixtureFile(
      dir,
      "sdk-beta-metadata.json",
      JSON.stringify({
        version: "0.70.19-beta.1",
        packageCount: 73,
        typeCount: 1478,
      }),
    );
    writeFixtureFile(
      dir,
      "public/api/sdk/publication.json",
      JSON.stringify({ version: "0.70.16", tag: "v0.70.16" }),
    );
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify({
        channels: {
          stable: { version: "0.70.16", sdkVersion: "0.70.16" },
          beta: { version: "0.70.19-beta.1", sdkVersion: "0.70.19-beta.1" },
        },
      }),
    );

    const validBetaPage = [
      "## Documented Beta snapshot: Beta 0.70.19-beta.1",
      "73 public packages and 1,478 types at [/docs/sdk-beta/index.html](/docs/sdk-beta/index.html).",
      "",
      "## Python SDK API reference",
      "Built from `0.70.19-beta.1`.",
      "",
    ].join("\n");
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `content/docs/beta/reference/generated-api${suffix}.mdx`,
        validBetaPage,
      );
    }
    assert.deepEqual(checkGeneratedApiVersionParity(dir), []);

    // Introduce Stable metadata drift and Beta Javadoc link/version/count drift in one locale
    writeFixtureFile(
      dir,
      "docs-channels.json",
      JSON.stringify({
        channels: {
          stable: { version: "0.70.15", sdkVersion: "0.70.15" },
          beta: { version: "0.70.19-beta.1", sdkVersion: "0.70.19-beta.1" },
        },
      }),
    );
    writeFixtureFile(
      dir,
      "content/docs/beta/reference/generated-api.zh.mdx",
      [
        "## Documented baseline: Stable 0.70.16",
        "70 packages and 1,183 types at [Stable](https://turboism.dev/sdk/index.html).",
        "",
        "## Python SDK API reference",
        "Built from `0.70.19-beta.1`.",
        "",
      ].join("\n"),
    );

    const errors = checkGeneratedApiVersionParity(dir);
    assert.ok(errors.some((msg) => msg.includes("docs-channels.json stable.version")));
    assert.ok(errors.some((msg) => msg.includes("docs-channels.json stable.sdkVersion")));
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Java Javadoc link (/docs/sdk-beta/index.html)") &&
          msg.includes("generated-api.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing Beta Java Javadoc version "0.70.19-beta.1"') &&
          msg.includes("generated-api.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Java SDK packageCount (73)") &&
          msg.includes("generated-api.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Java SDK typeCount (1478)") &&
          msg.includes("generated-api.zh.mdx"),
      ),
    );
  });
});

test("checkBetaJavadocLinks requires /docs/sdk-beta/index.html in Beta core SDK guides while allowing Stable baseline comparison pages", () => {
  withTempDir((dir) => {
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `reference/sdk-api${suffix}.mdx`,
        "Open [SDK HTML API reference](/docs/sdk-beta/index.html).\n",
      );
      writeFixtureFile(
        dir,
        `build-a-plugin/plugin-interfaces${suffix}.mdx`,
        "See [generated HTML reference](/docs/sdk-beta/index.html).\n",
      );
      writeFixtureFile(
        dir,
        `reference/overview${suffix}.mdx`,
        "- [Stable](https://turboism.dev/sdk/index.html)\n- [Beta](/docs/sdk-beta/index.html)\n",
      );
      writeFixtureFile(
        dir,
        `reference/generated-api${suffix}.mdx`,
        "Stable at [Stable](https://turboism.dev/sdk/index.html), Beta at [Beta](/docs/sdk-beta/index.html).\n",
      );
    }
    assert.deepEqual(checkBetaJavadocLinks(dir), []);

    writeFixtureFile(
      dir,
      "reference/sdk-api.ko.mdx",
      "Open [SDK HTML API reference](https://turboism.dev/sdk/index.html).\n",
    );
    writeFixtureFile(
      dir,
      "build-a-plugin/plugin-interfaces.ja.mdx",
      "See the guide without Javadoc link.\n",
    );

    const errors = checkBetaJavadocLinks(dir);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("links to Stable Javadoc") && msg.includes("reference/sdk-api.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Javadoc link (/docs/sdk-beta/index.html)") &&
          msg.includes("reference/sdk-api.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta Javadoc link (/docs/sdk-beta/index.html)") &&
          msg.includes("build-a-plugin/plugin-interfaces.ja.mdx"),
      ),
    );
    assert.ok(!errors.some((msg) => msg.includes("reference/overview")));
    assert.ok(!errors.some((msg) => msg.includes("reference/generated-api")));
  });
});

test("checkBetaCompatibilityAndPluginDocs passes on aligned fixtures and flags floor drift, missing plugins, missing overlays, stale boundaries, cross-channel links, and missing Python preflight", () => {
  withTempDir((dir) => {
    const betaData = {
      format: "turboism-docs.compatibility/v1",
      plugins: [
        {
          directory: "mcp",
          id: "dev.turboism.plugin.mcp",
          name: "MCP",
          bundled: true,
          turboismApi: "[0.70.19,)",
        },
        {
          directory: "turbo-mesh",
          id: "dev.turboism.plugin.turbomesh",
          name: "Turbo Mesh",
          bundled: true,
          turboismApi: "[0.70.17,)",
        },
        {
          directory: "demo",
          id: "dev.turboism.plugin.demo",
          name: "Demo",
          bundled: false,
          turboismApi: "[0.70.19,)",
        },
      ],
      capabilityGroups: [
        {
          id: "autobackup",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
        {
          id: "protected-export",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
        {
          id: "animation",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
        {
          id: "modeling-tool",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
        {
          id: "texture-atlas",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
        {
          id: "texture",
          minorCoverage: {
            "5.0.x": { status: "full" },
            "5.1.x": { status: "full" },
            "5.2.x": { status: "full" },
            "5.3.x": { status: "full" },
          },
        },
      ],
      restrictedCapabilities: [
        { id: "cubism.integration.edit-api-bridge.dispatch", introducedIn: "5.1.00" },
      ],
    };
    writeFixtureFile(dir, "lib/compatibility/beta-data.json", JSON.stringify(betaData));

    const contentRoot = path.join(dir, "content", "docs", ".channels", "beta");
    const overlayRoot = path.join(dir, "content", "docs", "beta");
    const validPluginsDoc = [
      "See [Compatibility](/docs/beta/use/compatibility).",
      "| Turboism API Range | Plugins |",
      "| --- | --- |",
      "| `[0.70.19,)` | MCP (`mcp`) |",
      "| `[0.70.17,)` | Turbo Mesh (`turbo-mesh`) |",
    ].join("\n");
    const validMatrixDoc = "Edit protocol starts at 5.1.00. Core geometry starts at 5.2.00.\n";
    const validPythonDoc = "Checks `requiresPython` using `PythonInterpreterPreflight`.\n";

    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(contentRoot, `use/first-party-plugins${suffix}.mdx`, validPluginsDoc);
      writeFixtureFile(contentRoot, `reference/compatibility-matrix${suffix}.mdx`, validMatrixDoc);
      writeFixtureFile(overlayRoot, `reference/compatibility-matrix${suffix}.mdx`, validMatrixDoc);
      writeFixtureFile(contentRoot, `use/update-policy${suffix}.mdx`, validPythonDoc);
      writeFixtureFile(contentRoot, `use/plugin-management${suffix}.mdx`, validPythonDoc);
    }

    assert.deepEqual(checkBetaCompatibilityAndPluginDocs(dir, contentRoot), []);

    // Inject negative cases across locales
    writeFixtureFile(
      contentRoot,
      "use/first-party-plugins.mdx",
      [
        "See [Compatibility](/docs/use/compatibility).",
        "Bitmask Nesting uses rectangle packing on versions without the polygon service.",
        "| Turboism API Range | Plugins |",
        "| --- | --- |",
        "| `[0.70.18,)` | MCP (`mcp`) |",
      ].join("\n"),
    );
    rmSync(path.join(overlayRoot, "reference", "compatibility-matrix.ko.mdx"));
    writeFixtureFile(
      contentRoot,
      "reference/compatibility-matrix.zh.mdx",
      "5.0.x 无自动备份与受保护导出，编辑协议要求 5.1.02，TextureAtlasPolygonLayoutService 和 cubism.editor-model.animation-timeline.write 要求 5.2.00。\n",
    );
    writeFixtureFile(contentRoot, "use/update-policy.ja.mdx", "No python preflight mention.\n");

    const errors = checkBetaCompatibilityAndPluginDocs(dir, contentRoot);
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('"/docs/use/compatibility"') && msg.includes("first-party-plugins.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) => msg.includes("Bitmask Nesting") && msg.includes("first-party-plugins.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Mismatched turboismApi floor for "mcp"') &&
          msg.includes("[0.70.18,)") &&
          msg.includes("[0.70.19,)"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing bundled plugin "turbo-mesh"') &&
          msg.includes("first-party-plugins.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("Missing Beta compatibility-matrix overlay") &&
          msg.includes("compatibility-matrix.ko.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("stale 5.0.x missing auto-backup claim") &&
          msg.includes("compatibility-matrix.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("stale 5.0.x missing protected-export claim") &&
          msg.includes("compatibility-matrix.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("stale 5.1.02+ edit-api-bridge claim") &&
          msg.includes("compatibility-matrix.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("stale 5.2.00+ polygon texture-atlas claim") &&
          msg.includes("compatibility-matrix.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes("stale 5.2.00+ animation timeline write/eval claim") &&
          msg.includes("compatibility-matrix.zh.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python preflight term "requiresPython"') &&
          msg.includes("update-policy.ja.mdx"),
      ),
    );
    assert.ok(
      errors.some(
        (msg) =>
          msg.includes('Missing required Python preflight term "PythonInterpreterPreflight"') &&
          msg.includes("update-policy.ja.mdx"),
      ),
    );
  });
});

test("validatePythonRootExports gates strict root export checks on >= 0.70.19-beta.2 while always blocking private leaks", () => {
  assert.equal(requiresStrictPythonRootExports("0.70.19-beta.1"), false);
  assert.equal(requiresStrictPythonRootExports("0.70.19-beta.2"), true);
  assert.equal(requiresStrictPythonRootExports("0.70.19"), true);
  assert.equal(requiresStrictPythonRootExports("0.70.20"), true);
  assert.equal(requiresStrictPythonRootExports(undefined), true);

  withTempDir((dir) => {
    // Legacy v0.70.19-beta.1 root page lacks root __all__ exports and still mentions Java package path
    writeFixtureFile(
      dir,
      "turboism.html",
      "<html><body><main><p>See dev.turboism.sdk.plugin and sdk/plugin-author-guide.md.</p></main></body></html>",
    );
    const { script: legacySearchJs } = buildLightweightPythonSearchScript([
      {
        fullname: "turboism",
        modulename: "turboism",
        qualname: "",
        kind: "module",
        doc: "<p>Root module.</p>",
      },
      {
        fullname: "turboism.action",
        modulename: "turboism.action",
        qualname: "",
        kind: "module",
        doc: "<p>Action module.</p>",
      },
    ]);
    writeFixtureFile(dir, "search.js", legacySearchJs);

    // 0.70.19-beta.1 skips strict root exports and disallowed root docstring checks
    assert.deepEqual(validatePythonRootExports(dir, { version: "0.70.19-beta.1" }), []);

    // 0.70.19-beta.2 and 0.70.20 enforce all 17 REQUIRED_ROOT_PYTHON_EXPORTS + disallowed root doc patterns
    for (const strictVersion of ["0.70.19-beta.2", "0.70.20"]) {
      const strictErrors = validatePythonRootExports(dir, { version: strictVersion });
      assert.ok(
        strictErrors.some((msg) =>
          msg.includes('Missing top-level export "authoring_transaction"'),
        ),
        `Expected missing root HTML export error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) => msg.includes('Missing top-level export "ClosableSdkObject"')),
        `Expected missing ClosableSdkObject HTML export error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) => msg.includes('Missing top-level export "ScriptCancelledError"')),
        `Expected missing ScriptCancelledError HTML export error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) =>
          msg.includes('Missing top-level search entry "turboism.SdkFuture"'),
        ),
        `Expected missing root search entry error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) =>
          msg.includes('Missing top-level search entry "turboism.ScriptCancelledError"'),
        ),
        `Expected missing turboism.ScriptCancelledError search entry error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) =>
          msg.includes('Missing top-level search entry "turboism.SdkWritableStream"'),
        ),
        `Expected missing turboism.SdkWritableStream search entry error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) => msg.includes("dev.turboism.sdk.")),
        `Expected disallowed Java package error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.ok(
        strictErrors.some((msg) => msg.includes("sdk/plugin-author-guide.md")),
        `Expected disallowed Java author guide error for ${strictVersion}, got: ${strictErrors.join("; ")}`,
      );
      assert.equal(strictErrors.length, REQUIRED_ROOT_PYTHON_EXPORTS.length * 2 + 2);
    }

    // Even on 0.70.19-beta.1, private module leaks and invalid search.js must still fail
    const leakedSearchPayload = JSON.stringify({
      m: ["turboism", "turboism._runtime"],
      e: [[1, "BridgeConnection", 1, ""]],
    });
    writeFixtureFile(dir, "search.js", `const data = ${leakedSearchPayload};\n`);
    const leakErrors = validatePythonRootExports(dir, { version: "0.70.19-beta.1" });
    assert.ok(
      leakErrors.some((msg) =>
        msg.includes("Private module leaked into search.js: turboism._runtime"),
      ),
      `Expected private module leak error on 0.70.19-beta.1, got: ${leakErrors.join("; ")}`,
    );
  });
});

test("checkPythonSdkSnippets enables static root fallback only for publication versions < 0.70.19-beta.2", () => {
  withTempDir((dir) => {
    const contentRoot = path.join(dir, "content", "docs", "beta");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism.html",
      "<html><body><main><p>Legacy root module without runtime re-exports.</p></main></body></html>",
    );
    writeFixtureFile(
      dir,
      "public/api/python-sdk/turboism/event.html",
      '<section id="PluginCustomEvent"></section>',
    );
    writeFixtureFile(
      contentRoot,
      "build-a-plugin/python-sdk.mdx",
      [
        "---",
        "title: Python SDK",
        "description: Python SDK",
        "---",
        "```python",
        "from turboism import authoring_transaction, SdkInputStream",
        "from turboism.event import PluginCustomEvent",
        "```",
        "",
      ].join("\n"),
    );

    // 0.70.19-beta.1 enables TURBOISM_ROOT_RUNTIME_REEXPORTS fallback when _runtime.html is absent
    writeFixtureFile(
      dir,
      "public/api/python-sdk/publication.json",
      JSON.stringify({
        version: "0.70.19-beta.1",
        tag: "v0.70.19-beta.1",
        sourceRevision: "2b475824707265681f384c9e9502f0c43e5097f5",
      }),
    );
    assert.deepEqual(checkPythonSdkSnippets(dir, contentRoot), []);

    // 0.70.19-beta.2 and 0.70.20 disable the static fallback automatically
    for (const strictVersion of ["0.70.19-beta.2", "0.70.20"]) {
      writeFixtureFile(
        dir,
        "public/api/python-sdk/publication.json",
        JSON.stringify({
          version: strictVersion,
          tag: `v${strictVersion}`,
          sourceRevision: "f6c2477c468e16568d6f44197885a03d3d167174",
        }),
      );
      const errors = checkPythonSdkSnippets(dir, contentRoot);
      assert.ok(
        errors.some((msg) => msg.includes('Unknown Python SDK symbol "authoring_transaction"')),
        `Expected strict missing authoring_transaction error for ${strictVersion}, got: ${errors.join("; ")}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('Unknown Python SDK symbol "SdkInputStream"')),
        `Expected strict missing SdkInputStream error for ${strictVersion}, got: ${errors.join("; ")}`,
      );
    }
  });
});

test("checkGeneratedApiVersionParity rejects missing, malformed, or drifted python-sdk-metadata.json", () => {
  withTempDir((dir) => {
    const rev = "2b475824707265681f384c9e9502f0c43e5097f5";
    writeFixtureFile(
      dir,
      "public/api/python-sdk/publication.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", sourceRevision: rev }),
    );
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(
        dir,
        `content/docs/beta/reference/generated-api${suffix}.mdx`,
        "## Python SDK API reference\n\nBuilt from `0.70.19-beta.1`.\n",
      );
    }

    // 1. Missing python-sdk-metadata.json
    const missingErrors = checkGeneratedApiVersionParity(dir);
    assert.ok(
      missingErrors.some((msg) =>
        msg.includes("Missing Python SDK metadata: python-sdk-metadata.json"),
      ),
      `Expected missing metadata error, got: ${missingErrors.join("; ")}`,
    );

    // 2. Malformed JSON in python-sdk-metadata.json
    writeFixtureFile(dir, "python-sdk-metadata.json", "{ not-json");
    const malformedErrors = checkGeneratedApiVersionParity(dir);
    assert.ok(
      malformedErrors.some((msg) => msg.includes("Invalid Python SDK metadata JSON")),
      `Expected malformed metadata JSON error, got: ${malformedErrors.join("; ")}`,
    );

    // 3. Version, tag, and commitSha drift (mimicking PR #124 v0.70.20 leak)
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({
        version: "0.70.20",
        tag: "v0.70.20",
        commitSha: "f6c2477c468e16568d6f44197885a03d3d167174",
      }),
    );
    const driftErrors = checkGeneratedApiVersionParity(dir);
    assert.ok(
      driftErrors.some((msg) => msg.includes('python-sdk-metadata.json version "0.70.20"')),
      `Expected version drift error, got: ${driftErrors.join("; ")}`,
    );
    assert.ok(
      driftErrors.some((msg) => msg.includes('python-sdk-metadata.json tag "v0.70.20"')),
      `Expected tag drift error, got: ${driftErrors.join("; ")}`,
    );
    assert.ok(
      driftErrors.some((msg) =>
        msg.includes(
          'python-sdk-metadata.json commitSha "f6c2477c468e16568d6f44197885a03d3d167174"',
        ),
      ),
      `Expected commitSha drift error, got: ${driftErrors.join("; ")}`,
    );
  });
});

test("buildChannelSdkSymbolIndexes rejects missing or drifted python-sdk-metadata.json", () => {
  withTempDir((dir) => {
    const rev = "2b475824707265681f384c9e9502f0c43e5097f5";
    const writeMinimalJava = (relDir, version) => {
      writeFixtureFile(
        dir,
        `${relDir}/publication.json`,
        JSON.stringify({ version, tag: `v${version}`, sourceRevision: rev }),
      );
      writeFixtureFile(
        dir,
        `${relDir}/package-search-index.js`,
        'packageSearchIndex = [{"l":"dev.turboism.sdk"}];',
      );
      writeFixtureFile(
        dir,
        `${relDir}/type-search-index.js`,
        'typeSearchIndex = [{"p":"dev.turboism.sdk","l":"Plugin"}];',
      );
      writeFixtureFile(
        dir,
        `${relDir}/member-search-index.js`,
        'memberSearchIndex = [{"p":"dev.turboism.sdk","c":"Plugin","l":"start()"}];',
      );
    };

    writeMinimalJava("public/api/sdk", "0.70.16");
    writeMinimalJava("public/api/sdk-beta", "0.70.19-beta.1");
    writeFixtureFile(
      dir,
      "public/api/python-sdk/publication.json",
      JSON.stringify({ version: "0.70.19-beta.1", tag: "v0.70.19-beta.1", sourceRevision: rev }),
    );
    const { script: searchJs } = buildLightweightPythonSearchScript([
      {
        fullname: "turboism",
        modulename: "turboism",
        qualname: "",
        kind: "module",
        doc: "<p>Root.</p>",
      },
      {
        fullname: "turboism.action",
        modulename: "turboism.action",
        qualname: "",
        kind: "module",
        doc: "<p>Action.</p>",
      },
    ]);
    writeFixtureFile(dir, "public/api/python-sdk/search.js", searchJs);

    // 1. Missing python-sdk-metadata.json must throw (never silently skip)
    assert.throws(
      () => buildChannelSdkSymbolIndexes(dir),
      /Missing required python-sdk-metadata\.json/,
    );

    // 2. Aligned metadata succeeds
    const validMeta = {
      version: "0.70.19-beta.1",
      tag: "v0.70.19-beta.1",
      commitSha: rev,
      moduleCount: 2,
      symbolCount: 2,
    };
    writeFixtureFile(dir, "python-sdk-metadata.json", JSON.stringify(validMeta));
    const { betaIndex } = buildChannelSdkSymbolIndexes(dir);
    assert.equal(betaIndex.sources.python.counts.modules, 2);
    assert.equal(betaIndex.sources.python.counts.symbols, 2);

    // 3. Version drift throws
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ ...validMeta, version: "0.70.20" }),
    );
    assert.throws(() => buildChannelSdkSymbolIndexes(dir), /Python SDK metadata version mismatch/);

    // 4. Tag drift throws
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ ...validMeta, tag: "v0.70.20" }),
    );
    assert.throws(() => buildChannelSdkSymbolIndexes(dir), /Python SDK metadata tag mismatch/);

    // 5. Commit SHA drift throws
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ ...validMeta, commitSha: "f6c2477c468e16568d6f44197885a03d3d167174" }),
    );
    assert.throws(() => buildChannelSdkSymbolIndexes(dir), /Python SDK metadata commit mismatch/);

    // 6. moduleCount / symbolCount drift throws
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ ...validMeta, moduleCount: 83 }),
    );
    assert.throws(
      () => buildChannelSdkSymbolIndexes(dir),
      /Python SDK metadata moduleCount mismatch/,
    );
    writeFixtureFile(
      dir,
      "python-sdk-metadata.json",
      JSON.stringify({ ...validMeta, symbolCount: 12884 }),
    );
    assert.throws(
      () => buildChannelSdkSymbolIndexes(dir),
      /Python SDK metadata symbolCount mismatch/,
    );
  });
});

test("checkErrorCodesDocs verifies dual-channel tag-locked manifests (45 Stable, 54 Beta) and catches sourceRef mismatches, cross-channel leaks, missing entries, missing locales, and empty recovery steps", () => {
  const stableData = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "lib", "error-codes", "data-stable.json"), "utf8"),
  );
  const betaData = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "lib", "error-codes", "data-beta.json"), "utf8"),
  );
  const channelManifest = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "docs-channels.json"), "utf8"),
  );

  assert.equal(stableData.format, "turboism-docs.error-codes/v1");
  assert.equal(stableData.channel, "stable");
  assert.equal(stableData.sourceRef, `v${channelManifest.channels.stable.version}`);
  assert.equal(stableData.runtimeErrorCodes.length, 45);
  assert.deepEqual(
    stableData.installerExitCodes.map((entry) => entry.code),
    ["2", "3", "4", "6"],
  );
  assert.ok(!stableData.groups.includes("python-interpreter-preflight"));
  assert.ok(!stableData.sourceFiles.shellResultLocalizer);
  assert.ok(!stableData.sourceFiles.pythonInterpreterPreflight);
  assert.ok(
    stableData.runtimeErrorCodes.every((entry) => !entry.code.startsWith("PYTHON_")),
    "Stable manifest must not contain PYTHON_* error codes",
  );

  assert.equal(betaData.format, "turboism-docs.error-codes/v1");
  assert.equal(betaData.channel, "beta");
  assert.equal(betaData.sourceRef, `v${channelManifest.channels.beta.version}`);
  assert.equal(betaData.runtimeErrorCodes.length, 54);
  assert.deepEqual(
    betaData.installerExitCodes.map((entry) => entry.code),
    ["2", "3", "4", "6"],
  );
  assert.ok(betaData.groups.includes("python-interpreter-preflight"));
  assert.ok(!betaData.sourceFiles.shellResultLocalizer);
  assert.equal(
    betaData.sourceFiles.pythonInterpreterPreflight,
    "runtime/src/main/java/dev/turboism/kernel/PythonInterpreterPreflight.java",
  );
  for (const mainOnlyCode of [
    "PLUGIN_DEPENDENCY_INCOMPATIBLE",
    "PLUGIN_DEPENDENCY_MISSING",
    "PLUGIN_DOWNGRADE_NOT_ALLOWED",
    "PLUGIN_UNSUPPORTED_PACKAGE_FORMAT",
    "PLUGIN_BATCH_PARTIAL_FAILED",
    "PLUGIN_BATCH_UNINSTALL_FAILED",
  ]) {
    assert.ok(
      !betaData.runtimeErrorCodes.some((entry) => entry.code === mainOnlyCode),
      `Beta manifest must not contain unreleased main-only code ${mainOnlyCode}`,
    );
  }

  withTempDir((dir) => {
    const mockChannelManifest = {
      channels: {
        stable: { version: "0.70.16" },
        beta: { version: "0.70.19-beta.1" },
      },
    };
    writeFixtureFile(dir, "docs-channels.json", JSON.stringify(mockChannelManifest));

    const manifest = {
      format: "turboism-docs.error-codes/v1",
      channel: "stable",
      sourceRef: "v0.70.16",
      sourceCommit: "4125271d5",
      sourceCommitFull: "4125271d55697b08de4c23dd714da771626c4c77",
      groups: ["installer-exit-codes", "plugin-install-verification", "startup-plugin-loading"],
      installerExitCodes: [
        { code: "2", numericCode: 2, anchor: "exit-code-2", group: "installer-exit-codes" },
      ],
      runtimeErrorCodes: [
        {
          code: "PLUGIN_ARTIFACT_HASH_MISMATCH",
          anchor: "plugin_artifact_hash_mismatch",
          group: "plugin-install-verification",
        },
        {
          code: "PLUGIN_DESCRIPTOR_MISSING",
          anchor: "plugin_descriptor_missing",
          group: "startup-plugin-loading",
        },
      ],
    };
    writeFixtureFile(dir, "lib/error-codes/data-stable.json", JSON.stringify(manifest));

    const validPage = [
      "---",
      "title: Error Codes",
      "description: Error Codes",
      "---",
      "## Installer Exit Codes [#installer-exit-codes]",
      "| Exit Code | Source | Trigger | Blocking | Recovery | Guide |",
      "| --- | --- | --- | --- | --- | --- |",
      '| <span id="exit-code-2" />`2` | `installer.nsi` | Config failed | Partial | Check logs | [Install](/docs/use/installation) |',
      "",
      "## Runtime [#startup-plugin-loading]",
      "| Error Code | Trigger | Blocking | Recovery | Guide |",
      "| --- | --- | --- | --- | --- |",
      '| <span id="plugin_artifact_hash_mismatch" />`PLUGIN_ARTIFACT_HASH_MISMATCH` | Hash mismatch | Yes | Retry download | [Troubleshooting](/docs/troubleshooting) |',
      '| <span id="plugin_descriptor_missing" />`PLUGIN_DESCRIPTOR_MISSING` | Missing descriptor | Yes | Add plugin.json | [Manifest](/docs/build-a-plugin/manifest) |',
      "",
    ].join("\n");

    const contentRoot = path.join(dir, "content", "docs", "stable");
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      writeFixtureFile(contentRoot, `reference/error-codes${suffix}.mdx`, validPage);
    }
    assert.deepEqual(
      checkErrorCodesDocs(dir, contentRoot, undefined, undefined, { channel: "stable" }),
      [],
    );

    // 1. Deleting a single runtime error code in zh fails
    writeFixtureFile(
      contentRoot,
      "reference/error-codes.zh.mdx",
      validPage.replace(/.*PLUGIN_ARTIFACT_HASH_MISMATCH.*\n/, ""),
    );
    const missingCodeErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      missingCodeErrors.some(
        (msg) =>
          msg.includes("PLUGIN_ARTIFACT_HASH_MISMATCH") && msg.includes("error-codes.zh.mdx"),
      ),
    );

    // 2. Emptying a recovery cell in ja fails
    writeFixtureFile(contentRoot, "reference/error-codes.zh.mdx", validPage);
    writeFixtureFile(
      contentRoot,
      "reference/error-codes.ja.mdx",
      validPage.replace("Add plugin.json", ""),
    );
    const emptyRecoveryErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      emptyRecoveryErrors.some(
        (msg) =>
          msg.includes("Empty recovery steps") &&
          msg.includes("PLUGIN_DESCRIPTOR_MISSING") &&
          msg.includes("error-codes.ja.mdx"),
      ),
    );

    // 3. Injecting a cross-channel Beta error code or inactive group in Stable fails
    writeFixtureFile(contentRoot, "reference/error-codes.ja.mdx", validPage);
    writeFixtureFile(
      contentRoot,
      "reference/error-codes.mdx",
      `${validPage}\n## Python Interpreter Preflight [#python-interpreter-preflight]\n| <span id="python_runtime_unavailable" />\`PYTHON_RUNTIME_UNAVAILABLE\` | Missing | Yes | Install | [Troubleshooting](/docs/troubleshooting) |\n`,
    );
    const leakErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      leakErrors.some((msg) => msg.includes("python_runtime_unavailable")),
      `Expected cross-channel leaked anchor error, got: ${JSON.stringify(leakErrors)}`,
    );
    assert.ok(
      leakErrors.some((msg) => msg.includes("#python-interpreter-preflight")),
      `Expected inactive group error, got: ${JSON.stringify(leakErrors)}`,
    );

    // 4. Unlocked or mismatched sourceRef fails
    writeFixtureFile(contentRoot, "reference/error-codes.mdx", validPage);
    writeFixtureFile(
      dir,
      "lib/error-codes/data-stable.json",
      JSON.stringify({ ...manifest, sourceRef: "HEAD" }),
    );
    const unlockedRefErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      unlockedRefErrors.some((msg) => msg.includes("locked to a release tag")),
      `Expected unlocked sourceRef error, got: ${JSON.stringify(unlockedRefErrors)}`,
    );

    writeFixtureFile(
      dir,
      "lib/error-codes/data-stable.json",
      JSON.stringify({ ...manifest, sourceRef: "v0.70.19-beta.1" }),
    );
    const mismatchedRefErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      mismatchedRefErrors.some((msg) => msg.includes("does not match stable channel release tag")),
      `Expected mismatched sourceRef error, got: ${JSON.stringify(mismatchedRefErrors)}`,
    );

    // 5. Removing a locale file completely fails
    writeFixtureFile(dir, "lib/error-codes/data-stable.json", JSON.stringify(manifest));
    rmSync(path.join(contentRoot, "reference", "error-codes.ko.mdx"));
    const missingLocaleErrors = checkErrorCodesDocs(dir, contentRoot, undefined, undefined, {
      channel: "stable",
    });
    assert.ok(
      missingLocaleErrors.some(
        (msg) =>
          msg.includes("Missing error codes reference page") && msg.includes("error-codes.ko.mdx"),
      ),
    );
  });
});

test("keyboard shortcuts docs and dataset enforce channel isolation and literal macOS Ctrl bindings", () => {
  assert.deepEqual(checkKeyboardShortcutsDocs(REPO_ROOT), []);

  withTempDir((dir) => {
    writeFixtureFile(
      dir,
      "content/docs/stable/reference/keyboard-shortcuts.mdx",
      "---\ntitle: Shortcuts\ndescription: Test\n---\nPress `Cmd+K` or `Alt+K` or `@` in Physics preview.\n",
    );
    const errors = checkKeyboardShortcutsDocs(
      dir,
      [],
      [
        {
          id: "command-palette-open",
          channels: ["stable"],
          keys: { winLinux: [["Ctrl", "K"]], mac: [["Cmd", "K"]] },
          source: {
            pluginDirs: ["command-palette"],
            file: "CommandPalettePlugin.java",
            symbol: "S",
          },
        },
      ],
    );
    assert.ok(errors.some((msg) => msg.includes("Forbidden macOS Cmd shortcut mislabeling")));
    assert.ok(errors.some((msg) => msg.includes("Alt+K / Option+K")));
    assert.ok(errors.some((msg) => msg.includes("@ query prefix")));
    assert.ok(errors.some((msg) => msg.includes("Beta-only Physics preview scope")));
    assert.ok(errors.some((msg) => msg.includes("maps Ctrl to Cmd on macOS")));
  });
});

test("first-party-plugins docs expose unified cross-locale section anchors and Texture Atlas Model Image Lock", () => {
  const expectedAnchors = ["modeling", "workflow", "analysis-and-performance", "appearance"];
  const localeSuffixes = ["", ".zh", ".ja", ".ko"];

  for (const channelDir of ["content/docs/stable", "content/docs/beta"]) {
    for (const suffix of localeSuffixes) {
      const relPath = `${channelDir}/use/first-party-plugins${suffix}.mdx`;
      const source = readFileSync(path.join(REPO_ROOT, relPath), "utf8");
      const slugs = extractHeadingSlugs(source);

      for (const anchor of expectedAnchors) {
        assert.ok(
          slugs.has(anchor),
          `Expected ${relPath} to define custom heading anchor #${anchor}`,
        );
      }
      assert.ok(
        source.includes("| Texture Atlas Model Image Lock"),
        `Expected ${relPath} to document Texture Atlas Model Image Lock`,
      );
    }
  }
});
