import type { ReactNode } from "react";
import { McpCatalogInteractive, McpCopyButton } from "@/components/mcp-catalog-interactive";
import { CHANNEL_STABLE, type DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";
import { buildMcpCatalogFilterIndex } from "@/lib/mcp-catalog-filter.mjs";
import {
  getLocalizedText,
  getMcpCatalogData,
  groupMcpToolsByDomain,
  MCP_CATALOG_UI_STRINGS,
  type McpOperationEffect,
} from "@/lib/mcp-catalog-shared.mjs";

interface McpCatalogProps {
  channel?: DocChannel;
  locale?: Language;
}

const EFFECT_BADGE_CLASS: Record<McpOperationEffect, string> = {
  READ: "border-emerald-700/30 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/30 dark:text-emerald-200",
  UNDOABLE_WRITE:
    "border-sky-700/30 bg-sky-500/10 text-sky-900 dark:border-sky-400/30 dark:text-sky-200",
  HISTORY_CONTROL:
    "border-violet-700/30 bg-violet-500/10 text-violet-900 dark:border-violet-400/30 dark:text-violet-200",
  EXTERNAL_SIDE_EFFECT:
    "border-amber-700/30 bg-amber-500/10 text-amber-950 dark:border-amber-400/30 dark:text-amber-200",
  TRANSACTION_CONTROL:
    "border-indigo-700/30 bg-indigo-500/10 text-indigo-900 dark:border-indigo-400/30 dark:text-indigo-200",
};

function McpScrollableTable({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-fd-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
    >
      {children}
    </div>
  );
}

export function McpCatalogSummary({ channel = CHANNEL_STABLE, locale = "en" }: McpCatalogProps) {
  const catalog = getMcpCatalogData(channel);
  const s = MCP_CATALOG_UI_STRINGS[locale];

  const stats = [
    { label: s.toolsLabel, value: catalog.counts.tools, href: "#mcp-catalog-tools" },
    { label: s.resourcesLabel, value: catalog.counts.resources, href: "#mcp-catalog-resources" },
    { label: s.templatesLabel, value: catalog.counts.templates, href: "#mcp-catalog-templates" },
    { label: s.promptsLabel, value: catalog.counts.prompts, href: "#mcp-catalog-prompts" },
    { label: s.domainsLabel, value: catalog.counts.domains, href: "#mcp-catalog-tools" },
  ];

  return (
    <div
      data-mcp-catalog-summary=""
      className="not-prose my-6 rounded-xl border border-fd-border bg-fd-card p-4 text-fd-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fd-border pb-3">
        <div className="text-sm font-semibold text-fd-foreground">{s.summaryHeading}</div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-fd-muted-foreground">
          <span className="rounded-md border border-fd-border bg-fd-secondary px-2 py-0.5 font-mono text-fd-secondary-foreground">
            {s.releaseLabel}: {catalog.releaseVersion}
          </span>
          <span className="rounded-md border border-fd-border bg-fd-secondary px-2 py-0.5 font-mono text-fd-secondary-foreground">
            {s.pluginVersionLabel}: {catalog.pluginVersion}
          </span>
          <span className="rounded-md border border-fd-border bg-fd-secondary px-2 py-0.5 font-mono text-fd-secondary-foreground">
            {s.protocolLabel}: {catalog.protocolVersion}
          </span>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="relative rounded-lg border border-fd-border bg-fd-background px-3 py-2 transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/40 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-fd-primary"
          >
            <dt className="text-xs text-fd-muted-foreground">
              <a
                href={stat.href}
                className="text-fd-muted-foreground! after:absolute after:inset-0 after:rounded-lg focus-visible:underline focus-visible:outline-none!"
              >
                {stat.label}
              </a>
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-fd-foreground">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fd-muted-foreground">
        <span className="font-medium">{s.jumpToLabel}:</span>
        <a
          href="#mcp-catalog-tools"
          className="underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
        >
          {s.toolsSection}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="#mcp-catalog-resources"
          className="underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
        >
          {s.resourcesSection}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="#mcp-catalog-templates"
          className="underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
        >
          {s.templatesSection}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="#mcp-catalog-prompts"
          className="underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
        >
          {s.promptsSection}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="#mcp-catalog-errors"
          className="underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
        >
          {s.errorsSection}
        </a>
      </div>
    </div>
  );
}

export function McpCatalogReference({ channel = CHANNEL_STABLE, locale = "en" }: McpCatalogProps) {
  const catalog = getMcpCatalogData(channel);
  const s = MCP_CATALOG_UI_STRINGS[locale];
  const groups = groupMcpToolsByDomain(catalog);
  const filterIndex = buildMcpCatalogFilterIndex({ catalog, groups, locale });

  return (
    <McpCatalogInteractive locale={locale} filterIndex={filterIndex}>
      <section data-mcp-section="tools" aria-labelledby="mcp-catalog-tools" className="space-y-4">
        <h3 id="mcp-catalog-tools" className="scroll-m-24 text-xl font-semibold text-fd-foreground">
          {s.toolsSection}{" "}
          <span data-mcp-section-count="" className="tabular-nums">
            ({catalog.counts.tools})
          </span>
        </h3>

        <nav
          data-mcp-domain-nav=""
          aria-label={s.domainsLabel}
          className="flex flex-wrap gap-1.5 rounded-lg border border-fd-border bg-fd-card p-3"
        >
          {groups.map((group) => (
            <a
              key={group.id}
              href={`#${group.anchor}`}
              data-mcp-domain-chip=""
              data-mcp-domain={group.id}
              data-mcp-total={group.tools.length}
              className="inline-flex items-center gap-1 rounded-md border border-fd-border bg-fd-background px-2 py-1 text-xs font-medium text-fd-foreground transition-colors hover:border-fd-primary/50 hover:bg-fd-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
            >
              <span>{getLocalizedText(group.label, locale)}</span>
              <span
                data-mcp-domain-chip-count=""
                className="font-mono text-[11px] tabular-nums text-fd-muted-foreground"
              >
                ({group.tools.length})
              </span>
            </a>
          ))}
        </nav>

        <div className="space-y-6">
          {groups.map((group) => (
            <div
              key={group.id}
              data-mcp-domain-group=""
              data-mcp-domain={group.id}
              data-mcp-total={group.tools.length}
              className="space-y-2"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4
                  id={group.anchor}
                  className="scroll-m-24 text-base font-semibold text-fd-foreground"
                >
                  {getLocalizedText(group.label, locale)}{" "}
                  <code className="rounded bg-fd-secondary px-1.5 py-0.5 font-mono text-xs font-normal text-fd-secondary-foreground">
                    {group.id}
                  </code>
                </h4>
                <span
                  data-mcp-domain-group-count=""
                  className="text-xs tabular-nums text-fd-muted-foreground"
                >
                  {group.tools.length} {s.toolsLabel}
                </span>
              </div>

              <McpScrollableTable labelledBy={group.anchor}>
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {s.colTool}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {s.colEffect}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {s.colDescription}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fd-border">
                    {group.tools.map((tool) => (
                      <tr
                        key={tool.name}
                        id={tool.anchor}
                        data-mcp-tool-row=""
                        data-mcp-anchor={tool.anchor}
                        data-mcp-domain={group.id}
                        data-mcp-effect={tool.effect}
                        data-mcp-tx={tool.transactionEligible ? "true" : "false"}
                        className="scroll-m-24 align-top transition-colors target:bg-fd-primary/10 hover:bg-fd-muted/20"
                      >
                        <td className="min-w-52 px-3 py-2.5 font-mono text-xs text-fd-foreground">
                          <div className="flex items-start justify-between gap-2">
                            <a
                              href={`#${tool.anchor}`}
                              className="break-all font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                            >
                              {tool.name}
                            </a>
                            <McpCopyButton value={tool.name} locale={locale} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium ${EFFECT_BADGE_CLASS[tool.effect]}`}
                            >
                              {s.effectLabels[tool.effect]}
                            </span>
                            {tool.transactionEligible ? (
                              <span
                                title={s.txEligibleTitle}
                                className="inline-flex items-center rounded border border-fd-border bg-fd-secondary px-1.5 py-0.5 font-mono text-[11px] font-medium text-fd-secondary-foreground"
                              >
                                {s.txEligibleBadge}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-fd-foreground">
                          <p className="leading-relaxed">
                            {getLocalizedText(tool.description, locale)}
                          </p>
                          <p className="mt-1 text-xs text-fd-muted-foreground">
                            <span className="font-medium">{s.inputPrefix}</span> {tool.inputSummary}{" "}
                            <span aria-hidden="true">·</span>{" "}
                            <span className="font-medium">{s.outputPrefix}</span>{" "}
                            {tool.outputSummary}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </McpScrollableTable>
            </div>
          ))}
        </div>
      </section>

      <section
        data-mcp-section="resources"
        aria-labelledby="mcp-catalog-resources"
        className="space-y-3"
      >
        <h3
          id="mcp-catalog-resources"
          className="scroll-m-24 text-xl font-semibold text-fd-foreground"
        >
          {s.resourcesSection}{" "}
          <span data-mcp-section-count="" className="tabular-nums">
            ({catalog.counts.resources})
          </span>
        </h3>
        <McpScrollableTable labelledBy="mcp-catalog-resources">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colUri}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colDescription}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fd-border">
              {catalog.resources.map((resource) => (
                <tr
                  key={resource.uri}
                  id={resource.anchor}
                  data-mcp-resource-row=""
                  data-mcp-anchor={resource.anchor}
                  className="scroll-m-24 align-top target:bg-fd-primary/10 hover:bg-fd-muted/20"
                >
                  <td className="min-w-52 px-3 py-2.5 font-mono text-xs text-fd-foreground">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`#${resource.anchor}`}
                        className="break-all font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                      >
                        {resource.uri}
                      </a>
                      <McpCopyButton value={resource.uri} locale={locale} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-fd-foreground">
                    {getLocalizedText(resource.description, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </McpScrollableTable>
      </section>

      <section
        data-mcp-section="templates"
        aria-labelledby="mcp-catalog-templates"
        className="space-y-3"
      >
        <h3
          id="mcp-catalog-templates"
          className="scroll-m-24 text-xl font-semibold text-fd-foreground"
        >
          {s.templatesSection}{" "}
          <span data-mcp-section-count="" className="tabular-nums">
            ({catalog.counts.templates})
          </span>
        </h3>
        <McpScrollableTable labelledBy="mcp-catalog-templates">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colUriTemplate}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colDescription}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fd-border">
              {catalog.resourceTemplates.map((template) => (
                <tr
                  key={template.uriTemplate}
                  id={template.anchor}
                  data-mcp-template-row=""
                  data-mcp-anchor={template.anchor}
                  className="scroll-m-24 align-top target:bg-fd-primary/10 hover:bg-fd-muted/20"
                >
                  <td className="min-w-52 px-3 py-2.5 font-mono text-xs text-fd-foreground">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`#${template.anchor}`}
                        className="break-all font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                      >
                        {template.uriTemplate}
                      </a>
                      <McpCopyButton value={template.uriTemplate} locale={locale} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-fd-foreground">
                    {getLocalizedText(template.description, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </McpScrollableTable>
      </section>

      <section
        data-mcp-section="prompts"
        aria-labelledby="mcp-catalog-prompts"
        className="space-y-3"
      >
        <h3
          id="mcp-catalog-prompts"
          className="scroll-m-24 text-xl font-semibold text-fd-foreground"
        >
          {s.promptsSection}{" "}
          <span data-mcp-section-count="" className="tabular-nums">
            ({catalog.counts.prompts})
          </span>
        </h3>
        <McpScrollableTable labelledBy="mcp-catalog-prompts">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colPrompt}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colDescription}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fd-border">
              {catalog.prompts.map((prompt) => (
                <tr
                  key={prompt.name}
                  id={prompt.anchor}
                  data-mcp-prompt-row=""
                  data-mcp-anchor={prompt.anchor}
                  className="scroll-m-24 align-top target:bg-fd-primary/10 hover:bg-fd-muted/20"
                >
                  <td className="min-w-44 px-3 py-2.5 font-mono text-xs text-fd-foreground">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`#${prompt.anchor}`}
                        className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                      >
                        {prompt.name}
                      </a>
                      <McpCopyButton value={prompt.name} locale={locale} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-fd-foreground">
                    {getLocalizedText(prompt.description, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </McpScrollableTable>
      </section>

      <section data-mcp-section="errors" aria-labelledby="mcp-catalog-errors" className="space-y-3">
        <h3
          id="mcp-catalog-errors"
          className="scroll-m-24 text-xl font-semibold text-fd-foreground"
        >
          {s.errorsSection}{" "}
          <span data-mcp-section-count="" className="tabular-nums">
            ({catalog.counts.errorCodes})
          </span>
        </h3>
        <McpScrollableTable labelledBy="mcp-catalog-errors">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-fd-border bg-fd-muted/40 text-xs uppercase tracking-wide text-fd-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colErrorCode}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colLayer}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colDescription}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {s.colRecovery}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fd-border">
              {catalog.errorCodes.map((err) => (
                <tr
                  key={err.code}
                  id={err.anchor}
                  data-mcp-error-row=""
                  data-mcp-anchor={err.anchor}
                  className="scroll-m-24 align-top target:bg-fd-primary/10 hover:bg-fd-muted/20"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-fd-foreground">
                    <div className="flex items-center justify-between gap-1.5">
                      <a
                        href={`#${err.anchor}`}
                        className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
                      >
                        {err.code}
                      </a>
                      <McpCopyButton value={err.code} locale={locale} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-fd-muted-foreground">
                    {s.layerLabels[err.layer] ?? err.layer}
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-fd-foreground">
                    {getLocalizedText(err.summary, locale)}
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-fd-muted-foreground">
                    {getLocalizedText(err.recovery, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </McpScrollableTable>
      </section>
    </McpCatalogInteractive>
  );
}
