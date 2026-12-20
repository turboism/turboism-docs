import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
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
const GENERATED_API_DIR = join("content", "docs", "reference");
const GENERATED_API_BASE = "generated-api";
const STYLE_SDK_API_SCRIPT = "scripts/style-sdk-api.mjs";
const STYLE_SDK_FONTS_SCRIPT = "scripts/style-sdk-fonts.mjs";
const BASE_PATH_DECLARATION = /basePath\s*:\s*["']\/docs["']/;
const LEGACY_LANG_REDIRECT_PATTERN = /source\s*:\s*["']\/:lang\(([^)]+)\)(?:\/docs)?(?:\/:path\*)?["']/g;
const META_LINK_ENTRY = /^\[[^\]]*\]\(([^)]+)\)$/;
const META_SEPARATOR_ENTRY = /^---.*---$/;
const JS_IMPORT_SPECIFIER =
  /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*|import\s*\(\s*)["']([^"']+)["']/g;
const CSS_IMPORT_SPECIFIER = /@import\s+(?:url\(\s*)?["']([^"']+)["']/g;
const REMOTE_URL_PATTERN = /^https?:\/\//i;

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
export function checkLocaleParity(
  contentRoot,
  requiredLocales = DEFAULT_REQUIRED_LOCALES,
) {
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
  const normalized = pattern.source
    .replaceAll("\\.", ".")
    .replaceAll("\\/", "/");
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
  const generatedApiPages = [
    join(repoRoot, GENERATED_API_DIR, `${GENERATED_API_BASE}.mdx`),
    ...requiredLocales.map((locale) =>
      join(repoRoot, GENERATED_API_DIR, `${GENERATED_API_BASE}.${locale}.mdx`),
    ),
  ];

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
export function checkRepoConfigInvariants(
  repoRoot,
  allLocales = ALL_LOCALES,
) {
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
  }

  return errors;
}
