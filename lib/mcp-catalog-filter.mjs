import { MCP_CATALOG_UI_STRINGS } from "./mcp-catalog-ui-strings.mjs";

function normalizeSearchValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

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

function matchesQueryTokens(searchText, tokens) {
  if (tokens.length === 0) {
    return true;
  }
  for (const token of tokens) {
    if (!searchText.includes(token)) {
      return false;
    }
  }
  return true;
}

/**
 * Evaluates active keyword, effect, and transaction-eligibility filters against the
 * precomputed catalog filter index.
 */
export function filterMcpCatalog(index, { query = "", effects = [], txOnly = false } = {}) {
  const normalizedQuery = normalizeSearchValue(query);
  const queryTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
  const effectSet = new Set(Array.isArray(effects) ? effects : []);
  const hasQuery = queryTokens.length > 0;
  const hasToolFilter = effectSet.size > 0 || Boolean(txOnly);
  const hasActiveFilter = hasQuery || hasToolFilter;

  const domainCounts = new Map();
  for (const domain of index.domains) {
    domainCounts.set(domain.id, 0);
  }

  const visibleToolAnchors = new Set();
  for (const tool of index.tools) {
    if (effectSet.size > 0 && !effectSet.has(tool.effect)) {
      continue;
    }
    if (txOnly && !tool.transactionEligible) {
      continue;
    }
    if (!matchesQueryTokens(tool.searchText, queryTokens)) {
      continue;
    }
    visibleToolAnchors.add(tool.anchor);
    domainCounts.set(tool.domain, (domainCounts.get(tool.domain) ?? 0) + 1);
  }

  const visibleDomainIds = new Set();
  for (const domain of index.domains) {
    if ((domainCounts.get(domain.id) ?? 0) > 0) {
      visibleDomainIds.add(domain.id);
    }
  }

  const visibleResourceAnchors = new Set();
  for (const item of index.resources) {
    if (matchesQueryTokens(item.searchText, queryTokens)) {
      visibleResourceAnchors.add(item.anchor);
    }
  }

  const visibleTemplateAnchors = new Set();
  for (const item of index.resourceTemplates) {
    if (matchesQueryTokens(item.searchText, queryTokens)) {
      visibleTemplateAnchors.add(item.anchor);
    }
  }

  const visiblePromptAnchors = new Set();
  for (const item of index.prompts) {
    if (matchesQueryTokens(item.searchText, queryTokens)) {
      visiblePromptAnchors.add(item.anchor);
    }
  }

  const visibleErrorAnchors = new Set();
  for (const item of index.errorCodes) {
    if (matchesQueryTokens(item.searchText, queryTokens)) {
      visibleErrorAnchors.add(item.anchor);
    }
  }

  const matchedTools = visibleToolAnchors.size;
  const matchedResources = visibleResourceAnchors.size;
  const matchedTemplates = visibleTemplateAnchors.size;
  const matchedPrompts = visiblePromptAnchors.size;
  const matchedErrors = visibleErrorAnchors.size;

  return {
    hasActiveFilter,
    hasQuery,
    hasToolFilter,
    visibleToolAnchors,
    visibleResourceAnchors,
    visibleTemplateAnchors,
    visiblePromptAnchors,
    visibleErrorAnchors,
    domainCounts,
    visibleDomainIds,
    matchedTools,
    totalTools: index.tools.length,
    matchedDomains: visibleDomainIds.size,
    totalDomains: index.domains.length,
    matchedResources,
    totalResources: index.resources.length,
    matchedTemplates,
    totalTemplates: index.resourceTemplates.length,
    matchedPrompts,
    totalPrompts: index.prompts.length,
    matchedErrors,
    totalErrors: index.errorCodes.length,
    totalMatched:
      matchedTools + matchedResources + matchedTemplates + matchedPrompts + matchedErrors,
  };
}

/**
 * Returns true if `anchor` refers to an MCP catalog section, domain, or entry that is
 * currently hidden by the active filter state.
 */
export function isCatalogAnchorHidden(anchor, index, filterResult) {
  if (!anchor || !filterResult.hasActiveFilter) {
    return false;
  }

  if (anchor === "mcp-catalog-tools") {
    return filterResult.totalMatched === 0;
  }
  if (anchor === "mcp-catalog-resources") {
    return filterResult.hasQuery && filterResult.matchedResources === 0;
  }
  if (anchor === "mcp-catalog-templates") {
    return filterResult.hasQuery && filterResult.matchedTemplates === 0;
  }
  if (anchor === "mcp-catalog-prompts") {
    return filterResult.hasQuery && filterResult.matchedPrompts === 0;
  }
  if (anchor === "mcp-catalog-errors") {
    return filterResult.hasQuery && filterResult.matchedErrors === 0;
  }

  const domain = index.domains.find((item) => item.anchor === anchor);
  if (domain) {
    return !filterResult.visibleDomainIds.has(domain.id);
  }

  if (index.tools.some((item) => item.anchor === anchor)) {
    return !filterResult.visibleToolAnchors.has(anchor);
  }
  if (index.resources.some((item) => item.anchor === anchor)) {
    return !filterResult.visibleResourceAnchors.has(anchor);
  }
  if (index.resourceTemplates.some((item) => item.anchor === anchor)) {
    return !filterResult.visibleTemplateAnchors.has(anchor);
  }
  if (index.prompts.some((item) => item.anchor === anchor)) {
    return !filterResult.visiblePromptAnchors.has(anchor);
  }
  if (index.errorCodes.some((item) => item.anchor === anchor)) {
    return !filterResult.visibleErrorAnchors.has(anchor);
  }

  return false;
}
