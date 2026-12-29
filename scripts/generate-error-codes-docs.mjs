import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GROUP_METADATA,
  INSTALLER_EXIT_CODE_CATALOG,
  LOCALES,
  PAGE_METADATA,
  RUNTIME_ERROR_CODE_CATALOG,
} from "../lib/error-codes/catalog.mjs";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultDataPath = join(docsRoot, "lib", "error-codes", "data.json");
const defaultReferenceDir = join(docsRoot, "content", "docs", "stable", "reference");

function escapeCell(text) {
  return String(text).replaceAll("|", "\\|").replace(/\r?\n/g, " ").trim();
}

function formatSourceLabel(sources) {
  return sources.map((src) => `\`${src.split("/").pop()}\``).join(", ");
}

function formatGuideLink(locale, guideKey) {
  const guide = PAGE_METADATA[locale].guides[guideKey];
  if (!guide) {
    throw new Error(`Unknown guide key "${guideKey}" for locale "${locale}"`);
  }
  return `[${guide.label}](${guide.href})`;
}

export function renderErrorCodesMdx(data, locale) {
  const page = PAGE_METADATA[locale];
  if (!page) {
    throw new Error(`Unsupported locale: ${locale}`);
  }

  const lines = [
    "---",
    `title: ${page.title}`,
    `description: ${page.description}`,
    "---",
    "",
    page.intro,
    "",
    `> ${page.note}`,
    "",
  ];

  // 1. Installer Exit Codes group
  const exitGroup = GROUP_METADATA["installer-exit-codes"][locale];
  lines.push(`## ${exitGroup.heading} [#installer-exit-codes]`, "");
  lines.push(exitGroup.summary, "");
  lines.push(
    `| ${page.columns.exitCode} | ${page.columns.source} | ${page.columns.trigger} | ${page.columns.blocking} | ${page.columns.recovery} | ${page.columns.guide} |`,
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");

  for (const entry of data.installerExitCodes) {
    const meta = INSTALLER_EXIT_CODE_CATALOG[entry.code];
    if (!meta || !meta[locale]) {
      throw new Error(`Missing catalog entry for installer exit code "${entry.code}" (${locale})`);
    }
    const loc = meta[locale];
    const blocking = page.blockingLabels[meta.blocking];
    const codeCell = `<span id="${entry.anchor}" />\`${entry.code}\``;
    lines.push(
      `| ${codeCell} | ${formatSourceLabel(entry.sources)} | ${escapeCell(loc.trigger)} | ${blocking} | ${escapeCell(loc.recovery)} | ${formatGuideLink(locale, meta.guide)} |`,
    );
  }
  lines.push("");

  // 2. Runtime Error Code groups
  const runtimeGroups = data.groups.filter((id) => id !== "installer-exit-codes");
  for (const groupId of runtimeGroups) {
    const groupMeta = GROUP_METADATA[groupId]?.[locale];
    if (!groupMeta) {
      throw new Error(`Missing group metadata for "${groupId}" (${locale})`);
    }
    const entries = data.runtimeErrorCodes.filter((item) => item.group === groupId);
    lines.push(`## ${groupMeta.heading} [#${groupId}]`, "");
    lines.push(groupMeta.summary, "");
    lines.push(
      `| ${page.columns.errorCode} | ${page.columns.trigger} | ${page.columns.blocking} | ${page.columns.recovery} | ${page.columns.guide} |`,
    );
    lines.push("| --- | --- | --- | --- | --- |");

    for (const entry of entries) {
      const meta = RUNTIME_ERROR_CODE_CATALOG[entry.code];
      if (!meta || !meta[locale]) {
        throw new Error(`Missing catalog entry for runtime error code "${entry.code}" (${locale})`);
      }
      const loc = meta[locale];
      const blocking = page.blockingLabels[meta.blocking];
      const codeCell = `<span id="${entry.anchor}" />\`${entry.code}\``;
      lines.push(
        `| ${codeCell} | ${escapeCell(loc.trigger)} | ${blocking} | ${escapeCell(loc.recovery)} | ${formatGuideLink(locale, meta.guide)} |`,
      );
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function main() {
  const args = process.argv.slice(2);
  let dataPath = defaultDataPath;
  let outDir = defaultReferenceDir;

  for (const arg of args) {
    if (arg.startsWith("--data=")) {
      dataPath = resolve(arg.slice("--data=".length).trim());
    } else if (arg.startsWith("--out-dir=")) {
      outDir = resolve(arg.slice("--out-dir=".length).trim());
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!existsSync(dataPath)) {
    throw new Error(
      `Missing error codes data file: ${dataPath}. Run 'node scripts/sync-error-codes.mjs'.`,
    );
  }
  const data = JSON.parse(readFileSync(dataPath, "utf8"));
  mkdirSync(outDir, { recursive: true });

  for (const locale of LOCALES) {
    const fileName = locale === "en" ? "error-codes.mdx" : `error-codes.${locale}.mdx`;
    const filePath = join(outDir, fileName);
    const mdx = renderErrorCodesMdx(data, locale);
    writeFileSync(filePath, mdx, "utf8");
    console.log(`Wrote ${filePath}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
