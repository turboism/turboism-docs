import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHANNEL_BETA, CHANNEL_STABLE } from "../lib/channel-routing.mjs";
import { KEYBOARD_SHORTCUT_ENTRIES } from "../lib/keyboard-shortcuts-data.mjs";
import {
  isUsableGitSourceRoot,
  parseRequiredOptionValue,
  resolveTurboismSourceRoot,
} from "./sync-source-helpers.mjs";

const DOCS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VALID_CHANNELS = [CHANNEL_STABLE, CHANNEL_BETA];
const KEYSTROKE_CODEC_REL = "runtime/src/main/java/dev/turboism/keybinding/KeyStrokeCodec.java";
const LITERAL_CTRL_PATTERN = /case\s+"CTRL"\s*,\s*"CONTROL"\s*->\s*InputEvent\.CTRL_DOWN_MASK\s*;/;

function readGitFileAtRef(sourceRoot, ref, relPath) {
  try {
    return execFileSync("git", ["-C", sourceRoot, "show", `${ref}:${relPath}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

function listGitPluginsAtRef(sourceRoot, ref) {
  try {
    const output = execFileSync(
      "git",
      ["-C", sourceRoot, "ls-tree", "--name-only", ref, "plugins/"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    return new Set(
      output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith("plugins/"))
        .map((line) => line.slice("plugins/".length)),
    );
  } catch {
    return null;
  }
}

function verifyGitRefExists(sourceRoot, ref) {
  try {
    execFileSync("git", ["-C", sourceRoot, "rev-parse", "--verify", `${ref}^{commit}`], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function normalizeWinLinuxLiteral(literal) {
  return literal
    .split("+")
    .map((part) => part.trim())
    .join("+");
}

function expectedMacFromLiteral(literal) {
  return literal
    .split("+")
    .map((part) => {
      const trimmed = part.trim();
      if (trimmed === "Alt") return "Option";
      return trimmed;
    })
    .join("+");
}

/**
 * Verifies keyboard shortcut entries against the locked Turboism release tags
 * declared in `docs-channels.json`.
 *
 * @param {{
 *   docsRoot?: string;
 *   sourceRoot: string;
 *   entries?: readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[];
 *   channels?: readonly string[];
 * }} options
 */
export function verifyKeyboardShortcutsAgainstSource({
  docsRoot = DOCS_ROOT,
  sourceRoot,
  entries = KEYBOARD_SHORTCUT_ENTRIES,
  channels = VALID_CHANNELS,
}) {
  const errors = [];
  const summary = [];

  if (!sourceRoot || !isUsableGitSourceRoot(sourceRoot)) {
    return {
      ok: false,
      errors: [`Invalid Turboism Git repository root: ${sourceRoot ?? "(unset)"}`],
      summary,
    };
  }

  const manifestPath = join(docsRoot, "docs-channels.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

  for (const channel of channels) {
    const channelConfig = manifest?.channels?.[channel];
    if (!channelConfig?.version) {
      errors.push(`Missing channel "${channel}" version in docs-channels.json`);
      continue;
    }

    const ref = `v${channelConfig.version}`;
    if (!verifyGitRefExists(sourceRoot, ref)) {
      errors.push(`[${channel}] Release tag "${ref}" does not exist in ${sourceRoot}`);
      continue;
    }

    const codecSource = readGitFileAtRef(sourceRoot, ref, KEYSTROKE_CODEC_REL);
    if (!codecSource) {
      errors.push(`[${channel}@${ref}] Missing ${KEYSTROKE_CODEC_REL}`);
      continue;
    }

    const usesLiteralCtrl = LITERAL_CTRL_PATTERN.test(codecSource);
    if (!usesLiteralCtrl) {
      errors.push(
        `[${channel}@${ref}] ${KEYSTROKE_CODEC_REL} no longer maps CTRL/CONTROL literally to InputEvent.CTRL_DOWN_MASK; review macOS shortcut documentation.`,
      );
    }

    const pluginDirsAtRef = listGitPluginsAtRef(sourceRoot, ref);
    if (!pluginDirsAtRef) {
      errors.push(`[${channel}@${ref}] Unable to list plugins/ directory at tag ${ref}`);
      continue;
    }

    const channelEntries = entries.filter(
      (entry) => Array.isArray(entry.channels) && entry.channels.includes(channel),
    );
    const fileCache = new Map();
    const readCachedFile = (relPath) => {
      if (!fileCache.has(relPath)) {
        fileCache.set(relPath, readGitFileAtRef(sourceRoot, ref, relPath));
      }
      return fileCache.get(relPath);
    };

    for (const entry of channelEntries) {
      const source = entry.source;
      if (!source || !source.file || !source.symbol || !Array.isArray(source.pluginDirs)) {
        errors.push(
          `[${channel}@${ref}] Entry "${entry.id}" is missing required source provenance metadata (pluginDirs, file, symbol).`,
        );
        continue;
      }

      for (const pluginDir of source.pluginDirs) {
        if (!pluginDirsAtRef.has(pluginDir)) {
          errors.push(
            `[${channel}@${ref}] Entry "${entry.id}" references plugin "${pluginDir}" which does not exist in plugins/ at ${ref}.`,
          );
        }
      }

      const fileContent = readCachedFile(source.file);
      if (fileContent === null) {
        errors.push(
          `[${channel}@${ref}] Entry "${entry.id}" references missing source file "${source.file}" at ${ref}.`,
        );
        continue;
      }

      if (source.defaultShortcutLiteral) {
        const quotedLiteral = `"${source.defaultShortcutLiteral}"`;
        if (!fileContent.includes(quotedLiteral)) {
          errors.push(
            `[${channel}@${ref}] Entry "${entry.id}" defaultShortcutLiteral ${quotedLiteral} not found in ${source.file}.`,
          );
        }

        const expectedWin = normalizeWinLinuxLiteral(source.defaultShortcutLiteral);
        const actualWin = entry.keys.winLinux.map((combo) => combo.join("+"));
        if (!actualWin.includes(expectedWin)) {
          errors.push(
            `[${channel}@${ref}] Entry "${entry.id}" winLinux keys (${actualWin.join(", ")}) do not match source literal "${expectedWin}".`,
          );
        }

        if (usesLiteralCtrl) {
          const expectedMac = expectedMacFromLiteral(source.defaultShortcutLiteral);
          const actualMac = entry.keys.mac.map((combo) => combo.join("+"));
          if (!actualMac.includes(expectedMac)) {
            errors.push(
              `[${channel}@${ref}] Entry "${entry.id}" mac keys (${actualMac.join(", ")}) do not match literal KeyStrokeCodec mapping "${expectedMac}" (source literal "${source.defaultShortcutLiteral}").`,
            );
          }
        }
      }

      if (source.keyStrokeToken && !fileContent.includes(source.keyStrokeToken)) {
        errors.push(
          `[${channel}@${ref}] Entry "${entry.id}" keyStrokeToken "${source.keyStrokeToken}" not found in ${source.file} at ${ref}.`,
        );
      }

      if (usesLiteralCtrl) {
        const hasWinCtrl = entry.keys.winLinux.some((combo) => combo.includes("Ctrl"));
        const hasMacCmd = entry.keys.mac.some((combo) => combo.includes("Cmd"));
        if (hasWinCtrl && hasMacCmd) {
          errors.push(
            `[${channel}@${ref}] Entry "${entry.id}" illegally maps Ctrl to Cmd on macOS while KeyStrokeCodec binds CTRL literally.`,
          );
        }
      }
    }

    summary.push({
      channel,
      ref,
      entryCount: channelEntries.length,
    });
  }

  return {
    ok: errors.length === 0,
    errors,
    summary,
  };
}

function parseArgs(argv) {
  let sourceArgument;
  let channelArg = "all";

  for (const arg of argv) {
    if (arg.startsWith("--source=")) {
      sourceArgument = parseRequiredOptionValue(arg, "--source");
    } else if (arg.startsWith("--channel=")) {
      channelArg = parseRequiredOptionValue(arg, "--channel");
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const channels =
    channelArg === "all"
      ? VALID_CHANNELS
      : VALID_CHANNELS.includes(channelArg)
        ? [channelArg]
        : (() => {
            throw new Error(
              `Invalid --channel value "${channelArg}". Expected stable, beta, or all.`,
            );
          })();

  return { sourceArgument, channels };
}

function main() {
  const { sourceArgument, channels } = parseArgs(process.argv.slice(2));
  const sourceRoot = resolveTurboismSourceRoot({
    sourceArgument,
    docsRoot: DOCS_ROOT,
    isValidRoot: isUsableGitSourceRoot,
  });

  const result = verifyKeyboardShortcutsAgainstSource({
    docsRoot: DOCS_ROOT,
    sourceRoot,
    channels,
  });

  if (!result.ok) {
    console.error("Keyboard shortcuts source verification failed:");
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  for (const item of result.summary) {
    console.log(
      `[ok] ${item.channel} (${item.ref}): verified ${item.entryCount} keyboard shortcut entries against ${sourceRoot}`,
    );
  }
}

const isMainModule = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  main();
}
