import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "..");
export const GENERATED_INDEX_DIR = join("lib", "generated");
export const STABLE_CATALOG_FILENAME = "mcp-catalog-stable.json";
export const BETA_CATALOG_FILENAME = "mcp-catalog-beta.json";
export const MCP_INDEX_SCHEMA_VERSION = 1;

function readJsonFile(filePath, label) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required ${label}: ${filePath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Malformed JSON in ${label} (${filePath}): ${error.message}`);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`Invalid ${label} (${filePath}): expected JSON object.`);
  }
  return parsed;
}

function validateChannelCatalog(catalog, channel, channelManifest) {
  if (catalog.format !== "turboism-docs.mcp-catalog/v1") {
    throw new Error(
      `Invalid MCP catalog format for ${channel}: expected "turboism-docs.mcp-catalog/v1", got "${catalog.format}".`,
    );
  }
  if (catalog.channel !== channel) {
    throw new Error(
      `Channel mismatch in MCP catalog: expected "${channel}", got "${catalog.channel}".`,
    );
  }
  if (!Array.isArray(catalog.tools) || catalog.tools.length === 0) {
    throw new Error(`MCP catalog for ${channel} must contain at least one tool.`);
  }
  if (!Array.isArray(catalog.resources) || catalog.resources.length === 0) {
    throw new Error(`MCP catalog for ${channel} must contain at least one resource.`);
  }
  if (!Array.isArray(catalog.prompts) || catalog.prompts.length === 0) {
    throw new Error(`MCP catalog for ${channel} must contain at least one prompt.`);
  }
  if (!Array.isArray(catalog.errorCodes) || catalog.errorCodes.length === 0) {
    throw new Error(`MCP catalog for ${channel} must contain at least one error code.`);
  }

  const seenAnchors = new Set();
  for (const list of [catalog.tools, catalog.resources, catalog.prompts, catalog.errorCodes]) {
    for (const item of list) {
      if (typeof item.anchor !== "string" || !item.anchor.trim()) {
        throw new Error(`MCP catalog entry in ${channel} is missing a valid anchor.`);
      }
      if (seenAnchors.has(item.anchor)) {
        throw new Error(`Duplicate MCP catalog anchor "${item.anchor}" in ${channel}.`);
      }
      seenAnchors.add(item.anchor);
    }
  }

  // Enforce Stable channel disallowedTerms guard so Beta-only concepts never leak into Stable.
  const channelConfig = channelManifest?.channels?.[channel];
  if (channel === "stable" && Array.isArray(channelConfig?.disallowedTerms)) {
    const serializedLower = JSON.stringify(catalog).toLowerCase();
    for (const term of channelConfig.disallowedTerms) {
      if (serializedLower.includes(term.toLowerCase())) {
        throw new Error(
          `Stable MCP catalog contains disallowed term "${term}". Re-sync from the Stable release tag.`,
        );
      }
    }
  }
}

function buildSearchEntries(catalog) {
  const entries = [];

  for (const tool of catalog.tools) {
    entries.push({
      kind: "tool",
      name: tool.name,
      domain: tool.domain,
      anchor: tool.anchor,
      effect: tool.effect,
      readOnly: Boolean(tool.readOnly),
      transactionEligible: Boolean(tool.transactionEligible),
      description: tool.description,
      inputSummary: tool.inputSummary ?? "",
      outputSummary: tool.outputSummary ?? "",
    });
  }

  for (const resource of catalog.resources) {
    entries.push({
      kind: resource.kind === "template" ? "template" : "resource",
      name: resource.uri,
      domain: resource.domain,
      anchor: resource.anchor,
      effect: "READ",
      readOnly: true,
      transactionEligible: false,
      mimeType: resource.mimeType ?? "application/json",
      description: resource.description,
    });
  }

  for (const prompt of catalog.prompts) {
    entries.push({
      kind: "prompt",
      name: prompt.name,
      title: prompt.title,
      domain: "prompts",
      anchor: prompt.anchor,
      effect: "READ",
      readOnly: true,
      transactionEligible: false,
      description: {
        en: prompt.description,
        zh: prompt.description,
        ja: prompt.description,
        ko: prompt.description,
      },
    });
  }

  return entries;
}

/**
 * Builds normalized channel-isolated MCP catalog index payloads from the tracked
 * `lib/mcp/catalog-{stable,beta}.json` source artifacts.
 *
 * @param {string} [repoRoot]
 */
export function buildChannelMcpCatalogIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  const manifest = readJsonFile(join(repoRoot, "docs-channels.json"), "docs-channels.json");
  const stableSource = readJsonFile(
    join(repoRoot, "lib", "mcp", "catalog-stable.json"),
    "lib/mcp/catalog-stable.json",
  );
  const betaSource = readJsonFile(
    join(repoRoot, "lib", "mcp", "catalog-beta.json"),
    "lib/mcp/catalog-beta.json",
  );

  validateChannelCatalog(stableSource, "stable", manifest);
  validateChannelCatalog(betaSource, "beta", manifest);

  const toGenerated = (source) => ({
    schemaVersion: MCP_INDEX_SCHEMA_VERSION,
    format: source.format,
    channel: source.channel,
    version: source.version,
    pluginVersion: source.pluginVersion,
    protocolVersion: source.protocolVersion,
    sourceRef: source.sourceRef,
    sourceCommit: source.sourceCommit,
    counts: source.counts,
    domains: source.domains,
    entries: buildSearchEntries(source),
    errorCodes: source.errorCodes,
  });

  return {
    stableIndex: toGenerated(stableSource),
    betaIndex: toGenerated(betaSource),
  };
}

/**
 * Generates and writes `lib/generated/mcp-catalog-{stable,beta}.json`.
 *
 * @param {string} [repoRoot]
 */
export function writeChannelMcpCatalogIndexes(repoRoot = DEFAULT_REPO_ROOT) {
  const { stableIndex, betaIndex } = buildChannelMcpCatalogIndexes(repoRoot);
  const outDir = join(repoRoot, GENERATED_INDEX_DIR);
  mkdirSync(outDir, { recursive: true });

  const stablePath = join(outDir, STABLE_CATALOG_FILENAME);
  const betaPath = join(outDir, BETA_CATALOG_FILENAME);
  writeFileSync(stablePath, `${JSON.stringify(stableIndex)}\n`, "utf8");
  writeFileSync(betaPath, `${JSON.stringify(betaIndex)}\n`, "utf8");

  return { stablePath, betaPath, stableIndex, betaIndex };
}

export function main() {
  const { stablePath, betaPath, stableIndex, betaIndex } = writeChannelMcpCatalogIndexes();
  console.log(
    `Built MCP catalog indexes:\n` +
      `  stable (${stablePath}): ${stableIndex.version} (${stableIndex.counts.tools} tools, ${stableIndex.counts.resources} resources, ${stableIndex.counts.templates} templates, ${stableIndex.counts.prompts} prompts)\n` +
      `  beta   (${betaPath}): ${betaIndex.version} (${betaIndex.counts.tools} tools, ${betaIndex.counts.resources} resources, ${betaIndex.counts.templates} templates, ${betaIndex.counts.prompts} prompts)`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
