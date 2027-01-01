import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readChannelDeletions } from "./compose-channels.mjs";
import { KEYBOARD_SHORTCUT_ENTRIES } from "../lib/keyboard-shortcuts-data.mjs";
import { compareReleaseVersions } from "./publish-sdk-api.mjs";
import { DIRECTORY_CONTRACT_FORMAT } from "./sync-directory-contract.mjs";
import { MIN_STRICT_PYTHON_ROOT_EXPORTS_VERSION } from "./sync-python-sdk-api.mjs";
import { isExactFilePattern } from "./sync-sdk-api.mjs";

export const DEFAULT_REQUIRED_LOCALES = ["zh", "ja", "ko"];
export const ALL_LOCALES = ["en", ...DEFAULT_REQUIRED_LOCALES];
export const RUNTIME_SOURCE_DIRS = ["app", "brand", "components", "lib"];
export const FORBIDDEN_SIBLING_REPOS = [
  "www",
  "learn",
  "plugin",
  "chat",
  "updates",
  "thanks",
  "app",
];

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".css"]);
const BRAND_DIR = "brand";
const CHANNEL_MANIFEST_FILE = "docs-channels.json";
const BETA_COMPATIBILITY_DATA_FILE = join("lib", "compatibility", "beta-data.json");
const BETA_PYTHON_CLI_PATTERNS = [
  /(?<![A-Za-z0-9_-])turboism-plugin(?![A-Za-z0-9_-])/i,
  /\b(?:python(?:3)?\s+-m\s+)?turboism\.plugin_cli\b/i,
];
const BETA_PYTHON_SUBSCRIBE_EVENT_FAILURE_BOUNDARY_PATTERNS = [
  /\bfailure_boundary\b/,
  /\bno_failure_interception\b/,
];
const BETA_PYTHON_ENTRYPOINT_EVENT_PREDISCOVERY_PATTERNS = [
  /\bPythonPluginBridge\b/,
  /\bpre-?discover(?:s|ed|ing|y)?\b[^\n]{0,120}@subscribe_event|@subscribe_event[^\n]{0,120}\bpre-?discover(?:s|ed|ing|y)?\b/i,
  /\bbefore\s+`?init\s*\(\s*ctx\s*\)`?[^\n]{0,120}@subscribe_event/i,
  /\bkernel\b[^\n]{0,80}(?:auto(?:matically)?[- ]?(?:pre-?)?discover(?:s|ed|ing|y)?|auto-?wires?)[^\n]{0,120}@subscribe_event|@subscribe_event[^\n]{0,120}\bkernel\b[^\n]{0,60}(?:auto(?:matically)?[- ]?(?:pre-?)?discover(?:s|ed|ing|y)?|auto-?wires?)/i,
  /预发现[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}预发现/,
  /在\s*`?init\s*\(\s*ctx\s*\)`?\s*(?:执行)?(?:之)?前[^\n]{0,80}@subscribe_event/,
  /内核[^\n]{0,40}自动(?:预)?发现[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}内核[^\n]{0,30}自动(?:预)?发现/,
  /内核[^\n]{0,30}自动绑定[^\n]{0,40}@subscribe_event|入口点依赖内核自动发现/,
  /事前検出[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}事前検出/,
  /`?init\s*\(\s*ctx\s*\)`?\s*の(?:実行)?前に[^\n]{0,80}@subscribe_event/,
  /カーネル(?:が|は)[^\n]{0,40}自動(?:的に)?(?:事前)?検出[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}カーネル(?:が|は)[^\n]{0,30}自動(?:的に)?(?:事前)?検出/,
  /사전\s*검색[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}사전\s*검색/,
  /`?init\s*\(\s*ctx\s*\)`?(?:가|이)?\s*(?:실행)?되기\s*전에[^\n]{0,80}@subscribe_event/,
  /커널(?:이|은|는)[^\n]{0,40}자동(?:으로)?\s*(?:사전\s*)?검색[^\n]{0,80}@subscribe_event|@subscribe_event[^\n]{0,80}커널(?:이|은|는)[^\n]{0,30}자동(?:으로)?\s*(?:사전\s*)?검색/,
  /커널\s*자동\s*검색/,
];
const JAVA_SIDECAR_PATH_PATTERN = /META-INF\/turboism\/cubism-versions\.json/gi;
const BARE_CUBISM_VERSIONS_PATTERN = /\bcubism-versions\.json\b/i;
const PYTHON_CONTEXT_PATTERN = /\bpython\b|turboism\.plugin_cli|requirements\.txt|\.py\b/i;
const JAVA_FIRST_PLUGIN_DIR_SEGMENT = "build-a-plugin/first-plugin/";
const GENERATED_API_DIRS = [
  join("content", "docs", "stable", "reference"),
  join("content", "docs", "reference"),
];
const GENERATED_API_BASE = "generated-api";
const REDIRECT_ENTRY_PATTERN =
  /\{\s*source\s*:\s*["']([^"']+)["']\s*,\s*destination\s*:\s*["']([^"']+)["']/g;
const UNSHIPPED_PYTHON_API_PATTERNS = [
  /\bpython-sdk(?:-dist)?\b/i,
  /\bpython\s+(?:sdk|plugins?|scripts?|runtime|zip|3\.\d+)\b/i,
  /\bpython\s+`\.zip`/i,
  /Python\s*(?:插件|脚本|运行时|プラグイン|スクリプト|ランタイム|플러그인|스크립트|런타임)/i,
  /\b(?:pyproject\.toml|plugin\.py|pip\s+install|cpython|pylance|pycharm|__pycache__|generatePythonSdkBindings|TURBOISM_PYTHON_EXECUTABLE)\b/i,
  /-Dturboism\.python\b/i,
  /(?:^|[\s`"'(])\.venv(?:$|[\s`"'/\\)])/i,
  /\b(?:from|import)\s+turboism\b/,
  /["']language["']\s*:\s*["']py["']/,
];
const STYLE_SDK_API_SCRIPT = "scripts/style-sdk-api.mjs";
const STYLE_SDK_FONTS_SCRIPT = "scripts/style-sdk-fonts.mjs";
const BASE_PATH_DECLARATION = /basePath\s*:\s*["']\/docs["']/;
const LEGACY_LANG_REDIRECT_PATTERN =
  /source\s*:\s*["']\/:lang\(([^)]+)\)(?:\/docs)?(?:\/:path\*)?["']/g;
const META_LINK_ENTRY = /^\[[^\]]*\]\(([^)]+)\)$/;
const META_SEPARATOR_ENTRY = /^---.*---$/;
const JS_IMPORT_SPECIFIER =
  /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*|import\s*\(\s*)["']([^"']+)["']/g;
const CSS_IMPORT_SPECIFIER = /@import\s+(?:url\(\s*)?["']([^"']+)["']/g;
const REMOTE_URL_PATTERN = /^https?:\/\//i;
const FRONTMATTER_BLOCK = /^---\n([\s\S]*?)\n---/;
const FRONTMATTER_TITLE = /^title:\s*\S/m;
const FRONTMATTER_DESCRIPTION = /^description:\s*\S/m;
const FENCED_CODE_BLOCK = /^(`{3,})[^\n]*\n[\s\S]*?^\1$/gm;
const MARKDOWN_CODE_BLOCK = /^(`{3,})markdown[^\n]*\n([\s\S]*?)^\1$/gm;
const HEADING_LINE = /^#{2,4}\s/gm;
const CJK_OR_HANGUL = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const MARKDOWN_LINK = /\[[^\]]*\]\(([^)]+)\)/g;
const EXTERNAL_LINK = /^(?:https?:|mailto:)/i;
const LEGACY_OR_RETIRED_HOST =
  /https?:\/\/(?:(?:docs|chat)\.turboism\.dev\b|turboism\.dev\/learn(?![a-z0-9_-]))/i;
const ATX_HEADING = /^(#{1,6})[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/;
const CUSTOM_HEADING_ID = /\s*\[#([^\]]+)\]\s*$/;
const GITHUB_SLUGGER_STRIP = /[^\p{L}\p{N}\p{M} _-]/gu;
const DELETED_PYTHON_TEMPLATE_PATH = /templates\/python-plugin-template\b/i;
const VERSION_LITERAL = /\b(?:0\.\d+\.\d+(?:-[a-z0-9.]+)?|5\.\d+\.\d+)\b/gi;
const FENCE_LINES_ATTR = /^(`{3,}).*\blines="(\d+)"/;
const PUBLIC_SDK_DIR = join("public", "api", "sdk");
const PUBLIC_BETA_SDK_DIR = join("public", "api", "sdk-beta");
const PUBLIC_PYTHON_SDK_DIR = join("public", "api", "python-sdk");
const JSX_HREF_LINK = /<(?:a|Link)\b[^>]*\bhref\s*=\s*(["'])([^"']+)\1/g;
const JSX_SOURCE_EXTENSIONS = new Set([".tsx", ".jsx"]);
const DEFAULT_JSX_LINK_DIRS = ["components", "app"];
const BETA_GENERATED_API_DIR = join("content", "docs", "beta", "reference");
const BETA_SDK_METADATA_FILE = "sdk-beta-metadata.json";
const BETA_JAVADOC_URL = "/docs/sdk-beta/index.html";
const STABLE_JAVADOC_URL = "https://turboism.dev/sdk/index.html";
const BETA_JAVADOC_CORE_GUIDES = [
  join("reference", "sdk-api"),
  join("build-a-plugin", "plugin-interfaces"),
];
const PYTHON_SDK_SECTION_PATTERN =
  /^##\s+[^\n]*Python\s+SDK[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im;

function getSdkRoots(repoRoot) {
  return {
    sdkRoot: join(repoRoot, PUBLIC_SDK_DIR),
    betaSdkRoot: join(repoRoot, PUBLIC_BETA_SDK_DIR),
    pythonSdkRoot: join(repoRoot, PUBLIC_PYTHON_SDK_DIR),
  };
}

function validateSdkHref(clean, href, rel, { sdkRoot, betaSdkRoot, pythonSdkRoot }) {
  if (
    clean === "/docs/sdk-beta" ||
    clean.startsWith("/docs/sdk-beta/") ||
    clean === "/sdk-beta" ||
    clean.startsWith("/sdk-beta/")
  ) {
    const sub = clean.replace(/^\/(?:docs\/)?sdk-beta\/?/, "") || "index.html";
    if (!existsSync(betaSdkRoot)) {
      return `Missing Beta SDK directory (${PUBLIC_BETA_SDK_DIR}) for link in ${rel}: ${href}`;
    }
    if (!existsSync(join(betaSdkRoot, sub))) {
      return `Broken Beta SDK link in ${rel}: ${href}`;
    }
    return null;
  }

  if (
    clean === "/docs/sdk" ||
    clean.startsWith("/docs/sdk/") ||
    clean === "/sdk" ||
    clean.startsWith("/sdk/")
  ) {
    const sub = clean.replace(/^\/(?:docs\/)?sdk\/?/, "") || "index.html";
    if (!existsSync(sdkRoot)) {
      return `Missing SDK directory (${PUBLIC_SDK_DIR}) for link in ${rel}: ${href}`;
    }
    if (!existsSync(join(sdkRoot, sub))) {
      return `Broken SDK link in ${rel}: ${href}`;
    }
    return null;
  }

  if (
    clean === "/docs/python-sdk" ||
    clean.startsWith("/docs/python-sdk/") ||
    clean === "/python-sdk" ||
    clean.startsWith("/python-sdk/")
  ) {
    const sub = clean.replace(/^\/(?:docs\/)?python-sdk\/?/, "") || "index.html";
    if (!existsSync(pythonSdkRoot)) {
      return `Missing Python SDK directory (${PUBLIC_PYTHON_SDK_DIR}) for link in ${rel}: ${href}`;
    }
    if (!existsSync(join(pythonSdkRoot, sub))) {
      return `Broken Python SDK link in ${rel}: ${href}`;
    }
    return null;
  }

  return undefined;
}

function walkFiles(rootDir) {
  if (!existsSync(rootDir)) return [];
  const results = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else results.push(fullPath);
    }
  };
  visit(rootDir);
  return results.sort();
}

function normalizeMetaPageEntry(entry) {
  if (typeof entry !== "string") return `raw:${JSON.stringify(entry)}`;
  const linkMatch = entry.match(META_LINK_ENTRY);
  if (linkMatch) return `link:${linkMatch[1]}`;
  if (META_SEPARATOR_ENTRY.test(entry)) return "separator";
  return `slug:${entry}`;
}

/** Verifies every MDX page and meta file has matching required locale counterparts. */
export function checkLocaleParity(contentRoot, requiredLocales = DEFAULT_REQUIRED_LOCALES) {
  const errors = [];
  const files = walkFiles(contentRoot);
  const fileSet = new Set(files);
  const localeAlternation = requiredLocales.join("|");
  const localizedMdxPattern = new RegExp(`\\.(${localeAlternation})\\.mdx$`);
  const localizedMetaPattern = new RegExp(`^meta\\.(${localeAlternation})\\.json$`);

  for (const filePath of files) {
    const relPath = relative(contentRoot, filePath);
    const name = basename(filePath);

    if (name.endsWith(".mdx")) {
      if (localizedMdxPattern.test(name)) {
        const englishPath = filePath.replace(localizedMdxPattern, ".mdx");
        if (!fileSet.has(englishPath)) {
          errors.push(`Orphan localized MDX without English source: ${relPath}`);
        }
      } else {
        for (const locale of requiredLocales) {
          const localizedPath = filePath.replace(/\.mdx$/, `.${locale}.mdx`);
          if (!fileSet.has(localizedPath)) {
            errors.push(
              `Missing ${locale} counterpart for ${relPath}: ${relative(contentRoot, localizedPath)}`,
            );
          }
        }
      }
      continue;
    }

    if (name === "meta.json") {
      const baseMeta = JSON.parse(readFileSync(filePath, "utf8"));
      const basePages = Array.isArray(baseMeta.pages)
        ? baseMeta.pages.map(normalizeMetaPageEntry)
        : null;

      for (const locale of requiredLocales) {
        const localizedPath = join(dirname(filePath), `meta.${locale}.json`);
        if (!fileSet.has(localizedPath)) {
          errors.push(
            `Missing ${locale} meta file for ${relPath}: ${relative(contentRoot, localizedPath)}`,
          );
          continue;
        }
        if (basePages !== null) {
          const locMeta = JSON.parse(readFileSync(localizedPath, "utf8"));
          const locPages = Array.isArray(locMeta.pages)
            ? locMeta.pages.map(normalizeMetaPageEntry)
            : null;
          if (JSON.stringify(basePages) !== JSON.stringify(locPages)) {
            errors.push(
              `Navigation pages mismatch in ${relative(contentRoot, localizedPath)} vs ${relPath}`,
            );
          }
        }
      }
      continue;
    }

    if (localizedMetaPattern.test(name)) {
      const englishMeta = join(dirname(filePath), "meta.json");
      if (!fileSet.has(englishMeta)) {
        errors.push(`Orphan localized meta without meta.json: ${relPath}`);
      }
    }
  }

  return errors;
}

function collectImportSpecifiers(source, extension) {
  const specifiers = [];
  const pattern = extension === ".css" ? CSS_IMPORT_SPECIFIER : JS_IMPORT_SPECIFIER;
  for (const match of source.matchAll(pattern)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

/** Verifies runtime sources never import sibling repos or remote brand dependencies. */
export function checkRuntimeIndependence(
  repoRoot,
  sourceDirs = RUNTIME_SOURCE_DIRS,
  forbiddenSiblings = FORBIDDEN_SIBLING_REPOS,
) {
  const errors = [];
  const siblingPattern = new RegExp(
    `(?:^|\\/)(?:\\.\\.\\/)+(${forbiddenSiblings.join("|")})(?:\\/|$)`,
  );

  for (const dir of sourceDirs) {
    const dirPath = join(repoRoot, dir);
    for (const filePath of walkFiles(dirPath)) {
      const extension = extname(filePath);
      if (!SOURCE_EXTENSIONS.has(extension)) continue;
      const relPath = relative(repoRoot, filePath);
      const source = readFileSync(filePath, "utf8");
      const specifiers = collectImportSpecifiers(source, extension);

      for (const specifier of specifiers) {
        if (siblingPattern.test(specifier)) {
          errors.push(`Forbidden sibling repo import in ${relPath}: ${specifier}`);
        }
        if (dir === BRAND_DIR && REMOTE_URL_PATTERN.test(specifier)) {
          errors.push(`Forbidden remote runtime dependency in ${relPath}: ${specifier}`);
        }
      }
    }
  }

  return errors;
}

function extractSimpleTypeName(pattern) {
  const normalized = pattern.source.replaceAll("\\.", ".").replaceAll("\\/", "/");
  const match = normalized.match(/([^/]+)\.html\$$/);
  return match ? match[1] : null;
}

/** Verifies every known SDK exception pins one exact file and appears in all locales. */
export function checkKnownExceptionsDocumented(
  repoRoot,
  exceptions,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
) {
  const errors = [];
  const primaryGeneratedApiDir =
    GENERATED_API_DIRS.find((dir) =>
      existsSync(join(repoRoot, dir, `${GENERATED_API_BASE}.mdx`)),
    ) ?? GENERATED_API_DIRS[0];
  const generatedApiDirs = [primaryGeneratedApiDir];
  if (
    existsSync(join(repoRoot, BETA_GENERATED_API_DIR)) &&
    !generatedApiDirs.includes(BETA_GENERATED_API_DIR)
  ) {
    generatedApiDirs.push(BETA_GENERATED_API_DIR);
  }
  const generatedApiPages = generatedApiDirs.flatMap((dir) => [
    join(repoRoot, dir, `${GENERATED_API_BASE}.mdx`),
    ...requiredLocales.map((locale) => join(repoRoot, dir, `${GENERATED_API_BASE}.${locale}.mdx`)),
  ]);

  const pageContents = new Map();
  for (const pagePath of generatedApiPages) {
    if (!existsSync(pagePath)) {
      errors.push(`Missing generated API status page: ${relative(repoRoot, pagePath)}`);
    } else {
      pageContents.set(pagePath, readFileSync(pagePath, "utf8"));
    }
  }

  for (const entry of exceptions) {
    if (!entry.id || !entry.label || !entry.reason) {
      errors.push(`Known exception entry is missing required metadata: ${JSON.stringify(entry)}`);
      continue;
    }
    if (!isExactFilePattern(entry.file)) {
      errors.push(`Known exception "${entry.id}" must pin one exact HTML file: ${entry.file}`);
      continue;
    }
    const typeName = extractSimpleTypeName(entry.file);
    if (!typeName) {
      errors.push(`Cannot derive type name from known exception "${entry.id}": ${entry.file}`);
      continue;
    }
    for (const [pagePath, content] of pageContents.entries()) {
      if (!content.includes(typeName)) {
        errors.push(
          `Known exception "${entry.id}" (${typeName}) is not documented in ${relative(repoRoot, pagePath)}`,
        );
      }
    }
  }

  return errors;
}

/** Verifies package scripts, deployment isolation, gitignore, and locale redirects. */
export function checkRepoConfigInvariants(repoRoot, allLocales = ALL_LOCALES) {
  const errors = [];

  const pkgPath = join(repoRoot, "package.json");
  if (!existsSync(pkgPath)) {
    errors.push("Missing package.json");
  } else {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const devScript = pkg.scripts?.dev ?? "";
    const buildScript = pkg.scripts?.build ?? "";
    if (!devScript.includes(STYLE_SDK_API_SCRIPT)) {
      errors.push(`package.json scripts.dev must invoke ${STYLE_SDK_API_SCRIPT}`);
    }
    if (!buildScript.includes(STYLE_SDK_API_SCRIPT)) {
      errors.push(`package.json scripts.build must invoke ${STYLE_SDK_API_SCRIPT}`);
    }
    if (!buildScript.includes(STYLE_SDK_FONTS_SCRIPT)) {
      errors.push(`package.json scripts.build must invoke ${STYLE_SDK_FONTS_SCRIPT}`);
    }
  }

  const vercelPath = join(repoRoot, "vercel.json");
  if (!existsSync(vercelPath)) {
    errors.push("Missing vercel.json");
  } else {
    const vercel = JSON.parse(readFileSync(vercelPath, "utf8"));
    if (vercel.git?.deploymentEnabled !== false) {
      errors.push("vercel.json must disable git.deploymentEnabled to prevent duplicate deploys");
    }
  }

  const gitignorePath = join(repoRoot, ".gitignore");
  if (!existsSync(gitignorePath)) {
    errors.push("Missing .gitignore");
  } else {
    const gitignore = readFileSync(gitignorePath, "utf8");
    if (!/^\.vercel\/?$/m.test(gitignore)) {
      errors.push(".gitignore must ignore .vercel");
    }
  }

  const nextConfigPath = join(repoRoot, "next.config.ts");
  if (!existsSync(nextConfigPath)) {
    errors.push("Missing next.config.ts");
  } else {
    const nextConfig = readFileSync(nextConfigPath, "utf8");
    if (!BASE_PATH_DECLARATION.test(nextConfig)) {
      errors.push('next.config.ts must declare basePath: "/docs"');
    }
    const langMatches = [...nextConfig.matchAll(LEGACY_LANG_REDIRECT_PATTERN)];
    if (langMatches.length === 0) {
      errors.push("next.config.ts must declare legacy locale redirect routes");
    }
    for (const match of langMatches) {
      const configured = new Set(match[1].split("|"));
      for (const locale of allLocales) {
        if (!configured.has(locale)) {
          errors.push(`next.config.ts legacy redirect "${match[0]}" is missing locale "${locale}"`);
        }
      }
    }

    const seenRedirects = new Set();
    for (const match of nextConfig.matchAll(REDIRECT_ENTRY_PATTERN)) {
      const key = `${match[1]} -> ${match[2]}`;
      if (seenRedirects.has(key)) {
        errors.push(`Duplicate redirect entry in next.config.ts: ${key}`);
      } else {
        seenRedirects.add(key);
      }
    }
  }

  return errors;
}

function stripFencedCodeBlocks(source) {
  return source.replace(FENCED_CODE_BLOCK, "");
}

function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(`+)([\s\S]*?)\1/g, "$2")
    .replace(/<\/?[A-Za-z][^>]*>/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/(?<!\w)__([^_]+)__(?!\w)/g, "$1")
    .replace(/(?<!\w)_([^_]+)_(?!\w)/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!~|<>])/g, "$1")
    .trim();
}

/** Converts a heading text string into a github-slugger v2 compatible anchor slug. */
export function slugifyHeading(text) {
  return stripInlineMarkdown(text)
    .toLowerCase()
    .replace(GITHUB_SLUGGER_STRIP, "")
    .replace(/ /g, "-");
}

/** Extracts the set of rendered heading anchor slugs from an MDX document. */
export function extractHeadingSlugs(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const body = stripFencedCodeBlocks(normalized.replace(FRONTMATTER_BLOCK, ""));
  const slugs = new Set();
  const occurrences = new Map();

  for (const line of body.split("\n")) {
    const match = line.match(ATX_HEADING);
    if (!match) continue;
    let rawHeading = match[2].trim();
    const customMatch = rawHeading.match(CUSTOM_HEADING_ID);
    if (customMatch) {
      const customId = customMatch[1].trim();
      if (customId) {
        slugs.add(customId);
        if (!occurrences.has(customId)) occurrences.set(customId, 0);
      }
      continue;
    }

    const base = slugifyHeading(rawHeading);
    if (!base) continue;
    let candidate = base;
    let count = occurrences.get(base) ?? 0;
    while (occurrences.has(candidate)) {
      count += 1;
      candidate = `${base}-${count}`;
    }
    occurrences.set(base, count);
    occurrences.set(candidate, 0);
    slugs.add(candidate);
  }

  return slugs;
}

function decodeFragment(rawFragment) {
  try {
    return decodeURIComponent(rawFragment);
  } catch {
    return rawFragment;
  }
}

function resolveDocFile(rootDir, slug, localeSuffix) {
  const candidates = slug
    ? [join(rootDir, `${slug}${localeSuffix}.mdx`), join(rootDir, slug, `index${localeSuffix}.mdx`)]
    : [join(rootDir, `index${localeSuffix}.mdx`)];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  if (localeSuffix) {
    const fallbackCandidates = slug
      ? [join(rootDir, `${slug}.mdx`), join(rootDir, slug, "index.mdx")]
      : [join(rootDir, "index.mdx")];
    for (const candidate of fallbackCandidates) {
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function extractRouteSlugs(contentRoot, requiredLocales) {
  const localeAlternation = requiredLocales.join("|");
  const localizedPattern = new RegExp(`\\.(${localeAlternation})\\.mdx$`);
  const slugs = new Set();
  for (const filePath of walkFiles(contentRoot)) {
    if (!filePath.endsWith(".mdx") || localizedPattern.test(filePath)) continue;
    const rel = relative(contentRoot, filePath)
      .replaceAll("\\", "/")
      .replace(/\.mdx$/, "");
    slugs.add(rel === "index" ? "" : rel.replace(/\/index$/, ""));
  }
  return slugs;
}

/** Verifies internal docs links, SDK links, and absence of retired host URLs. */
export function checkContentLinks(
  repoRoot,
  contentRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
  options = {},
) {
  const { channel = "stable" } = options;
  const errors = [];
  const routeSlugs = extractRouteSlugs(contentRoot, requiredLocales);
  const localeAlternation = requiredLocales.join("|");
  const localizedPattern = new RegExp(`\\.(${localeAlternation})\\.mdx$`);

  if (channel === "beta") {
    for (const relPath of readChannelDeletions(repoRoot, channel)) {
      if (!relPath.endsWith(".mdx") || localizedPattern.test(relPath)) continue;
      const deletedSlug = relPath.replace(/\.mdx$/, "").replace(/\/index$/, "");
      routeSlugs.delete(deletedSlug === "index" ? "" : deletedSlug);
    }
  }

  const stableRoot = join(repoRoot, "content", "docs", "stable");
  let stableRouteSlugs = null;
  const getStableRouteSlugs = () => {
    if (stableRouteSlugs !== null) return stableRouteSlugs;
    stableRouteSlugs = existsSync(stableRoot)
      ? extractRouteSlugs(stableRoot, requiredLocales)
      : null;
    return stableRouteSlugs;
  };

  const headingSlugCache = new Map();
  const getHeadingSlugs = (targetPath) => {
    let slugs = headingSlugCache.get(targetPath);
    if (!slugs) {
      slugs = extractHeadingSlugs(readFileSync(targetPath, "utf8"));
      headingSlugCache.set(targetPath, slugs);
    }
    return slugs;
  };
  const hasAnchor = (targetPath, rawFragment) => {
    if (!targetPath) return false;
    const decoded = decodeFragment(rawFragment);
    const slugs = getHeadingSlugs(targetPath);
    return slugs.has(decoded) || slugs.has(rawFragment);
  };

  const sdkRoots = getSdkRoots(repoRoot);

  for (const filePath of walkFiles(contentRoot)) {
    if (!filePath.endsWith(".mdx")) continue;
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const localeMatch = rel.match(localizedPattern);
    const localeSuffix = localeMatch ? `.${localeMatch[1]}` : "";
    const raw = readFileSync(filePath, "utf8");
    const body = stripFencedCodeBlocks(raw);

    if (LEGACY_OR_RETIRED_HOST.test(raw)) {
      errors.push(`Legacy or retired host URL found in ${rel}`);
    }

    if (DELETED_PYTHON_TEMPLATE_PATH.test(raw)) {
      errors.push(`Deleted templates/python-plugin-template path found in ${rel}`);
    }

    for (const match of body.matchAll(MARKDOWN_LINK)) {
      const href = match[1].trim();
      if (EXTERNAL_LINK.test(href)) continue;
      const hashIndex = href.indexOf("#");
      const rawFragment = hashIndex >= 0 ? href.slice(hashIndex + 1) : "";
      const clean = (hashIndex >= 0 ? href.slice(0, hashIndex) : href).split("?")[0];

      if (!clean) {
        if (rawFragment && !hasAnchor(filePath, rawFragment)) {
          errors.push(`Broken in-page anchor in ${rel}: ${href}`);
        }
        continue;
      }

      const sdkError = validateSdkHref(clean, href, rel, sdkRoots);
      if (sdkError !== undefined) {
        if (sdkError) errors.push(sdkError);
        continue;
      }

      if (clean.startsWith("/docs")) {
        const afterDocs = clean.replace(/^\/docs\/?/, "").replace(/\/+$/, "");

        if (/^(?:api|_next)(?:\/|$)/.test(afterDocs) || afterDocs.includes(".")) {
          continue;
        }

        if (/^(?:en|zh|ja|ko)(?:\/|$)/.test(afterDocs)) {
          if (channel === "beta" && !/^(?:en|zh|ja|ko)\/beta(?:\/|$)/.test(afterDocs)) {
            errors.push(`Channel-leaking localized docs link in ${rel}: ${href}`);
          } else {
            errors.push(`Redundant locale prefix in docs link in ${rel}: ${href}`);
          }
          continue;
        }

        if (/^stable(?:\/|$)/.test(afterDocs)) {
          if (channel !== "beta") {
            errors.push(`Redundant stable prefix in docs link in ${rel}: ${href}`);
            continue;
          }
          const stableSlug = afterDocs.replace(/^stable(?:\/|$)/, "");
          const validStableSlugs = getStableRouteSlugs();
          if (stableSlug && validStableSlugs && !validStableSlugs.has(stableSlug)) {
            errors.push(`Broken stable docs link in ${rel}: ${href}`);
          } else if (rawFragment && existsSync(stableRoot)) {
            const targetFile = resolveDocFile(stableRoot, stableSlug, localeSuffix);
            if (!hasAnchor(targetFile, rawFragment)) {
              errors.push(`Broken stable docs anchor in ${rel}: ${href}`);
            }
          }
          continue;
        }

        if (/^beta\/beta(?:\/|$)/.test(afterDocs)) {
          errors.push(`Redundant beta prefix in docs link in ${rel}: ${href}`);
          continue;
        }

        const slug = channel === "beta" ? afterDocs.replace(/^beta(?:\/|$)/, "") : afterDocs;
        if (slug && !routeSlugs.has(slug)) {
          errors.push(`Broken internal docs link in ${rel}: ${href}`);
        } else if (rawFragment) {
          const targetFile = resolveDocFile(contentRoot, slug, localeSuffix);
          if (!hasAnchor(targetFile, rawFragment)) {
            errors.push(`Broken internal docs anchor in ${rel}: ${href}`);
          }
        }
        continue;
      }

      if (clean.startsWith("/")) continue;

      const resolved = join(dirname(rel), clean)
        .replaceAll("\\", "/")
        .replace(/\.mdx$/, "")
        .replace(/\/index$/, "");
      if (!routeSlugs.has(resolved)) {
        errors.push(`Broken relative docs link in ${rel}: ${href}`);
      } else if (rawFragment) {
        const targetFile = resolveDocFile(contentRoot, resolved, localeSuffix);
        if (!hasAnchor(targetFile, rawFragment)) {
          errors.push(`Broken relative docs anchor in ${rel}: ${href}`);
        }
      }
    }
  }

  return errors;
}

/** Verifies static <a href="..."> and <Link href="..."> SDK links in TSX/JSX sources resolve to hosted files. */
export function checkSourceSdkLinks(repoRoot, sourceDirs = DEFAULT_JSX_LINK_DIRS) {
  const errors = [];
  const sdkRoots = getSdkRoots(repoRoot);

  for (const dir of sourceDirs) {
    const dirPath = join(repoRoot, dir);
    for (const filePath of walkFiles(dirPath)) {
      if (!JSX_SOURCE_EXTENSIONS.has(extname(filePath))) continue;
      const rel = relative(repoRoot, filePath).replaceAll("\\", "/");
      const source = readFileSync(filePath, "utf8");

      for (const match of source.matchAll(JSX_HREF_LINK)) {
        const href = match[2].trim();
        if (EXTERNAL_LINK.test(href)) continue;
        const clean = href.split("#")[0].split("?")[0];
        if (!clean) continue;

        const sdkError = validateSdkHref(clean, href, rel, sdkRoots);
        if (typeof sdkError === "string") {
          errors.push(sdkError);
        }
      }
    }
  }

  return errors;
}

function hasCountMention(source, count) {
  const plain = String(count);
  const formatted = count.toLocaleString("en-US");
  const candidates = formatted === plain ? [plain] : [formatted, plain];
  const pattern = new RegExp(`(?<![\\d,])(?:${candidates.join("|")})(?![\\d,])`);
  return pattern.test(source);
}

/** Verifies Beta generated-api pages across all locales match Python/Beta SDK publication metadata and Stable channel metadata. */
export function checkGeneratedApiVersionParity(
  repoRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
) {
  const errors = [];
  const pythonPubPath = join(repoRoot, PUBLIC_PYTHON_SDK_DIR, "publication.json");
  if (!existsSync(pythonPubPath)) {
    return [`Missing Python SDK publication metadata: ${PUBLIC_PYTHON_SDK_DIR}/publication.json`];
  }

  let pythonPublication;
  try {
    pythonPublication = JSON.parse(readFileSync(pythonPubPath, "utf8"));
  } catch (error) {
    return [
      `Invalid Python SDK publication metadata JSON at ${PUBLIC_PYTHON_SDK_DIR}/publication.json: ${error.message}`,
    ];
  }

  const expectedVersion = pythonPublication?.version;
  if (typeof expectedVersion !== "string" || expectedVersion.length === 0) {
    return [`Missing version in ${PUBLIC_PYTHON_SDK_DIR}/publication.json`];
  }

  const pythonMetaFile = "python-sdk-metadata.json";
  const pythonMetaPath = join(repoRoot, pythonMetaFile);
  if (!existsSync(pythonMetaPath)) {
    errors.push(`Missing Python SDK metadata: ${pythonMetaFile}`);
  } else {
    let pythonMeta = null;
    try {
      pythonMeta = JSON.parse(readFileSync(pythonMetaPath, "utf8"));
    } catch (error) {
      errors.push(`Invalid Python SDK metadata JSON at ${pythonMetaFile}: ${error.message}`);
    }
    if (pythonMeta !== null) {
      const metaVersion = typeof pythonMeta?.version === "string" ? pythonMeta.version.trim() : "";
      const metaTag = typeof pythonMeta?.tag === "string" ? pythonMeta.tag.trim() : "";
      const metaCommitSha =
        typeof pythonMeta?.commitSha === "string" ? pythonMeta.commitSha.trim() : "";
      const pubTag = typeof pythonPublication?.tag === "string" ? pythonPublication.tag.trim() : "";
      const pubRevision =
        typeof pythonPublication?.sourceRevision === "string"
          ? pythonPublication.sourceRevision.trim()
          : "";

      if (!metaVersion) {
        errors.push(`Missing version in ${pythonMetaFile}`);
      } else if (metaVersion !== expectedVersion) {
        errors.push(
          `${pythonMetaFile} version "${metaVersion}" does not match ${PUBLIC_PYTHON_SDK_DIR}/publication.json version "${expectedVersion}"`,
        );
      }

      if (!pubTag) {
        errors.push(`Missing tag in ${PUBLIC_PYTHON_SDK_DIR}/publication.json`);
      } else if (!metaTag) {
        errors.push(`Missing tag in ${pythonMetaFile}`);
      } else if (metaTag !== pubTag) {
        errors.push(
          `${pythonMetaFile} tag "${metaTag}" does not match ${PUBLIC_PYTHON_SDK_DIR}/publication.json tag "${pubTag}"`,
        );
      }

      if (!pubRevision) {
        errors.push(`Missing sourceRevision in ${PUBLIC_PYTHON_SDK_DIR}/publication.json`);
      } else if (!metaCommitSha) {
        errors.push(`Missing commitSha in ${pythonMetaFile}`);
      } else if (metaCommitSha !== pubRevision) {
        errors.push(
          `${pythonMetaFile} commitSha "${metaCommitSha}" does not match ${PUBLIC_PYTHON_SDK_DIR}/publication.json sourceRevision "${pubRevision}"`,
        );
      }
    }
  }

  let betaPublication = null;
  const betaPubPath = join(repoRoot, PUBLIC_BETA_SDK_DIR, "publication.json");
  if (existsSync(betaPubPath)) {
    try {
      betaPublication = JSON.parse(readFileSync(betaPubPath, "utf8"));
      if (betaPublication?.version !== expectedVersion) {
        errors.push(
          `Beta Java SDK publication version "${betaPublication?.version ?? "unknown"}" does not match Python SDK publication version "${expectedVersion}"`,
        );
      }
    } catch (error) {
      errors.push(
        `Invalid Beta Java SDK publication metadata JSON at ${PUBLIC_BETA_SDK_DIR}/publication.json: ${error.message}`,
      );
    }
  }

  let manifest = null;
  const manifestPath = join(repoRoot, CHANNEL_MANIFEST_FILE);
  if (existsSync(manifestPath)) {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const betaChannel = manifest.channels?.beta;
    if (betaChannel?.version && betaChannel.version !== expectedVersion) {
      errors.push(
        `docs-channels.json beta.version "${betaChannel.version}" does not match Python SDK publication version "${expectedVersion}"`,
      );
    }
    if (betaChannel?.sdkVersion && betaChannel.sdkVersion !== expectedVersion) {
      errors.push(
        `docs-channels.json beta.sdkVersion "${betaChannel.sdkVersion}" does not match Python SDK publication version "${expectedVersion}"`,
      );
    }
  }

  const stablePubPath = join(repoRoot, PUBLIC_SDK_DIR, "publication.json");
  if (existsSync(stablePubPath)) {
    try {
      const stablePublication = JSON.parse(readFileSync(stablePubPath, "utf8"));
      const stableVersion = stablePublication?.version;
      if (typeof stableVersion !== "string" || stableVersion.length === 0) {
        errors.push(`Missing version in ${PUBLIC_SDK_DIR}/publication.json`);
      } else {
        const stableChannel = manifest?.channels?.stable;
        if (stableChannel?.version && stableChannel.version !== stableVersion) {
          errors.push(
            `docs-channels.json stable.version "${stableChannel.version}" does not match Stable Java SDK publication version "${stableVersion}"`,
          );
        }
        if (stableChannel?.sdkVersion && stableChannel.sdkVersion !== stableVersion) {
          errors.push(
            `docs-channels.json stable.sdkVersion "${stableChannel.sdkVersion}" does not match Stable Java SDK publication version "${stableVersion}"`,
          );
        }
      }
    } catch (error) {
      errors.push(
        `Invalid Stable Java SDK publication metadata JSON at ${PUBLIC_SDK_DIR}/publication.json: ${error.message}`,
      );
    }
  }

  const betaMetadataRel =
    typeof betaPublication?.metadataFile === "string" && betaPublication.metadataFile.length > 0
      ? betaPublication.metadataFile
      : BETA_SDK_METADATA_FILE;
  const betaMetadataPath = join(repoRoot, betaMetadataRel);
  let betaMetadata = null;
  if (existsSync(betaMetadataPath)) {
    try {
      const parsed = JSON.parse(readFileSync(betaMetadataPath, "utf8"));
      if (typeof parsed?.version !== "string" || parsed.version.length === 0) {
        errors.push(`Missing version in ${betaMetadataRel}`);
      } else if (parsed.version !== expectedVersion) {
        errors.push(
          `${betaMetadataRel} version "${parsed.version}" does not match Beta SDK publication version "${expectedVersion}"`,
        );
      }
      if (typeof parsed?.packageCount !== "number" || parsed.packageCount <= 0) {
        errors.push(`Missing or invalid packageCount in ${betaMetadataRel}`);
      }
      if (typeof parsed?.typeCount !== "number" || parsed.typeCount <= 0) {
        errors.push(`Missing or invalid typeCount in ${betaMetadataRel}`);
      }
      betaMetadata = parsed;
    } catch (error) {
      errors.push(`Invalid Beta Java SDK metadata JSON at ${betaMetadataRel}: ${error.message}`);
    }
  } else if (betaPublication?.metadataFile) {
    errors.push(`Missing Beta Java SDK metadata: ${betaMetadataRel}`);
  }

  const generatedApiPages = [
    join(repoRoot, BETA_GENERATED_API_DIR, `${GENERATED_API_BASE}.mdx`),
    ...requiredLocales.map((locale) =>
      join(repoRoot, BETA_GENERATED_API_DIR, `${GENERATED_API_BASE}.${locale}.mdx`),
    ),
  ];

  for (const pagePath of generatedApiPages) {
    const rel = relative(repoRoot, pagePath).replaceAll("\\", "/");
    if (!existsSync(pagePath)) {
      errors.push(`Missing Beta generated API page: ${rel}`);
      continue;
    }
    const raw = readFileSync(pagePath, "utf8");
    const sectionMatch = raw.match(PYTHON_SDK_SECTION_PATTERN);
    if (!sectionMatch) {
      errors.push(`Missing Python SDK section in ${rel}`);
    } else {
      const versions = extractVersionSet(sectionMatch[1]);
      if (!versions.includes(expectedVersion) || versions.some((v) => v !== expectedVersion)) {
        errors.push(
          `Python SDK version drift in ${rel}: expected "${expectedVersion}", found ${versions.length > 0 ? versions.join(", ") : "none"}`,
        );
      }
    }

    if (betaMetadata) {
      if (!raw.includes(BETA_JAVADOC_URL)) {
        errors.push(`Missing Beta Java Javadoc link (${BETA_JAVADOC_URL}) in ${rel}`);
      }
      if (typeof betaMetadata.version === "string" && betaMetadata.version.length > 0) {
        const nonPythonBody = raw.replace(PYTHON_SDK_SECTION_PATTERN, "");
        if (!nonPythonBody.includes(betaMetadata.version)) {
          errors.push(`Missing Beta Java Javadoc version "${betaMetadata.version}" in ${rel}`);
        }
      }
      if (
        typeof betaMetadata.packageCount === "number" &&
        betaMetadata.packageCount > 0 &&
        !hasCountMention(raw, betaMetadata.packageCount)
      ) {
        errors.push(`Missing Beta Java SDK packageCount (${betaMetadata.packageCount}) in ${rel}`);
      }
      if (
        typeof betaMetadata.typeCount === "number" &&
        betaMetadata.typeCount > 0 &&
        !hasCountMention(raw, betaMetadata.typeCount)
      ) {
        errors.push(`Missing Beta Java SDK typeCount (${betaMetadata.typeCount}) in ${rel}`);
      }
    }
  }

  return errors;
}

function countHeadings(source) {
  const body = stripFencedCodeBlocks(source).replace(FRONTMATTER_BLOCK, "");
  return (body.match(HEADING_LINE) ?? []).length;
}

function countFencedBlocks(source) {
  return (source.match(FENCED_CODE_BLOCK) ?? []).length;
}

function extractVersionSet(source) {
  return [...new Set([...source.matchAll(VERSION_LITERAL)].map((match) => match[0]))].sort();
}

/** Verifies frontmatter, heading/code parity, lines attributes, and localized markdown blocks. */
export function checkContentStructureParity(
  contentRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
) {
  const errors = [];
  const localeAlternation = requiredLocales.join("|");
  const localizedPattern = new RegExp(`\\.(${localeAlternation})\\.mdx$`);
  const allMdx = walkFiles(contentRoot).filter((filePath) => filePath.endsWith(".mdx"));

  for (const filePath of allMdx) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const raw = readFileSync(filePath, "utf8");

    const frontmatter = raw.match(FRONTMATTER_BLOCK);
    if (
      !frontmatter ||
      !FRONTMATTER_TITLE.test(frontmatter[1]) ||
      !FRONTMATTER_DESCRIPTION.test(frontmatter[1])
    ) {
      errors.push(`Missing title or description frontmatter in ${rel}`);
    }

    const lines = raw.split("\n");
    for (let index = 0; index < lines.length; index++) {
      const match = lines[index].match(FENCE_LINES_ATTR);
      if (!match) continue;
      const fence = match[1];
      const declared = Number(match[2]);
      let end = index + 1;
      while (end < lines.length && lines[end].trim() !== fence) end++;
      const actual = end - index - 1;
      if (actual !== declared) {
        errors.push(`Mismatched lines="${declared}" (actual ${actual}) in ${rel}:${index + 1}`);
      }
    }

    if (localizedPattern.test(filePath)) {
      for (const match of raw.matchAll(MARKDOWN_CODE_BLOCK)) {
        if (!CJK_OR_HANGUL.test(match[2])) {
          errors.push(`Untranslated markdown code block in ${rel}`);
        }
      }
      continue;
    }

    const enHeadings = countHeadings(raw);
    const enFences = countFencedBlocks(raw);
    const enVersions = extractVersionSet(raw);

    for (const locale of requiredLocales) {
      const localizedPath = filePath.replace(/\.mdx$/, `.${locale}.mdx`);
      if (!existsSync(localizedPath)) continue;
      const locRel = relative(contentRoot, localizedPath).replaceAll("\\", "/");
      const locRaw = readFileSync(localizedPath, "utf8");

      const locHeadings = countHeadings(locRaw);
      if (locHeadings !== enHeadings) {
        errors.push(
          `Heading count mismatch in ${locRel} (${locHeadings}) vs ${rel} (${enHeadings})`,
        );
      }

      const locFences = countFencedBlocks(locRaw);
      if (locFences !== enFences) {
        errors.push(
          `Fenced code block count mismatch in ${locRel} (${locFences}) vs ${rel} (${enFences})`,
        );
      }

      const locVersions = extractVersionSet(locRaw);
      if (JSON.stringify(locVersions) !== JSON.stringify(enVersions)) {
        errors.push(
          `Version literal mismatch in ${locRel} (${locVersions.join(", ")}) vs ${rel} (${enVersions.join(", ")})`,
        );
      }
    }
  }

  return errors;
}

const CONCRETE_CHANNEL_VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/;

/** Verifies docs-channels.json pins active Stable and Beta versions and retired versions. */
export function checkChannelManifest(repoRoot) {
  const errors = [];
  const manifestPath = join(repoRoot, CHANNEL_MANIFEST_FILE);
  if (!existsSync(manifestPath)) {
    return [`Missing channel manifest: ${CHANNEL_MANIFEST_FILE}`];
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.format !== "turboism-docs.channels/v1") {
    errors.push(`Unexpected channel manifest format: ${manifest.format}`);
  }
  if (!Array.isArray(manifest.retiredVersions) || manifest.retiredVersions.length === 0) {
    errors.push("docs-channels.json must declare retiredVersions");
  }
  for (const requiredRetired of ["0.67.4", "5.3.04"]) {
    if (!manifest.retiredVersions?.includes(requiredRetired)) {
      errors.push(`docs-channels.json retiredVersions must include ${requiredRetired}`);
    }
  }

  const stable = manifest.channels?.stable;
  const beta = manifest.channels?.beta;
  if (!stable?.version || !stable?.contentDir) {
    errors.push("docs-channels.json must define channels.stable with version and contentDir");
  } else if (!CONCRETE_CHANNEL_VERSION_PATTERN.test(stable.version)) {
    errors.push(
      `docs-channels.json stable version must be a concrete release version: ${stable.version}`,
    );
  }
  if (!beta?.version || !beta?.contentDir || beta?.noindex !== true) {
    errors.push(
      "docs-channels.json must define channels.beta with version, contentDir, and noindex: true",
    );
  } else if (!CONCRETE_CHANNEL_VERSION_PATTERN.test(beta.version)) {
    errors.push(
      `docs-channels.json beta version must be a concrete release version: ${beta.version}`,
    );
  }

  return errors;
}

const BRACKETED_VERSION_RANGE_PATTERN = /\[\d+\.\d+\.\d+(?:-[a-z0-9.]+)?,[^)\]]*[)\]]/gi;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Returns true when a bare superseded Beta series mention (e.g. `0.70.17`) appears in an
 * explicit historical introduction, API floor, or cumulative SDK additions context across
 * en/zh/ja/ko documentation. Prerelease literals (e.g. `0.70.17-beta.3`) are never exempted.
 */
function isBetaHistoricalVersionContext(line, start, end) {
  const before = line.slice(Math.max(0, start - 60), start);
  const after = line.slice(end, Math.min(line.length, end + 60));

  // Parenthetical feature introduction tag: (`0.70.17 Beta`) / （`0.70.17 Beta`）
  if (/[（(]\s*`?$/.test(before) && /^\s+Beta`?\s*[)）]/i.test(after)) {
    return true;
  }

  // Explicit Beta historical/minimum-version phrases after the version
  if (
    /^`?\s+Beta\s*(?:or\s+later\b|或更高版本|之前|起|开始|引入|以降|以前|から|で導入|부터|이상|이전|에서\s*도입)/i.test(
      after,
    )
  ) {
    return true;
  }

  // Explicit historical introducer immediately before the version
  if (
    /(?:starting\s+(?:in|with)|starts\s+with|since|prior\s+to|introduced\s+in)\s+(?:Turboism\s+)?`?$/i.test(
      before,
    )
  ) {
    return true;
  }
  if (
    /(?:自|从)\s*(?:Turboism\s+)?`?$/.test(before) &&
    /^`?\s*(?:Beta\s*)?(?:起|开始)/i.test(after)
  ) {
    return true;
  }

  // API floor / minimum version lower-bound phrasing (en/zh/ja/ko) within the same clause
  if (/\b(?:api\s+)?floors?\b(?:(?!\.\s)[^;])*$/i.test(before)) {
    return true;
  }
  if (/下限[^。；;]*$/.test(before) || /^[^。；;]{0,40}下限/.test(after)) {
    return true;
  }
  if (/하한(?:(?!\.\s)[^;])*$/.test(before) || /^(?:(?!\.\s)[^;]){0,40}하한/.test(after)) {
    return true;
  }

  // Cumulative Beta SDK additions summary (en/zh/ja/ko)
  if (
    /\(\s*including\s+`?$/i.test(before) &&
    /^`?\s+and\s+`?\d+\.\d+\.\d+`?\s+SDK\s+additions\b/i.test(after)
  ) {
    return true;
  }
  if (
    /\(\s*including\s+`?\d+\.\d+\.\d+`?\s+and\s+`?$/i.test(before) &&
    /^`?\s+SDK\s+additions\b/i.test(after)
  ) {
    return true;
  }
  if (/（\s*包含\s*`?$/.test(before) && /^`?\s*和\s*`?\d+\.\d+\.\d+`?\s*SDK\s*新增项/.test(after)) {
    return true;
  }
  if (/（\s*包含\s*`?\d+\.\d+\.\d+`?\s*和\s*`?$/.test(before) && /^`?\s*SDK\s*新增项/.test(after)) {
    return true;
  }
  if (
    /（\s*`?$/.test(before) &&
    /^`?\s*および\s*`?\d+\.\d+\.\d+`?\s*の\s*SDK\s*追加項目を含む/.test(after)
  ) {
    return true;
  }
  if (
    /（\s*`?\d+\.\d+\.\d+`?\s*および\s*`?$/.test(before) &&
    /^`?\s*の\s*SDK\s*追加項目を含む/.test(after)
  ) {
    return true;
  }
  if (
    /\(\s*`?$/.test(before) &&
    /^`?\s*및\s*`?\d+\.\d+\.\d+`?\s*SDK\s*추가\s*항목\s*포함/.test(after)
  ) {
    return true;
  }
  if (
    /\(\s*`?\d+\.\d+\.\d+`?\s*및\s*`?$/.test(before) &&
    /^`?\s*SDK\s*추가\s*항목\s*포함/.test(after)
  ) {
    return true;
  }

  return false;
}

function hasNonHistoricalBareVersion(text, bareVersion) {
  const pattern = new RegExp(
    `(?<![0-9A-Za-z.])${escapeRegExp(bareVersion)}(?![0-9A-Za-z-]|\\.\\d)`,
    "g",
  );
  for (const line of text.split(/\r?\n/)) {
    for (const match of line.matchAll(pattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      if (!isBetaHistoricalVersionContext(line, start, end)) {
        return true;
      }
    }
  }
  return false;
}

/** Compares two SemVer versions including numeric/alphanumeric prerelease identifiers. */
export function compareSemverVersions(left, right) {
  const parse = (raw) => {
    const [core, ...rest] = String(raw ?? "")
      .trim()
      .split("-");
    const numbers = core.split(".").map((part) => Number.parseInt(part, 10) || 0);
    const prerelease = rest.length > 0 ? rest.join("-").split(".") : [];
    return { numbers, prerelease };
  };
  const a = parse(left);
  const b = parse(right);
  const maxCore = Math.max(a.numbers.length, b.numbers.length);
  for (let i = 0; i < maxCore; i += 1) {
    const delta = (a.numbers[i] ?? 0) - (b.numbers[i] ?? 0);
    if (delta !== 0) return delta > 0 ? 1 : -1;
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;
  const maxPre = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < maxPre; i += 1) {
    const aPart = a.prerelease[i];
    const bPart = b.prerelease[i];
    if (aPart === undefined) return -1;
    if (bPart === undefined) return 1;
    if (aPart === bPart) continue;
    const aNum = /^\d+$/.test(aPart);
    const bNum = /^\d+$/.test(bPart);
    if (aNum && bNum) {
      return Number.parseInt(aPart, 10) > Number.parseInt(bPart, 10) ? 1 : -1;
    }
    if (aNum !== bNum) return aNum ? -1 : 1;
    return aPart > bPart ? 1 : -1;
  }
  return 0;
}

function readBetaSourceCommitFull(repoRoot, options = {}) {
  const betaDataPath = options.betaDataPath ?? join(repoRoot, BETA_COMPATIBILITY_DATA_FILE);
  if (!existsSync(betaDataPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(betaDataPath, "utf8"));
    return typeof parsed?.sourceCommitFull === "string" && parsed.sourceCommitFull.trim().length > 0
      ? parsed.sourceCommitFull.trim()
      : null;
  } catch {
    return null;
  }
}

/** Evaluates whether a Beta channel feature gate is enabled for the active Beta version and upstream commit. */
export function evaluateBetaFeatureGate(
  repoRoot,
  featureId,
  manifestOverride = null,
  options = {},
) {
  let manifest = manifestOverride;
  if (!manifest) {
    const manifestPath = join(repoRoot, CHANNEL_MANIFEST_FILE);
    if (!existsSync(manifestPath)) {
      return { enabled: false, configured: false, reason: null };
    }
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  }
  const betaConfig = manifest?.channels?.beta;
  const gate = betaConfig?.featureGates?.[featureId];
  if (!gate || typeof gate !== "object") {
    return { enabled: false, configured: false, reason: null };
  }
  const betaVersion = typeof betaConfig.version === "string" ? betaConfig.version.trim() : "";
  const minVersion = typeof gate.minVersion === "string" ? gate.minVersion.trim() : "";
  const sourceCommitFull = readBetaSourceCommitFull(repoRoot, options);
  const blockedCommits = Array.isArray(gate.blockedSourceCommits) ? gate.blockedSourceCommits : [];

  if (minVersion && betaVersion && compareSemverVersions(betaVersion, minVersion) < 0) {
    return {
      enabled: false,
      configured: true,
      betaVersion,
      minVersion,
      sourceCommitFull,
      reason: `Beta version "${betaVersion}" is earlier than required minVersion "${minVersion}"`,
    };
  }
  if (sourceCommitFull && blockedCommits.includes(sourceCommitFull)) {
    return {
      enabled: false,
      configured: true,
      betaVersion,
      minVersion,
      sourceCommitFull,
      reason: `beta-data.json sourceCommitFull "${sourceCommitFull}" predates feature "${featureId}" (requires ${minVersion || "newer release tag"})`,
    };
  }
  return {
    enabled: true,
    configured: true,
    betaVersion,
    minVersion,
    sourceCommitFull,
    reason: null,
  };
}

function hasGatedPythonRootCubismSidecar(raw, rel) {
  const withoutJavaSidecar = raw.replace(JAVA_SIDECAR_PATH_PATTERN, "");
  if (!BARE_CUBISM_VERSIONS_PATTERN.test(withoutJavaSidecar)) {
    return false;
  }
  if (rel.includes(JAVA_FIRST_PLUGIN_DIR_SEGMENT)) {
    return withoutJavaSidecar
      .split("\n")
      .some((line) => BARE_CUBISM_VERSIONS_PATTERN.test(line) && PYTHON_CONTEXT_PATTERN.test(line));
  }
  return true;
}

const STABLE_ALLOWED_HOST_TOOLING_PATTERNS = [
  /`curl`[^.\n]*`python3`/g,
  /`python3\s+scripts\/release\/product\.py[^`]*`/g,
];

function buildDisallowedTermPatterns(term) {
  const escaped = escapeRegExp(term);
  const patterns = [new RegExp(`(?:^|[^a-z0-9])(${escaped})(?:$|[^a-z0-9])`, "i")];
  if (/^[a-z]+$/i.test(term) && term.length >= 4) {
    const capitalized = term[0].toUpperCase() + term.slice(1).toLowerCase();
    patterns.push(new RegExp(`(?:^|[^a-z0-9])(${escapeRegExp(capitalized)})(?=[A-Z])`));
  }
  return patterns;
}

/**
 * Scans Markdown/MDX text for any channel `disallowedTerms` from `docs-channels.json`,
 * using case-insensitive non-alphanumeric boundaries (plus CamelCase boundaries for plain words)
 * while exempting the two narrow Stable host-tooling `python3` mentions.
 */
export function findDisallowedChannelTerms(
  raw,
  disallowedTerms = [],
  { channelId = "stable" } = {},
) {
  if (!Array.isArray(disallowedTerms) || disallowedTerms.length === 0) {
    return [];
  }
  let text = String(raw);
  if (channelId === "stable") {
    for (const allowedPattern of STABLE_ALLOWED_HOST_TOOLING_PATTERNS) {
      text = text.replace(allowedPattern, " ");
    }
  }
  const hits = [];
  for (const term of disallowedTerms) {
    if (!term || typeof term !== "string") continue;
    const patterns = buildDisallowedTermPatterns(term);
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        hits.push({ term, match: (match[1] ?? match[0]).trim() });
        break;
      }
    }
  }
  return hits;
}

/** Enforces channel version allowlists, retired version bans, disallowedTerms, Beta release-tag feature gates, and unshipped Python bans in Stable docs. */
export function checkChannelContentGuards(repoRoot, manifestOverride = null, options = {}) {
  const errors = [];
  let manifest = manifestOverride;
  if (!manifest) {
    const manifestPath = join(repoRoot, CHANNEL_MANIFEST_FILE);
    if (!existsSync(manifestPath)) {
      return [`Missing channel manifest: ${CHANNEL_MANIFEST_FILE}`];
    }
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  }

  const retiredVersions = new Set(manifest.retiredVersions ?? []);
  const betaCliGate = evaluateBetaFeatureGate(repoRoot, "pythonPluginCli", manifest, options);
  const betaSidecarGate = evaluateBetaFeatureGate(
    repoRoot,
    "pythonRootCubismVersionsSidecar",
    manifest,
    options,
  );
  const betaSubscribeEventFailureBoundaryGate = evaluateBetaFeatureGate(
    repoRoot,
    "pythonSubscribeEventFailureBoundary",
    manifest,
    options,
  );
  const betaEntrypointEventPrediscoveryGate = evaluateBetaFeatureGate(
    repoRoot,
    "pythonEntrypointEventPrediscovery",
    manifest,
    options,
  );

  for (const [channelId, channelConfig] of Object.entries(manifest.channels ?? {})) {
    const contentRoot = join(repoRoot, channelConfig.contentDir);
    if (!existsSync(contentRoot)) {
      errors.push(
        `Missing content directory for channel "${channelId}": ${channelConfig.contentDir}`,
      );
      continue;
    }

    const disallowedPrefixes = channelConfig.disallowedVersionPrefixes ?? [];
    const disallowedTerms = channelConfig.disallowedTerms ?? [];

    for (const filePath of walkFiles(contentRoot)) {
      if (!filePath.endsWith(".mdx")) continue;
      const rel = relative(repoRoot, filePath).replaceAll("\\", "/");
      const raw = readFileSync(filePath, "utf8");
      const rawWithoutRanges = raw.replace(BRACKETED_VERSION_RANGE_PATTERN, "");
      const versions = extractVersionSet(raw);
      const nonRangeVersions = new Set(extractVersionSet(rawWithoutRanges));

      for (const version of versions) {
        if (!nonRangeVersions.has(version)) continue;
        if (retiredVersions.has(version)) {
          errors.push(`Retired version "${version}" found in ${channelId} doc ${rel}`);
        }
        for (const prefix of disallowedPrefixes) {
          const isExactPrefix = version === prefix;
          const isPrefixedChild =
            version.startsWith(`${prefix}-`) || version.startsWith(`${prefix}.`);
          if (!isExactPrefix && !isPrefixedChild) continue;
          if (
            channelId === "beta" &&
            isExactPrefix &&
            !hasNonHistoricalBareVersion(rawWithoutRanges, version)
          ) {
            continue;
          }
          errors.push(`Disallowed version "${version}" for ${channelId} channel in ${rel}`);
        }
      }

      const disallowedTermHits = findDisallowedChannelTerms(raw, disallowedTerms, { channelId });
      for (const hit of disallowedTermHits) {
        errors.push(
          `Disallowed term "${hit.term}" (matched "${hit.match}") for ${channelId} channel in ${rel}`,
        );
      }

      if (channelId === "stable") {
        for (const pattern of UNSHIPPED_PYTHON_API_PATTERNS) {
          const match = raw.match(pattern);
          if (match) {
            errors.push(`Unshipped Python term "${match[0].trim()}" found in stable doc ${rel}`);
            break;
          }
        }
      }

      if (channelId === "beta") {
        if (betaCliGate.configured && !betaCliGate.enabled) {
          for (const pattern of BETA_PYTHON_CLI_PATTERNS) {
            const match = raw.match(pattern);
            if (match) {
              errors.push(
                `Unreleased Beta feature "pythonPluginCli" term "${match[0].trim()}" found in beta doc ${rel} (${betaCliGate.reason})`,
              );
              break;
            }
          }
        }
        if (
          betaSidecarGate.configured &&
          !betaSidecarGate.enabled &&
          hasGatedPythonRootCubismSidecar(raw, rel)
        ) {
          errors.push(
            `Unreleased Beta feature "pythonRootCubismVersionsSidecar" term "cubism-versions.json" found in beta doc ${rel} (${betaSidecarGate.reason})`,
          );
        }
        if (
          betaSubscribeEventFailureBoundaryGate.configured &&
          !betaSubscribeEventFailureBoundaryGate.enabled
        ) {
          for (const pattern of BETA_PYTHON_SUBSCRIBE_EVENT_FAILURE_BOUNDARY_PATTERNS) {
            const match = raw.match(pattern);
            if (match) {
              errors.push(
                `Unreleased Beta feature "pythonSubscribeEventFailureBoundary" term "${match[0].trim()}" found in beta doc ${rel} (${betaSubscribeEventFailureBoundaryGate.reason})`,
              );
              break;
            }
          }
        }
        if (
          betaEntrypointEventPrediscoveryGate.configured &&
          !betaEntrypointEventPrediscoveryGate.enabled
        ) {
          for (const pattern of BETA_PYTHON_ENTRYPOINT_EVENT_PREDISCOVERY_PATTERNS) {
            const match = raw.match(pattern);
            if (match) {
              errors.push(
                `Unreleased Beta feature "pythonEntrypointEventPrediscovery" term "${match[0].trim()}" found in beta doc ${rel} (${betaEntrypointEventPrediscoveryGate.reason})`,
              );
              break;
            }
          }
        }
      }
    }
  }

  return errors;
}

const INSTALLER_CONTRACT_FORMAT = "turboism-docs.installer-contract/v1";
const INSTALLER_CONTRACT_DEFAULT_PATH = join("lib", "installer-contract", "data.json");
const INSTALLER_SETUP_GUIDE_BASES = [
  join("use", "installation"),
  join("use", "installer-modes"),
  join("use", "quick-start"),
  join("use", "update-policy"),
  "development-status",
];
const RETIRED_NO_PLUGIN_SELECTION_PATTERNS = [
  /\bno\s+(?:mode\s+or\s+)?(?:per-)?plugin[- ]selection\b/i,
  /没有(?:模式(?:选择页)?或)?(?:逐项)?插件(?:选择|勾选)|不存在(?:模式(?:选择页)?或)?(?:逐项)?插件(?:选择|勾选)/,
  /(?:個別)?プラグイン選択(?:の画面|画面)?(?:はあり|は|が)ありません|プラグイン選択画面はなく/,
  /(?:개별\s*)?플러그인\s*선택(?:\s*페이지)?(?:은|는|이)?\s*없/,
];
const RETIRED_GRAALVM_WIZARD_PATTERNS = [
  /^\d+\.\s+\*\*GraalVM\*\*/m,
  /\boptional\s+Turboism-managed\s+GraalVM\s+runtime\s+download\b/i,
  /\bdownload\s+the\s+optional\s+Turboism-managed\s+GraalVM\s+runtime\s+now\b/i,
  /\boptional\s+managed\s+GraalVM\s+component\b/i,
  /可选的\s*Turboism\s*托管\s*GraalVM\s*运行时下载|立即下载可选的\s*Turboism\s*托管\s*GraalVM\s*运行时|可选的托管\s*GraalVM\s*组件/,
  /任意の\s*Turboism\s*管理\s*GraalVM\s*ランタイムのダウンロード|任意の\s*Turboism\s*管理\s*GraalVM\s*ランタイムを今すぐダウンロード|オプションのマネージド\s*GraalVM\s*コンポーネント/,
  /선택적\s*Turboism\s*관리형\s*GraalVM\s*런타임\s*다운로드|선택적\s*Turboism\s*관리형\s*GraalVM\s*런타임을\s*지금\s*다운로드|선택적\s*관리형\s*GraalVM\s*구성\s*요소/,
];
const RETIRED_OFFLINE_GRAALJS_PATTERNS = [
  /\boffline\s+GraalJS\b/i,
  /离线\s*GraalJS/,
  /オフライン\s*GraalJS/,
  /오프라인\s*GraalJS/,
];
const RETIRED_BETA_ACL_FAIL_CLOSED_PATTERNS = [
  /\b(?:FAT32|exFAT)\b[\s\S]{0,160}\bfail\s+closed\b|\brequire\s+a\s+filesystem\s+that\s+supports\s+\*\*POSIX\s+permissions\*\*\s+or\s+\*\*Windows\s+NTFS\s+ACLs\*\*/i,
  /(?:FAT32|exFAT)[\s\S]{0,80}(?:失败关闭|fail\s+closed)|要求所在文件系统支持\s*\*\*POSIX\s*权限\*\*或\s*\*\*Windows\s*NTFS\s*ACL\*\*/i,
  /(?:FAT32|exFAT)[\s\S]{0,80}fail\s+closed|\*\*POSIX\s*パーミッション\*\*または\s*\*\*Windows\s*NTFS\s*ACL\*\*[\s\S]{0,40}必要/i,
  /(?:FAT32|exFAT)[\s\S]{0,80}(?:안전하게\s*실패|fail\s+closed)|\*\*POSIX\s*권한\*\*\s*또는\s*\*\*Windows\s*NTFS\s*ACL\*\*[\s\S]{0,40}필요/i,
];
const RETIRED_BAT_CONFLICT_PATTERNS = [
  /\b(?:cleanup\s+reports\s+a\s+conflict|reported\s+as\s+a\s+conflict|become\s+conflicts|resolve\s+the\s+conflict\s+and\s+retry\s+uninstall)\b/i,
  /清理程序会报告冲突|报告为冲突|变成冲突|解决冲突并重试卸载/,
  /クリーンアップは競合を報告|競合として報告|競合として扱われ|競合を解決してアンインストールを再試行/,
  /정리는\s*충돌을\s*보고|충돌로\s*보고|충돌로\s*처리|충돌을\s*해결하고\s*제거를\s*다시\s*시도/,
];
const BLOCK_SCOPED_UNINSTALL_PATTERN = /\bblock-scoped\b|区块级|块级|ブロック単位|블록\s*단위/i;

function localizedGuidePaths(contentRoot, baseName, requiredLocales) {
  return [
    join(contentRoot, `${baseName}.mdx`),
    ...requiredLocales.map((locale) => join(contentRoot, `${baseName}.${locale}.mdx`)),
  ];
}

/** Verifies localized installer, launcher, and uninstall guides match the checked-in contract manifest. */
export function checkInstallerContractDocs(
  repoRoot,
  contentRoot,
  manifestPath = join(repoRoot, INSTALLER_CONTRACT_DEFAULT_PATH),
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
  options = {},
) {
  const { channel = "stable" } = options;
  const errors = [];

  if (!existsSync(manifestPath)) {
    return [`Missing installer contract manifest: ${relative(repoRoot, manifestPath)}`];
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    return [
      `Invalid installer contract manifest JSON at ${relative(repoRoot, manifestPath)}: ${error.message}`,
    ];
  }

  if (manifest.format !== INSTALLER_CONTRACT_FORMAT) {
    errors.push(`Unexpected installer contract manifest format: ${manifest.format}`);
  }
  if (!Array.isArray(manifest.wizardPages) || manifest.wizardPages.length === 0) {
    errors.push("Installer contract manifest must define non-empty wizardPages");
  }
  if (!Array.isArray(manifest.launcherParameters) || manifest.launcherParameters.length === 0) {
    errors.push("Installer contract manifest must define non-empty launcherParameters");
  }

  for (const baseName of INSTALLER_SETUP_GUIDE_BASES) {
    for (const filePath of localizedGuidePaths(contentRoot, baseName, requiredLocales)) {
      const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
      if (!existsSync(filePath)) {
        errors.push(`Missing installer guide: ${rel}`);
        continue;
      }
      const raw = readFileSync(filePath, "utf8");

      if (manifest.hasPluginSelectionPage) {
        for (const pattern of RETIRED_NO_PLUGIN_SELECTION_PATTERNS) {
          if (pattern.test(raw)) {
            errors.push(`Retired claim denying plugin selection found in ${rel}`);
            break;
          }
        }
      }

      if (!manifest.hasGraalVmWizardPage) {
        for (const pattern of RETIRED_GRAALVM_WIZARD_PATTERNS) {
          if (pattern.test(raw)) {
            errors.push(`Retired GraalVM wizard/component claim found in ${rel}`);
            break;
          }
        }
      }

      for (const pattern of RETIRED_OFFLINE_GRAALJS_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Retired offline GraalJS claim found in ${rel}`);
          break;
        }
      }
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("use", "installation"),
    requiredLocales,
  )) {
    if (!existsSync(filePath)) continue;
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const raw = readFileSync(filePath, "utf8");

    for (const param of manifest.launcherParameters ?? []) {
      const paramPattern = new RegExp(`\\b${param.name}\\b`);
      if (!paramPattern.test(raw)) {
        errors.push(`Missing launcher CLI parameter "${param.name}" in ${rel}`);
      }
    }

    if (manifest.disabledPluginsFile && !raw.includes(manifest.disabledPluginsFile)) {
      errors.push(`Missing disabled plugins file "${manifest.disabledPluginsFile}" in ${rel}`);
    }

    if (channel === "beta") {
      if (
        !raw.includes("Ed25519") ||
        !raw.includes("SHA-256") ||
        !raw.includes("BUILTIN\\Administrators")
      ) {
        errors.push(`Missing beta storage Ed25519/SHA-256/BUILTIN\\Administrators rules in ${rel}`);
      }
      for (const pattern of RETIRED_BETA_ACL_FAIL_CLOSED_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Retired beta ACL fail-closed storage claim found in ${rel}`);
          break;
        }
      }
    } else if (
      !raw.includes("POSIX") ||
      !raw.includes("NTFS") ||
      !raw.includes("BUILTIN\\Administrators")
    ) {
      errors.push(`Missing private storage POSIX/NTFS/BUILTIN\\Administrators rules in ${rel}`);
    }

    if (manifest.batIntegration?.blockScopedUninstall) {
      for (const pattern of RETIRED_BAT_CONFLICT_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Retired BAT conflict/abort claim found in ${rel}`);
          break;
        }
      }
    }

    if (manifest.processLock?.processQuery && !raw.includes(manifest.processLock.processQuery)) {
      errors.push(`Missing process lock query "${manifest.processLock.processQuery}" in ${rel}`);
    }
    if (
      manifest.processLock?.cancelExitCode != null &&
      !new RegExp(`\\b${manifest.processLock.cancelExitCode}\\b`).test(raw)
    ) {
      errors.push(
        `Missing process lock cancel exit code ${manifest.processLock.cancelExitCode} in ${rel}`,
      );
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("use", "installer-modes"),
    requiredLocales,
  )) {
    if (!existsSync(filePath)) continue;
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const raw = readFileSync(filePath, "utf8");

    if (manifest.disabledPluginsFile && !raw.includes(manifest.disabledPluginsFile)) {
      errors.push(`Missing disabled plugins file "${manifest.disabledPluginsFile}" in ${rel}`);
    }
    if (manifest.processLock?.section && !raw.includes(manifest.processLock.section)) {
      errors.push(`Missing process lock section "${manifest.processLock.section}" in ${rel}`);
    }
    if (
      manifest.batIntegration?.attentionExitCode != null &&
      !new RegExp(`\\b${manifest.batIntegration.attentionExitCode}\\b`).test(raw)
    ) {
      errors.push(
        `Missing BAT attention exit code ${manifest.batIntegration.attentionExitCode} in ${rel}`,
      );
    }
    if (manifest.batIntegration?.blockScopedUninstall) {
      if (!BLOCK_SCOPED_UNINSTALL_PATTERN.test(raw)) {
        errors.push(`Missing block-scoped BAT uninstall semantics in ${rel}`);
      }
      for (const pattern of RETIRED_BAT_CONFLICT_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Retired BAT conflict/abort claim found in ${rel}`);
          break;
        }
      }
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("use", "uninstall"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing uninstall guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");

    if (
      manifest.uninstallAbort?.abortsIfStateFileRemains &&
      manifest.uninstallAbort?.stateFile &&
      !raw.includes(manifest.uninstallAbort.stateFile)
    ) {
      errors.push(
        `Missing uninstall abort state file "${manifest.uninstallAbort.stateFile}" in ${rel}`,
      );
    }
    if (manifest.batIntegration?.blockScopedUninstall) {
      if (!BLOCK_SCOPED_UNINSTALL_PATTERN.test(raw)) {
        errors.push(`Missing block-scoped BAT uninstall semantics in ${rel}`);
      }
      if (
        manifest.batIntegration?.managedBlockBegin &&
        !raw.includes(manifest.batIntegration.managedBlockBegin)
      ) {
        errors.push(
          `Missing BAT managed block marker "${manifest.batIntegration.managedBlockBegin}" in ${rel}`,
        );
      }
      for (const pattern of RETIRED_BAT_CONFLICT_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Retired BAT conflict/abort claim found in ${rel}`);
          break;
        }
      }
    }
  }

  return errors;
}

const PYTHON_FENCED_BLOCK = /^(`{3,})(?:python|py)([ \t][^\n]*)?\n([\s\S]*?)^\1$/gm;
const JSON_FENCED_BLOCK = /^(`{3,})jsonc?([ \t][^\n]*)?\n([\s\S]*?)^\1$/gm;
const FENCE_TITLE_ATTR = /\btitle="([^"]+)"/;
const PYTHON_FROM_PAREN_IMPORT =
  /^[ \t]*from[ \t]+(turboism(?:\.[A-Za-z_][A-Za-z0-9_]*)*)[ \t]+import[ \t]*\(([\s\S]*?)\)/gm;
const PYTHON_FROM_LINE_IMPORT =
  /^[ \t]*from[ \t]+(turboism(?:\.[A-Za-z_][A-Za-z0-9_]*)*)[ \t]+import[ \t]+([^\n()]+)/gm;
const PYTHON_BARE_IMPORT = /^[ \t]*import[ \t]+([^\n]+)/gm;
const PDOC_TOP_LEVEL_SECTION_ID = /<section\s+id="([A-Za-z_][A-Za-z0-9_]*)"/g;
const DISALLOWED_PYTHON_SDK_IMPORTS = new Map([
  [
    "turboism.action:Action",
    'Nested Python SDK type "Action" must be imported via "from turboism.action import ActionRegistry" and referenced as "ActionRegistry.Action"',
  ],
]);

function extractTopLevelPdocSymbols(htmlPath) {
  const symbols = new Set();
  if (!existsSync(htmlPath)) return symbols;
  const html = readFileSync(htmlPath, "utf8");
  for (const match of html.matchAll(PDOC_TOP_LEVEL_SECTION_ID)) {
    symbols.add(match[1]);
  }
  return symbols;
}

function collectSubmoduleNames(dirPath) {
  const names = new Set();
  if (!existsSync(dirPath)) return names;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      names.add(entry.name);
    } else if (entry.name.endsWith(".html")) {
      names.add(entry.name.slice(0, -".html".length));
    }
  }
  return names;
}

const TURBOISM_ROOT_RUNTIME_REEXPORTS = [
  "DeferredAuthoringTransaction",
  "SdkEnum",
  "SdkEnumValue",
  "SdkException",
  "SdkFuture",
  "SdkInputStream",
  "SdkObject",
  "SdkRecord",
  "SharedArrayView",
  "active_context",
  "authoring_transaction",
  "register_event_subscribers",
  "register_generated_class",
  "script_args",
  "subscribe_event",
];

function shouldUseLegacyPythonRootFallback(pythonSdkDir) {
  const pubPath = join(pythonSdkDir, "publication.json");
  if (!existsSync(pubPath)) return false;
  try {
    const pub = JSON.parse(readFileSync(pubPath, "utf8"));
    const version = typeof pub?.version === "string" ? pub.version.trim() : "";
    if (!version) return false;
    return compareReleaseVersions(version, MIN_STRICT_PYTHON_ROOT_EXPORTS_VERSION) < 0;
  } catch {
    return false;
  }
}

function resolvePythonSdkModuleExports(pythonSdkDir, moduleName, cache) {
  if (cache.has(moduleName)) return cache.get(moduleName);

  if (moduleName === "turboism") {
    const rootHtmlPath = join(pythonSdkDir, "turboism.html");
    const runtimeHtmlPath = join(pythonSdkDir, "turboism", "_runtime.html");
    const exports = new Set([
      ...extractTopLevelPdocSymbols(rootHtmlPath),
      ...collectSubmoduleNames(join(pythonSdkDir, "turboism")),
    ]);
    if (
      existsSync(rootHtmlPath) &&
      !existsSync(runtimeHtmlPath) &&
      shouldUseLegacyPythonRootFallback(pythonSdkDir)
    ) {
      for (const symbol of TURBOISM_ROOT_RUNTIME_REEXPORTS) {
        exports.add(symbol);
      }
    }
    const result = exports.size > 0 ? exports : null;
    cache.set(moduleName, result);
    return result;
  }

  const segments = moduleName.split(".");
  if (segments[0] !== "turboism" || segments.length < 2) {
    cache.set(moduleName, null);
    return null;
  }

  const subSegments = segments.slice(1);
  const moduleHtmlPath = `${join(pythonSdkDir, "turboism", ...subSegments)}.html`;
  if (!existsSync(moduleHtmlPath)) {
    cache.set(moduleName, null);
    return null;
  }

  const exports = new Set([
    ...extractTopLevelPdocSymbols(moduleHtmlPath),
    ...collectSubmoduleNames(join(pythonSdkDir, "turboism", ...subSegments)),
  ]);
  cache.set(moduleName, exports);
  return exports;
}

function parsePythonImportTargets(rawTargets) {
  return rawTargets
    .split("\n")
    .map((line) => line.replace(/#.*$/, ""))
    .join(" ")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => entry.replace(/\s+as\s+[A-Za-z_][A-Za-z0-9_]*$/, "").trim())
    .filter(Boolean);
}

const PYTHON_DECORATOR_SUBSCRIBE_EVENT = /@subscribe_event\b/;
const PYTHON_SELF_REGISTER_SUBSCRIBERS =
  /\bregister_event_subscribers\s*\([^)]*,\s*(?:target\s*=\s*)?self\s*\)/;
const PYTHON_MANIFEST_PERMISSION_CHECKS = [
  {
    permission: "turboism.event.subscribe",
    label: "@subscribe_event",
    pattern: PYTHON_DECORATOR_SUBSCRIBE_EVENT,
  },
  {
    permission: "turboism.event.publish",
    label: "event_bus().publish(...)",
    pattern: /\bevent_bus\(\)\s*\.\s*publish\s*\(/,
  },
  {
    permission: "turboism.file.write",
    label: "storage().write_*",
    pattern: /\bstorage\(\)\s*\.\s*write_/,
  },
];
const PYTHON_PLUGIN_PACKAGING_OR_PUBLISH =
  /\bscripts\/build\.py\b|\(\.\/publish\)|\/build-a-plugin\/publish\b|\bPlugin\s+Directory\b/;

function extractPythonPluginManifests(raw) {
  const manifests = [];
  let hasScriptManifest = false;

  for (const match of raw.matchAll(JSON_FENCED_BLOCK)) {
    const meta = match[2] ?? "";
    const title = meta.match(FENCE_TITLE_ATTR)?.[1] ?? "";
    if (/script\.json/i.test(title)) {
      hasScriptManifest = true;
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(match[3]);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;

    const isPythonLanguage = parsed.language === "py" || parsed.language === "python";
    const hasPluginShape =
      typeof parsed.id === "string" &&
      parsed.id.trim().length > 0 &&
      typeof parsed.entry === "string" &&
      parsed.entry.trim().length > 0;
    if (!isPythonLanguage || !hasPluginShape) continue;

    const permissions = new Set();
    if (Array.isArray(parsed.permissions)) {
      for (const entry of parsed.permissions) {
        if (typeof entry === "string" && entry.trim().length > 0) {
          permissions.add(entry.trim());
        } else if (
          entry &&
          typeof entry === "object" &&
          typeof entry.id === "string" &&
          entry.id.trim().length > 0
        ) {
          permissions.add(entry.id.trim());
        }
      }
    }

    const [entryFile, entrySymbol = ""] = parsed.entry.trim().split(":", 2);
    manifests.push({
      title,
      id: parsed.id.trim(),
      entryFile: entryFile.trim(),
      entrySymbol: entrySymbol.trim(),
      permissions,
      requiresCubism: parsed.environment?.requiresCubism !== false,
    });
  }

  return { manifests, hasScriptManifest };
}

function matchPythonBlocksForManifest(manifest, pythonBlocks, isSinglePluginPage) {
  if (manifest.entrySymbol) {
    const escapedSymbol = manifest.entrySymbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const symbolDefPattern = new RegExp(`\\b(?:class|def)\\s+${escapedSymbol}\\b`);
    const symbolMatches = pythonBlocks.filter((block) => symbolDefPattern.test(block.code));
    if (symbolMatches.length > 0) {
      return symbolMatches;
    }
  }

  const titleMatches = pythonBlocks.filter(
    (block) => block.title && block.title === manifest.entryFile,
  );
  if (titleMatches.length > 0) {
    return titleMatches;
  }

  if (isSinglePluginPage) {
    return pythonBlocks.filter((block) => !block.title);
  }

  return [];
}

/** Verifies fenced Python snippets importing turboism.* modules match generated Python SDK HTML docs and same-page plugin.json manifests. */
export function checkPythonSdkSnippets(repoRoot, contentRoot, options = {}) {
  const {
    pythonSdkDir = join(repoRoot, PUBLIC_PYTHON_SDK_DIR),
    requirePythonCubismSidecar = evaluateBetaFeatureGate(
      repoRoot,
      "pythonRootCubismVersionsSidecar",
      options.manifest ?? null,
      options,
    ).enabled,
  } = options;
  const errors = [];

  if (!existsSync(pythonSdkDir)) {
    return [`Missing generated Python SDK API directory: ${relative(repoRoot, pythonSdkDir)}`];
  }

  const moduleCache = new Map();

  for (const filePath of walkFiles(contentRoot)) {
    if (!filePath.endsWith(".mdx")) continue;
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const raw = readFileSync(filePath, "utf8");
    const pythonBlocks = [];

    for (const fenceMatch of raw.matchAll(PYTHON_FENCED_BLOCK)) {
      const meta = fenceMatch[2] ?? "";
      const title = meta.match(FENCE_TITLE_ATTR)?.[1] ?? "";
      const code = fenceMatch[3];
      pythonBlocks.push({ title, code });
      const fromImports = [];

      if (
        PYTHON_DECORATOR_SUBSCRIBE_EVENT.test(code) &&
        PYTHON_SELF_REGISTER_SUBSCRIBERS.test(code)
      ) {
        errors.push(
          `Duplicate entrypoint event subscriber registration (@subscribe_event with register_event_subscribers(..., self)) in ${rel}`,
        );
      }

      for (const match of code.matchAll(PYTHON_FROM_PAREN_IMPORT)) {
        fromImports.push({ moduleName: match[1], symbols: parsePythonImportTargets(match[2]) });
      }
      const withoutParenImports = code.replace(PYTHON_FROM_PAREN_IMPORT, "");
      for (const match of withoutParenImports.matchAll(PYTHON_FROM_LINE_IMPORT)) {
        fromImports.push({ moduleName: match[1], symbols: parsePythonImportTargets(match[2]) });
      }

      for (const { moduleName, symbols } of fromImports) {
        const exports = resolvePythonSdkModuleExports(pythonSdkDir, moduleName, moduleCache);
        if (exports === null) {
          errors.push(`Unknown Python SDK module "${moduleName}" imported in ${rel}`);
          continue;
        }
        for (const symbol of symbols) {
          if (symbol === "*") continue;
          const disallowedReason = DISALLOWED_PYTHON_SDK_IMPORTS.get(`${moduleName}:${symbol}`);
          if (disallowedReason) {
            errors.push(`${disallowedReason} in ${rel}`);
            continue;
          }
          if (!exports.has(symbol)) {
            errors.push(
              `Unknown Python SDK symbol "${symbol}" imported from "${moduleName}" in ${rel}`,
            );
          }
        }
      }

      for (const match of withoutParenImports.matchAll(PYTHON_BARE_IMPORT)) {
        for (const importedModule of parsePythonImportTargets(match[1])) {
          if (importedModule !== "turboism" && !importedModule.startsWith("turboism.")) continue;
          const exports = resolvePythonSdkModuleExports(pythonSdkDir, importedModule, moduleCache);
          if (exports === null) {
            errors.push(`Unknown Python SDK module "${importedModule}" imported in ${rel}`);
          }
        }
      }
    }

    if (pythonBlocks.length === 0) continue;

    const { manifests, hasScriptManifest } = extractPythonPluginManifests(raw);
    if (manifests.length === 0) continue;

    const isSinglePluginPage = manifests.length === 1 && !hasScriptManifest;
    for (const manifest of manifests) {
      const matchedBlocks = matchPythonBlocksForManifest(
        manifest,
        pythonBlocks,
        isSinglePluginPage,
      );
      if (matchedBlocks.length > 0) {
        const combinedCode = matchedBlocks.map((block) => block.code).join("\n");
        for (const { permission, label, pattern } of PYTHON_MANIFEST_PERMISSION_CHECKS) {
          if (pattern.test(combinedCode) && !manifest.permissions.has(permission)) {
            errors.push(
              `Python plugin manifest "${manifest.id}" is missing required permission "${permission}" for ${label} in ${rel}`,
            );
          }
        }
      }

      if (
        requirePythonCubismSidecar &&
        isSinglePluginPage &&
        manifest.requiresCubism &&
        PYTHON_PLUGIN_PACKAGING_OR_PUBLISH.test(raw) &&
        !raw.includes("cubism-versions.json")
      ) {
        errors.push(
          `Python plugin tutorial "${manifest.id}" requires Cubism (requiresCubism: true or default) and includes packaging/publishing steps without documenting cubism-versions.json in ${rel}`,
        );
      }
    }
  }

  return errors;
}

const DIRECTORY_CONTRACT_DEFAULT_PATH = join("lib", "directory-contract", "data.json");

function loadDirectoryContractSnapshot(
  contractPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    DIRECTORY_CONTRACT_DEFAULT_PATH,
  ),
) {
  const parsed = JSON.parse(readFileSync(contractPath, "utf8"));
  if (parsed?.format !== DIRECTORY_CONTRACT_FORMAT) {
    throw new Error(`Unexpected directory contract format at ${contractPath}: ${parsed?.format}`);
  }
  return parsed;
}

function buildOptionalCommaIntegerPattern(value) {
  const formatted = value.toLocaleString("en-US");
  return new RegExp(`\\b${formatted.replaceAll(",", ",?")}\\b`);
}

const DIRECTORY_CONTRACT = loadDirectoryContractSnapshot();

export const PUBLISH_CONTRACT_BASELINE = Object.freeze({
  javaJar: Object.freeze({
    maxCompressedMiB: 32,
    maxUncompressedMiB: 128,
    maxEntries: 65536,
  }),
  pythonZip: Object.freeze({
    maxCompressedMiB: 32,
    maxUncompressedMiB: 128,
    maxEntries: 2048,
    requiresCubismDefault: true,
  }),
  desktopCatalogVerifier: Object.freeze({
    stableMaxMiB: 16,
    stableMaxVersion: "0.70.16",
    betaMaxMiB: 32,
    betaMinVersion: "0.70.19-beta.1",
  }),
  canonicalPermissionCount: DIRECTORY_CONTRACT.permissions.canonicalCount,
  pythonAst: Object.freeze({
    maxPythonFileMiB: DIRECTORY_CONTRACT.pythonAst.quotas.maxPythonFileMiB,
    maxTotalPythonMiB: DIRECTORY_CONTRACT.pythonAst.quotas.maxTotalPythonMiB,
    maxPythonFiles: DIRECTORY_CONTRACT.pythonAst.quotas.maxPythonFiles,
    maxVendoredPythonFiles: DIRECTORY_CONTRACT.pythonAst.quotas.maxVendoredPythonFiles,
    maxTotalVendoredPythonMiB: DIRECTORY_CONTRACT.pythonAst.quotas.maxTotalVendoredPythonMiB,
    maxAstDepth: DIRECTORY_CONTRACT.pythonAst.quotas.maxAstDepth,
    defaultVendorDir: DIRECTORY_CONTRACT.pythonAst.quotas.defaultVendorDir,
    pythonSourceExtensions: Object.freeze([
      ...DIRECTORY_CONTRACT.pythonAst.quotas.pythonSourceExtensions,
    ]),
    sensitiveDunderAttrsCount: DIRECTORY_CONTRACT.pythonAst.rules.sensitiveDunderAttrsCount,
    sensitiveDunderAttrs: Object.freeze([
      ...DIRECTORY_CONTRACT.pythonAst.rules.sensitiveDunderAttrs,
    ]),
    namespaceReflectionBuiltins: Object.freeze([
      ...DIRECTORY_CONTRACT.pythonAst.rules.namespaceReflectionBuiltins,
    ]),
    allowedPep263Encodings: Object.freeze([
      ...DIRECTORY_CONTRACT.pythonAst.rules.allowedPep263Encodings,
    ]),
    filesystemModulesCount: DIRECTORY_CONTRACT.pythonAst.rules.filesystemModulesCount,
    filesystemModules: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.filesystemModules]),
    processModulesCount: DIRECTORY_CONTRACT.pythonAst.rules.processModulesCount,
    processModules: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.processModules]),
    osProcessAttrsCount: DIRECTORY_CONTRACT.pythonAst.rules.osProcessAttrsCount,
    osProcessAttrs: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.osProcessAttrs]),
    networkModulesCount: DIRECTORY_CONTRACT.pythonAst.rules.networkModulesCount,
    networkModules: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.networkModules]),
    dynamicModulesCount: DIRECTORY_CONTRACT.pythonAst.rules.dynamicModulesCount,
    dynamicModules: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.dynamicModules]),
    pathlibReadMethodsCount: DIRECTORY_CONTRACT.pythonAst.rules.pathlibReadMethodsCount,
    pathlibReadMethods: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.pathlibReadMethods]),
    pathlibWriteMethodsCount: DIRECTORY_CONTRACT.pythonAst.rules.pathlibWriteMethodsCount,
    pathlibWriteMethods: Object.freeze([...DIRECTORY_CONTRACT.pythonAst.rules.pathlibWriteMethods]),
    pathlibPathOpenAudited: Boolean(DIRECTORY_CONTRACT.pythonAst.rules.pathlibPathOpenAudited),
    maxAliasPasses: DIRECTORY_CONTRACT.pythonAst.rules.maxAliasPasses,
    maxAliasHops: DIRECTORY_CONTRACT.pythonAst.rules.maxAliasHops,
  }),
  javaBytecode: Object.freeze({
    categories: Object.freeze([...DIRECTORY_CONTRACT.javaBytecode.categories]),
    representativeTargets: Object.freeze([
      ...DIRECTORY_CONTRACT.javaBytecode.representativeTargets,
    ]),
    targetsByCategory: Object.freeze(
      Object.fromEntries(
        Object.entries(DIRECTORY_CONTRACT.javaBytecode.targetsByCategory).map(
          ([category, targets]) => [category, Object.freeze([...targets])],
        ),
      ),
    ),
  }),
  routing: Object.freeze({
    reservedRouteSlugsCount: DIRECTORY_CONTRACT.routing.reservedRouteSlugsCount,
    reservedRouteSlugs: Object.freeze([...DIRECTORY_CONTRACT.routing.reservedRouteSlugs]),
  }),
  authorProfile: Object.freeze({
    maxNicknameLength: DIRECTORY_CONTRACT.authorProfile.maxNicknameLength,
    maxWebsiteLength: DIRECTORY_CONTRACT.authorProfile.maxWebsiteLength,
    maxEmailLength: DIRECTORY_CONTRACT.authorProfile.maxEmailLength,
  }),
});

const STALE_ARCHIVE_LIMIT_PATTERNS = [
  { label: "stale 100 MiB normalized archive limit", pattern: /\b100\s*MiB\b/i },
  { label: "stale 400 MiB uncompressed archive limit", pattern: /\b400\s*MiB\b/i },
];
const DECLARED_PERMISSION_COUNT_PATTERN =
  /(?:\*\*)?(\d+)(?:\*\*)?\s*(?:canonical\s+SDK\s+permission|项规范\s*SDK\s*权限|種類の正規\s*SDK\s*permission|개\s*표준\s*SDK\s*권한)/gi;

function checkDeclaredPermissionCounts(raw, rel) {
  const errors = [];
  const expected = PUBLISH_CONTRACT_BASELINE.canonicalPermissionCount;
  const reported = new Set();
  for (const match of raw.matchAll(DECLARED_PERMISSION_COUNT_PATTERN)) {
    const declared = Number.parseInt(match[1], 10);
    if (declared !== expected && !reported.has(declared)) {
      reported.add(declared);
      errors.push(
        `Found stale ${declared} canonical SDK permissions claim (expected ${expected}) in ${rel}`,
      );
    }
  }
  return errors;
}

const DECLARED_PYTHON_AST_MODULE_COUNT_SPECS = Object.freeze([
  {
    group: "filesystemModules",
    expected: PUBLISH_CONTRACT_BASELINE.pythonAst.filesystemModulesCount,
    pattern: /`?filesystemModules`?\s*[（(]\s*(?:\*\*)?(\d+)(?:\*\*)?\s*(?:modules?|项|項目|개)/gi,
  },
  {
    group: "dynamicModules",
    expected: PUBLISH_CONTRACT_BASELINE.pythonAst.dynamicModulesCount,
    pattern: /`?dynamicModules`?\s*[（(]\s*(?:\*\*)?(\d+)(?:\*\*)?\s*(?:modules?|项|項目|개)/gi,
  },
]);

function checkDeclaredPythonAstModuleCounts(raw, rel) {
  const errors = [];
  for (const { group, expected, pattern } of DECLARED_PYTHON_AST_MODULE_COUNT_SPECS) {
    const reported = new Set();
    let matchedAny = false;
    for (const match of raw.matchAll(pattern)) {
      matchedAny = true;
      const declared = Number.parseInt(match[1], 10);
      if (declared !== expected && !reported.has(declared)) {
        reported.add(declared);
        errors.push(`Found stale ${declared} ${group} count (expected ${expected}) in ${rel}`);
      }
    }
    if (!matchedAny) {
      errors.push(`Missing declared ${group} count (${expected}) in ${rel}`);
    }
  }
  return errors;
}
const STALE_DUNDER_COUNT_PATTERNS = [
  {
    label: "stale 13 sensitive dunder attributes claim",
    pattern:
      /(?:\*\*)?13(?:\*\*)?\s*(?:sensitive\s+dunder\s+attribute|个敏感\s*dunder\s*属性|個の機密\s*dunder\s*属性|개\s*민감\s*dunder\s*속성)/i,
  },
];
const STALE_BETA_VERIFIER_CAP_PATTERNS = [
  {
    label: "stale unconditional 16 MiB Beta desktop verifier cap",
    pattern:
      /until\s+the\s+desktop\s+verifier\s+cap\s+rises|current\s+desktop\s+(?:catalog\s+)?verifier\b[^.\n]{0,80}\b16\s*MiB|\b16\s*MiB\b[^.\n]{0,80}for\s+the\s+current\s+desktop\s+(?:catalog\s+)?verifier|在桌面端校验器上限提高前|当前桌面端(?:目录)?校验器[^。\n]{0,60}16\s*MiB|デスクトップ検証器の上限が引き上げられるまで|現行デスクトップ(?:カタログ)?検証器[^。\n]{0,60}16\s*MiB|데스크톱\s*검증기\s*상한이\s*올라갈\s*때까지|현재\s*데스크톱\s*(?:카탈로그\s*)?검증기[^.\n]{0,60}16\s*MiB/i,
  },
];
const STALE_PREFLIGHT_REQUIRES_CUBISM_FALSE_PATTERNS = [
  {
    label: "stale preflight requiresCubism default false claim",
    pattern:
      /defaults?\s+`?(?:environment\.)?requiresCubism`?\s+to\s+`?false`?|预检(?:缺省时)?[^。\n]{0,30}`?requiresCubism`?\s*默认设为\s*`?false`?|プリフライトは省略時に\s*`?requiresCubism`?\s*を\s*`?false`?|사전\s*검사는\s*생략\s*시\s*`?requiresCubism`?[을를]\s*`?false`?로\s*기본\s*설정/i,
  },
];

const PYTHON_ZIP_SECTION_PATTERN =
  /^##\s+[^\n]*Python[^\n]*ZIP[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im;
const STALE_PYTHON_ZIP_LIMIT_PATTERNS = [
  { label: "stale 16 MiB Python ZIP limit", pattern: /\b16\s*MiB\b/i },
  { label: "stale 64 MiB uncompressed Python ZIP limit", pattern: /\b64\s*MiB\b/i },
  { label: "stale 512 entry Python ZIP limit", pattern: /\b512\b/ },
  { label: "stale 100 MiB Python ZIP limit", pattern: /\b100\s*MiB\b/i },
  { label: "stale 400 MiB uncompressed Python ZIP limit", pattern: /\b400\s*MiB\b/i },
  { label: "stale 65,536 entry Python ZIP limit", pattern: /\b65,?536\b/ },
];
const STALE_PYTHON_SCHEMA_V2_ONLY_PATTERNS = [
  { label: "stale schemaVersion: 2 only claim", pattern: /`?schemaVersion:\s*2`?/i },
  {
    label: "stale schemaVersion 2 only preflight claim",
    pattern:
      /preflight\s+currently\s+requires\s+`?(?:schemaVersion`?\s+)?`?2`?|预检目前要求\s*Python\s*提交使用\s*`?(?:schemaVersion`?\s+)?`?2`?|プリフライトは現在\s*Python\s*提出(?:に対して|で)\s*`?(?:schemaVersion`?\s+)?`?2`?\s*を要求|사전\s*검사는\s*현재\s*Python\s*제출에\s*`?(?:schemaVersion`?\s+)?`?2`?[를을]\s*요구/i,
  },
  {
    label: "stale schemaVersion 2 only preflight claim",
    pattern:
      /`?2`?\s*required\s+by\s+Plugin\s+Directory\s+preflight|插件目录预检要求\s*`?2`?|Plugin\s+Directory\s+preflight\s*では\s*`?2`?\s*が必須|플러그인\s*디렉터리\s*사전\s*검사에서는\s*`?2`?\s*필수/i,
  },
];
const STALE_PYTHON_SDK_LIMIT_PATTERNS = [
  { label: "stale 100 MiB Python ZIP limit", pattern: /\b100\s*MiB\b/i },
  { label: "stale 400 MiB uncompressed Python ZIP limit", pattern: /\b400\s*MiB\b/i },
  { label: "stale 65,536 entry Python ZIP limit", pattern: /\b65,?536\b/ },
];
const STALE_PYTHON_PREFLIGHT_PATTERNS = [
  { label: "stale requiresCubism: false claim", pattern: /requiresCubism:\s*false/i },
  {
    label: "stale skipped-audit claim",
    pattern:
      /skips\s+the\s+JVM\s+bytecode\s+audit|跳过\s*JVM\s*字节码审计|JVM\s*バイトコード監査はスキップ|JVM\s*바이트코드\s*감사는\s*건너뜁니다/i,
  },
];
const STALE_GITHUB_RELEASE_JAR_ONLY_PATTERNS = [
  /lists\s+`?\.jar`?\s+assets\s+only/i,
  /one\s+`?\.jar`?\s+asset\s+of\s+at\s+most\s+16\s*MiB/i,
  /不超过\s*16\s*MiB\s*的\s*`?\.jar`?\s*资产|只列出\s*`?\.jar`?\s*资产/,
  /16\s*MiB\s*以下の\s*`?\.jar`?\s*アセット|`?\.jar`?\s*アセットのみを表示/,
  /16\s*MiB\s*이하의\s*`?\.jar`?\s*자산|`?\.jar`?\s*자산만\s*표시/,
];

const STALE_PER_PLUGIN_AUTHOR_EDIT_PATTERNS = Object.freeze([
  {
    label: "stale per-plugin display nickname wizard claim (en)",
    pattern: /\bset\s+(?:the\s+)?slug,\s*category,\s*tags,\s*display\s+nickname\b/i,
  },
  {
    label: "stale per-plugin display author dashboard edit claim (en)",
    pattern:
      /\b(?:update|edit)\s+(?:a\s+)?(?:published\s+plugin'?s|per-plugin)\s+display\s+(?:`?author`?|nickname)\b/i,
  },
  {
    label: "stale per-plugin display nickname wizard claim (zh)",
    pattern: /在向导中设置[^。\n]{0,30}展示昵称|设置单插件展示昵称/,
  },
  {
    label: "stale per-plugin display author dashboard edit claim (zh)",
    pattern: /修改(?:已发布插件|单个插件|单插件)的展示\s*`?author`?/,
  },
  {
    label: "stale per-plugin display nickname wizard claim (ja)",
    pattern: /slug、カテゴリ、タグ、表示ニックネーム/,
  },
  {
    label: "stale per-plugin display author dashboard edit claim (ja)",
    pattern: /公開済みプラグインの表示\s*`?author`?/,
  },
  {
    label: "stale per-plugin display nickname wizard claim (ko)",
    pattern: /slug,\s*범주,\s*태그,\s*표시\s*닉네임/,
  },
  {
    label: "stale per-plugin display author dashboard edit claim (ko)",
    pattern: /공개된\s*플러그인의\s*표시\s*`?author`?/,
  },
]);

const BASELINE_GENERIC_BYTECODE_TARGETS = new Set([
  "java.lang.ProcessBuilder",
  "java.net.http.*",
  "java.net.Socket",
  "java.net.ServerSocket",
  "java.net.DatagramSocket",
  "java.net.MulticastSocket",
  "java.net.URLConnection",
  "java.net.HttpURLConnection",
  "java.nio.channels.SocketChannel",
  "java.nio.channels.ServerSocketChannel",
  "java.nio.channels.DatagramChannel",
  "java.nio.channels.AsynchronousServerSocketChannel",
  "javax.net.ssl.*",
  "java.net.URL",
  "java.nio.file.Files",
  "java.io.FileOutputStream",
  "java.io.FileWriter",
  "java.io.RandomAccessFile",
  "java.nio.channels.FileChannel",
  "java.io.File",
  "java.util.Scanner",
  "java.io.PrintWriter",
  "java.io.PrintStream",
  "sun.misc.Unsafe",
  "jdk.internal.misc.Unsafe",
  "java.lang.foreign.*",
  "java.lang.System",
  "java.net.URLClassLoader",
  "java.lang.ClassLoader",
  "java.lang.reflect.*",
  "java.lang.invoke.MethodHandles$Lookup",
  "javax.script.*",
  "java.lang.Class",
]);

function formatMonitoredBytecodeTargetToken(target) {
  if (target === "java.awt.Desktop") return target;
  if (target === "java.lang.Runtime") return "loadLibrary";
  if (target === "com.sun.net.httpserver.*") return "HttpServer";
  if (target.endsWith(".*")) return target;
  return target.slice(target.lastIndexOf(".") + 1);
}

const MONITORED_BYTECODE_CAPABILITY_TOKENS = Object.freeze([
  ...new Set(
    Object.values(PUBLISH_CONTRACT_BASELINE.javaBytecode.targetsByCategory)
      .flat()
      .filter((target) => !BASELINE_GENERIC_BYTECODE_TARGETS.has(target))
      .map(formatMonitoredBytecodeTargetToken),
  ),
]);

const SHARED_PUBLISH_CAPABILITY_TOKENS = Object.freeze([
  "POST /api/media/upload",
  "2 MiB",
  "64x64",
  "4096x4096",
  "altText",
  "META-INF/turboism/changelog/CHANGELOG.md",
  "64 KiB",
  String(PUBLISH_CONTRACT_BASELINE.canonicalPermissionCount),
  "isKnownPermissionId",
  "needs-security-review",
  "evaluateAutoMergeEligibility",
  "missing_security_audit",
  "3 MiB",
  "localStorage",
  ...MONITORED_BYTECODE_CAPABILITY_TOKENS,
  "URL.getContent",
  "/publishers/<publisherSlug>",
  ...PUBLISH_CONTRACT_BASELINE.routing.reservedRouteSlugs.map((slug) => `\`${slug}\``),
  "/api/profile",
  "AuthorProfileModal",
  String(PUBLISH_CONTRACT_BASELINE.authorProfile.maxNicknameLength),
  String(PUBLISH_CONTRACT_BASELINE.authorProfile.maxWebsiteLength),
  String(PUBLISH_CONTRACT_BASELINE.authorProfile.maxEmailLength),
  "cross_origin_rejected",
  "unsupported_media_type",
  "/api/directory",
  "`access`",
  "`perm`",
]);
const BETA_ONLY_PUBLISH_CAPABILITY_TOKENS = Object.freeze([
  "skipped-python",
  "skipped_python_audit",
  "NFKC",
  "SENSITIVE_DUNDER_ATTRS",
  "MAX_ALIAS_PASSES",
  "MAX_ALIAS_HOPS",
  String(PUBLISH_CONTRACT_BASELINE.pythonAst.sensitiveDunderAttrsCount),
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.sensitiveDunderAttrs.filter((attr) => attr === "__dict__"),
  "PEP 263",
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.namespaceReflectionBuiltins,
  "filesystemModules",
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.filesystemModules.filter((mod) =>
    ["sqlite3", "_sqlite3", "zipfile", "_codecs", "_bz2", "_lzma", "_dbm", "_gdbm"].includes(mod),
  ),
  "dynamicModules",
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.dynamicModules.filter((mod) =>
    [
      "importlib",
      "timeit",
      "_imp",
      "_frozen_importlib",
      "zipimport",
      "pkgutil",
      "pydoc",
      "_pickle",
      "_operator.attrgetter",
    ].includes(mod),
  ),
  "processModules",
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.processModules.filter(
    (mod) => mod === "asyncio.subprocess" || mod === "_multiprocessing",
  ),
  "osProcessAttrs",
  "networkModules",
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.networkModules.filter(
    (mod) => mod === "webbrowser" || mod === "_socket" || mod === "_ssl",
  ),
  "pathlibReadMethods",
  "pathlibWriteMethods",
  ...(PUBLISH_CONTRACT_BASELINE.pythonAst.pathlibPathOpenAudited ? ["pathlib.Path.open"] : []),
  "turboism.host.unsafe",
  `${PUBLISH_CONTRACT_BASELINE.pythonAst.maxTotalVendoredPythonMiB} MiB`,
  ...PUBLISH_CONTRACT_BASELINE.pythonAst.pythonSourceExtensions,
]);
const BETA_VENDOR_FILE_LIMIT_PATTERN = buildOptionalCommaIntegerPattern(
  PUBLISH_CONTRACT_BASELINE.pythonAst.maxVendoredPythonFiles,
);
const BETA_PYTHON_SECTION_CAPABILITY_TOKENS = Object.freeze([
  "CHANGELOG.md",
  ".properties",
  "i18n",
  "100",
  ".pyc",
  ".pyo",
  ".whl",
  ".egg",
  ".so",
  ".pyd",
  ".dll",
  ".dylib",
]);
const STABLE_FORBIDDEN_PUBLISH_TOKENS = Object.freeze([
  "skipped-python",
  "skipped_python_audit",
  "SENSITIVE_DUNDER_ATTRS",
  "PEP 263",
  ".pyw",
  "pathlib.Path.open",
  "filesystemModules",
  "dynamicModules",
  "processModules",
  "osProcessAttrs",
  "networkModules",
]);

/** Verifies Stable publishing docs across all locales stay aligned with the 32 MiB / 128 MiB directory contract, 16 MiB Stable desktop verifier cap, and shipped directory capabilities without leaking Beta-only Python rules. */
export function checkStablePublishDocs(contentRoot, requiredLocales = DEFAULT_REQUIRED_LOCALES) {
  const errors = [];
  const requiredTokens = [
    `${PUBLISH_CONTRACT_BASELINE.javaJar.maxCompressedMiB} MiB`,
    `${PUBLISH_CONTRACT_BASELINE.javaJar.maxUncompressedMiB} MiB`,
    `${PUBLISH_CONTRACT_BASELINE.desktopCatalogVerifier.stableMaxMiB} MiB`,
    PUBLISH_CONTRACT_BASELINE.desktopCatalogVerifier.stableMaxVersion,
    ...SHARED_PUBLISH_CAPABILITY_TOKENS,
  ];

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("build-a-plugin", "publish"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Stable publishing guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    for (const { label, pattern } of [
      ...STALE_ARCHIVE_LIMIT_PATTERNS,
      ...STALE_PER_PLUGIN_AUTHOR_EDIT_PATTERNS,
    ]) {
      if (pattern.test(raw)) {
        errors.push(`Found ${label} in ${rel}`);
      }
    }
    errors.push(...checkDeclaredPermissionCounts(raw, rel));
    for (const token of requiredTokens) {
      if (!raw.includes(token)) {
        errors.push(`Missing required Stable publish contract token "${token}" in ${rel}`);
      }
    }
    for (const forbidden of STABLE_FORBIDDEN_PUBLISH_TOKENS) {
      if (raw.includes(forbidden)) {
        errors.push(`Found Beta-only publish token "${forbidden}" in Stable guide ${rel}`);
      }
    }
  }

  return errors;
}

/** Verifies Beta publishing, Python SDK, and troubleshooting docs across all locales stay aligned on Java/Python archive limits, Beta 32 MiB verifier cap, requiresCubism default, schemaVersion 2-5, auditing, shipped directory capabilities, and GitHub Release imports. */
export function checkBetaPublishDocs(contentRoot, requiredLocales = DEFAULT_REQUIRED_LOCALES) {
  const errors = [];
  const betaMinVersion = PUBLISH_CONTRACT_BASELINE.desktopCatalogVerifier.betaMinVersion;
  const stableMaxVersion = PUBLISH_CONTRACT_BASELINE.desktopCatalogVerifier.stableMaxVersion;
  const compressedLimit = `${PUBLISH_CONTRACT_BASELINE.javaJar.maxCompressedMiB} MiB`;
  const uncompressedLimit = `${PUBLISH_CONTRACT_BASELINE.javaJar.maxUncompressedMiB} MiB`;

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("build-a-plugin", "publish"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Beta publishing guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    for (const { label, pattern } of [
      ...STALE_ARCHIVE_LIMIT_PATTERNS,
      ...STALE_BETA_VERIFIER_CAP_PATTERNS,
      ...STALE_PREFLIGHT_REQUIRES_CUBISM_FALSE_PATTERNS,
      ...STALE_DUNDER_COUNT_PATTERNS,
      ...STALE_PER_PLUGIN_AUTHOR_EDIT_PATTERNS,
    ]) {
      if (pattern.test(raw)) {
        errors.push(`Found ${label} in ${rel}`);
      }
    }
    errors.push(...checkDeclaredPermissionCounts(raw, rel));
    errors.push(...checkDeclaredPythonAstModuleCounts(raw, rel));
    for (const token of [
      compressedLimit,
      uncompressedLimit,
      betaMinVersion,
      stableMaxVersion,
      ...SHARED_PUBLISH_CAPABILITY_TOKENS,
      ...BETA_ONLY_PUBLISH_CAPABILITY_TOKENS,
    ]) {
      if (!raw.includes(token)) {
        errors.push(`Missing required Beta publish contract token "${token}" in ${rel}`);
      }
    }
    if (!BETA_VENDOR_FILE_LIMIT_PATTERN.test(raw)) {
      errors.push(
        `Missing required Beta publish contract vendor file quota "${PUBLISH_CONTRACT_BASELINE.pythonAst.maxVendoredPythonFiles.toLocaleString("en-US")}" in ${rel}`,
      );
    }

    const sectionMatch = raw.match(PYTHON_ZIP_SECTION_PATTERN);
    if (!sectionMatch) {
      errors.push(`Missing Python plugin ZIP section in ${rel}`);
    } else {
      const pythonSection = sectionMatch[1];
      for (const { label, pattern } of STALE_PYTHON_ZIP_LIMIT_PATTERNS) {
        if (pattern.test(pythonSection)) {
          errors.push(`Found ${label} in ${rel}`);
        }
      }
      for (const { label, pattern } of STALE_PYTHON_SCHEMA_V2_ONLY_PATTERNS) {
        if (pattern.test(pythonSection)) {
          errors.push(`Found ${label} in ${rel}`);
        }
      }
      for (const { label, pattern } of STALE_PYTHON_PREFLIGHT_PATTERNS) {
        if (pattern.test(pythonSection)) {
          errors.push(`Found ${label} in ${rel}`);
        }
      }
      for (const token of BETA_PYTHON_SECTION_CAPABILITY_TOKENS) {
        if (!pythonSection.includes(token)) {
          errors.push(`Missing required Beta Python ZIP capability token "${token}" in ${rel}`);
        }
      }
    }

    for (const pattern of STALE_GITHUB_RELEASE_JAR_ONLY_PATTERNS) {
      if (pattern.test(raw)) {
        errors.push(`Found stale .jar-only GitHub Release Import claim in ${rel}`);
        break;
      }
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("build-a-plugin", "python-sdk"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Beta Python SDK guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    for (const { label, pattern } of [
      ...STALE_PYTHON_SDK_LIMIT_PATTERNS,
      ...STALE_PYTHON_SCHEMA_V2_ONLY_PATTERNS,
      ...STALE_BETA_VERIFIER_CAP_PATTERNS,
      ...STALE_PREFLIGHT_REQUIRES_CUBISM_FALSE_PATTERNS,
    ]) {
      if (pattern.test(raw)) {
        errors.push(`Found ${label} in ${rel}`);
      }
    }
    for (const token of [compressedLimit, betaMinVersion]) {
      if (!raw.includes(token)) {
        errors.push(`Missing required Beta Python SDK publish contract token "${token}" in ${rel}`);
      }
    }
  }

  for (const filePath of localizedGuidePaths(contentRoot, "troubleshooting", requiredLocales)) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Beta troubleshooting guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    for (const { label, pattern } of [
      ...STALE_ARCHIVE_LIMIT_PATTERNS,
      ...STALE_BETA_VERIFIER_CAP_PATTERNS,
    ]) {
      if (pattern.test(raw)) {
        errors.push(`Found ${label} in ${rel}`);
      }
    }
    for (const token of [compressedLimit, uncompressedLimit, betaMinVersion]) {
      if (!raw.includes(token)) {
        errors.push(
          `Missing required Beta troubleshooting publish contract token "${token}" in ${rel}`,
        );
      }
    }
  }

  for (const baseName of [
    join("build-a-plugin", "overview"),
    join("build-a-plugin", "llm-coding-context"),
    join("concepts", "automation"),
  ]) {
    for (const filePath of localizedGuidePaths(contentRoot, baseName, requiredLocales)) {
      const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
      if (!existsSync(filePath)) {
        errors.push(`Missing Beta plugin guide: ${rel}`);
        continue;
      }
      const raw = readFileSync(filePath, "utf8");
      for (const { label, pattern } of STALE_PYTHON_SCHEMA_V2_ONLY_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Found ${label} in ${rel}`);
        }
      }
    }
  }

  return errors;
}

const BETA_PYTHON_PARITY_RULES = [
  {
    baseName: join("build-a-plugin", "python-sdk"),
    requiredTokens: [
      "format",
      "category",
      "tags",
      "resources",
      "i18n",
      "capabilities",
      "lifecycle",
      "eventExports",
      "eventImports",
      "eventContracts",
      "normalizeLegacyV2",
      "PluginCustomEvent",
      "SdkInputStream",
      "PluginPaths",
      "configDir",
      "dataDir",
      "cacheDir",
      "stateDir",
      "bake_physics_async",
      "bake_motion_sync_async",
      "IllegalStateException",
      "README_ja.md",
      "README_ko.md",
    ],
    gatedTokens: {
      pythonSubscribeEventFailureBoundary: ["failure_boundary", "no_failure_interception"],
    },
  },
  {
    baseName: join("build-a-plugin", "python-first-plugin"),
    requiredTokens: [
      "schemaVersion",
      "lifecycle",
      "PluginPaths",
      "PluginCustomEvent",
      "SdkInputStream",
      "bake_physics_async",
      "scripts/build.py",
    ],
  },
  {
    baseName: join("build-a-plugin", "overview"),
    requiredTokens: ["lifecycle.hotReload", "./python-first-plugin"],
  },
  {
    baseName: join("build-a-plugin", "local-development"),
    requiredTokens: ["lifecycle.hotReload", "schemaVersion"],
  },
  {
    baseName: join("build-a-plugin", "manifest"),
    requiredTokens: [
      "META-INF/turboism/cubism-versions.json",
      "turboism.plugin-cubism-versions/v1",
    ],
  },
  {
    baseName: join("build-a-plugin", "plugin-interfaces"),
    requiredTokens: ["@subscribe_event", "PluginCustomEvent"],
  },
  {
    baseName: join("build-a-plugin", "key-mechanisms", "lifecycle-and-cleanup"),
    requiredTokens: [
      "PythonHostManager",
      "@subscribe_event",
      "ctx.disposable_scope()",
      "lifecycle.hotReload",
    ],
  },
  {
    baseName: join("build-a-plugin", "key-mechanisms", "permissions-and-availability"),
    requiredTokens: [
      "PythonWorkerSandbox",
      "turboism.file.write",
      "turboism.network.fetch",
      "turboism.process.run",
      "/docs/python-sdk/index.html",
    ],
  },
  {
    baseName: join("build-a-plugin", "key-mechanisms", "threads-and-tasks"),
    requiredTokens: [
      "submit(PluginTaskRequest)",
      "SdkFuture",
      "bake_physics_async",
      "bake_motion_sync_async",
    ],
  },
  {
    baseName: join("reference", "sdk-api"),
    requiredTokens: [
      "`Plugins`",
      "/docs/python-sdk/index.html",
      "PluginCustomEvent",
      "SdkInputStream",
      "PluginPaths",
      "bakePhysicsAsync",
      "0.70.19",
      "dev.turboism.sdk.cubism.expressionpose",
      "dev.turboism.sdk.ui.surface",
    ],
    gatedTokens: {
      pythonSubscribeEventFailureBoundary: ["failure_boundary", "no_failure_interception"],
    },
  },
];

const DEPRECATION_CONTEXT_PATTERN =
  /deprecated|avoid|do\s+not\s+use|legacy|已弃用|废弃|不要使用|旧式|非推奨|使用しないで|旧|지원\s*중단|사용하지\s*마세요|레거시/i;

/** Verifies Beta Python SDK, tutorial, overview, local-development, key-mechanisms, and SDK API docs maintain parity across all locales. */
export function checkBetaPythonParityDocs(
  contentRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
  options = {},
) {
  const errors = [];
  const { repoRoot = null, manifest = null } = options;

  for (const { baseName, requiredTokens, gatedTokens } of BETA_PYTHON_PARITY_RULES) {
    const activeTokens = [...requiredTokens];
    if (gatedTokens && (repoRoot || manifest)) {
      for (const [featureId, tokens] of Object.entries(gatedTokens)) {
        if (evaluateBetaFeatureGate(repoRoot ?? "", featureId, manifest, options).enabled) {
          activeTokens.push(...tokens);
        }
      }
    }
    for (const filePath of localizedGuidePaths(contentRoot, baseName, requiredLocales)) {
      const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
      if (!existsSync(filePath)) {
        errors.push(`Missing Beta Python parity guide: ${rel}`);
        continue;
      }
      const raw = readFileSync(filePath, "utf8");
      for (const token of activeTokens) {
        if (!raw.includes(token)) {
          errors.push(`Missing required Python parity term "${token}" in ${rel}`);
        }
      }
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("build-a-plugin", "key-mechanisms", "threads-and-tasks"),
    requiredLocales,
  )) {
    if (!existsSync(filePath)) continue;
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split("\n")) {
      if (/\bscheduleWithFixedDelay\b/.test(line) && !DEPRECATION_CONTEXT_PATTERN.test(line)) {
        errors.push(`Found non-deprecated scheduleWithFixedDelay recommendation in ${rel}`);
        break;
      }
    }
  }

  return errors;
}

/** Verifies Beta core SDK guides link to the Beta Javadoc (/docs/sdk-beta/index.html) rather than Stable. */
export function checkBetaJavadocLinks(contentRoot, requiredLocales = DEFAULT_REQUIRED_LOCALES) {
  const errors = [];

  for (const baseName of BETA_JAVADOC_CORE_GUIDES) {
    for (const filePath of localizedGuidePaths(contentRoot, baseName, requiredLocales)) {
      const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
      if (!existsSync(filePath)) {
        errors.push(`Missing Beta SDK guide for Javadoc link check: ${rel}`);
        continue;
      }
      const body = stripFencedCodeBlocks(readFileSync(filePath, "utf8"));
      if (body.includes(STABLE_JAVADOC_URL)) {
        errors.push(
          `Beta SDK guide links to Stable Javadoc (${STABLE_JAVADOC_URL}) instead of ${BETA_JAVADOC_URL} in ${rel}`,
        );
      }
      if (!body.includes(BETA_JAVADOC_URL)) {
        errors.push(`Missing Beta Javadoc link (${BETA_JAVADOC_URL}) in ${rel}`);
      }
    }
  }

  return errors;
}

const STALE_STABLE_COMPATIBILITY_LINK_RE = /\]\(\/docs\/use\/compatibility(?:[#?)])/;
const STALE_BITMASK_RECT_FALLBACK_RE =
  /uses rectangle packing on versions without the polygon service|在不提供多边形服务的版本上使用矩形排布|ポリゴンサービスがないバージョンでは矩形配置を使用|폴리곤 서비스가 없는 버전에서는 사각형 배치를 사용/i;
const API_FLOOR_ROW_RE = /^\|\s*`(\[[^`]+[\])])`\s*\|\s*(.*?)\s*\|$/;
const PLUGIN_DIR_TOKEN_RE = /`([a-z0-9]+(?:-[a-z0-9]+)*)`/g;
const BETA_PYTHON_PREFLIGHT_DOCS = [join("use", "update-policy"), join("use", "plugin-management")];
const BETA_PYTHON_PREFLIGHT_TOKENS = ["requiresPython", "PythonInterpreterPreflight"];

function isCapabilityGroupFullOn(betaData, groupId, minorLine) {
  const group = (betaData.capabilityGroups ?? []).find((entry) => entry.id === groupId);
  return group?.minorCoverage?.[minorLine]?.status === "full";
}

function getRestrictedCapability(betaData, capId) {
  return (betaData.restrictedCapabilities ?? []).find((entry) => entry.id === capId) ?? null;
}

/**
 * Data-driven Beta compatibility and bundled first-party plugin guard.
 * Reads lib/compatibility/beta-data.json dynamically to verify:
 * 1. Four-locale Beta use/first-party-plugins*.mdx API floor tables match bundled plugin turboismApi values.
 * 2. Beta use/first-party-plugins*.mdx stays on /docs/beta/use/compatibility and has no stale Bitmask fallback.
 * 3. Four-locale Beta reference/compatibility-matrix*.mdx overlays exist and contain no stale relaxed boundary claims.
 * 4. Four-locale Beta use/update-policy*.mdx and use/plugin-management*.mdx document requiresPython & PythonInterpreterPreflight.
 */
export function checkBetaCompatibilityAndPluginDocs(repoRoot, contentRoot, options = {}) {
  const requiredLocales = options.requiredLocales ?? DEFAULT_REQUIRED_LOCALES;
  const betaDataPath =
    options.betaDataPath ?? join(repoRoot, "lib", "compatibility", "beta-data.json");
  const betaOverlayRoot = options.betaOverlayRoot ?? join(repoRoot, "content", "docs", "beta");
  const errors = [];

  if (!existsSync(betaDataPath)) {
    return [
      `Missing Beta compatibility dataset: ${relative(repoRoot, betaDataPath).replaceAll("\\", "/")}`,
    ];
  }

  let betaData;
  try {
    betaData = JSON.parse(readFileSync(betaDataPath, "utf8"));
  } catch (error) {
    return [
      `Malformed Beta compatibility dataset (${relative(repoRoot, betaDataPath).replaceAll("\\", "/")}): ${error instanceof Error ? error.message : String(error)}`,
    ];
  }

  const bundledPlugins = (betaData.plugins ?? []).filter((plugin) => plugin.bundled);
  const expectedFloors = new Map();
  for (const plugin of bundledPlugins) {
    if (typeof plugin.turboismApi !== "string" || plugin.turboismApi.trim().length === 0) {
      errors.push(`Missing turboismApi in beta-data.json for bundled plugin "${plugin.directory}"`);
      continue;
    }
    expectedFloors.set(plugin.directory, plugin.turboismApi.trim());
  }

  const textureAtlasFullEverywhere =
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.0.x") &&
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.1.x") &&
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.2.x") &&
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.3.x");

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("use", "first-party-plugins"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Beta first-party plugins guide: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    if (STALE_STABLE_COMPATIBILITY_LINK_RE.test(raw)) {
      errors.push(`Found cross-channel Stable link "/docs/use/compatibility" in ${rel}`);
    }
    if (textureAtlasFullEverywhere && STALE_BITMASK_RECT_FALLBACK_RE.test(raw)) {
      errors.push(`Found stale Bitmask Nesting rectangle-packing fallback claim in ${rel}`);
    }

    const documentedFloors = new Map();
    let parsedRows = 0;
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(API_FLOOR_ROW_RE);
      if (!match) continue;
      parsedRows += 1;
      const floor = match[1].trim();
      const pluginsCell = match[2];
      const dirs = [...pluginsCell.matchAll(PLUGIN_DIR_TOKEN_RE)].map((m) => m[1]);
      if (dirs.length === 0) {
        errors.push(`Empty turboismApi floor row "${floor}" in ${rel}`);
        continue;
      }
      for (const dir of dirs) {
        if (documentedFloors.has(dir)) {
          errors.push(`Duplicate plugin directory "${dir}" in turboismApi table of ${rel}`);
          continue;
        }
        documentedFloors.set(dir, floor);
      }
    }

    if (parsedRows === 0) {
      errors.push(`Missing Minimum Turboism API table rows in ${rel}`);
      continue;
    }

    for (const [dir, expectedFloor] of expectedFloors) {
      const documentedFloor = documentedFloors.get(dir);
      if (!documentedFloor) {
        errors.push(`Missing bundled plugin "${dir}" (expected ${expectedFloor}) in ${rel}`);
      } else if (documentedFloor !== expectedFloor) {
        errors.push(
          `Mismatched turboismApi floor for "${dir}" in ${rel}: documented ${documentedFloor}, expected ${expectedFloor}`,
        );
      }
    }
    for (const [dir, documentedFloor] of documentedFloors) {
      if (!expectedFloors.has(dir)) {
        errors.push(
          `Unexpected or non-bundled plugin "${dir}" (${documentedFloor}) in turboismApi table of ${rel}`,
        );
      }
    }
  }

  const staleMatrixChecks = [];
  if (isCapabilityGroupFullOn(betaData, "autobackup", "5.0.x")) {
    staleMatrixChecks.push({
      label: "stale 5.0.x missing auto-backup claim",
      pattern:
        /5\.0\.x[^\n]*(?:no\s+auto-backup|无自动备份|自動バックアップ[^\n]*ない|자동\s*백업[^\n]*없음)|getDocumentUID/i,
    });
  }
  if (isCapabilityGroupFullOn(betaData, "protected-export", "5.0.x")) {
    staleMatrixChecks.push({
      label: "stale 5.0.x missing protected-export claim",
      pattern:
        /5\.0\.x[^\n]*(?:protected\s+export|受保护导出|保護付きエクスポート|보호된\s*내보내기)|cubism\.protected-export\.orchestration/i,
    });
  }
  const editApiCap = getRestrictedCapability(
    betaData,
    "cubism.integration.edit-api-bridge.dispatch",
  );
  if (editApiCap?.introducedIn === "5.1.00") {
    staleMatrixChecks.push({
      label: "stale 5.1.02+ edit-api-bridge claim",
      pattern: /\b5\.1\.02\b/,
    });
  }
  if (
    isCapabilityGroupFullOn(betaData, "animation", "5.0.x") &&
    isCapabilityGroupFullOn(betaData, "animation", "5.1.x")
  ) {
    staleMatrixChecks.push({
      label: "stale 5.2.00+ animation timeline write/eval claim",
      pattern:
        /cubism\.editor-model\.animation-timeline\.write|cubism\.editor-model\.animation-eval/,
    });
  }
  if (
    isCapabilityGroupFullOn(betaData, "modeling-tool", "5.0.x") &&
    isCapabilityGroupFullOn(betaData, "modeling-tool", "5.1.x")
  ) {
    staleMatrixChecks.push({
      label: "stale 5.2.00+ selection-brush claim",
      pattern: /cubism\.modeling-tool\.selection-brush/,
    });
  }
  if (
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.0.x") &&
    isCapabilityGroupFullOn(betaData, "texture-atlas", "5.1.x")
  ) {
    staleMatrixChecks.push({
      label: "stale 5.2.00+ polygon texture-atlas claim",
      pattern: /\bTextureAtlasPolygonLayoutService\b/,
    });
  }
  if (
    isCapabilityGroupFullOn(betaData, "texture", "5.0.x") &&
    isCapabilityGroupFullOn(betaData, "texture", "5.1.x")
  ) {
    staleMatrixChecks.push({
      label: "stale 5.2.00+ PSD raw-image claim",
      pattern: /\bexportRawImagePsd\b|\breplaceRawImagePsd\b/,
    });
  }

  for (const overlayPath of localizedGuidePaths(
    betaOverlayRoot,
    join("reference", "compatibility-matrix"),
    requiredLocales,
  )) {
    const rel = relative(betaOverlayRoot, overlayPath).replaceAll("\\", "/");
    if (!existsSync(overlayPath)) {
      errors.push(`Missing Beta compatibility-matrix overlay: ${rel}`);
    }
  }

  for (const filePath of localizedGuidePaths(
    contentRoot,
    join("reference", "compatibility-matrix"),
    requiredLocales,
  )) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing Beta compatibility-matrix page: ${rel}`);
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    for (const { label, pattern } of staleMatrixChecks) {
      if (pattern.test(raw)) {
        errors.push(`Found ${label} in ${rel}`);
      }
    }
  }

  for (const baseName of BETA_PYTHON_PREFLIGHT_DOCS) {
    for (const filePath of localizedGuidePaths(contentRoot, baseName, requiredLocales)) {
      const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
      if (!existsSync(filePath)) {
        errors.push(`Missing Beta Python preflight guide: ${rel}`);
        continue;
      }
      const raw = readFileSync(filePath, "utf8");
      for (const token of BETA_PYTHON_PREFLIGHT_TOKENS) {
        if (!raw.includes(token)) {
          errors.push(`Missing required Python preflight term "${token}" in ${rel}`);
        }
      }
    }
  }

  return errors;
}

const ERROR_CODES_FORMAT = "turboism-docs.error-codes/v1";
const ERROR_CODES_GROUP_HEADING_PATTERN = /^##\s+.+\[#([a-z0-9-]+)\]\s*$/;

function defaultErrorCodesManifestPath(repoRoot, channel) {
  return join(repoRoot, "lib", "error-codes", `data-${channel}.json`);
}

function splitMarkdownTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return null;
  const cells = [];
  let current = "";
  let escaped = false;
  for (let i = 1; i < trimmed.length - 1; i++) {
    const ch = trimmed[i];
    if (escaped) {
      current += ch;
      escaped = false;
    } else if (ch === "\\") {
      current += ch;
      escaped = true;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Verifies that every runtime error code and installer exit code in the channel-specific
 * `lib/error-codes/data-<channel>.json` manifest matches `docs-channels.json`'s release tag,
 * is documented with a stable anchor ID and non-empty recovery steps across all locales of
 * `reference/error-codes`, and contains zero cross-channel leaked codes or inactive groups.
 */
export function checkErrorCodesDocs(
  repoRoot,
  contentRoot,
  manifestPath = undefined,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
  options = {},
) {
  const errors = [];
  const normalizedContentRoot = contentRoot.replaceAll("\\", "/");
  const channel = options.channel ?? (normalizedContentRoot.includes("/beta") ? "beta" : "stable");
  const resolvedManifestPath = manifestPath ?? defaultErrorCodesManifestPath(repoRoot, channel);

  if (!existsSync(resolvedManifestPath)) {
    return [`Missing error codes catalog manifest: ${relative(repoRoot, resolvedManifestPath)}`];
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(resolvedManifestPath, "utf8"));
  } catch (error) {
    return [
      `Invalid error codes catalog JSON at ${relative(repoRoot, resolvedManifestPath)}: ${error.message}`,
    ];
  }

  if (manifest.format !== ERROR_CODES_FORMAT) {
    errors.push(`Unexpected error codes catalog format: ${manifest.format}`);
  }
  if (manifest.channel !== channel) {
    errors.push(
      `Error codes catalog channel mismatch: expected "${channel}", got "${manifest.channel ?? "missing"}"`,
    );
  }
  if (
    !manifest.sourceRef ||
    typeof manifest.sourceRef !== "string" ||
    !manifest.sourceRef.startsWith("v")
  ) {
    errors.push(
      `Error codes catalog for "${channel}" must be locked to a release tag sourceRef (got "${manifest.sourceRef ?? "missing"}")`,
    );
  } else {
    let channelManifest = options.channelManifest ?? null;
    if (!channelManifest) {
      const channelManifestPath = join(repoRoot, CHANNEL_MANIFEST_FILE);
      if (existsSync(channelManifestPath)) {
        try {
          channelManifest = JSON.parse(readFileSync(channelManifestPath, "utf8"));
        } catch {
          channelManifest = null;
        }
      }
    }
    const expectedVersion = channelManifest?.channels?.[channel]?.version;
    if (expectedVersion) {
      const expectedRef = `v${expectedVersion}`;
      if (manifest.sourceRef !== expectedRef) {
        errors.push(
          `Error codes catalog sourceRef "${manifest.sourceRef}" does not match ${channel} channel release tag "${expectedRef}"`,
        );
      }
    }
  }

  if (!manifest.sourceCommit || !/^[0-9a-f]{7,40}$/i.test(String(manifest.sourceCommit))) {
    errors.push(`Error codes catalog for "${channel}" is missing a valid sourceCommit`);
  }
  if (!manifest.sourceCommitFull || !/^[0-9a-f]{40}$/i.test(String(manifest.sourceCommitFull))) {
    errors.push(`Error codes catalog for "${channel}" is missing a valid sourceCommitFull`);
  }

  const runtimeCodes = Array.isArray(manifest.runtimeErrorCodes) ? manifest.runtimeErrorCodes : [];
  const exitCodes = Array.isArray(manifest.installerExitCodes) ? manifest.installerExitCodes : [];
  const activeGroups = new Set(Array.isArray(manifest.groups) ? manifest.groups : []);
  if (runtimeCodes.length === 0) {
    errors.push("Error codes catalog must define non-empty runtimeErrorCodes");
  }
  if (exitCodes.length === 0) {
    errors.push("Error codes catalog must define non-empty installerExitCodes");
  }

  const expectedAnchors = new Set([
    ...exitCodes.map((entry) => entry.anchor),
    ...runtimeCodes.map((entry) => entry.anchor),
  ]);

  const pagePaths = localizedGuidePaths(
    contentRoot,
    join("reference", "error-codes"),
    requiredLocales,
  );

  for (const filePath of pagePaths) {
    const rel = relative(contentRoot, filePath).replaceAll("\\", "/");
    if (!existsSync(filePath)) {
      errors.push(`Missing error codes reference page: ${rel}`);
      continue;
    }

    const raw = readFileSync(filePath, "utf8");
    const lines = raw.split(/\r?\n/);

    /** @type {Map<string, string[]>} */
    const rowsByAnchor = new Map();
    for (const line of lines) {
      const headingMatch = line.match(ERROR_CODES_GROUP_HEADING_PATTERN);
      if (headingMatch && activeGroups.size > 0 && !activeGroups.has(headingMatch[1])) {
        errors.push(
          `Unexpected error code group "#${headingMatch[1]}" not active in ${channel} manifest (${manifest.sourceRef}) in ${rel}`,
        );
      }

      const cells = splitMarkdownTableRow(line);
      if (!cells || cells.length < 5) continue;
      const anchorMatch = cells[0].match(/id="([^"]+)"/);
      if (anchorMatch) {
        rowsByAnchor.set(anchorMatch[1], cells);
      }
    }

    for (const entry of exitCodes) {
      const cells = rowsByAnchor.get(entry.anchor);
      if (!cells || !cells[0].includes(`\`${entry.code}\``)) {
        errors.push(`Missing installer exit code "${entry.code}" (${entry.anchor}) in ${rel}`);
        continue;
      }
      // Columns: Exit Code | Source | Trigger | Blocking | Recovery | Guide
      const triggerCell = cells[2] ?? "";
      const recoveryCell = cells[4] ?? "";
      if (!triggerCell) {
        errors.push(`Empty trigger description for installer exit code "${entry.code}" in ${rel}`);
      }
      if (!recoveryCell) {
        errors.push(`Empty recovery steps for installer exit code "${entry.code}" in ${rel}`);
      }
    }

    for (const entry of runtimeCodes) {
      const cells = rowsByAnchor.get(entry.anchor);
      if (!cells || !cells[0].includes(`\`${entry.code}\``)) {
        errors.push(`Missing runtime error code "${entry.code}" (${entry.anchor}) in ${rel}`);
        continue;
      }
      // Columns: Error Code | Trigger | Blocking | Recovery | Guide
      const triggerCell = cells[1] ?? "";
      const recoveryCell = cells[3] ?? "";
      if (!triggerCell) {
        errors.push(`Empty trigger description for runtime error code "${entry.code}" in ${rel}`);
      }
      if (!recoveryCell) {
        errors.push(`Empty recovery steps for runtime error code "${entry.code}" in ${rel}`);
      }
    }

    for (const [anchor] of rowsByAnchor.entries()) {
      if (!expectedAnchors.has(anchor)) {
        errors.push(
          `Unexpected error code anchor "${anchor}" not in ${channel} manifest (${manifest.sourceRef}) in ${rel}`,
        );
      }
    }
  }

  return errors;
}

const FORBIDDEN_MAC_CMD_SHORTCUT_PATTERN = /\bCmd\s*\+\s*(?:Option\s*\+\s*M|K)\b/i;
const UNRELEASED_SHORTCUT_PROSE_PATTERNS = [
  { label: "Alt+K / Option+K", pattern: /\b(?:Alt|Option)\s*\+\s*K\b/i },
  { label: "@ query prefix", pattern: /`@`/ },
];
const STABLE_FORBIDDEN_SHORTCUT_PROSE_PATTERNS = [
  {
    label: "Beta-only Physics preview scope",
    pattern: /Physics preview|物理预览|物理プレビュー|물리 미리 보기/i,
  },
  {
    label: "Beta-only Physics GIF Recorder",
    pattern: /Physics GIF Recorder|physics-gif-recorder|\bF7\b|\bF8\b|\bF9\b/i,
  },
];
const UNRELEASED_MAIN_SHORTCUT_IDS = new Set([
  "command-palette-entities",
  "command-palette-configure-shortcut",
  "shell-settings-search",
  "acp-rename-session",
]);

/**
 * Verifies static keyboard shortcuts invariants across MDX content and the
 * `lib/keyboard-shortcuts-data.mjs` dataset (runs offline without upstream source).
 */
export function checkKeyboardShortcutsDocs(
  repoRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
  entries = KEYBOARD_SHORTCUT_ENTRIES,
) {
  const errors = [];

  for (const channelDir of ["stable", "beta"]) {
    const contentRoot = join(repoRoot, "content", "docs", channelDir);
    if (!existsSync(contentRoot)) continue;

    for (const filePath of walkFiles(contentRoot)) {
      if (!filePath.endsWith(".mdx")) continue;
      const rel = relative(repoRoot, filePath).replaceAll("\\", "/");
      const raw = readFileSync(filePath, "utf8");
      if (FORBIDDEN_MAC_CMD_SHORTCUT_PATTERN.test(raw)) {
        errors.push(
          `Forbidden macOS Cmd shortcut mislabeling (use literal Ctrl per KeyStrokeCodec) in ${rel}`,
        );
      }
    }

    const shortcutPages = localizedGuidePaths(
      contentRoot,
      join("reference", "keyboard-shortcuts"),
      requiredLocales,
    );
    for (const pagePath of shortcutPages) {
      if (!existsSync(pagePath)) continue;
      const rel = relative(repoRoot, pagePath).replaceAll("\\", "/");
      const raw = readFileSync(pagePath, "utf8");
      for (const { label, pattern } of UNRELEASED_SHORTCUT_PROSE_PATTERNS) {
        if (pattern.test(raw)) {
          errors.push(`Unreleased shortcut reference (${label}) found in ${rel}`);
        }
      }
      if (channelDir === "stable") {
        for (const { label, pattern } of STABLE_FORBIDDEN_SHORTCUT_PROSE_PATTERNS) {
          if (pattern.test(raw)) {
            errors.push(`Beta-only shortcut reference (${label}) leaked into Stable page ${rel}`);
          }
        }
      }
    }
  }

  for (const entry of entries) {
    if (UNRELEASED_MAIN_SHORTCUT_IDS.has(entry.id)) {
      errors.push(`Unreleased main-only shortcut entry "${entry.id}" must not be published`);
    }
    if (!Array.isArray(entry.channels) || entry.channels.length === 0) {
      errors.push(`Shortcut entry "${entry.id}" must declare non-empty channels metadata`);
    }
    if (
      !entry.source ||
      !Array.isArray(entry.source.pluginDirs) ||
      !entry.source.file ||
      !entry.source.symbol
    ) {
      errors.push(`Shortcut entry "${entry.id}" is missing required source provenance metadata`);
    }
    const hasWinCtrl = entry.keys.winLinux.some((combo) => combo.includes("Ctrl"));
    const hasMacCmd = entry.keys.mac.some((combo) => combo.includes("Cmd"));
    if (hasWinCtrl && hasMacCmd) {
      errors.push(
        `Shortcut entry "${entry.id}" maps Ctrl to Cmd on macOS, contradicting literal KeyStrokeCodec semantics`,
      );
    }
  }

  return errors;
}
