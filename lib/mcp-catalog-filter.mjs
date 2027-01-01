import { filterMcpCatalog, isCatalogAnchorHidden } from "./mcp-catalog-client.mjs";
import { MCP_CATALOG_UI_STRINGS } from "./mcp-catalog-ui-strings.mjs";

export { filterMcpCatalog, isCatalogAnchorHidden };

function buildSearchText(parts) {
  return parts
    .map((part) => (Array.isArray(part) ? part.join(" ") : String(part ?? "")))
    .join(" ")
    .toLowerCase();
}

function getLocalizedEntryText(localized, locale) {
  if (!localized || typeof localized !== "object") {
    return typeof localized === "string" ? localized : "";
  }
  return localized[locale] ?? localized.en ?? "";
}

/**
 * Builds a compact, single-locale filter index that can be serialized across the
 * Server -> Client Component boundary without bundling raw catalog JSON files.
 */
export function buildMcpCatalogFilterIndex({ catalog, groups, locale = "en" }) {
  const ui = MCP_CATALOG_UI_STRINGS[locale] ?? MCP_CATALOG_UI_STRINGS.en;
  const domainLabelById = new Map();
  const domains = [];
  const tools = [];

  for (const group of groups) {
    const localizedDomainLabel = getLocalizedEntryText(group.label, locale);
    domainLabelById.set(group.id, localizedDomainLabel);
    domains.push({
      id: group.id,
      anchor: group.anchor,
      total: group.tools.length,
    });

    for (const tool of group.tools) {
      tools.push({
        anchor: tool.anchor,
        domain: group.id,
        effect: tool.effect,
        transactionEligible: Boolean(tool.transactionEligible),
        searchText: buildSearchText([
          tool.name,
          group.id,
          localizedDomainLabel,
          getLocalizedEntryText(tool.description, locale),
          tool.inputSummary,
          tool.outputSummary,
        ]),
      });
    }
  }

  const resources = (catalog.resources ?? []).map((resource) => ({
    anchor: resource.anchor,
    searchText: buildSearchText([
      resource.uri,
      resource.domain,
      domainLabelById.get(resource.domain) ?? "",
      getLocalizedEntryText(resource.description, locale),
    ]),
  }));

  const resourceTemplates = (catalog.resourceTemplates ?? []).map((template) => ({
    anchor: template.anchor,
    searchText: buildSearchText([
      template.uriTemplate,
      template.domain,
      domainLabelById.get(template.domain) ?? "",
      getLocalizedEntryText(template.description, locale),
    ]),
  }));

  const prompts = (catalog.prompts ?? []).map((prompt) => ({
    anchor: prompt.anchor,
    searchText: buildSearchText([
      prompt.name,
      prompt.title,
      getLocalizedEntryText(prompt.description, locale),
      prompt.arguments,
    ]),
  }));

  const errorCodes = (catalog.errorCodes ?? []).map((err) => ({
    anchor: err.anchor,
    searchText: buildSearchText([
      err.code,
      err.layer,
      ui.layerLabels[err.layer] ?? err.layer,
      getLocalizedEntryText(err.summary, locale),
      getLocalizedEntryText(err.recovery, locale),
    ]),
  }));

  return {
    domains,
    tools,
    resources,
    resourceTemplates,
    prompts,
    errorCodes,
  };
}
