import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  checkChannelContentGuards,
  checkChannelManifest,
  checkContentLinks,
  checkContentStructureParity,
  checkKnownExceptionsDocumented,
  checkLocaleParity,
  checkRepoConfigInvariants,
  checkRuntimeIndependence,
} from "../scripts/docs-guards.mjs";
import { KNOWN_EXCEPTIONS } from "../scripts/sync-sdk-api.mjs";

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

test("repository passes all live documentation, runtime, exception, channel, and config invariants", () => {
  for (const channel of ["stable", "beta"]) {
    const contentRoot = path.join(REPO_ROOT, "content", "docs", channel);
    assert.deepEqual(checkLocaleParity(contentRoot), []);
    assert.deepEqual(checkContentLinks(REPO_ROOT, contentRoot, undefined, { channel }), []);
    assert.deepEqual(checkContentStructureParity(contentRoot), []);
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

    writeFixtureFile(dir, "components/bad.ts", 'import x from "../../www/src/shared";\nexport { x };\n');
    writeFixtureFile(dir, "brand/remote.css", '@import url("https://cdn.example.com/theme.css");\n');
    const errors = checkRuntimeIndependence(dir);
    assert.ok(errors.some((msg) => msg.includes("Forbidden sibling repo import")));
    assert.ok(errors.some((msg) => msg.includes("Forbidden remote runtime dependency")));
  });
});

test("checkKnownExceptionsDocumented rejects widened patterns and undocumented exceptions", () => {
  withTempDir((dir) => {
    for (const suffix of ["", ".zh", ".ja"]) {
      writeFixtureFile(dir, `content/docs/reference/generated-api${suffix}.mdx`, "Mentions ExampleType");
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
    assert.ok(errors.some((msg) => msg.includes("not documented") && msg.includes("generated-api.ko.mdx")));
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
    assert.ok(errors.some((msg) => msg.includes("Heading count mismatch") && msg.includes("sample.ja.mdx")));
    assert.ok(errors.some((msg) => msg.includes("Version literal mismatch") && msg.includes("sample.ja.mdx")));
    assert.ok(errors.some((msg) => msg.includes('Mismatched lines="9"') && msg.includes("sample.ja.mdx")));
    assert.ok(errors.some((msg) => msg.includes("Untranslated markdown code block") && msg.includes("sample.ko.mdx")));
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
      new RegExp(`"Choose a language\\(language switcher\\)\\(aria-label\\)"\\s*:\\s*"${prefix}[^"]+"`),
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
          version: "0.70.17-beta.x",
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
    assert.ok(errors.some((msg) => msg.includes('Retired version "0.67.4"') && msg.includes("stale.mdx")));
    assert.ok(errors.some((msg) => msg.includes('Retired version "5.3.04"') && msg.includes("stale.mdx")));
    assert.ok(errors.some((msg) => msg.includes('Disallowed version "0.70.17"') && msg.includes("beta-leak.mdx")));
    assert.ok(errors.some((msg) => msg.includes("Unshipped Python term") && msg.includes("beta-leak.mdx")));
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
