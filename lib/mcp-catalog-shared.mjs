import betaCatalog from "./mcp/catalog-beta.json" with { type: "json" };
import stableCatalog from "./mcp/catalog-stable.json" with { type: "json" };
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";
import { MCP_CATALOG_UI_STRINGS, MCP_OPERATION_EFFECTS } from "./mcp-catalog-ui-strings.mjs";

export { MCP_CATALOG_UI_STRINGS, MCP_OPERATION_EFFECTS };

function normalizeCatalogData(raw) {
  const allResources = Array.isArray(raw.resources) ? raw.resources : [];
  const staticResources = allResources.filter((item) => item.kind !== "template");
  const templateResources = Array.isArray(raw.resourceTemplates)
    ? raw.resourceTemplates
    : allResources
        .filter((item) => item.kind === "template")
        .map((item) => ({
          ...item,
          uriTemplate: item.uriTemplate ?? item.uri,
        }));

  return {
    ...raw,
    releaseVersion: raw.releaseVersion ?? raw.version ?? "",
    resources: staticResources,
    resourceTemplates: templateResources,
  };
}

const normalizedStableCatalog = normalizeCatalogData(stableCatalog);
const normalizedBetaCatalog = normalizeCatalogData(betaCatalog);

export function getMcpCatalogData(channel = CHANNEL_STABLE) {
  return channel === CHANNEL_BETA ? normalizedBetaCatalog : normalizedStableCatalog;
}

export function getLocalizedText(localized, locale = "en") {
  if (!localized || typeof localized !== "object") {
    return typeof localized === "string" ? localized : "";
  }
  const safeLocale = normalizeLocale(locale);
  return localized[safeLocale] ?? localized.en ?? "";
}

export function groupMcpToolsByDomain(catalog) {
  const byDomain = new Map();
  for (const domain of catalog.domains) {
    byDomain.set(domain.id, { ...domain, tools: [] });
  }
  for (const tool of catalog.tools) {
    if (!byDomain.has(tool.domain)) {
      byDomain.set(tool.domain, {
        id: tool.domain,
        anchor: `mcp-domain-${tool.domain}`,
        label: { en: tool.domain, zh: tool.domain, ja: tool.domain, ko: tool.domain },
        toolCount: 0,
        tools: [],
      });
    }
    byDomain.get(tool.domain).tools.push(tool);
  }
  return [...byDomain.values()].filter((group) => group.tools.length > 0);
}

function escapeTableCell(value) {
  return String(value ?? "")
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("|", "\\|")
    .trim();
}

function renderMarkdownTable(headers, rows) {
  const headerLine = `| ${headers.map(escapeTableCell).join(" | ")} |`;
  const separatorLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const bodyLines = rows.map((row) => `| ${row.map(escapeTableCell).join(" | ")} |`);
  return [headerLine, separatorLine, ...bodyLines].join("\n");
}

export function renderMcpCatalogSummaryMarkdown({ locale = "en", channel = CHANNEL_STABLE } = {}) {
  const safeLocale = normalizeLocale(locale);
  const catalog = getMcpCatalogData(channel);
  const s = MCP_CATALOG_UI_STRINGS[safeLocale];

  return [
    `- **${s.releaseLabel}:** \`${catalog.releaseVersion}\` (${s.pluginVersionLabel} \`${catalog.pluginVersion}\`, ${s.protocolLabel} \`${catalog.protocolVersion}\`)`,
    `- **${s.toolsLabel}:** ${catalog.counts.tools} (${catalog.counts.domains} ${s.domainsLabel}) · **${s.resourcesLabel}:** ${catalog.counts.resources} · **${s.templatesLabel}:** ${catalog.counts.templates} · **${s.promptsLabel}:** ${catalog.counts.prompts}`,
  ].join("\n");
}

export function renderMcpCatalogReferenceMarkdown({
  locale = "en",
  channel = CHANNEL_STABLE,
} = {}) {
  const safeLocale = normalizeLocale(locale);
  const catalog = getMcpCatalogData(channel);
  const s = MCP_CATALOG_UI_STRINGS[safeLocale];
  const groups = groupMcpToolsByDomain(catalog);

  const sections = [];

  sections.push(`### ${s.toolsSection}`);
  for (const group of groups) {
    const label = getLocalizedText(group.label, safeLocale);
    sections.push(`#### ${label} (\`${group.id}\`, ${group.tools.length})`);
    sections.push(
      renderMarkdownTable(
        [s.colTool, s.colEffect, s.colDescription, s.colSchema],
        group.tools.map((tool) => [
          `\`${tool.name}\``,
          `\`${tool.effect}\`${tool.transactionEligible ? ` (${s.txEligibleBadge})` : ""}`,
          getLocalizedText(tool.description, safeLocale),
          `${s.inputPrefix} ${tool.inputSummary}; ${s.outputPrefix} ${tool.outputSummary}`,
        ]),
      ),
    );
  }

  sections.push(`### ${s.resourcesSection}`);
  sections.push(
    renderMarkdownTable(
      [s.colUri, s.colDescription],
      catalog.resources.map((resource) => [
        `\`${resource.uri}\``,
        getLocalizedText(resource.description, safeLocale),
      ]),
    ),
  );

  sections.push(`### ${s.templatesSection}`);
  sections.push(
    renderMarkdownTable(
      [s.colUriTemplate, s.colDescription],
      catalog.resourceTemplates.map((template) => [
        `\`${template.uriTemplate}\``,
        getLocalizedText(template.description, safeLocale),
      ]),
    ),
  );

  sections.push(`### ${s.promptsSection}`);
  sections.push(
    renderMarkdownTable(
      [s.colPrompt, s.colDescription],
      catalog.prompts.map((prompt) => [
        `\`${prompt.name}\``,
        getLocalizedText(prompt.description, safeLocale),
      ]),
    ),
  );

  sections.push(`### ${s.errorsSection}`);
  sections.push(
    renderMarkdownTable(
      [s.colErrorCode, s.colLayer, s.colDescription, s.colRecovery],
      catalog.errorCodes.map((err) => [
        `\`${err.code}\``,
        s.layerLabels[err.layer] ?? err.layer,
        getLocalizedText(err.summary, safeLocale),
        getLocalizedText(err.recovery, safeLocale),
      ]),
    ),
  );

  return sections.join("\n\n");
}

export function buildMcpLlmsSummary({
  channel = CHANNEL_STABLE,
  locale = "en",
  baseUrl = "https://turboism.dev",
} = {}) {
  const safeChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  const safeLocale = normalizeLocale(locale);
  const catalog = getMcpCatalogData(safeChannel);
  const s = MCP_CATALOG_UI_STRINGS[safeLocale];
  const groups = groupMcpToolsByDomain(catalog);
  const channelPrefix = safeChannel === CHANNEL_BETA ? "/beta" : "";
  const mcpPageUrl = `${baseUrl}/docs/${safeLocale}${channelPrefix}/build-a-plugin/mcp`;

  const lines = [
    `# ${s.llmsTitle} (${safeChannel === CHANNEL_BETA ? "Beta" : "Stable"} ${catalog.releaseVersion})`,
    "",
    `> ${s.llmsIntro(catalog.releaseVersion, catalog.pluginVersion, catalog.protocolVersion)}`,
    "",
    `- Documentation: ${mcpPageUrl}`,
    `- Counts: ${catalog.counts.tools} tools (${catalog.counts.domains} domains), ${catalog.counts.resources} resources, ${catalog.counts.templates} resource templates, ${catalog.counts.prompts} prompts`,
    "",
    `## ${s.toolsSection}`,
  ];

  for (const group of groups) {
    lines.push("");
    lines.push(`### ${getLocalizedText(group.label, safeLocale)} (\`${group.id}\`)`);
    for (const tool of group.tools) {
      lines.push(
        `- [\`${tool.name}\`](${mcpPageUrl}#${tool.anchor}) [${tool.effect}]: ${getLocalizedText(tool.description, safeLocale)}`,
      );
    }
  }

  lines.push("");
  lines.push(`## ${s.resourcesSection}`);
  lines.push("");
  for (const resource of catalog.resources) {
    lines.push(
      `- [\`${resource.uri}\`](${mcpPageUrl}#${resource.anchor}): ${getLocalizedText(resource.description, safeLocale)}`,
    );
  }

  lines.push("");
  lines.push(`## ${s.templatesSection}`);
  lines.push("");
  for (const template of catalog.resourceTemplates) {
    lines.push(
      `- [\`${template.uriTemplate}\`](${mcpPageUrl}#${template.anchor}): ${getLocalizedText(template.description, safeLocale)}`,
    );
  }

  lines.push("");
  lines.push(`## ${s.promptsSection}`);
  lines.push("");
  for (const prompt of catalog.prompts) {
    lines.push(
      `- [\`${prompt.name}\`](${mcpPageUrl}#${prompt.anchor}): ${getLocalizedText(prompt.description, safeLocale)}`,
    );
  }

  lines.push("");
  lines.push(`## ${s.errorsSection}`);
  lines.push("");
  for (const err of catalog.errorCodes) {
    lines.push(
      `- \`${err.code}\` (${err.layer}): ${getLocalizedText(err.summary, safeLocale)} — ${getLocalizedText(err.recovery, safeLocale)}`,
    );
  }

  return lines.join("\n").trim() + "\n";
}
