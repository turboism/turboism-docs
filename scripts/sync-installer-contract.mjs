import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputPath = join(docsRoot, "lib", "installer-contract", "data.json");

const NSIS_REL_PATH = join("packaging", "windows-installer", "installer.nsi");
const LAUNCHER_REL_PATH = join("packaging", "windows-installer", "launch-cubism-turboism.ps1");
const CONFIGURE_REL_PATH = join("packaging", "windows-installer", "configure_turboism.ps1");
const LAUNCH_COMMON_REL_PATH = join("packaging", "windows-installer", "cubism-launch-common.ps1");

function resolveSourceRoot(sourceArgument) {
  const conventionalCandidates = ["/opt/dev/projects/turboism"];
  let current = docsRoot;
  while (true) {
    conventionalCandidates.push(
      join(current, "Turboism"),
      join(current, "turboism"),
      resolve(current, "..", "Turboism"),
      resolve(current, "..", "turboism"),
    );
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  const candidates = [
    sourceArgument,
    process.env.TURBOISM_SOURCE_ROOT,
    ...conventionalCandidates,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (
      existsSync(join(resolved, NSIS_REL_PATH)) &&
      existsSync(join(resolved, LAUNCHER_REL_PATH)) &&
      existsSync(join(resolved, CONFIGURE_REL_PATH)) &&
      existsSync(join(resolved, LAUNCH_COMMON_REL_PATH))
    ) {
      return resolved;
    }
  }

  throw new Error(
    `Turboism source repository with ${NSIS_REL_PATH}, ${LAUNCHER_REL_PATH}, ${CONFIGURE_REL_PATH}, and ${LAUNCH_COMMON_REL_PATH} not found. Pass its directory or set TURBOISM_SOURCE_ROOT.`,
  );
}

function readGitCommit(sourceRoot) {
  const full = execFileSync("git", ["-C", sourceRoot, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const short = execFileSync("git", ["-C", sourceRoot, "rev-parse", "--short=9", "HEAD"], {
    encoding: "utf8",
  }).trim();
  return { short, full };
}

export function parseInstallerNsi(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  const wizardPages = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const muiMatch = line.match(/^!insertmacro\s+(MUI_PAGE_[A-Z0-9_]+)(?:\s+(.+))?$/);
    if (muiMatch) {
      const kind = muiMatch[1];
      const arg = muiMatch[2]?.trim() ?? null;
      const id =
        kind === "MUI_PAGE_LICENSE" && arg?.includes("EulaFile")
          ? "MUI_PAGE_LICENSE_EULA"
          : kind === "MUI_PAGE_LICENSE"
            ? "MUI_PAGE_LICENSE_AGPL"
            : kind;
      wizardPages.push({ id, kind, ...(arg ? { argument: arg } : {}) });
      continue;
    }

    const customMatch = line.match(/^Page\s+custom\s+([A-Za-z0-9_]+)(?:\s+([A-Za-z0-9_]+))?$/);
    if (customMatch) {
      wizardPages.push({
        id: customMatch[1],
        kind: "CUSTOM",
        createFunction: customMatch[1],
        ...(customMatch[2] ? { leaveFunction: customMatch[2] } : {}),
      });
    }
  }

  const hasPluginSelectionPage = wizardPages.some((page) => page.id === "PluginSelectionCreate");
  const hasGraalVmWizardPage = wizardPages.some((page) => /graal/i.test(page.id));

  const disabledPluginsMatch = normalized.match(/-DisabledPluginIdsFile\s+"[^"]*\\([^"\\]+)"/);
  const disabledPluginsFile = disabledPluginsMatch?.[1] ?? null;

  const finishBodyEnMatch = normalized.match(
    /^LangString\s+FinishBodyText\s+\$\{LANG_ENGLISH\}\s+"([^"]+)"/m,
  );
  const finishBodyEn = finishBodyEnMatch?.[1] ?? "";
  const graalGuidanceMatch = finishBodyEn.match(/(Turboism Settings\s*>\s*Performance)/);
  const finishGraalGuidancePath = graalGuidanceMatch?.[1] ?? null;

  const checkCubismSectionMatch = normalized.match(
    /Section\s+"-CheckCubismClosed"\s+SecCheckCubismClosed([\s\S]*?)SectionEnd/,
  );
  const checkCubismBody = checkCubismSectionMatch?.[1] ?? "";
  const cancelExitCodeMatch = checkCubismBody.match(/SetErrorLevel\s+(\d+)/);
  const processQueryMatch = checkCubismBody.match(/\b(Win32_Process)\b/);

  const uninstallSectionMatch = normalized.match(/Section\s+"Uninstall"([\s\S]*?)SectionEnd/);
  const uninstallBody = uninstallSectionMatch?.[1] ?? "";
  const abortsOnNonZeroCleanup = /\$\{If\}\s+\$0\s*!=\s*0[\s\S]*?\bAbort\b/.test(uninstallBody);
  const stateFileAbortMatch = uninstallBody.match(
    /\$\{If\}\s+\$\{FileExists\}\s+"\$INSTDIR\\([^"]+)"[\s\S]*?\bAbort\b/,
  );

  const batAttentionDefineMatch = normalized.match(
    /^!define\s+BAT_INTEGRATION_ATTENTION_EXIT_CODE\s+(\d+)\b/m,
  );
  const batAttentionExitCode = batAttentionDefineMatch
    ? Number.parseInt(batAttentionDefineMatch[1], 10)
    : null;
  const batAttentionBranchMatch = normalized.match(
    /\$\{ElseIf\}\s+\$0\s*==\s*\$\{BAT_INTEGRATION_ATTENTION_EXIT_CODE\}([\s\S]*?)\$\{(?:ElseIf|Else|EndIf)\}/,
  );
  const batAttentionDoesNotFailInstall =
    Boolean(batAttentionBranchMatch) && !/\bSetErrorLevel\b/.test(batAttentionBranchMatch[1]);

  return {
    wizardPages,
    hasPluginSelectionPage,
    hasGraalVmWizardPage,
    disabledPluginsFile,
    finishGraalGuidancePath,
    processLock: {
      section: checkCubismSectionMatch ? "SecCheckCubismClosed" : null,
      processQuery: processQueryMatch?.[1] ?? null,
      cancelExitCode: cancelExitCodeMatch ? Number.parseInt(cancelExitCodeMatch[1], 10) : null,
    },
    uninstallAbort: {
      abortsOnNonZeroCleanup,
      abortsIfStateFileRemains: Boolean(stateFileAbortMatch),
      stateFile: stateFileAbortMatch?.[1] ?? null,
    },
    batAttentionExitCode,
    batAttentionDoesNotFailInstall,
  };
}

export function parseConfigureTurboism(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const attentionExitCodeMatch = normalized.match(
    /\$script:BatIntegrationAttentionExitCode\s*=\s*(\d+)\b/,
  );
  return {
    attentionExitCode: attentionExitCodeMatch
      ? Number.parseInt(attentionExitCodeMatch[1], 10)
      : null,
  };
}

export function parseCubismLaunchCommon(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const beginMatch = normalized.match(/'(rem TURBOISM MANAGED BEGIN)'/);
  const endMatch = normalized.match(/'(rem TURBOISM MANAGED END)'/);
  const restoreFunctionMatch = normalized.match(
    /^function\s+(Restore-CubismBatIntegrations)\b([\s\S]*?)^\}/m,
  );
  const restoreBody = restoreFunctionMatch?.[2] ?? "";
  const blockScopedUninstall =
    Boolean(restoreFunctionMatch) &&
    /\bGet-CubismManagedBatParts\b/.test(restoreBody) &&
    /only the Turboism block was removed/i.test(restoreBody);

  return {
    restoreFunction: restoreFunctionMatch?.[1] ?? null,
    managedBlockBegin: beginMatch?.[1] ?? null,
    managedBlockEnd: endMatch?.[1] ?? null,
    blockScopedUninstall,
  };
}

export function parseLauncherParameters(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const paramMatch = normalized.match(/\bparam\s*\(([\s\S]*?)\n\)/);
  if (!paramMatch) {
    throw new Error("Could not locate param(...) block in launch-cubism-turboism.ps1");
  }

  const lines = paramMatch[1].split("\n");
  const parameters = [];
  let pendingAliases = [];
  let pendingValidateSet = null;
  let pendingRemainingArguments = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const aliasMatch = line.match(/^\[Alias\(([^)]+)\)\]$/);
    if (aliasMatch) {
      pendingAliases.push(...[...aliasMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
      continue;
    }

    const validateSetMatch = line.match(/^\[ValidateSet\(([^)]+)\)\]$/);
    if (validateSetMatch) {
      pendingValidateSet = [...validateSetMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      continue;
    }

    if (/^\[Parameter\([^\]]*ValueFromRemainingArguments\s*=\s*\$true/i.test(line)) {
      pendingRemainingArguments = true;
      continue;
    }

    const declMatch = line.match(/^\[([A-Za-z0-9_\[\]]+)\]\$([A-Za-z0-9_]+)(?:\s*=\s*([^,]+))?,?$/);
    if (declMatch) {
      const [, type, name, rawDefault] = declMatch;
      const entry = {
        name,
        type,
      };
      if (pendingAliases.length > 0) {
        entry.aliases = pendingAliases;
      }
      if (pendingValidateSet) {
        entry.validateSet = pendingValidateSet;
      }
      if (pendingRemainingArguments) {
        entry.remainingArguments = true;
      }
      if (rawDefault !== undefined) {
        const trimmed = rawDefault.trim();
        if (trimmed === '""') entry.defaultValue = "";
        else if (trimmed === "@()") entry.defaultValue = [];
        else if (/^"[^"]*"$/.test(trimmed)) entry.defaultValue = trimmed.slice(1, -1);
        else entry.defaultValue = trimmed;
      }
      parameters.push(entry);
      pendingAliases = [];
      pendingValidateSet = null;
      pendingRemainingArguments = false;
    }
  }

  return parameters;
}

export function buildInstallerContractData(sourceRoot) {
  const nsiPath = join(sourceRoot, NSIS_REL_PATH);
  const launcherPath = join(sourceRoot, LAUNCHER_REL_PATH);
  const configurePath = join(sourceRoot, CONFIGURE_REL_PATH);
  const launchCommonPath = join(sourceRoot, LAUNCH_COMMON_REL_PATH);

  const nsiSource = readFileSync(nsiPath, "utf8");
  const launcherSource = readFileSync(launcherPath, "utf8");
  const configureSource = readFileSync(configurePath, "utf8");
  const launchCommonSource = readFileSync(launchCommonPath, "utf8");
  const { short: sourceCommit, full: sourceCommitFull } = readGitCommit(sourceRoot);

  const nsi = parseInstallerNsi(nsiSource);
  const launcherParameters = parseLauncherParameters(launcherSource);
  const configure = parseConfigureTurboism(configureSource);
  const launchCommon = parseCubismLaunchCommon(launchCommonSource);

  if (
    nsi.batAttentionExitCode != null &&
    configure.attentionExitCode != null &&
    nsi.batAttentionExitCode !== configure.attentionExitCode
  ) {
    throw new Error(
      `BAT attention exit code mismatch: installer.nsi=${nsi.batAttentionExitCode}, configure_turboism.ps1=${configure.attentionExitCode}`,
    );
  }
  const attentionExitCode = nsi.batAttentionExitCode ?? configure.attentionExitCode;

  return {
    format: "turboism-docs.installer-contract/v1",
    sourceCommit,
    sourceCommitFull,
    sourceFiles: {
      nsis: "packaging/windows-installer/installer.nsi",
      launcher: "packaging/windows-installer/launch-cubism-turboism.ps1",
      configure: "packaging/windows-installer/configure_turboism.ps1",
      launchCommon: "packaging/windows-installer/cubism-launch-common.ps1",
    },
    wizardPages: nsi.wizardPages,
    hasPluginSelectionPage: nsi.hasPluginSelectionPage,
    hasGraalVmWizardPage: nsi.hasGraalVmWizardPage,
    disabledPluginsFile: nsi.disabledPluginsFile,
    finishGraalGuidancePath: nsi.finishGraalGuidancePath,
    processLock: nsi.processLock,
    uninstallAbort: nsi.uninstallAbort,
    batIntegration: {
      attentionExitCode,
      attentionDoesNotFailInstall: nsi.batAttentionDoesNotFailInstall,
      blockScopedUninstall: launchCommon.blockScopedUninstall,
      restoreFunction: launchCommon.restoreFunction,
      managedBlockBegin: launchCommon.managedBlockBegin,
      managedBlockEnd: launchCommon.managedBlockEnd,
    },
    launcherParameters,
  };
}

function main() {
  const args = process.argv.slice(2);
  let sourceArgument;
  let check = false;
  let outputPath = defaultOutputPath;

  for (const arg of args) {
    if (arg === "--check") {
      check = true;
    } else if (arg.startsWith("--source=")) {
      sourceArgument = arg.slice("--source=".length).trim();
    } else if (arg.startsWith("--output=")) {
      outputPath = resolve(arg.slice("--output=".length).trim());
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (sourceArgument === undefined) {
      sourceArgument = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  const sourceRoot = resolveSourceRoot(sourceArgument);
  const data = buildInstallerContractData(sourceRoot);
  const serialized = `${JSON.stringify(data, null, 2)}\n`;

  if (check) {
    if (!existsSync(outputPath)) {
      throw new Error(`Installer contract file is missing: ${outputPath}`);
    }
    const existing = readFileSync(outputPath, "utf8");
    if (existing !== serialized) {
      throw new Error(
        `Installer contract is out of date: ${outputPath}. Run 'node scripts/sync-installer-contract.mjs'.`,
      );
    }
    console.log(
      `OK: ${outputPath} matches Turboism ${data.sourceCommit} (${data.wizardPages.length} wizard pages, ${data.launcherParameters.length} launcher parameters).`,
    );
    return;
  }

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  console.log(
    `Wrote ${outputPath} from Turboism ${data.sourceCommit} (${data.wizardPages.length} wizard pages, ${data.launcherParameters.length} launcher parameters).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
