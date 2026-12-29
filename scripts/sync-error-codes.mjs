import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  readGitCommit,
  resolveTurboismSourceRoot,
  writeOrCheckJsonArtifact,
} from "./sync-source-helpers.mjs";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputPath = join(docsRoot, "lib", "error-codes", "data.json");

const SHELL_RESULT_LOCALIZER_REL = join(
  "runtime",
  "src",
  "main",
  "java",
  "dev",
  "turboism",
  "shell",
  "ShellResultLocalizer.java",
);
const KERNEL_REPORT_SNAPSHOT_FACTORY_REL = join(
  "runtime",
  "src",
  "main",
  "java",
  "dev",
  "turboism",
  "kernel",
  "KernelReportSnapshotFactory.java",
);
const COORDINATED_UPDATE_SERVICE_REL = join(
  "runtime",
  "src",
  "main",
  "java",
  "dev",
  "turboism",
  "pluginmanagement",
  "CoordinatedPluginUpdateService.java",
);
const PYTHON_PREFLIGHT_REL = join(
  "runtime",
  "src",
  "main",
  "java",
  "dev",
  "turboism",
  "script",
  "host",
  "PythonInterpreterPreflight.java",
);
const NSIS_REL = join("packaging", "windows-installer", "installer.nsi");
const CONFIGURE_REL = join("packaging", "windows-installer", "configure_turboism.ps1");

export const ERROR_CODE_GROUPS = [
  "installer-exit-codes",
  "startup-plugin-loading",
  "plugin-install-verification",
  "download-mirror-network",
  "pending-queue-recovery",
  "batch-operations-protection",
  "python-interpreter-preflight",
];

const RUNTIME_CODE_GROUP_MAP = new Map([
  // Startup & Plugin Loading (11)
  ["PLUGIN_DESCRIPTOR_MISSING", "startup-plugin-loading"],
  ["DUPLICATE_PLUGIN_ID", "startup-plugin-loading"],
  ["PLUGIN_RESERVED_ID", "startup-plugin-loading"],
  ["DEPENDENCY_FAILED", "startup-plugin-loading"],
  ["DEPENDENCY_LOAD_FAILED", "startup-plugin-loading"],
  ["TURBOISM_API_INCOMPATIBLE", "startup-plugin-loading"],
  ["PLUGIN_META_BAD_VERSION_RANGE", "startup-plugin-loading"],
  ["PLUGIN_DEPENDENCY_MISSING", "startup-plugin-loading"],
  ["PLUGIN_DEPENDENCY_INCOMPATIBLE", "startup-plugin-loading"],
  ["PLUGIN_INCOMPATIBLE", "startup-plugin-loading"],
  ["PLUGIN_RETIRED_ID", "startup-plugin-loading"],

  // Plugin Installation & Verification (17)
  ["PLUGIN_INSTALL_CANCELLED", "plugin-install-verification"],
  ["PLUGIN_INSTALL_FAILED", "plugin-install-verification"],
  ["PLUGIN_INSTALL_BUSY", "plugin-install-verification"],
  ["PLUGIN_STAGE_REJECTED", "plugin-install-verification"],
  ["PLUGIN_STAGE_FAILED", "plugin-install-verification"],
  ["PLUGIN_HOT_UPDATE_ROLLED_BACK", "plugin-install-verification"],
  ["PLUGIN_DOWNGRADE_NOT_ALLOWED", "plugin-install-verification"],
  ["PLUGIN_ARTIFACT_SIZE_MISMATCH", "plugin-install-verification"],
  ["PLUGIN_ARTIFACT_HASH_MISMATCH", "plugin-install-verification"],
  ["DESCRIPTOR_SHA256_MISMATCH", "plugin-install-verification"],
  ["PLUGIN_ID_MISMATCH", "plugin-install-verification"],
  ["PLUGIN_VERSION_MISMATCH", "plugin-install-verification"],
  ["PLUGIN_ZIP_EXTRACT_FAILED", "plugin-install-verification"],
  ["PLUGIN_ZIP_UNREADABLE", "plugin-install-verification"],
  ["PLUGIN_ZIP_TOO_LARGE", "plugin-install-verification"],
  ["PLUGIN_UNSUPPORTED_PACKAGE_FORMAT", "plugin-install-verification"],
  ["PYTHON_PLUGIN_ZIP_INVALID", "plugin-install-verification"],

  // Download & Mirror Network (12)
  ["PLUGIN_DOWNLOAD_CANCELLED", "download-mirror-network"],
  ["DOWNLOAD_CANCELLED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_RESPONSE_TIMEOUT", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_READ_TIMEOUT", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_DEADLINE_EXCEEDED", "download-mirror-network"],
  ["PLUGIN_MIRROR_UNAVAILABLE", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_HTTP_FAILED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_CONNECTION_FAILED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_READ_FAILED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_FAILED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_IO_FAILED", "download-mirror-network"],
  ["PLUGIN_DOWNLOAD_WRITE_FAILED", "download-mirror-network"],

  // Pending Queue & Recovery (9)
  ["PLUGIN_PENDING_REVIEW_REQUIRED", "pending-queue-recovery"],
  ["CONFLICT_PENDING_PLUGIN", "pending-queue-recovery"],
  ["PLUGIN_PENDING_RECOVERY_REQUIRED", "pending-queue-recovery"],
  ["PLUGIN_FRAMEWORK_RECOVERY_PENDING", "pending-queue-recovery"],
  ["PLUGIN_PENDING_CONFLICT", "pending-queue-recovery"],
  ["PLUGIN_PENDING_BUSY", "pending-queue-recovery"],
  ["PLUGIN_PENDING_UNAVAILABLE", "pending-queue-recovery"],
  ["PLUGIN_PENDING_WORKER_REQUIRED", "pending-queue-recovery"],
  ["PLUGIN_PENDING_EMPTY", "pending-queue-recovery"],

  // Batch Operations & Protection (8)
  ["PLUGIN_CORE_PROTECTED", "batch-operations-protection"],
  ["PLUGIN_NOT_INSTALLED", "batch-operations-protection"],
  ["PLUGIN_CONFIG_REJECTED", "batch-operations-protection"],
  ["PLUGIN_BATCH_PARTIAL_FAILED", "batch-operations-protection"],
  ["PLUGIN_BATCH_EMPTY", "batch-operations-protection"],
  ["PLUGIN_BATCH_UNINSTALL_FAILED", "batch-operations-protection"],
  ["PLUGIN_OPERATION_FAILED", "batch-operations-protection"],
  ["PLUGIN_OPERATION_REJECTED", "batch-operations-protection"],

  // Python Interpreter Preflight (3)
  ["PYTHON_RUNTIME_UNAVAILABLE", "python-interpreter-preflight"],
  ["PYTHON_VERSION_UNAVAILABLE", "python-interpreter-preflight"],
  ["PYTHON_VERSION_INCOMPATIBLE", "python-interpreter-preflight"],
]);

function isUsableErrorCodeSourceRoot(resolved) {
  return (
    existsSync(join(resolved, SHELL_RESULT_LOCALIZER_REL)) &&
    existsSync(join(resolved, KERNEL_REPORT_SNAPSHOT_FACTORY_REL)) &&
    existsSync(join(resolved, NSIS_REL)) &&
    existsSync(join(resolved, CONFIGURE_REL))
  );
}

function resolveSourceRoot(sourceArgument) {
  return resolveTurboismSourceRoot({
    sourceArgument,
    docsRoot,
    extraCandidates: [join(docsRoot, ".sdk-source")],
    isValidRoot: isUsableErrorCodeSourceRoot,
    notFoundMessage: `Turboism source repository with ${SHELL_RESULT_LOCALIZER_REL}, ${KERNEL_REPORT_SNAPSHOT_FACTORY_REL}, ${NSIS_REL}, and ${CONFIGURE_REL} not found. Pass its directory or set TURBOISM_SOURCE_ROOT.`,
  });
}

function extractJavaStringConstants(source) {
  const constants = new Map();
  const pattern = /\bstatic\s+final\s+String\s+([A-Z0-9_]+)\s*=\s*"([A-Z0-9_]+)"\s*;/g;
  for (const match of source.matchAll(pattern)) {
    constants.set(match[1], match[2]);
  }
  return constants;
}

function extractSwitchBlock(source, signaturePattern, label) {
  const normalized = source.replace(/\r\n/g, "\n");
  const sigMatch = normalized.match(signaturePattern);
  if (!sigMatch || sigMatch.index === undefined) {
    throw new Error(`Could not locate ${label} method.`);
  }
  const switchStart = normalized.indexOf("return switch", sigMatch.index);
  if (switchStart < 0) {
    throw new Error(`Could not locate return switch block in ${label}.`);
  }
  const openBrace = normalized.indexOf("{", switchStart);
  if (openBrace < 0) {
    throw new Error(`Could not locate opening brace for switch in ${label}.`);
  }
  let depth = 0;
  for (let i = openBrace; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return normalized.slice(openBrace + 1, i);
      }
    }
  }
  throw new Error(`Unterminated switch block in ${label}.`);
}

function resolveCaseToken(token, constants) {
  const trimmed = token.trim();
  const stringMatch = trimmed.match(/^"([A-Z0-9_]+)"$/);
  if (stringMatch) {
    return stringMatch[1];
  }
  const parts = trimmed.split(".");
  const constName = parts[parts.length - 1];
  if (constants.has(constName)) {
    return constants.get(constName);
  }
  throw new Error(`Unable to resolve switch case constant: ${trimmed}`);
}

/**
 * Extracts structured error codes and their i18n keys from
 * `ShellResultLocalizer.formatStructuredCode`.
 */
export function parseShellResultLocalizer(source, externalConstants = new Map()) {
  const constants = new Map([
    ...externalConstants.entries(),
    ...extractJavaStringConstants(source).entries(),
  ]);
  const switchBody = extractSwitchBlock(
    source,
    /static\s+Optional<String>\s+formatStructuredCode\s*\(/,
    "ShellResultLocalizer.formatStructuredCode",
  );

  const entries = [];
  const casePattern = /\bcase\s+([\s\S]*?)\s*->\s*Optional\.of\(i18n\.text\("([^"]+)"\)\)\s*;/g;
  for (const match of switchBody.matchAll(casePattern)) {
    const rawLabels = match[1];
    const i18nKey = match[2];
    for (const rawToken of rawLabels.split(",")) {
      const cleaned = rawToken.trim();
      if (!cleaned) continue;
      const code = resolveCaseToken(cleaned, constants);
      entries.push({ code, i18nKey });
    }
  }
  return entries;
}

/**
 * Extracts startup load failure codes and default messages from
 * `KernelReportSnapshotFactory.stableFailureMessage`.
 */
export function parseKernelReportSnapshotFactory(source) {
  const switchBody = extractSwitchBlock(
    source,
    /private\s+static\s+String\s+stableFailureMessage\s*\(/,
    "KernelReportSnapshotFactory.stableFailureMessage",
  );

  const entries = [];
  const casePattern = /\bcase\s+([\s\S]*?)\s*->\s*"([^"]+)"\s*;/g;
  for (const match of switchBody.matchAll(casePattern)) {
    const rawLabels = match[1];
    const fallbackMessage = match[2];
    for (const rawToken of rawLabels.split(",")) {
      const cleaned = rawToken.trim();
      if (!cleaned) continue;
      const stringMatch = cleaned.match(/^"([A-Z0-9_]+)"$/);
      if (!stringMatch) {
        throw new Error(`Unexpected kernel case token: ${cleaned}`);
      }
      entries.push({ code: stringMatch[1], fallbackMessage });
    }
  }
  return entries;
}

/**
 * Extracts installer exit codes from `installer.nsi` and `configure_turboism.ps1`.
 */
export function parseInstallerExitCodes(nsiSource, configureSource) {
  const normalizedNsi = nsiSource.replace(/\r\n/g, "\n");
  const normalizedConfigure = configureSource.replace(/\r\n/g, "\n");

  const codes = new Map();
  const ensure = (num) => {
    const key = String(num);
    if (!codes.has(key)) {
      codes.set(key, {
        code: key,
        numericCode: num,
        anchor: `exit-code-${key}`,
        group: "installer-exit-codes",
        sources: [],
        symbols: [],
      });
    }
    return codes.get(key);
  };

  for (const match of normalizedNsi.matchAll(/\bSetErrorLevel\s+(\d+)\b/g)) {
    const num = Number.parseInt(match[1], 10);
    if (num === 0) continue;
    const entry = ensure(num);
    if (!entry.sources.includes("packaging/windows-installer/installer.nsi")) {
      entry.sources.push("packaging/windows-installer/installer.nsi");
    }
    if (!entry.symbols.includes(`SetErrorLevel ${num}`)) {
      entry.symbols.push(`SetErrorLevel ${num}`);
    }
  }

  const batAttentionDefine = normalizedNsi.match(
    /^!define\s+(BAT_INTEGRATION_ATTENTION_EXIT_CODE)\s+(\d+)\b/m,
  );
  if (batAttentionDefine) {
    const num = Number.parseInt(batAttentionDefine[2], 10);
    const entry = ensure(num);
    if (!entry.sources.includes("packaging/windows-installer/installer.nsi")) {
      entry.sources.push("packaging/windows-installer/installer.nsi");
    }
    if (!entry.symbols.includes(batAttentionDefine[1])) {
      entry.symbols.push(batAttentionDefine[1]);
    }
  }

  for (const match of normalizedConfigure.matchAll(
    /\$script:([A-Za-z0-9_]+ExitCode)\s*=\s*(\d+)\b/g,
  )) {
    const symbol = match[1];
    const num = Number.parseInt(match[2], 10);
    const entry = ensure(num);
    if (!entry.sources.includes("packaging/windows-installer/configure_turboism.ps1")) {
      entry.sources.push("packaging/windows-installer/configure_turboism.ps1");
    }
    if (!entry.symbols.includes(symbol)) {
      entry.symbols.push(symbol);
    }
  }

  return [...codes.values()].sort((a, b) => a.numericCode - b.numericCode);
}

export function resolveRuntimeErrorGroup(code) {
  const group = RUNTIME_CODE_GROUP_MAP.get(code);
  if (!group) {
    throw new Error(
      `Unmapped runtime error code "${code}". Assign it to a domain group in scripts/sync-error-codes.mjs and lib/error-codes/catalog.mjs.`,
    );
  }
  return group;
}

export function buildErrorCodesData(sourceRoot) {
  const shellSource = readFileSync(join(sourceRoot, SHELL_RESULT_LOCALIZER_REL), "utf8");
  const kernelSource = readFileSync(join(sourceRoot, KERNEL_REPORT_SNAPSHOT_FACTORY_REL), "utf8");
  const nsiSource = readFileSync(join(sourceRoot, NSIS_REL), "utf8");
  const configureSource = readFileSync(join(sourceRoot, CONFIGURE_REL), "utf8");

  const externalConstants = new Map();
  for (const rel of [COORDINATED_UPDATE_SERVICE_REL, PYTHON_PREFLIGHT_REL]) {
    const fullPath = join(sourceRoot, rel);
    if (existsSync(fullPath)) {
      for (const [k, v] of extractJavaStringConstants(readFileSync(fullPath, "utf8")).entries()) {
        externalConstants.set(k, v);
      }
    }
  }

  const shellEntries = parseShellResultLocalizer(shellSource, externalConstants);
  const kernelEntries = parseKernelReportSnapshotFactory(kernelSource);
  const installerExitCodes = parseInstallerExitCodes(nsiSource, configureSource);

  const byCode = new Map();
  for (const { code, fallbackMessage } of kernelEntries) {
    byCode.set(code, {
      code,
      anchor: code.toLowerCase(),
      group: resolveRuntimeErrorGroup(code),
      sources: ["runtime/src/main/java/dev/turboism/kernel/KernelReportSnapshotFactory.java"],
      fallbackMessage,
    });
  }

  for (const { code, i18nKey } of shellEntries) {
    const existing = byCode.get(code);
    if (existing) {
      if (
        !existing.sources.includes(
          "runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java",
        )
      ) {
        existing.sources.push("runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java");
      }
      existing.i18nKey = i18nKey;
    } else {
      byCode.set(code, {
        code,
        anchor: code.toLowerCase(),
        group: resolveRuntimeErrorGroup(code),
        sources: ["runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java"],
        i18nKey,
      });
    }
  }

  const groupOrder = new Map(ERROR_CODE_GROUPS.map((id, index) => [id, index]));
  const runtimeErrorCodes = [...byCode.values()].sort((a, b) => {
    const groupDiff = (groupOrder.get(a.group) ?? 99) - (groupOrder.get(b.group) ?? 99);
    if (groupDiff !== 0) return groupDiff;
    return a.code.localeCompare(b.code);
  });

  const { short: sourceCommit, full: sourceCommitFull } = readGitCommit(sourceRoot);

  return {
    format: "turboism-docs.error-codes/v1",
    sourceCommit,
    sourceCommitFull,
    sourceFiles: {
      shellResultLocalizer: "runtime/src/main/java/dev/turboism/shell/ShellResultLocalizer.java",
      kernelReportSnapshotFactory:
        "runtime/src/main/java/dev/turboism/kernel/KernelReportSnapshotFactory.java",
      installerNsi: "packaging/windows-installer/installer.nsi",
      configureTurboism: "packaging/windows-installer/configure_turboism.ps1",
    },
    groups: ERROR_CODE_GROUPS,
    installerExitCodes,
    runtimeErrorCodes,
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
  const data = buildErrorCodesData(sourceRoot);
  const summary = `(${data.runtimeErrorCodes.length} runtime error codes, ${data.installerExitCodes.length} installer exit codes)`;
  writeOrCheckJsonArtifact({
    outputPath,
    data,
    check,
    artifactLabel: "Error codes catalog",
    syncCommand: "node scripts/sync-error-codes.mjs",
    okMessage: `OK: ${outputPath} matches Turboism ${data.sourceCommit} ${summary}.`,
    wroteMessage: `Wrote ${outputPath} from Turboism ${data.sourceCommit} ${summary}.`,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
