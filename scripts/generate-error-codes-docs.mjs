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
const CHANNELS = ["stable", "beta"];

export function defaultDataPathForChannel(channel, root = docsRoot) {
  return join(root, "lib", "error-codes", `data-${channel}.json`);
}

export function defaultReferenceDirForChannel(channel, root = docsRoot) {
  return join(root, "content", "docs", channel, "reference");
}

function escapeCell(text) {
  return String(text).replaceAll("|", "\\|").replace(/\r?\n/g, " ").trim();
}

function rewriteDocsLinksForChannel(text, channel) {
  if (channel !== "beta") {
    return text;
  }
  return String(text).replace(/\]\(\/docs(?!\/beta(?:\/|$))(\/[^)]+)\)/g, "](/docs/beta$1)");
}

function formatSourceLabel(sources) {
  return sources.map((src) => `\`${src.split("/").pop()}\``).join(", ");
}

function formatGuideLink(locale, guideKey, channel) {
  const guide = PAGE_METADATA[locale].guides[guideKey];
  if (!guide) {
    throw new Error(`Unknown guide key "${guideKey}" for locale "${locale}"`);
  }
  const href =
    channel === "beta" && guide.href.startsWith("/docs/") && !guide.href.startsWith("/docs/beta/")
      ? `/docs/beta${guide.href.slice("/docs".length)}`
      : guide.href;
  return `[${guide.label}](${href})`;
}

function formatDescription(template, runtimeCount, exitCount) {
  return template
    .replaceAll("{runtimeCount}", String(runtimeCount))
    .replaceAll("{exitCount}", String(exitCount));
}

export function renderErrorCodesMdx(data, locale, options = {}) {
  const page = PAGE_METADATA[locale];
  if (!page) {
    throw new Error(`Unsupported locale: ${locale}`);
  }
  const channel = options.channel ?? data.channel ?? "stable";
  const description = formatDescription(
    page.description,
    data.runtimeErrorCodes.length,
    data.installerExitCodes.length,
  );

  const lines = [
    "---",
    `title: ${page.title}`,
    `description: ${description}`,
    "---",
    "",
    page.intro,
    "",
    `> ${page.note}`,
    "",
    "<ErrorCodesInteractive>",
    "",
  ];

  // 1. Installer Exit Codes group
  if (data.installerExitCodes.length > 0) {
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
        throw new Error(
          `Missing catalog entry for installer exit code "${entry.code}" (${locale})`,
        );
      }
      const loc = meta[locale];
      const blocking = page.blockingLabels[meta.blocking];
      const codeCell = `<span id="${entry.anchor}" data-error-codes-anchor="${entry.anchor}" />\`${entry.code}\``;
      const trigger = rewriteDocsLinksForChannel(escapeCell(loc.trigger), channel);
      const recovery = rewriteDocsLinksForChannel(escapeCell(loc.recovery), channel);
      lines.push(
        `| ${codeCell} | ${formatSourceLabel(entry.sources)} | ${trigger} | ${blocking} | ${recovery} | ${formatGuideLink(locale, meta.guide, channel)} |`,
      );
    }
    lines.push("");
  }

  // 2. Runtime Error Code groups (skip any group with 0 entries)
  const runtimeGroups = data.groups.filter((id) => id !== "installer-exit-codes");
  for (const groupId of runtimeGroups) {
    const entries = data.runtimeErrorCodes.filter((item) => item.group === groupId);
    if (entries.length === 0) {
      continue;
    }
    const groupMeta = GROUP_METADATA[groupId]?.[locale];
    if (!groupMeta) {
      throw new Error(`Missing group metadata for "${groupId}" (${locale})`);
    }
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
      const codeCell = `<span id="${entry.anchor}" data-error-codes-anchor="${entry.anchor}" />\`${entry.code}\``;
      const trigger = rewriteDocsLinksForChannel(escapeCell(loc.trigger), channel);
      const recovery = rewriteDocsLinksForChannel(escapeCell(loc.recovery), channel);
      lines.push(
        `| ${codeCell} | ${trigger} | ${blocking} | ${recovery} | ${formatGuideLink(locale, meta.guide, channel)} |`,
      );
    }
    lines.push("");
  }

  lines.push("</ErrorCodesInteractive>");

  return `${lines.join("\n").trimEnd()}\n`;
}

function generateChannel({ channel, dataPath, outDir }) {
  if (!existsSync(dataPath)) {
    throw new Error(
      `Missing error codes data file: ${dataPath}. Run 'node scripts/sync-error-codes.mjs --channel=${channel}'.`,
    );
  }
  const data = JSON.parse(readFileSync(dataPath, "utf8"));
  mkdirSync(outDir, { recursive: true });

  for (const locale of LOCALES) {
    const fileName = locale === "en" ? "error-codes.mdx" : `error-codes.${locale}.mdx`;
    const filePath = join(outDir, fileName);
    const mdx = renderErrorCodesMdx(data, locale, { channel });
    writeFileSync(filePath, mdx, "utf8");
    console.log(`Wrote ${filePath}`);
  }
}

function main() {
  const args = process.argv.slice(2);
  let channelArg = "all";
  let dataOverride;
  let outDirOverride;

  for (const arg of args) {
    if (arg.startsWith("--channel=")) {
      channelArg = arg.slice("--channel=".length).trim();
    } else if (arg.startsWith("--data=")) {
      dataOverride = resolve(arg.slice("--data=".length).trim());
    } else if (arg.startsWith("--out-dir=")) {
      outDirOverride = resolve(arg.slice("--out-dir=".length).trim());
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  const targetChannels =
    channelArg === "all"
      ? CHANNELS
      : CHANNELS.includes(channelArg)
        ? [channelArg]
        : (() => {
            throw new Error(
              `Invalid --channel value "${channelArg}". Expected stable, beta, or all.`,
            );
          })();

  if (targetChannels.length > 1 && (dataOverride || outDirOverride)) {
    throw new Error("--data and --out-dir require a single --channel=stable or --channel=beta.");
  }

  for (const channel of targetChannels) {
    generateChannel({
      channel,
      dataPath: dataOverride ?? defaultDataPathForChannel(channel, docsRoot),
      outDir: outDirOverride ?? defaultReferenceDirForChannel(channel, docsRoot),
    });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
