export const MCP_OPERATION_EFFECTS = Object.freeze([
  "READ",
  "UNDOABLE_WRITE",
  "HISTORY_CONTROL",
  "EXTERNAL_SIDE_EFFECT",
  "TRANSACTION_CONTROL",
]);

const MCP_CATALOG_PAGE_PATH_PATTERN = /^build-a-plugin\/mcp(?:\.(?:en|zh|ja|ko))?(?:\.mdx?)?$/i;

/**
 * Returns true when `pagePath` points to one of the localized MCP catalog documentation pages
 * (`build-a-plugin/mcp.{mdx,zh.mdx,ja.mdx,ko.mdx}` across Stable and Beta channels).
 */
export function isMcpCatalogPagePath(pagePath) {
  const normalized = String(pagePath ?? "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .trim();
  if (!normalized) {
    return false;
  }
  return MCP_CATALOG_PAGE_PATH_PATTERN.test(normalized);
}

/**
 * Substitutes `{key}` placeholders in a single pass so replacement values containing
 * braces (such as URI templates like `turboism://model/{id}`) are never re-interpolated.
 */
export function formatMcpTemplate(template, values) {
  return String(template ?? "").replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match,
  );
}

export function formatMcpFilterResultsSummary(
  template,
  { matchedTools, totalTools, matchedDomains, totalDomains },
) {
  return formatMcpTemplate(template, {
    matchedTools,
    totalTools,
    matchedDomains,
    totalDomains,
  });
}

export function formatMcpCopyMessage(template, value) {
  return formatMcpTemplate(template, { value });
}

function normalizeSearchValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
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

function collectAnchoredRows(root, selector) {
  const rows = [];
  for (const el of root.querySelectorAll(selector)) {
    rows.push({
      el,
      anchor: el.dataset?.mcpAnchor ?? "",
    });
  }
  return rows;
}

/**
 * Scans the server-rendered MCP catalog container once and caches direct references
 * to all rows, domain groups, domain chips, domain navigation, and sections.
 */
export function buildMcpCatalogDomCache(root) {
  const toolRows = collectAnchoredRows(root, "[data-mcp-tool-row]");
  const resourceRows = collectAnchoredRows(root, "[data-mcp-resource-row]");
  const templateRows = collectAnchoredRows(root, "[data-mcp-template-row]");
  const promptRows = collectAnchoredRows(root, "[data-mcp-prompt-row]");
  const errorRows = collectAnchoredRows(root, "[data-mcp-error-row]");

  const domainGroups = [];
  for (const el of root.querySelectorAll("[data-mcp-domain-group]")) {
    const countEl = el.querySelector("[data-mcp-domain-group-count]");
    domainGroups.push({
      el,
      domainId: el.dataset?.mcpDomain ?? "",
      total: Number(el.dataset?.mcpTotal ?? "0"),
      countEl,
      lastCountText: countEl?.textContent ?? "",
    });
  }

  const domainChips = [];
  for (const el of root.querySelectorAll("[data-mcp-domain-chip]")) {
    const countEl = el.querySelector("[data-mcp-domain-chip-count]");
    domainChips.push({
      el,
      domainId: el.dataset?.mcpDomain ?? "",
      total: Number(el.dataset?.mcpTotal ?? "0"),
      countEl,
      lastCountText: countEl?.textContent ?? "",
    });
  }

  const domainNav = root.querySelector("[data-mcp-domain-nav]");

  const sections = [];
  for (const el of root.querySelectorAll("[data-mcp-section]")) {
    const countEl = el.querySelector("[data-mcp-section-count]");
    sections.push({
      el,
      key: el.dataset?.mcpSection ?? "",
      countEl,
      lastCountText: countEl?.textContent ?? "",
    });
  }

  return {
    toolRows,
    resourceRows,
    templateRows,
    promptRows,
    errorRows,
    domainGroups,
    domainChips,
    domainNav,
    sections,
  };
}

function setHiddenIfChanged(el, nextHidden) {
  if (el.hidden !== nextHidden) {
    el.hidden = nextHidden;
  }
}

function setCountTextIfChanged(item, nextText) {
  if (item.countEl && item.lastCountText !== nextText) {
    item.countEl.textContent = nextText;
    item.lastCountText = nextText;
  }
}

/**
 * Applies `filterResult` onto the cached catalog DOM nodes using diff-only writes.
 */
export function syncMcpCatalogDom(cache, filterResult, toolsLabel) {
  const {
    hasActiveFilter,
    hasQuery,
    visibleToolAnchors,
    visibleResourceAnchors,
    visibleTemplateAnchors,
    visiblePromptAnchors,
    visibleErrorAnchors,
    domainCounts,
    matchedTools,
    totalTools,
    matchedDomains,
    matchedResources,
    totalResources,
    matchedTemplates,
    totalTemplates,
    matchedPrompts,
    totalPrompts,
    matchedErrors,
    totalErrors,
    totalMatched,
  } = filterResult;

  for (const row of cache.toolRows) {
    setHiddenIfChanged(row.el, hasActiveFilter && !visibleToolAnchors.has(row.anchor));
  }

  for (const group of cache.domainGroups) {
    const count = domainCounts.get(group.domainId) ?? 0;
    setHiddenIfChanged(group.el, hasActiveFilter && count === 0);
    setCountTextIfChanged(
      group,
      hasActiveFilter ? `${count} / ${group.total} ${toolsLabel}` : `${group.total} ${toolsLabel}`,
    );
  }

  for (const chip of cache.domainChips) {
    const count = domainCounts.get(chip.domainId) ?? 0;
    setHiddenIfChanged(chip.el, hasActiveFilter && count === 0);
    setCountTextIfChanged(chip, hasActiveFilter ? `(${count}/${chip.total})` : `(${chip.total})`);
  }

  if (cache.domainNav) {
    setHiddenIfChanged(cache.domainNav, hasActiveFilter && matchedDomains === 0);
  }

  for (const row of cache.resourceRows) {
    setHiddenIfChanged(row.el, hasQuery && !visibleResourceAnchors.has(row.anchor));
  }

  for (const row of cache.templateRows) {
    setHiddenIfChanged(row.el, hasQuery && !visibleTemplateAnchors.has(row.anchor));
  }

  for (const row of cache.promptRows) {
    setHiddenIfChanged(row.el, hasQuery && !visiblePromptAnchors.has(row.anchor));
  }

  for (const row of cache.errorRows) {
    setHiddenIfChanged(row.el, hasQuery && !visibleErrorAnchors.has(row.anchor));
  }

  const sectionSpecs = {
    tools: {
      hidden: totalMatched === 0 || (hasActiveFilter && matchedTools === 0),
      countText: hasActiveFilter ? `(${matchedTools} / ${totalTools})` : `(${totalTools})`,
    },
    resources: {
      hidden: hasQuery && matchedResources === 0,
      countText: hasQuery ? `(${matchedResources} / ${totalResources})` : `(${totalResources})`,
    },
    templates: {
      hidden: hasQuery && matchedTemplates === 0,
      countText: hasQuery ? `(${matchedTemplates} / ${totalTemplates})` : `(${totalTemplates})`,
    },
    prompts: {
      hidden: hasQuery && matchedPrompts === 0,
      countText: hasQuery ? `(${matchedPrompts} / ${totalPrompts})` : `(${totalPrompts})`,
    },
    errors: {
      hidden: hasQuery && matchedErrors === 0,
      countText: hasQuery ? `(${matchedErrors} / ${totalErrors})` : `(${totalErrors})`,
    },
  };

  for (const section of cache.sections) {
    const spec = sectionSpecs[section.key];
    if (!spec) continue;
    setHiddenIfChanged(section.el, spec.hidden);
    setCountTextIfChanged(section, spec.countText);
  }
}

function applyCopyButtonState(button, state, label) {
  if (button.dataset) {
    button.dataset.copyState = state;
  } else if (typeof button.setAttribute === "function") {
    button.setAttribute("data-copy-state", state);
  }
  button.setAttribute("aria-label", label);
  button.setAttribute("title", label);
}

/**
 * Creates a container-level delegated click controller for static `[data-mcp-copy-button]`
 * buttons, managing per-button timers, stale async completions, accessible labels, and cleanup.
 */
export function createMcpCopyDelegate({
  strings,
  copyText,
  announce,
  setTimer = (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimer = (timerId) => clearTimeout(timerId),
  successResetMs = 2000,
  errorResetMs = 3000,
}) {
  const buttonStates = new Map();
  let disposed = false;

  async function handleButtonClick(button) {
    const value = button.dataset?.copyValue ?? button.getAttribute?.("data-copy-value") ?? "";
    if (!value) {
      return false;
    }

    const previous = buttonStates.get(button);
    if (previous?.timer !== null && previous?.timer !== undefined) {
      clearTimer(previous.timer);
    }

    const token = (previous?.token ?? 0) + 1;
    buttonStates.set(button, { timer: null, token });

    let ok = false;
    try {
      const result = await copyText(value);
      ok = Boolean(result?.ok);
    } catch {
      ok = false;
    }

    if (disposed) {
      return false;
    }

    const current = buttonStates.get(button);
    if (!current || current.token !== token) {
      return false;
    }

    const nextState = ok ? "copied" : "error";
    const statusLabel = formatMcpCopyMessage(
      ok ? strings.copiedIdentifierStatusTemplate : strings.copyFailedStatusTemplate,
      value,
    );
    applyCopyButtonState(button, nextState, statusLabel);
    announce(statusLabel);

    const resetDelay = ok ? successResetMs : errorResetMs;
    const timer = setTimer(() => {
      if (disposed) return;
      const latest = buttonStates.get(button);
      if (!latest || latest.token !== token) return;
      const idleLabel = formatMcpCopyMessage(strings.copyIdentifierLabelTemplate, value);
      applyCopyButtonState(button, "idle", idleLabel);
      buttonStates.delete(button);
    }, resetDelay);

    buttonStates.set(button, { timer, token });
    return true;
  }

  return {
    handleClick(event) {
      const target = event?.target;
      if (!target || typeof target.closest !== "function") {
        return null;
      }
      const button = target.closest("[data-mcp-copy-button]");
      if (!button) {
        return null;
      }
      return handleButtonClick(button);
    },
    dispose() {
      disposed = true;
      for (const entry of buttonStates.values()) {
        if (entry.timer !== null && entry.timer !== undefined) {
          clearTimer(entry.timer);
        }
      }
      buttonStates.clear();
    },
  };
}
