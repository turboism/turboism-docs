import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseRequiredOptionValue,
  readGitCommit,
  writeOrCheckJsonArtifact,
} from "./sync-source-helpers.mjs";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputPath = join(docsRoot, "lib", "directory-contract", "data.json");

export const DIRECTORY_CONTRACT_FORMAT = "turboism-docs.directory-contract/v1";

const PERMISSION_IDS_REL_PATH = join("lib", "permissions", "permission-ids.txt");
const PYTHON_AST_RULES_REL_PATH = join("lib", "submissions", "python-ast-rules.json");
const PYTHON_AST_SCAN_REL_PATH = join("lib", "submissions", "python-ast-scan.mjs");
const BYTECODE_SCAN_REL_PATH = join("lib", "submissions", "bytecode-scan.mjs");
const OWNERSHIP_REL_PATH = join("lib", "submissions", "ownership.mjs");
const PROFILE_CONSTANTS_REL_PATH = join("lib", "profile", "constants.mjs");

const BYTES_PER_MIB = 1024 * 1024;

const BYTECODE_CATEGORY_MAP = Object.freeze({
  PROCESS_EXECUTION: "process_execution",
  NETWORK_IO: "network_io",
  FILESYSTEM_IO: "filesystem_io",
  NATIVE_OR_UNSAFE: "native_or_unsafe",
  DYNAMIC_LOADING_OR_REFLECTION: "dynamic_loading_or_reflection",
});

const REPRESENTATIVE_BYTECODE_TARGETS = Object.freeze([
  "java.awt.Desktop",
  "javax.net.SocketFactory",
  "javax.net.ServerSocketFactory",
  "com.sun.net.httpserver.*",
  "java.nio.channels.AsynchronousFileChannel",
  "java.nio.channels.AsynchronousSocketChannel",
  "java.io.FileInputStream",
  "java.io.FileReader",
  "java.nio.file.spi.FileSystemProvider",
  "java.util.Formatter",
  "java.util.zip.ZipFile",
  "java.util.jar.JarFile",
  "javax.imageio.ImageIO",
  "java.lang.Runtime",
  "java.beans.Expression",
  "java.beans.Statement",
  "java.beans.XMLDecoder",
  "javax.tools.ToolProvider",
  "javax.naming.*",
  "java.net.InetAddress",
  "javax.swing.JEditorPane",
  "javax.xml.parsers.DocumentBuilder",
  "javax.xml.parsers.SAXParser",
  "java.util.logging.FileHandler",
  "javax.imageio.stream.FileImageInputStream",
  "javax.imageio.stream.FileImageOutputStream",
  "java.nio.file.FileSystems",
  "javax.xml.transform.stream.StreamSource",
  "javax.xml.transform.stream.StreamResult",
  "javax.xml.transform.Transformer",
  "javax.xml.transform.TransformerFactory",
  "jdk.jshell.*",
]);

function isUsableDirectorySourceRoot(resolved) {
  return (
    existsSync(join(resolved, PERMISSION_IDS_REL_PATH)) &&
    existsSync(join(resolved, PYTHON_AST_RULES_REL_PATH)) &&
    existsSync(join(resolved, PYTHON_AST_SCAN_REL_PATH)) &&
    existsSync(join(resolved, BYTECODE_SCAN_REL_PATH)) &&
    existsSync(join(resolved, OWNERSHIP_REL_PATH)) &&
    existsSync(join(resolved, PROFILE_CONSTANTS_REL_PATH))
  );
}

/**
 * Resolves the `turboism-plugin-directory` source repository root in deterministic order:
 * 1. Explicit `sourceArgument` (fails closed without falling back if invalid).
 * 2. `env.TURBOISM_PLUGIN_DIRECTORY_ROOT`.
 * 3. Caller-provided `extraCandidates`.
 * 4. Upward traversal from `docsRoot` checking `turboism-plugin-directory`.
 */
export function resolveDirectorySourceRoot({
  sourceArgument,
  rootDir = docsRoot,
  env = process.env,
  extraCandidates = [],
} = {}) {
  const notFoundMessage = `turboism-plugin-directory source repository with ${PERMISSION_IDS_REL_PATH}, ${PYTHON_AST_RULES_REL_PATH}, ${PYTHON_AST_SCAN_REL_PATH}, ${BYTECODE_SCAN_REL_PATH}, ${OWNERSHIP_REL_PATH}, and ${PROFILE_CONSTANTS_REL_PATH} not found. Pass its directory or set TURBOISM_PLUGIN_DIRECTORY_ROOT.`;

  if (sourceArgument) {
    const resolved = resolve(sourceArgument);
    if (!isUsableDirectorySourceRoot(resolved)) {
      throw new Error(notFoundMessage);
    }
    return resolved;
  }

  const conventionalCandidates = [];
  if (rootDir) {
    let current = resolve(rootDir);
    while (true) {
      conventionalCandidates.push(join(current, "turboism-plugin-directory"));
      const parent = dirname(current);
      if (parent === current) {
        break;
      }
      current = parent;
    }
  }

  const rawCandidates = [
    env?.TURBOISM_PLUGIN_DIRECTORY_ROOT,
    ...extraCandidates,
    ...conventionalCandidates,
  ].filter(Boolean);

  const seen = new Set();
  for (const candidate of rawCandidates) {
    const resolved = resolve(candidate);
    if (seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    if (isUsableDirectorySourceRoot(resolved)) {
      return resolved;
    }
  }

  throw new Error(notFoundMessage);
}

export function parsePermissionIds(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const ids = [];
  const seen = new Set();

  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    if (seen.has(line)) {
      throw new Error(`Duplicate permission ID in permission-ids.txt: ${line}`);
    }
    seen.add(line);
    ids.push(line);
  }

  if (ids.length === 0) {
    throw new Error("Could not parse any canonical permission IDs from permission-ids.txt");
  }

  return {
    canonicalCount: ids.length,
    ids,
  };
}

function requirePositiveInteger(value, label) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Expected positive integer for ${label}, got: ${value}`);
  }
  return value;
}

function requireNonEmptyStringArray(value, label) {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || item.trim().length === 0)
  ) {
    throw new Error(`Expected non-empty string array for ${label}`);
  }
  return [...value];
}

function bytesToWholeMiB(bytes, label) {
  if (bytes % BYTES_PER_MIB !== 0) {
    throw new Error(`Expected ${label} (${bytes}) to be an exact multiple of 1 MiB`);
  }
  return bytes / BYTES_PER_MIB;
}

export function parsePythonAstRules(source, scanSource = null) {
  const parsed = JSON.parse(source);
  const quotas = parsed?.quotas;
  const rules = parsed?.rules;

  if (!quotas || typeof quotas !== "object") {
    throw new Error("Missing quotas block in python-ast-rules.json");
  }
  if (!rules || typeof rules !== "object") {
    throw new Error("Missing rules block in python-ast-rules.json");
  }

  const maxPythonFileBytes = requirePositiveInteger(
    quotas.maxPythonFileBytes,
    "quotas.maxPythonFileBytes",
  );
  const maxTotalPythonBytes = requirePositiveInteger(
    quotas.maxTotalPythonBytes,
    "quotas.maxTotalPythonBytes",
  );
  const maxPythonFiles = requirePositiveInteger(quotas.maxPythonFiles, "quotas.maxPythonFiles");
  const maxVendoredPythonFiles = requirePositiveInteger(
    quotas.maxVendoredPythonFiles,
    "quotas.maxVendoredPythonFiles",
  );
  const maxTotalVendoredPythonBytes = requirePositiveInteger(
    quotas.maxTotalVendoredPythonBytes,
    "quotas.maxTotalVendoredPythonBytes",
  );
  const maxAstDepth = requirePositiveInteger(quotas.maxAstDepth, "quotas.maxAstDepth");
  const defaultVendorDir =
    typeof quotas.defaultVendorDir === "string" && quotas.defaultVendorDir.trim().length > 0
      ? quotas.defaultVendorDir.trim()
      : null;
  if (!defaultVendorDir) {
    throw new Error("Expected non-empty string for quotas.defaultVendorDir");
  }
  const pythonSourceExtensions = requireNonEmptyStringArray(
    quotas.pythonSourceExtensions,
    "quotas.pythonSourceExtensions",
  );

  const sensitiveDunderAttrs = requireNonEmptyStringArray(
    rules.sensitiveDunderAttrs,
    "rules.sensitiveDunderAttrs",
  );
  const namespaceReflectionBuiltins = requireNonEmptyStringArray(
    rules.namespaceReflectionBuiltins,
    "rules.namespaceReflectionBuiltins",
  );
  const allowedPep263Encodings = requireNonEmptyStringArray(
    rules.allowedPep263Encodings,
    "rules.allowedPep263Encodings",
  );
  const filesystemModules = requireNonEmptyStringArray(
    rules.filesystemModules,
    "rules.filesystemModules",
  );
  const processModules = requireNonEmptyStringArray(rules.processModules, "rules.processModules");
  const osLikeModules = requireNonEmptyStringArray(rules.osLikeModules, "rules.osLikeModules");
  const ioLikeModules = requireNonEmptyStringArray(rules.ioLikeModules, "rules.ioLikeModules");
  const partialSensitiveModules = requireNonEmptyStringArray(
    rules.partialSensitiveModules,
    "rules.partialSensitiveModules",
  );
  const ioOpenAttrs = requireNonEmptyStringArray(rules.ioOpenAttrs, "rules.ioOpenAttrs");
  const asyncioProcessAttrs = requireNonEmptyStringArray(
    rules.asyncioProcessAttrs,
    "rules.asyncioProcessAttrs",
  );
  const asyncioNetworkAttrs = requireNonEmptyStringArray(
    rules.asyncioNetworkAttrs,
    "rules.asyncioNetworkAttrs",
  );
  const sysDynamicAttrs = requireNonEmptyStringArray(
    rules.sysDynamicAttrs,
    "rules.sysDynamicAttrs",
  );
  const operatorDynamicAttrs = requireNonEmptyStringArray(
    rules.operatorDynamicAttrs,
    "rules.operatorDynamicAttrs",
  );
  const tempfileWriteAttrs = requireNonEmptyStringArray(
    rules.tempfileWriteAttrs,
    "rules.tempfileWriteAttrs",
  );
  const osProcessAttrs = requireNonEmptyStringArray(rules.osProcessAttrs, "rules.osProcessAttrs");
  const osWriteAttrs = requireNonEmptyStringArray(rules.osWriteAttrs, "rules.osWriteAttrs");
  const osReadAttrs = requireNonEmptyStringArray(rules.osReadAttrs, "rules.osReadAttrs");
  const shutilWriteAttrs = requireNonEmptyStringArray(
    rules.shutilWriteAttrs,
    "rules.shutilWriteAttrs",
  );
  const networkModules = requireNonEmptyStringArray(rules.networkModules, "rules.networkModules");
  const nativeUnsafeModules = requireNonEmptyStringArray(
    rules.nativeUnsafeModules,
    "rules.nativeUnsafeModules",
  );
  const dynamicModules = requireNonEmptyStringArray(rules.dynamicModules, "rules.dynamicModules");
  const dynamicBuiltins = requireNonEmptyStringArray(
    rules.dynamicBuiltins,
    "rules.dynamicBuiltins",
  );
  const reflectionBuiltins = requireNonEmptyStringArray(
    rules.reflectionBuiltins,
    "rules.reflectionBuiltins",
  );
  const extraSensitiveBuiltins = requireNonEmptyStringArray(
    rules.extraSensitiveBuiltins,
    "rules.extraSensitiveBuiltins",
  );
  const sensitiveWildcardExtraModules = requireNonEmptyStringArray(
    rules.sensitiveWildcardExtraModules,
    "rules.sensitiveWildcardExtraModules",
  );
  const pathlibReadMethods = requireNonEmptyStringArray(
    rules.pathlibReadMethods,
    "rules.pathlibReadMethods",
  );
  const pathlibWriteMethods = requireNonEmptyStringArray(
    rules.pathlibWriteMethods,
    "rules.pathlibWriteMethods",
  );
  const maxAliasPasses = requirePositiveInteger(rules.maxAliasPasses, "rules.maxAliasPasses");
  const maxAliasHops = requirePositiveInteger(rules.maxAliasHops, "rules.maxAliasHops");

  const hasScanPathlibOpenSupport =
    scanSource === null
      ? true
      : /["']pathlib\.Path\.open["']/.test(scanSource) &&
        /resolveOpenPermissions\s*\(/.test(scanSource);
  const pathlibPathOpenAudited = pathlibReadMethods.includes("open") && hasScanPathlibOpenSupport;

  return {
    quotas: {
      maxPythonFileBytes,
      maxPythonFileMiB: bytesToWholeMiB(maxPythonFileBytes, "quotas.maxPythonFileBytes"),
      maxTotalPythonBytes,
      maxTotalPythonMiB: bytesToWholeMiB(maxTotalPythonBytes, "quotas.maxTotalPythonBytes"),
      maxPythonFiles,
      maxVendoredPythonFiles,
      maxTotalVendoredPythonBytes,
      maxTotalVendoredPythonMiB: bytesToWholeMiB(
        maxTotalVendoredPythonBytes,
        "quotas.maxTotalVendoredPythonBytes",
      ),
      maxAstDepth,
      defaultVendorDir,
      pythonSourceExtensions,
    },
    rules: {
      sensitiveDunderAttrsCount: sensitiveDunderAttrs.length,
      sensitiveDunderAttrs,
      namespaceReflectionBuiltins,
      allowedPep263Encodings,
      filesystemModulesCount: filesystemModules.length,
      filesystemModules,
      processModulesCount: processModules.length,
      processModules,
      osLikeModulesCount: osLikeModules.length,
      osLikeModules,
      ioLikeModulesCount: ioLikeModules.length,
      ioLikeModules,
      partialSensitiveModulesCount: partialSensitiveModules.length,
      partialSensitiveModules,
      ioOpenAttrsCount: ioOpenAttrs.length,
      ioOpenAttrs,
      asyncioProcessAttrsCount: asyncioProcessAttrs.length,
      asyncioProcessAttrs,
      asyncioNetworkAttrsCount: asyncioNetworkAttrs.length,
      asyncioNetworkAttrs,
      sysDynamicAttrsCount: sysDynamicAttrs.length,
      sysDynamicAttrs,
      operatorDynamicAttrsCount: operatorDynamicAttrs.length,
      operatorDynamicAttrs,
      tempfileWriteAttrsCount: tempfileWriteAttrs.length,
      tempfileWriteAttrs,
      osProcessAttrsCount: osProcessAttrs.length,
      osProcessAttrs,
      osWriteAttrsCount: osWriteAttrs.length,
      osWriteAttrs,
      osReadAttrsCount: osReadAttrs.length,
      osReadAttrs,
      shutilWriteAttrsCount: shutilWriteAttrs.length,
      shutilWriteAttrs,
      networkModulesCount: networkModules.length,
      networkModules,
      nativeUnsafeModulesCount: nativeUnsafeModules.length,
      nativeUnsafeModules,
      dynamicModulesCount: dynamicModules.length,
      dynamicModules,
      dynamicBuiltinsCount: dynamicBuiltins.length,
      dynamicBuiltins,
      reflectionBuiltinsCount: reflectionBuiltins.length,
      reflectionBuiltins,
      extraSensitiveBuiltinsCount: extraSensitiveBuiltins.length,
      extraSensitiveBuiltins,
      sensitiveWildcardExtraModulesCount: sensitiveWildcardExtraModules.length,
      sensitiveWildcardExtraModules,
      pathlibReadMethodsCount: pathlibReadMethods.length,
      pathlibReadMethods,
      pathlibWriteMethodsCount: pathlibWriteMethods.length,
      pathlibWriteMethods,
      pathlibPathOpenAudited,
      maxAliasPasses,
      maxAliasHops,
    },
  };
}

function normalizeJvmOwner(owner, matchType) {
  if (matchType === "prefix" || owner.endsWith("/")) {
    return `${owner.replace(/\/+$/, "").replaceAll("/", ".")}.*`;
  }
  return owner.replaceAll("/", ".");
}

export function parseJavaBytecodeRules(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const rulesBlockMatch = normalized.match(
    /const\s+CAPABILITY_RULES\s*=\s*Object\.freeze\(\[([\s\S]*?)\]\);/,
  );
  if (!rulesBlockMatch) {
    throw new Error("Could not locate CAPABILITY_RULES in bytecode-scan.mjs");
  }

  const block = rulesBlockMatch[1];
  const entryPattern =
    /\{\s*category:\s*CAPABILITY_CATEGORIES\.([A-Z_]+)\s*,\s*matchType:\s*"(exact|prefix)"\s*,\s*owner:\s*"([^"]+)"[\s\S]*?\}/g;

  const targetsByCategory = {};
  const allTargets = new Set();
  let match;
  while ((match = entryPattern.exec(block)) !== null) {
    const [, categoryKey, matchType, owner] = match;
    const category = BYTECODE_CATEGORY_MAP[categoryKey];
    if (!category) {
      throw new Error(`Unknown CAPABILITY_CATEGORIES key in bytecode-scan.mjs: ${categoryKey}`);
    }
    const target = normalizeJvmOwner(owner, matchType);
    if (!targetsByCategory[category]) {
      targetsByCategory[category] = [];
    }
    if (!targetsByCategory[category].includes(target)) {
      targetsByCategory[category].push(target);
    }
    allTargets.add(target);
  }

  const categories = Object.keys(targetsByCategory);
  if (categories.length === 0) {
    throw new Error("Could not extract any capability rules from bytecode-scan.mjs");
  }

  for (const requiredTarget of REPRESENTATIVE_BYTECODE_TARGETS) {
    if (!allTargets.has(requiredTarget)) {
      throw new Error(
        `Expected representative JDK bytecode audit target "${requiredTarget}" not found in CAPABILITY_RULES`,
      );
    }
  }
  if (!targetsByCategory.native_or_unsafe?.includes("java.lang.Runtime")) {
    throw new Error(
      'Expected representative JDK bytecode audit target "java.lang.Runtime" (load/loadLibrary) under native_or_unsafe in CAPABILITY_RULES',
    );
  }

  return {
    categories,
    representativeTargets: [...REPRESENTATIVE_BYTECODE_TARGETS],
    targetsByCategory,
  };
}

export function parseReservedRouteSlugs(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const blockMatch = normalized.match(
    /export\s+const\s+RESERVED_ROUTE_SLUGS\s*=\s*Object\.freeze\(\[([\s\S]*?)\]\);/,
  );
  if (!blockMatch) {
    throw new Error("Could not locate RESERVED_ROUTE_SLUGS in ownership.mjs");
  }

  const slugs = [];
  const seen = new Set();
  const stringPattern = /["']([^"']+)["']/g;
  let match;
  while ((match = stringPattern.exec(blockMatch[1])) !== null) {
    const slug = match[1].trim();
    if (!slug) {
      throw new Error("Empty slug entry in RESERVED_ROUTE_SLUGS");
    }
    if (seen.has(slug)) {
      throw new Error(`Duplicate slug in RESERVED_ROUTE_SLUGS: ${slug}`);
    }
    seen.add(slug);
    slugs.push(slug);
  }

  if (slugs.length === 0) {
    throw new Error("Could not parse any reserved route slugs from ownership.mjs");
  }

  return {
    reservedRouteSlugsCount: slugs.length,
    reservedRouteSlugs: slugs,
  };
}

export function parseAuthorProfileConstants(source) {
  const normalized = source.replace(/\r\n/g, "\n");
  const parseConst = (name) => {
    const match = normalized.match(new RegExp(`export\\s+const\\s+${name}\\s*=\\s*(-?\\d+)\\s*;`));
    if (!match) {
      throw new Error(`Could not locate ${name} in lib/profile/constants.mjs`);
    }
    return requirePositiveInteger(Number.parseInt(match[1], 10), name);
  };

  return {
    maxNicknameLength: parseConst("MAX_NICKNAME_LENGTH"),
    maxWebsiteLength: parseConst("MAX_WEBSITE_LENGTH"),
    maxEmailLength: parseConst("MAX_EMAIL_LENGTH"),
  };
}

export function buildDirectoryContractData(sourceRoot) {
  const permissionIdsPath = join(sourceRoot, PERMISSION_IDS_REL_PATH);
  const pythonAstRulesPath = join(sourceRoot, PYTHON_AST_RULES_REL_PATH);
  const pythonAstScanPath = join(sourceRoot, PYTHON_AST_SCAN_REL_PATH);
  const bytecodeScanPath = join(sourceRoot, BYTECODE_SCAN_REL_PATH);
  const ownershipPath = join(sourceRoot, OWNERSHIP_REL_PATH);
  const profileConstantsPath = join(sourceRoot, PROFILE_CONSTANTS_REL_PATH);

  const permissionIdsSource = readFileSync(permissionIdsPath, "utf8");
  const pythonAstRulesSource = readFileSync(pythonAstRulesPath, "utf8");
  const pythonAstScanSource = readFileSync(pythonAstScanPath, "utf8");
  const bytecodeScanSource = readFileSync(bytecodeScanPath, "utf8");
  const ownershipSource = readFileSync(ownershipPath, "utf8");
  const profileConstantsSource = readFileSync(profileConstantsPath, "utf8");
  const { short: sourceCommit, full: sourceCommitFull } = readGitCommit(sourceRoot);

  const permissions = parsePermissionIds(permissionIdsSource);
  const pythonAst = parsePythonAstRules(pythonAstRulesSource, pythonAstScanSource);
  const javaBytecode = parseJavaBytecodeRules(bytecodeScanSource);
  const routing = parseReservedRouteSlugs(ownershipSource);
  const authorProfile = parseAuthorProfileConstants(profileConstantsSource);

  return {
    format: DIRECTORY_CONTRACT_FORMAT,
    sourceCommit,
    sourceCommitFull,
    sourceFiles: {
      permissionIds: "lib/permissions/permission-ids.txt",
      pythonAstRules: "lib/submissions/python-ast-rules.json",
      pythonAstScan: "lib/submissions/python-ast-scan.mjs",
      bytecodeScan: "lib/submissions/bytecode-scan.mjs",
      ownership: "lib/submissions/ownership.mjs",
      profileConstants: "lib/profile/constants.mjs",
    },
    permissions,
    pythonAst,
    javaBytecode,
    routing,
    authorProfile,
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
      sourceArgument = parseRequiredOptionValue(arg, "--source");
    } else if (arg.startsWith("--output=")) {
      outputPath = resolve(parseRequiredOptionValue(arg, "--output"));
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (sourceArgument === undefined) {
      sourceArgument = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  const sourceRoot = resolveDirectorySourceRoot({ sourceArgument });
  const data = buildDirectoryContractData(sourceRoot);
  const summary = `(${data.permissions.canonicalCount} permissions, ${data.pythonAst.rules.sensitiveDunderAttrsCount} sensitive dunder attrs, ${data.pythonAst.rules.filesystemModulesCount} filesystem/${data.pythonAst.rules.dynamicModulesCount} dynamic Python AST modules, ${data.javaBytecode.categories.length} bytecode categories, ${data.routing.reservedRouteSlugsCount} reserved route slugs)`;
  writeOrCheckJsonArtifact({
    outputPath,
    data,
    check,
    artifactLabel: "Directory contract",
    syncCommand: "npm run sync:directory-contract",
    okMessage: `OK: ${outputPath} matches turboism-plugin-directory ${data.sourceCommit} ${summary}.`,
    wroteMessage: `Wrote ${outputPath} from turboism-plugin-directory ${data.sourceCommit} ${summary}.`,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
