import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { CHANNEL_BETA, CHANNEL_STABLE, DOC_LANGUAGES } from "../lib/channel-routing.mjs";
import {
  KEYBOARD_SHORTCUT_ENTRIES,
  KEYBOARD_SHORTCUTS_UI_STRINGS,
  SHORTCUT_GROUPS,
  SHORTCUT_KINDS,
  buildKeyboardShortcutsFilterIndex,
  detectPlatformFromNavigator,
  filterKeyboardShortcuts,
  formatKeycapToken,
  getKeyboardShortcutsClientStrings,
  getKeyboardShortcutsForChannel,
  groupKeyboardShortcuts,
  isShortcutAnchorHidden,
  mergeKeyboardShortcutsToc,
  renderKeyboardShortcutsMarkdown,
} from "../lib/keyboard-shortcuts-data.mjs";
import {
  filterKeyboardShortcutsIndex,
  formatKeyboardShortcutsSummary,
  formatShortcutTitleTemplate,
  isShortcutAnchorHiddenInIndex,
} from "../lib/keyboard-shortcuts-filter.mjs";
import { SUPPORTED_LLMS_COMPONENTS, renderCustomMdxComponent } from "../lib/llms-components.mjs";
import { verifyKeyboardShortcutsAgainstSource } from "../scripts/verify-keyboard-shortcuts.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const EXPECTED_STABLE_IDS = [
  "command-palette-open",
  "command-palette-run",
  "command-palette-complete",
  "command-palette-navigate",
  "command-palette-close",
  "shell-manage-plugins-details",
  "main-view-ime-lock",
  "warp-alt-symmetry-vertical",
  "warp-alt-symmetry-horizontal",
  "warp-row-column-constrain",
  "selection-brush-exit",
  "mesh-mirror-inspect",
  "turbo-mesh-bindable",
  "paste-in-place-bindable",
  "modeling-batch-bindable",
  "acp-send-prompt",
  "acp-newline",
  "acp-prompt-history",
  "acp-slash-complete",
  "psd-clipmask-toggle",
  "workflow-panels-bindable",
  "analysis-clipmask-viewer",
  "analysis-perf-stats",
  "analysis-atlas-stats",
  "analysis-mcp-window",
];

const EXPECTED_BETA_ONLY_IDS = [
  "command-palette-pin",
  "physics-gif-record",
  "physics-gif-pause",
  "physics-gif-stop",
  "physics-gif-discard",
];

const EXPECTED_BETA_IDS = [
  "command-palette-open",
  "command-palette-run",
  "command-palette-complete",
  "command-palette-navigate",
  "command-palette-pin",
  "command-palette-close",
  "shell-manage-plugins-details",
  "main-view-ime-lock",
  "warp-alt-symmetry-vertical",
  "warp-alt-symmetry-horizontal",
  "warp-row-column-constrain",
  "selection-brush-exit",
  "mesh-mirror-inspect",
  "turbo-mesh-bindable",
  "paste-in-place-bindable",
  "modeling-batch-bindable",
  "physics-gif-record",
  "physics-gif-pause",
  "physics-gif-stop",
  "physics-gif-discard",
  "acp-send-prompt",
  "acp-newline",
  "acp-prompt-history",
  "acp-slash-complete",
  "psd-clipmask-toggle",
  "workflow-panels-bindable",
  "analysis-clipmask-viewer",
  "analysis-perf-stats",
  "analysis-atlas-stats",
  "analysis-mcp-window",
];

test("keyboard shortcuts dataset has unique IDs, channel & source provenance metadata, and full 4-locale parity", () => {
  assert.equal(
    KEYBOARD_SHORTCUT_ENTRIES.length,
    30,
    "Dataset should hold exactly 30 published entries",
  );

  const groupIds = new Set(SHORTCUT_GROUPS.map((g) => g.id));
  const kindSet = new Set(SHORTCUT_KINDS);
  const validChannels = new Set([CHANNEL_STABLE, CHANNEL_BETA]);
  const seenIds = new Set();

  for (const group of SHORTCUT_GROUPS) {
    assert.ok(group.anchor.startsWith("shortcuts-"), `Invalid anchor: ${group.anchor}`);
    for (const locale of DOC_LANGUAGES) {
      assert.ok(group.label[locale]?.trim(), `Missing group label for ${group.id} (${locale})`);
      assert.ok(
        group.description[locale]?.trim(),
        `Missing group description for ${group.id} (${locale})`,
      );
    }
  }

  for (const entry of KEYBOARD_SHORTCUT_ENTRIES) {
    assert.ok(!seenIds.has(entry.id), `Duplicate shortcut entry ID: ${entry.id}`);
    seenIds.add(entry.id);
    assert.ok(groupIds.has(entry.group), `Unknown group "${entry.group}" for ${entry.id}`);
    assert.ok(kindSet.has(entry.kind), `Unknown kind "${entry.kind}" for ${entry.id}`);
    assert.ok(
      Array.isArray(entry.channels) && entry.channels.length > 0,
      `Missing channels for ${entry.id}`,
    );
    for (const ch of entry.channels) {
      assert.ok(validChannels.has(ch), `Invalid channel "${ch}" for ${entry.id}`);
    }
    assert.ok(entry.source?.file?.trim(), `Missing source.file for ${entry.id}`);
    assert.ok(entry.source?.symbol?.trim(), `Missing source.symbol for ${entry.id}`);
    assert.ok(Array.isArray(entry.source?.pluginDirs), `Missing source.pluginDirs for ${entry.id}`);
    assert.ok(entry.pluginId.trim().length > 0, `Missing pluginId for ${entry.id}`);
    assert.ok(entry.docHref.startsWith("/docs/"), `docHref must start with /docs/: ${entry.id}`);
    assert.equal(
      entry.keys.winLinux.length,
      entry.keys.mac.length,
      `Windows/Linux and macOS key combo counts must match for ${entry.id}`,
    );

    const hasWinCtrl = entry.keys.winLinux.some((combo) => combo.includes("Ctrl"));
    const hasMacCmd = entry.keys.mac.some((combo) => combo.includes("Cmd"));
    assert.equal(
      hasWinCtrl && hasMacCmd,
      false,
      `Entry ${entry.id} must not remap literal Ctrl to Cmd on macOS`,
    );

    for (const locale of DOC_LANGUAGES) {
      assert.ok(entry.pluginName[locale]?.trim(), `Missing pluginName for ${entry.id} (${locale})`);
      assert.ok(entry.title[locale]?.trim(), `Missing title for ${entry.id} (${locale})`);
      assert.ok(entry.context[locale]?.trim(), `Missing context for ${entry.id} (${locale})`);
      assert.ok(
        entry.description[locale]?.trim(),
        `Missing description for ${entry.id} (${locale})`,
      );
    }
  }

  assert.equal(
    SHORTCUT_GROUPS[0].id,
    "global-command-palette",
    "Global & Command Palette must be pinned as the first group",
  );
  assert.ok(
    KEYBOARD_SHORTCUT_ENTRIES.some(
      (entry) =>
        entry.id === "command-palette-open" &&
        entry.keys.winLinux[0].join("+") === "Ctrl+K" &&
        entry.keys.mac[0].join("+") === "Ctrl+K",
    ),
    "Command Palette literal Ctrl+K entry must be present on both Win/Linux and macOS",
  );
  assert.ok(
    KEYBOARD_SHORTCUT_ENTRIES.some(
      (entry) =>
        entry.id === "mesh-mirror-inspect" &&
        entry.keys.winLinux[0].join("+") === "Ctrl+Alt+M" &&
        entry.keys.mac[0].join("+") === "Ctrl+Option+M",
    ),
    "Mesh Edit Mirror Axis Enhance literal Ctrl+Alt+M / Ctrl+Option+M entry must be present",
  );
});

test("channel isolation yields exact 25 Stable and 30 Beta entries and hides empty groups on Stable", () => {
  const stableEntries = getKeyboardShortcutsForChannel(CHANNEL_STABLE);
  const betaEntries = getKeyboardShortcutsForChannel(CHANNEL_BETA);

  assert.equal(stableEntries.length, 25, "Stable (v0.70.16) must contain exactly 25 entries");
  assert.deepEqual(
    stableEntries.map((e) => e.id),
    EXPECTED_STABLE_IDS,
  );
  assert.equal(betaEntries.length, 30, "Beta (v0.70.19-beta.1) must contain exactly 30 entries");
  assert.deepEqual(
    betaEntries.map((e) => e.id),
    EXPECTED_BETA_IDS,
  );

  for (const betaOnlyId of EXPECTED_BETA_ONLY_IDS) {
    assert.equal(
      stableEntries.some((e) => e.id === betaOnlyId),
      false,
      `Beta-only entry ${betaOnlyId} must not appear in Stable`,
    );
    assert.equal(
      betaEntries.some((e) => e.id === betaOnlyId),
      true,
      `Beta-only entry ${betaOnlyId} must appear in Beta`,
    );
  }

  const stableGroups = groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
  });
  assert.equal(
    stableGroups.some((g) => g.id === "physics-animation"),
    false,
    "Empty physics-animation group must be omitted on Stable",
  );
  assert.equal(stableGroups.length, 4);

  const betaGroups = groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_BETA,
  });
  assert.equal(
    betaGroups.some((g) => g.id === "physics-animation"),
    true,
    "physics-animation group must be visible on Beta",
  );
  assert.equal(betaGroups.length, 5);
});

test("UI strings cover all 4 locales, avoid Stable leaks, and formatKeycapToken renders macOS symbols", () => {
  for (const locale of DOC_LANGUAGES) {
    const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
    assert.ok(s, `Missing UI strings for locale ${locale}`);
    assert.ok(s.searchPlaceholder.trim().length > 0);
    assert.equal(
      /\bGIF\b/i.test(s.searchPlaceholder),
      false,
      `searchPlaceholder (${locale}) must not reference Beta-only GIF`,
    );
    assert.equal(
      /\bF7\b/i.test(s.emptyDescription),
      false,
      `emptyDescription (${locale}) must not reference Beta-only F7`,
    );
    assert.ok(
      s.platformNoteMac.includes("Ctrl") && s.platformNoteMac.includes("Cmd"),
      `platformNoteMac (${locale}) should explain literal Ctrl and remapping to Cmd`,
    );
    assert.ok(s.platformWinLinux.trim().length > 0);
    assert.ok(s.platformMac.trim().length > 0);
    assert.ok(s.summaryText(5, 25, 2).includes("5"));
    assert.ok(s.anchorLinkLabel("Command Palette").includes("Command Palette"));
    assert.ok(s.copyLinkLabel("Command Palette").includes("Command Palette"));
    assert.ok(s.copiedLinkStatus("Command Palette").includes("Command Palette"));
    assert.ok(s.copyLinkFailedStatus("Command Palette").includes("Command Palette"));
    for (const kind of SHORTCUT_KINDS) {
      assert.ok(s.kindLabels[kind]?.trim(), `Missing kind label ${kind} for ${locale}`);
    }
  }

  assert.equal(formatKeycapToken("Ctrl", "win-linux"), "Ctrl");
  assert.equal(formatKeycapToken("Ctrl", "mac"), "⌃ Ctrl");
  assert.equal(formatKeycapToken("Cmd", "mac"), "⌘ Cmd");
  assert.equal(formatKeycapToken("Option", "mac"), "⌥ Option");
  assert.equal(formatKeycapToken("Shift", "mac"), "⇧ Shift");
  assert.equal(formatKeycapToken("K", "mac"), "K");
});

test("detectPlatformFromNavigator distinguishes macOS from Windows, Linux, and iOS", () => {
  assert.equal(
    detectPlatformFromNavigator("MacIntel", "Mozilla/5.0 (Macintosh; Intel Mac OS X)"),
    "mac",
  );
  assert.equal(
    detectPlatformFromNavigator("Win32", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
    "win-linux",
  );
  assert.equal(
    detectPlatformFromNavigator("Linux x86_64", "Mozilla/5.0 (X11; Linux x86_64)"),
    "win-linux",
  );
  assert.equal(
    detectPlatformFromNavigator("iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"),
    "win-linux",
  );
});

test("filterKeyboardShortcuts filters by channel, English/CJK keywords, shortcut tokens, group, and kind", () => {
  const paletteHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
    query: "ctrl+k",
    locale: "en",
  });
  assert.ok(paletteHits.some((e) => e.id === "command-palette-open"));

  const macHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
    query: "option",
    locale: "zh",
  });
  assert.ok(macHits.some((e) => e.id === "warp-alt-symmetry-vertical"));

  const zhHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
    query: "对称",
    locale: "zh",
  });
  assert.ok(zhHits.some((e) => e.id === "warp-alt-symmetry-vertical"));
  assert.ok(zhHits.some((e) => e.id === "warp-alt-symmetry-horizontal"));

  const physicsStable = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
    group: "physics-animation",
    locale: "en",
  });
  assert.equal(physicsStable.length, 0);

  const physicsBeta = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_BETA,
    group: "physics-animation",
    locale: "en",
  });
  assert.equal(physicsBeta.length, 4);
  assert.ok(physicsBeta.every((e) => e.group === "physics-animation"));

  const bindableOnly = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_STABLE,
    kind: "bindable",
    locale: "en",
  });
  assert.ok(bindableOnly.length >= 5);
  assert.ok(bindableOnly.every((e) => e.kind === "bindable"));

  const grouped = groupKeyboardShortcuts(physicsBeta);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, "physics-animation");
});

test("KeyboardShortcutsReference expands cleanly in llms-components with strict channel isolation for all locales", () => {
  assert.ok(SUPPORTED_LLMS_COMPONENTS.includes("KeyboardShortcutsReference"));

  for (const locale of DOC_LANGUAGES) {
    const stableMd = renderKeyboardShortcutsMarkdown({ locale, channel: CHANNEL_STABLE });
    assert.ok(stableMd.includes("`Ctrl+K`"));
    assert.equal(stableMd.includes("`Cmd+K`"), false, "Stable Markdown must not contain Cmd+K");
    assert.equal(
      stableMd.includes("`Cmd+Option+M`"),
      false,
      "Stable Markdown must not contain Cmd+Option+M",
    );
    assert.ok(stableMd.includes("`Ctrl+Alt+M` / `Ctrl+Option+M`"));
    assert.equal(
      stableMd.includes("Physics GIF Recorder"),
      false,
      "Stable Markdown must not leak Beta-only Physics GIF Recorder",
    );
    assert.equal(
      stableMd.includes("`Alt+P`"),
      false,
      "Stable Markdown must not leak Beta-only Alt+P pin shortcut",
    );
    assert.ok(stableMd.includes("(/docs/use/first-party-plugins)"));
    assert.equal(/<[A-Z][A-Za-z0-9]*/.test(stableMd), false, "No raw JSX tags in Markdown output");
    const stableGroups = groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
      channel: CHANNEL_STABLE,
    });
    for (const group of stableGroups) {
      assert.ok(
        stableMd.includes(`[#${group.anchor}]`),
        `Expected Stable group anchor [#${group.anchor}] in Markdown output (${locale})`,
      );
    }
    assert.equal(
      stableMd.includes("[#shortcuts-physics-animation]"),
      false,
      `Stable Markdown must omit empty #shortcuts-physics-animation group (${locale})`,
    );
    const stablePluginIds = new Set(
      getKeyboardShortcutsForChannel(CHANNEL_STABLE).map((e) => e.pluginId),
    );
    for (const pluginId of stablePluginIds) {
      assert.ok(
        stableMd.includes(`\`${pluginId}\``),
        `Expected Stable pluginId \`${pluginId}\` in Markdown output (${locale})`,
      );
    }

    const betaRendered = renderCustomMdxComponent("KeyboardShortcutsReference", "", {
      locale,
      channel: CHANNEL_BETA,
    });
    assert.ok(betaRendered?.isBlock);
    assert.ok(betaRendered.rendered.includes("(/docs/beta/use/first-party-plugins)"));
    assert.ok(betaRendered.rendered.includes("Physics GIF Recorder"));
    assert.ok(betaRendered.rendered.includes("`Alt+P`"));
    assert.equal(
      betaRendered.rendered.includes("`Cmd+K`"),
      false,
      "Beta Markdown must not contain Cmd+K",
    );
    for (const group of SHORTCUT_GROUPS) {
      assert.ok(
        betaRendered.rendered.includes(`[#${group.anchor}]`),
        `Expected Beta group anchor [#${group.anchor}] in Markdown output (${locale})`,
      );
    }
    const betaPluginIds = new Set(
      getKeyboardShortcutsForChannel(CHANNEL_BETA).map((e) => e.pluginId),
    );
    for (const pluginId of betaPluginIds) {
      assert.ok(
        betaRendered.rendered.includes(`\`${pluginId}\``),
        `Expected Beta pluginId \`${pluginId}\` in Markdown output (${locale})`,
      );
    }
  }
});

test("buildKeyboardShortcutsFilterIndex and filterKeyboardShortcutsIndex match filterKeyboardShortcuts across all locales and channels", () => {
  const sampleQueries = [
    "",
    "ctrl+k",
    "⌃K",
    "⌥+P",
    "option",
    "对称",
    "warp",
    "gif",
    "f7",
    "nonexistent-xyz",
  ];

  for (const locale of DOC_LANGUAGES) {
    const index = buildKeyboardShortcutsFilterIndex(KEYBOARD_SHORTCUT_ENTRIES, locale);
    assert.equal(index.total, KEYBOARD_SHORTCUT_ENTRIES.length);
    assert.equal(index.entries.length, KEYBOARD_SHORTCUT_ENTRIES.length);
    assert.equal(index.groups.length, SHORTCUT_GROUPS.length);
    assert.deepEqual(JSON.parse(JSON.stringify(index)), index, "Filter index must be JSON-safe");

    const stableEntries = getKeyboardShortcutsForChannel(CHANNEL_STABLE);
    const stableIndex = buildKeyboardShortcutsFilterIndex(stableEntries, locale);
    assert.equal(stableIndex.total, stableEntries.length);
    assert.equal(
      stableIndex.groups.length,
      4,
      "Stable filter index omits empty physics-animation group",
    );
    assert.equal(
      stableIndex.groups.some((group) => group.id === "physics-animation"),
      false,
    );

    const betaEntries = getKeyboardShortcutsForChannel(CHANNEL_BETA);
    const betaIndex = buildKeyboardShortcutsFilterIndex(betaEntries, locale);
    assert.equal(betaIndex.total, betaEntries.length);
    assert.equal(betaIndex.groups.length, 5, "Beta filter index includes all 5 groups");

    for (const query of sampleQueries) {
      for (const group of ["all", "global-command-palette", "physics-animation"]) {
        for (const kind of ["all", "default", "bindable"]) {
          const baseDirect = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
            query,
            group: "all",
            kind,
            locale,
          });
          const direct = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
            query,
            group,
            kind,
            locale,
          });
          const indexed = filterKeyboardShortcutsIndex(index, { query, group, kind });
          assert.deepEqual(
            [...indexed.visibleEntryIds],
            direct.map((entry) => entry.id),
            `Mismatch for locale=${locale} query=${query} group=${group} kind=${kind}`,
          );
          assert.equal(indexed.matchedCount, direct.length);
          assert.equal(indexed.baseMatchedCount, baseDirect.length);
          assert.equal(indexed.matchedGroupCount, groupKeyboardShortcuts(direct).length);
        }
      }
    }
  }
});

test("getKeyboardShortcutsClientStrings is strictly serializable and matches summaryText and copy templates across all locales", () => {
  for (const locale of DOC_LANGUAGES) {
    const clientStrings = getKeyboardShortcutsClientStrings(locale);
    assert.deepEqual(
      JSON.parse(JSON.stringify(clientStrings)),
      clientStrings,
      `Client strings for ${locale} must be strictly JSON-serializable`,
    );

    const legacy = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
    for (const groupCount of [0, 1, 2, 5]) {
      assert.equal(
        formatKeyboardShortcutsSummary(clientStrings.summaryTemplates, 7, 30, groupCount),
        legacy.summaryText(7, 30, groupCount),
        `Summary formatting mismatch for locale=${locale} groupCount=${groupCount}`,
      );
    }

    const sampleTitle = "Command Palette";
    assert.equal(
      formatShortcutTitleTemplate(clientStrings.copyLinkLabelTemplate, sampleTitle),
      legacy.copyLinkLabel(sampleTitle),
      `copyLinkLabelTemplate mismatch for locale=${locale}`,
    );
    assert.equal(
      formatShortcutTitleTemplate(clientStrings.copiedLinkStatusTemplate, sampleTitle),
      legacy.copiedLinkStatus(sampleTitle),
      `copiedLinkStatusTemplate mismatch for locale=${locale}`,
    );
    assert.equal(
      formatShortcutTitleTemplate(clientStrings.copyLinkFailedStatusTemplate, sampleTitle),
      legacy.copyLinkFailedStatus(sampleTitle),
      `copyLinkFailedStatusTemplate mismatch for locale=${locale}`,
    );
  }
});

test("verifyKeyboardShortcutsAgainstSource validates locked release tags and rejects drift when TURBOISM_SOURCE_ROOT is available", (t) => {
  const sourceRoot = process.env.TURBOISM_SOURCE_ROOT;
  if (!sourceRoot || !existsSync(sourceRoot)) {
    t.skip("TURBOISM_SOURCE_ROOT not set; skipping upstream Git tag verification");
    return;
  }

  const okResult = verifyKeyboardShortcutsAgainstSource({
    docsRoot: REPO_ROOT,
    sourceRoot,
  });
  assert.equal(
    okResult.ok,
    true,
    `Expected clean verification, got: ${okResult.errors.join("; ")}`,
  );
  assert.deepEqual(
    okResult.summary.map((s) => ({ channel: s.channel, entryCount: s.entryCount })),
    [
      { channel: CHANNEL_STABLE, entryCount: 25 },
      { channel: CHANNEL_BETA, entryCount: 30 },
    ],
  );

  // Injecting an unreleased main-only entry must fail verification
  const leakedMainResult = verifyKeyboardShortcutsAgainstSource({
    docsRoot: REPO_ROOT,
    sourceRoot,
    entries: [
      ...KEYBOARD_SHORTCUT_ENTRIES,
      {
        ...KEYBOARD_SHORTCUT_ENTRIES[0],
        id: "command-palette-configure-shortcut",
        channels: [CHANNEL_BETA],
        source: {
          pluginDirs: ["command-palette"],
          file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/ui/PaletteDialogWidgets.java",
          symbol: "PaletteDialogWidgets",
          keyStrokeToken: "KeyEvent.VK_K",
        },
      },
    ],
  });
  assert.equal(leakedMainResult.ok, false);
  assert.ok(
    leakedMainResult.errors.some((err) => err.includes("PaletteDialogWidgets.java")),
    `Expected missing source file error, got: ${leakedMainResult.errors.join("; ")}`,
  );

  // Injecting an illegal macOS Cmd mapping must fail verification
  const badMacCmdResult = verifyKeyboardShortcutsAgainstSource({
    docsRoot: REPO_ROOT,
    sourceRoot,
    entries: KEYBOARD_SHORTCUT_ENTRIES.map((entry) =>
      entry.id === "command-palette-open"
        ? { ...entry, keys: { ...entry.keys, mac: [["Cmd", "K"]] } }
        : entry,
    ),
  });
  assert.equal(badMacCmdResult.ok, false);
  assert.ok(
    badMacCmdResult.errors.some(
      (err) => err.includes("command-palette-open") && err.includes("KeyStrokeCodec"),
    ),
    `Expected KeyStrokeCodec literal Ctrl error, got: ${badMacCmdResult.errors.join("; ")}`,
  );
});

test("filterKeyboardShortcuts matches macOS rendered keycap symbols consistently with Ctrl/Option", () => {
  const ctrlKHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "Ctrl+K",
    locale: "en",
  });
  const symbolCtrlKCompact = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌃K",
    locale: "en",
  });
  const symbolCtrlKPlus = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌃+K",
    locale: "en",
  });
  assert.ok(ctrlKHits.length > 0);
  assert.deepEqual(
    symbolCtrlKCompact.map((e) => e.id),
    ctrlKHits.map((e) => e.id),
    "⌃K must match the same entries as Ctrl+K",
  );
  assert.deepEqual(
    symbolCtrlKPlus.map((e) => e.id),
    ctrlKHits.map((e) => e.id),
    "⌃+K must match the same entries as Ctrl+K",
  );

  const optionPHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_BETA,
    query: "Option+P",
    locale: "zh",
  });
  const symbolOptionPCompact = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_BETA,
    query: "⌥P",
    locale: "zh",
  });
  const symbolOptionPPlus = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    channel: CHANNEL_BETA,
    query: "⌥+P",
    locale: "zh",
  });
  assert.ok(optionPHits.length > 0);
  assert.deepEqual(
    symbolOptionPCompact.map((e) => e.id),
    optionPHits.map((e) => e.id),
    "⌥P must match the same entries as Option+P",
  );
  assert.deepEqual(
    symbolOptionPPlus.map((e) => e.id),
    optionPHits.map((e) => e.id),
    "⌥+P must match the same entries as Option+P",
  );

  assert.ok(
    filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, { query: "⇧", locale: "en" }).length > 0,
    "⇧ must match Shift macOS shortcuts",
  );
  assert.ok(
    filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, { query: "↩", locale: "en" }).length > 0,
    "↩ must match Return macOS shortcuts",
  );
});

test("mergeKeyboardShortcutsToc injects channel-appropriate localized depth-3 group items after the first H2", () => {
  const staticToc = [
    { title: "Shortcuts cheat sheet", url: "#shortcuts-cheat-sheet", depth: 2 },
    { title: "How to read binding types", url: "#how-to-read-binding-types", depth: 2 },
  ];

  for (const locale of DOC_LANGUAGES) {
    const mergedAll = mergeKeyboardShortcutsToc(staticToc, locale);
    assert.equal(mergedAll.length, staticToc.length + SHORTCUT_GROUPS.length);
    assert.equal(mergedAll[0].url, "#shortcuts-cheat-sheet");
    assert.equal(mergedAll[mergedAll.length - 1].url, "#how-to-read-binding-types");

    for (let i = 0; i < SHORTCUT_GROUPS.length; i++) {
      const item = mergedAll[i + 1];
      const group = SHORTCUT_GROUPS[i];
      assert.equal(item.depth, 3);
      assert.equal(item.url, `#${group.anchor}`);
      assert.equal(item.title, group.label[locale]);
    }

    // Re-merging is idempotent (no duplicate group anchors).
    const mergedAgain = mergeKeyboardShortcutsToc(mergedAll, locale);
    assert.equal(mergedAgain.length, mergedAll.length);

    // Stable omits empty physics-animation group; Beta keeps all 5 groups.
    const mergedStable = mergeKeyboardShortcutsToc(staticToc, locale, CHANNEL_STABLE);
    assert.equal(mergedStable.length, staticToc.length + 4);
    assert.equal(
      mergedStable.some((item) => item.url === "#shortcuts-physics-animation"),
      false,
    );
    const mergedBeta = mergeKeyboardShortcutsToc(staticToc, locale, CHANNEL_BETA);
    assert.equal(mergedBeta.length, staticToc.length + 5);
    assert.equal(
      mergedBeta.some((item) => item.url === "#shortcuts-physics-animation"),
      true,
    );
  }
});

test("isShortcutAnchorHidden and isShortcutAnchorHiddenInIndex detect filtered-out group and row anchors safely", () => {
  const modifierOnly = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    kind: "modifier",
    locale: "en",
  });
  const index = buildKeyboardShortcutsFilterIndex(KEYBOARD_SHORTCUT_ENTRIES, "en");
  const modifierIndexResult = filterKeyboardShortcutsIndex(index, { kind: "modifier" });

  // Physics & Animation has 0 modifier entries, so its group anchor is hidden under kind=modifier.
  assert.equal(isShortcutAnchorHidden("#shortcuts-physics-animation", modifierOnly), true);
  assert.equal(isShortcutAnchorHidden("shortcuts-modeling-deformation", modifierOnly), false);
  assert.equal(
    isShortcutAnchorHiddenInIndex("#shortcuts-physics-animation", index, modifierIndexResult),
    true,
  );
  assert.equal(
    isShortcutAnchorHiddenInIndex("shortcuts-modeling-deformation", index, modifierIndexResult),
    false,
  );

  // Command Palette open is kind=default, so it is hidden under kind=modifier.
  assert.equal(isShortcutAnchorHidden("#shortcut-command-palette-open", modifierOnly), true);
  assert.equal(isShortcutAnchorHidden("#shortcut-warp-alt-symmetry-vertical", modifierOnly), false);
  assert.equal(
    isShortcutAnchorHiddenInIndex("#shortcut-command-palette-open", index, modifierIndexResult),
    true,
  );
  assert.equal(
    isShortcutAnchorHiddenInIndex(
      "#shortcut-warp-alt-symmetry-vertical",
      index,
      modifierIndexResult,
    ),
    false,
  );

  // Unknown or non-shortcut anchors are never treated as hidden shortcut anchors.
  assert.equal(isShortcutAnchorHidden("#how-to-read-binding-types", modifierOnly), false);
  assert.equal(isShortcutAnchorHidden("#shortcut-does-not-exist", modifierOnly), false);
  assert.equal(isShortcutAnchorHidden("", modifierOnly), false);
  assert.equal(
    isShortcutAnchorHiddenInIndex("#how-to-read-binding-types", index, modifierIndexResult),
    false,
  );
  assert.equal(
    isShortcutAnchorHiddenInIndex("#shortcut-does-not-exist", index, modifierIndexResult),
    false,
  );
  assert.equal(isShortcutAnchorHiddenInIndex("", index, modifierIndexResult), false);
});
