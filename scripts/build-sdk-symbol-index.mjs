import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "..");
export const GENERATED_INDEX_DIR = join("lib", "generated");
export const STABLE_INDEX_FILENAME = "sdk-symbols-stable.json";
export const BETA_INDEX_FILENAME = "sdk-symbols-beta.json";
export const INDEX_SCHEMA_VERSION = 1;

export const LANG_JAVA = 0;
export const LANG_PYTHON = 1;

export const KIND_PACKAGE = 0;
export const KIND_TYPE = 1;
export const KIND_MEMBER = 2;
export const KIND_MODULE = 3;
export const KIND_CLASS = 4;
export const KIND_FUNCTION = 5;
export const KIND_VARIABLE = 6;

const PDOC_KIND_TO_INDEX_KIND = [KIND_MODULE, KIND_CLASS, KIND_FUNCTION, KIND_VARIABLE];
const MAX_SUMMARY_LENGTH = 140;

const HTML_ENTITY_MAP = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

function decodeHtmlSummary(raw) {
  if (typeof raw !== "string" || raw.length === 0) return "";
  const decoded = raw
    .replace(
      /&(?:amp|lt|gt|quot|apos|nbsp|#39|#x27);/g,
      (entity) => HTML_ENTITY_MAP[entity] ?? entity,
    )
    .replace(/\s+/g, " ")
    .trim();
  if (decoded.length <= MAX_SUMMARY_LENGTH) return decoded;
  return `${decoded.slice(0, MAX_SUMMARY_LENGTH - 1).trimEnd()}…`;
}

function readRequiredFile(filePath, label) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required ${label}: ${filePath}`);
  }
  return readFileSync(filePath, "utf8");
}

function readPublicationMetadata(dirPath, label) {
  const pubPath = join(dirPath, "publication.json");
  const raw = readRequiredFile(pubPath, `${label} publication.json`);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Malformed JSON in ${label} publication.json (${pubPath}): ${error.message}`);
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    typeof parsed.version !== "string" ||
    !parsed.version.trim()
  ) {
    throw new Error(
      `Invalid ${label} publication.json (${pubPath}): missing non-empty "version" field.`,
    );
  }
  return {
    version: parsed.version.trim(),
    tag: typeof parsed.tag === "string" ? parsed.tag.trim() : `v${parsed.version.trim()}`,
    sourceRevision: typeof parsed.sourceRevision === "string" ? parsed.sourceRevision.trim() : "",
  };
}

/**
 * Parses a Javadoc `*-search-index.js` script assigning a JSON array to `varName`.
 *
 * @param {string} raw
 * @param {string} varName
 * @param {string} sourceLabel
 */
export function parseJavadocSearchIndex(raw, varName, sourceLabel) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error(`Empty Javadoc index (${sourceLabel}).`);
  }
  const prefixPattern = new RegExp(`^\\s*${varName}\\s*=\\s*`);
  const prefixMatch = raw.match(prefixPattern);
  if (!prefixMatch) {
    throw new Error(`Malformed Javadoc index (${sourceLabel}): expected "${varName} = [...]".`);
  }
  let body = raw.slice(prefixMatch[0].length);
  const tailIdx = body.indexOf(";updateSearchResults");
  if (tailIdx !== -1) {
    body = body.slice(0, tailIdx);
  } else {
    body = body.replace(/;\s*$/, "");
  }
  let parsed;
  try {
    parsed = JSON.parse(body.trim());
  } catch (error) {
    throw new Error(`Malformed JSON in Javadoc index (${sourceLabel}): ${error.message}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`Invalid Javadoc index (${sourceLabel}): expected top-level JSON array.`);
  }
  return parsed;
}

/**
 * Parses a pdoc `search.js` script containing `const data = {"m":[...],"e":[...]};`.
 *
 * @param {string} raw
 * @param {string} sourceLabel
 */
export function parsePythonSearchIndex(raw, sourceLabel) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error(`Empty Python SDK index (${sourceLabel}).`);
  }
  const marker = "const data = ";
  const startIdx = raw.indexOf(marker);
  if (startIdx === -1) {
    throw new Error(
      `Malformed Python SDK index (${sourceLabel}): missing "const data = " payload.`,
    );
  }
  const payloadStart = startIdx + marker.length;
  const endIdx = raw.indexOf(";\n", payloadStart);
  const fallbackEndIdx = endIdx === -1 ? raw.indexOf(";", payloadStart) : endIdx;
  if (fallbackEndIdx === -1) {
    throw new Error(`Malformed Python SDK index (${sourceLabel}): unterminated data payload.`);
  }
  const jsonSlice = raw.slice(payloadStart, fallbackEndIdx).trim();
  let parsed;
  try {
    parsed = JSON.parse(jsonSlice);
  } catch (error) {
    throw new Error(`Malformed JSON in Python SDK index (${sourceLabel}): ${error.message}`);
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray(parsed.m) ||
    !Array.isArray(parsed.e)
  ) {
    throw new Error(
      `Invalid Python SDK index (${sourceLabel}): expected { m: string[], e: array[] }.`,
    );
  }
  return parsed;
}

function createStringTable() {
  /** @type {string[]} */
  const list = [];
  /** @type {Map<string, number>} */
  const indexByValue = new Map();
  return {
    list,
    intern(value) {
      let idx = indexByValue.get(value);
      if (idx === undefined) {
        idx = list.length;
        list.push(value);
        indexByValue.set(value, idx);
      }
      return idx;
    },
  };
}

function appendJavaSdkEntries({ sdkDir, label, basePath, containers, owners, entries }) {
  const pub = readPublicationMetadata(sdkDir, label);

  const packageRaw = readRequiredFile(
    join(sdkDir, "package-search-index.js"),
    `${label} package-search-index.js`,
  );
  const typeRaw = readRequiredFile(
    join(sdkDir, "type-search-index.js"),
    `${label} type-search-index.js`,
  );
  const memberRaw = readRequiredFile(
    join(sdkDir, "member-search-index.js"),
    `${label} member-search-index.js`,
  );

  const rawPackages = parseJavadocSearchIndex(
    packageRaw,
    "packageSearchIndex",
    `${label}/package-search-index.js`,
  );
  const rawTypes = parseJavadocSearchIndex(
    typeRaw,
    "typeSearchIndex",
    `${label}/type-search-index.js`,
  );
  const rawMembers = parseJavadocSearchIndex(
    memberRaw,
    "memberSearchIndex",
    `${label}/member-search-index.js`,
  );

  let packageCount = 0;
  for (const item of rawPackages) {
    if (!item || typeof item !== "object" || typeof item.l !== "string" || !item.l.trim()) {
      throw new Error(`Invalid package entry in ${label}/package-search-index.js.`);
    }
    if (item.u === "allpackages-index.html") continue;
    const pkgName = item.l.trim();
    const containerIdx = containers.intern(pkgName);
    const anchor = typeof item.u === "string" && item.u.length > 0 ? item.u : "";
    const tuple = anchor
      ? [LANG_JAVA, KIND_PACKAGE, pkgName, containerIdx, -1, anchor]
      : [LANG_JAVA, KIND_PACKAGE, pkgName, containerIdx, -1];
    entries.push(tuple);
    packageCount += 1;
  }

  let typeCount = 0;
  for (const item of rawTypes) {
    if (!item || typeof item !== "object" || typeof item.l !== "string" || !item.l.trim()) {
      throw new Error(`Invalid type entry in ${label}/type-search-index.js.`);
    }
    if (item.u === "allclasses-index.html") continue;
    if (typeof item.p !== "string" || !item.p.trim()) {
      throw new Error(`Missing package "p" on type "${item.l}" in ${label}/type-search-index.js.`);
    }
    const pkgName = item.p.trim();
    const typeName = item.l.trim();
    const containerIdx = containers.intern(pkgName);
    const anchor = typeof item.u === "string" && item.u.length > 0 ? item.u : "";
    const tuple = anchor
      ? [LANG_JAVA, KIND_TYPE, typeName, containerIdx, -1, anchor]
      : [LANG_JAVA, KIND_TYPE, typeName, containerIdx, -1];
    entries.push(tuple);
    typeCount += 1;
  }

  let memberCount = 0;
  for (const item of rawMembers) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.l !== "string" ||
      !item.l.trim() ||
      typeof item.p !== "string" ||
      !item.p.trim() ||
      typeof item.c !== "string" ||
      !item.c.trim()
    ) {
      throw new Error(`Invalid member entry in ${label}/member-search-index.js.`);
    }
    const pkgName = item.p.trim();
    const ownerName = item.c.trim();
    const memberName = item.l.trim();
    const containerIdx = containers.intern(pkgName);
    const ownerIdx = owners.intern(ownerName);
    const anchor =
      typeof item.u === "string" && item.u.length > 0 && item.u !== memberName ? item.u : "";
    const tuple = anchor
      ? [LANG_JAVA, KIND_MEMBER, memberName, containerIdx, ownerIdx, anchor]
      : [LANG_JAVA, KIND_MEMBER, memberName, containerIdx, ownerIdx];
    entries.push(tuple);
    memberCount += 1;
  }

  if (packageCount === 0 || typeCount === 0) {
    throw new Error(
      `Unexpected empty Java SDK index in ${label}: ${packageCount} packages, ${typeCount} types.`,
    );
  }

  return {
    ...pub,
    basePath,
    counts: {
      packages: packageCount,
      types: typeCount,
      members: memberCount,
    },
  };
}

function readPythonSdkMetadata(metadataPath) {
  const raw = readRequiredFile(metadataPath, "python-sdk-metadata.json");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `Malformed JSON in python-sdk-metadata.json (${metadataPath}): ${error.message}`,
    );
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`Invalid python-sdk-metadata.json (${metadataPath}): expected JSON object.`);
  }
  return parsed;
}

function appendPythonSdkEntries({ sdkDir, metadataPath, label, basePath, containers, entries }) {
  const pub = readPublicationMetadata(sdkDir, label);
  const meta = readPythonSdkMetadata(metadataPath);
  const rawSearch = readRequiredFile(join(sdkDir, "search.js"), `${label} search.js`);
  const parsed = parsePythonSearchIndex(rawSearch, `${label}/search.js`);

  const modules = parsed.m;
  for (let i = 0; i < modules.length; i += 1) {
    if (typeof modules[i] !== "string" || !modules[i].trim()) {
      throw new Error(`Invalid module name at index ${i} in ${label}/search.js.`);
    }
  }

  let moduleCount = 0;
  let symbolCount = 0;
  for (let i = 0; i < parsed.e.length; i += 1) {
    const entry = parsed.e[i];
    if (!Array.isArray(entry) || entry.length < 3) {
      throw new Error(`Invalid symbol tuple at index ${i} in ${label}/search.js.`);
    }
    const [modIdx, qualname, kindCode, rawSummary] = entry;
    if (!Number.isInteger(modIdx) || modIdx < 0 || modIdx >= modules.length) {
      throw new Error(`Out-of-range module index ${modIdx} at entry ${i} in ${label}/search.js.`);
    }
    if (typeof qualname !== "string") {
      throw new Error(`Invalid qualname at entry ${i} in ${label}/search.js.`);
    }
    const mappedKind = PDOC_KIND_TO_INDEX_KIND[kindCode];
    if (mappedKind === undefined) {
      throw new Error(
        `Unknown Python symbol kindCode ${kindCode} at entry ${i} in ${label}/search.js.`,
      );
    }

    const moduleName = modules[modIdx].trim();
    const containerIdx = containers.intern(moduleName);
    const displayName = qualname ? qualname : moduleName;
    const summary = decodeHtmlSummary(rawSummary);

    if (mappedKind === KIND_MODULE && !qualname) {
      moduleCount += 1;
    }
    symbolCount += 1;

    const tuple = summary
      ? [LANG_PYTHON, mappedKind, displayName, containerIdx, -1, "", summary]
      : [LANG_PYTHON, mappedKind, displayName, containerIdx, -1];
    entries.push(tuple);
  }

  if (modules.length === 0 || symbolCount === 0) {
    throw new Error(
      `Unexpected empty Python SDK index in ${label}: ${modules.length} modules, ${symbolCount} symbols.`,
    );
  }

  const metaVersion = typeof meta.version === "string" ? meta.version.trim() : "";
  const metaTag = typeof meta.tag === "string" ? meta.tag.trim() : "";
  const metaCommitSha = typeof meta.commitSha === "string" ? meta.commitSha.trim() : "";
  if (!metaVersion || metaVersion !== pub.version) {
    throw new Error(
      `Python SDK metadata version mismatch: python-sdk-metadata.json has "${metaVersion || "missing"}", but ${label}/publication.json has "${pub.version}".`,
    );
  }
  if (!pub.tag || !metaTag || metaTag !== pub.tag) {
    throw new Error(
      `Python SDK metadata tag mismatch: python-sdk-metadata.json has "${metaTag || "missing"}", but ${label}/publication.json has "${pub.tag || "missing"}".`,
    );
  }
  if (!pub.sourceRevision || !metaCommitSha || metaCommitSha !== pub.sourceRevision) {
    throw new Error(
      `Python SDK metadata commit mismatch: python-sdk-metadata.json has "${metaCommitSha || "missing"}", but ${label}/publication.json sourceRevision is "${pub.sourceRevision || "missing"}".`,
    );
  }
  if (!Number.isInteger(meta.moduleCount) || meta.moduleCount !== modules.length) {
    throw new Error(
      `Python SDK metadata moduleCount mismatch: python-sdk-metadata.json has ${String(meta.moduleCount)}, but ${label}/search.js indexed ${modules.length} modules.`,
    );
  }
  if (!Number.isInteger(meta.symbolCount) || meta.symbolCount !== symbolCount) {
    throw new Error(
      `Python SDK metadata symbolCount mismatch: python-sdk-metadata.json has ${String(meta.symbolCount)}, but ${label}/search.js indexed ${symbolCount} symbols.`,
    );
  }

  return {
    ...pub,
    basePath,
    counts: {
      modules: modules.length,
      moduleEntries: moduleCount,
      symbols: symbolCount,
    },
  };
}

/**
 * Builds normalized channel-isolated SDK symbol index payloads from the published
 * static Javadoc and pdoc artifacts under `public/api/`.
 *
 * @param {string} [repoRoot]
 */
export function buildChannelSdkSymbolIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  // Stable channel: Java SDK only
  const stableContainers = createStringTable();
  const stableOwners = createStringTable();
  const stableEntries = [];
  const stableJava = appendJavaSdkEntries({
    sdkDir: join(repoRoot, "public", "api", "sdk"),
    label: "public/api/sdk",
    basePath: "/docs/sdk",
    containers: stableContainers,
    owners: stableOwners,
    entries: stableEntries,
  });

  const stableIndex = {
    schemaVersion: INDEX_SCHEMA_VERSION,
    channel: "stable",
    sources: {
      java: stableJava,
    },
    containers: stableContainers.list,
    owners: stableOwners.list,
    entries: stableEntries,
  };

  // Beta channel: Beta Java SDK + Python SDK
  const betaContainers = createStringTable();
  const betaOwners = createStringTable();
  const betaEntries = [];
  const betaJava = appendJavaSdkEntries({
    sdkDir: join(repoRoot, "public", "api", "sdk-beta"),
    label: "public/api/sdk-beta",
    basePath: "/docs/sdk-beta",
    containers: betaContainers,
    owners: betaOwners,
    entries: betaEntries,
  });
  const betaPython = appendPythonSdkEntries({
    sdkDir: join(repoRoot, "public", "api", "python-sdk"),
    metadataPath: join(repoRoot, "python-sdk-metadata.json"),
    label: "public/api/python-sdk",
    basePath: "/docs/python-sdk",
    containers: betaContainers,
    entries: betaEntries,
  });

  const betaIndex = {
    schemaVersion: INDEX_SCHEMA_VERSION,
    channel: "beta",
    sources: {
      java: betaJava,
      python: betaPython,
    },
    containers: betaContainers.list,
    owners: betaOwners.list,
    entries: betaEntries,
  };

  return { stableIndex, betaIndex };
}

/**
 * Generates and writes `lib/generated/sdk-symbols-{stable,beta}.json`.
 *
 * @param {string} [repoRoot]
 */
export function writeChannelSdkSymbolIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  const { stableIndex, betaIndex } = buildChannelSdkSymbolIndexes(repoRoot);
  const outDir = join(repoRoot, GENERATED_INDEX_DIR);
  mkdirSync(outDir, { recursive: true });

  const stablePath = join(outDir, STABLE_INDEX_FILENAME);
  const betaPath = join(outDir, BETA_INDEX_FILENAME);
  writeFileSync(stablePath, `${JSON.stringify(stableIndex)}\n`, "utf8");
  writeFileSync(betaPath, `${JSON.stringify(betaIndex)}\n`, "utf8");

  return { stablePath, betaPath, stableIndex, betaIndex };
}

export function main() {
  const { stablePath, betaPath, stableIndex, betaIndex } = writeChannelSdkSymbolIndexes();
  const sJava = stableIndex.sources.java;
  const bJava = betaIndex.sources.java;
  const bPy = betaIndex.sources.python;
  console.log(
    `Built SDK symbol indexes:\n` +
      `  stable (${stablePath}): Java ${sJava.version} (${sJava.counts.packages} packages, ${sJava.counts.types} types, ${sJava.counts.members} members)\n` +
      `  beta   (${betaPath}): Java ${bJava.version} (${bJava.counts.packages} packages, ${bJava.counts.types} types, ${bJava.counts.members} members) + Python ${bPy.version} (${bPy.counts.modules} modules, ${bPy.counts.symbols} symbols)`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
