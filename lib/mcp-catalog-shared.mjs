import betaCatalog from "./mcp/catalog-beta.json" with { type: "json" };
import stableCatalog from "./mcp/catalog-stable.json" with { type: "json" };
import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import { normalizeLocale } from "./compatibility-shared.mjs";

export const MCP_CATALOG_UI_STRINGS = Object.freeze({
  en: {
    summaryHeading: "Catalog snapshot",
    releaseLabel: "Turboism release",
    pluginVersionLabel: "MCP plugin",
    protocolLabel: "Protocol",
    toolsLabel: "Tools",
    resourcesLabel: "Resources",
    templatesLabel: "Templates",
    promptsLabel: "Prompts",
    domainsLabel: "Domains",
    jumpToLabel: "Jump to",
    toolsSection: "Tools by domain",
    resourcesSection: "Resources",
    templatesSection: "Resource templates",
    promptsSection: "Prompts",
    errorsSection: "Error codes and recovery",
    colTool: "Tool",
    colEffect: "Effect",
    colDescription: "Description",
    colSchema: "Input / Output",
    colUri: "URI",
    colUriTemplate: "URI template",
    colPrompt: "Prompt",
    colErrorCode: "Code",
    colLayer: "Layer",
    colRecovery: "Recovery",
    txEligibleBadge: "TX",
    txEligibleTitle: "Transaction eligible",
    inputPrefix: "In:",
    outputPrefix: "Out:",
    effectLabels: {
      READ: "READ",
      UNDOABLE_WRITE: "UNDOABLE_WRITE",
      HISTORY_CONTROL: "HISTORY_CONTROL",
      EXTERNAL_SIDE_EFFECT: "EXTERNAL_SIDE_EFFECT",
      TRANSACTION_CONTROL: "TRANSACTION_CONTROL",
    },
    layerLabels: {
      "json-rpc": "JSON-RPC",
      resource: "Resource",
      tool: "Tool",
    },
    llmsTitle: "Turboism MCP Server Catalog",
    llmsIntro: (releaseVersion, pluginVersion, protocolVersion) =>
      `Synced MCP catalog for Turboism ${releaseVersion} (MCP plugin ${pluginVersion}, protocol ${protocolVersion}). All endpoints are local loopback only (127.0.0.1); use TurboismMcpBridge (stdio) instead of exposing mcp.token.`,
  },
  zh: {
    summaryHeading: "目录快照",
    releaseLabel: "Turboism 版本",
    pluginVersionLabel: "MCP 插件",
    protocolLabel: "协议版本",
    toolsLabel: "工具",
    resourcesLabel: "资源",
    templatesLabel: "资源模板",
    promptsLabel: "Prompt",
    domainsLabel: "功能域",
    jumpToLabel: "快速跳转",
    toolsSection: "按功能域分组的工具",
    resourcesSection: "资源",
    templatesSection: "资源模板",
    promptsSection: "Prompt 模板",
    errorsSection: "错误码与恢复建议",
    colTool: "工具",
    colEffect: "操作类型",
    colDescription: "说明",
    colSchema: "输入 / 输出",
    colUri: "URI",
    colUriTemplate: "URI 模板",
    colPrompt: "Prompt",
    colErrorCode: "错误码",
    colLayer: "层级",
    colRecovery: "恢复方式",
    txEligibleBadge: "事务",
    txEligibleTitle: "支持在事务中批处理",
    inputPrefix: "输入：",
    outputPrefix: "输出：",
    effectLabels: {
      READ: "READ",
      UNDOABLE_WRITE: "UNDOABLE_WRITE",
      HISTORY_CONTROL: "HISTORY_CONTROL",
      EXTERNAL_SIDE_EFFECT: "EXTERNAL_SIDE_EFFECT",
      TRANSACTION_CONTROL: "TRANSACTION_CONTROL",
    },
    layerLabels: {
      "json-rpc": "JSON-RPC",
      resource: "资源",
      tool: "工具",
    },
    llmsTitle: "Turboism MCP Server 目录",
    llmsIntro: (releaseVersion, pluginVersion, protocolVersion) =>
      `Turboism ${releaseVersion} 的同步 MCP 目录（MCP 插件 ${pluginVersion}，协议 ${protocolVersion}）。仅监听本机回环 127.0.0.1；请通过 TurboismMcpBridge（stdio）接入，切勿暴露 mcp.token。`,
  },
  ja: {
    summaryHeading: "カタログスナップショット",
    releaseLabel: "Turboism リリース",
    pluginVersionLabel: "MCP プラグイン",
    protocolLabel: "プロトコル",
    toolsLabel: "ツール",
    resourcesLabel: "リソース",
    templatesLabel: "テンプレート",
    promptsLabel: "プロンプト",
    domainsLabel: "ドメイン",
    jumpToLabel: "移動",
    toolsSection: "ドメイン別ツール",
    resourcesSection: "リソース",
    templatesSection: "リソーステンプレート",
    promptsSection: "プロンプト",
    errorsSection: "エラーコードと復旧手順",
    colTool: "ツール",
    colEffect: "操作種別",
    colDescription: "説明",
    colSchema: "入力 / 出力",
    colUri: "URI",
    colUriTemplate: "URI テンプレート",
    colPrompt: "プロンプト",
    colErrorCode: "コード",
    colLayer: "レイヤー",
    colRecovery: "復旧方法",
    txEligibleBadge: "TX",
    txEligibleTitle: "トランザクション対応",
    inputPrefix: "入力:",
    outputPrefix: "出力:",
    effectLabels: {
      READ: "READ",
      UNDOABLE_WRITE: "UNDOABLE_WRITE",
      HISTORY_CONTROL: "HISTORY_CONTROL",
      EXTERNAL_SIDE_EFFECT: "EXTERNAL_SIDE_EFFECT",
      TRANSACTION_CONTROL: "TRANSACTION_CONTROL",
    },
    layerLabels: {
      "json-rpc": "JSON-RPC",
      resource: "リソース",
      tool: "ツール",
    },
    llmsTitle: "Turboism MCP Server カタログ",
    llmsIntro: (releaseVersion, pluginVersion, protocolVersion) =>
      `Turboism ${releaseVersion}（MCP プラグイン ${pluginVersion}、プロトコル ${protocolVersion}）向けの同期済み MCP カタログです。127.0.0.1 ループバック専用のため、mcp.token を露出せず TurboismMcpBridge（stdio）を使用してください。`,
  },
  ko: {
    summaryHeading: "카탈로그 스냅샷",
    releaseLabel: "Turboism 릴리스",
    pluginVersionLabel: "MCP 플러그인",
    protocolLabel: "프로토콜",
    toolsLabel: "도구",
    resourcesLabel: "리소스",
    templatesLabel: "템플릿",
    promptsLabel: "프롬프트",
    domainsLabel: "도메인",
    jumpToLabel: "바로가기",
    toolsSection: "도메인별 도구",
    resourcesSection: "리소스",
    templatesSection: "리소스 템플릿",
    promptsSection: "프롬프트",
    errorsSection: "오류 코드 및 복구 방법",
    colTool: "도구",
    colEffect: "작업 유형",
    colDescription: "설명",
    colSchema: "입력 / 출력",
    colUri: "URI",
    colUriTemplate: "URI 템플릿",
    colPrompt: "프롬프트",
    colErrorCode: "코드",
    colLayer: "계층",
    colRecovery: "복구 방법",
    txEligibleBadge: "TX",
    txEligibleTitle: "트랜잭션 지원",
    inputPrefix: "입력:",
    outputPrefix: "출력:",
    effectLabels: {
      READ: "READ",
      UNDOABLE_WRITE: "UNDOABLE_WRITE",
      HISTORY_CONTROL: "HISTORY_CONTROL",
      EXTERNAL_SIDE_EFFECT: "EXTERNAL_SIDE_EFFECT",
      TRANSACTION_CONTROL: "TRANSACTION_CONTROL",
    },
    layerLabels: {
      "json-rpc": "JSON-RPC",
      resource: "리소스",
      tool: "도구",
    },
    llmsTitle: "Turboism MCP Server 카탈로그",
    llmsIntro: (releaseVersion, pluginVersion, protocolVersion) =>
      `Turboism ${releaseVersion}(MCP 플러그인 ${pluginVersion}, 프로토콜 ${protocolVersion})용 동기화된 MCP 카탈로그입니다. 127.0.0.1 루프백 전용이므로 mcp.token을 노출하지 말고 TurboismMcpBridge(stdio)를 사용하세요.`,
  },
});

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
