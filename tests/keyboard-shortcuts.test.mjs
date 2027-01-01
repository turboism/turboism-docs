import assert from "node:assert/strict";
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

test("keyboard shortcuts dataset has unique IDs, valid groups/kinds, and full 4-locale parity", () => {
  assert.ok(KEYBOARD_SHORTCUT_ENTRIES.length >= 20, "Should list comprehensive shortcut entries");

  const groupIds = new Set(SHORTCUT_GROUPS.map((g) => g.id));
  const kindSet = new Set(SHORTCUT_KINDS);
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
    assert.ok(entry.pluginId.trim().length > 0, `Missing pluginId for ${entry.id}`);
    assert.ok(entry.docHref.startsWith("/docs/"), `docHref must start with /docs/: ${entry.id}`);
    assert.equal(
      entry.keys.winLinux.length,
      entry.keys.mac.length,
      `Windows/Linux and macOS key combo counts must match for ${entry.id}`,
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
        entry.keys.mac[0].join("+") === "Cmd+K",
    ),
    "Command Palette Ctrl+K / Cmd+K entry must be present",
  );
});

test("UI strings cover all 4 locales and formatKeycapToken renders macOS symbols", () => {
  for (const locale of DOC_LANGUAGES) {
    const s = KEYBOARD_SHORTCUTS_UI_STRINGS[locale];
    assert.ok(s, `Missing UI strings for locale ${locale}`);
    assert.ok(s.searchPlaceholder.trim().length > 0);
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

test("filterKeyboardShortcuts filters by English/CJK keywords, shortcut tokens, group, and kind", () => {
  const paletteHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "ctrl+k",
    locale: "en",
  });
  assert.ok(paletteHits.some((e) => e.id === "command-palette-open"));

  const macHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "option",
    locale: "zh",
  });
  assert.ok(macHits.some((e) => e.id === "warp-alt-symmetry-vertical"));

  const zhHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "对称",
    locale: "zh",
  });
  assert.ok(zhHits.some((e) => e.id === "warp-alt-symmetry-vertical"));
  assert.ok(zhHits.some((e) => e.id === "warp-alt-symmetry-horizontal"));

  const physicsOnly = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    group: "physics-animation",
    locale: "en",
  });
  assert.equal(physicsOnly.length, 4);
  assert.ok(physicsOnly.every((e) => e.group === "physics-animation"));

  const bindableOnly = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    kind: "bindable",
    locale: "en",
  });
  assert.ok(bindableOnly.length >= 5);
  assert.ok(bindableOnly.every((e) => e.kind === "bindable"));

  const grouped = groupKeyboardShortcuts(physicsOnly);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, "physics-animation");
});

test("KeyboardShortcutsReference expands cleanly in llms-components for all locales and channels", () => {
  assert.ok(SUPPORTED_LLMS_COMPONENTS.includes("KeyboardShortcutsReference"));

  for (const locale of DOC_LANGUAGES) {
    const stableMd = renderKeyboardShortcutsMarkdown({ locale, channel: CHANNEL_STABLE });
    assert.ok(stableMd.includes("`Ctrl+K`"));
    assert.ok(stableMd.includes("`Cmd+K`"));
    assert.ok(stableMd.includes("(/docs/use/first-party-plugins)"));
    assert.equal(/<[A-Z][A-Za-z0-9]*/.test(stableMd), false, "No raw JSX tags in Markdown output");
    for (const group of SHORTCUT_GROUPS) {
      assert.ok(
        stableMd.includes(`[#${group.anchor}]`),
        `Expected group anchor [#${group.anchor}] in Markdown output (${locale})`,
      );
    }
    const uniquePluginIds = new Set(KEYBOARD_SHORTCUT_ENTRIES.map((e) => e.pluginId));
    for (const pluginId of uniquePluginIds) {
      assert.ok(
        stableMd.includes(`\`${pluginId}\``),
        `Expected pluginId \`${pluginId}\` in Markdown output (${locale})`,
      );
    }

    const betaRendered = renderCustomMdxComponent("KeyboardShortcutsReference", "", {
      locale,
      channel: CHANNEL_BETA,
    });
    assert.ok(betaRendered?.isBlock);
    assert.ok(betaRendered.rendered.includes("(/docs/beta/use/first-party-plugins)"));
  }
});

test("buildKeyboardShortcutsFilterIndex and filterKeyboardShortcutsIndex match filterKeyboardShortcuts across all locales", () => {
  const sampleQueries = [
    "",
    "ctrl+k",
    "⌘K",
    "⌥+K",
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
    assert.deepEqual(JSON.parse(JSON.stringify(index)), index, "Filter index must be JSON-safe");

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
        formatKeyboardShortcutsSummary(clientStrings.summaryTemplates, 7, 34, groupCount),
        legacy.summaryText(7, 34, groupCount),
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

test("filterKeyboardShortcuts matches macOS rendered keycap symbols consistently with Cmd/Option", () => {
  const cmdKHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "Cmd+K",
    locale: "en",
  });
  const symbolCmdKCompact = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌘K",
    locale: "en",
  });
  const symbolCmdKPlus = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌘+K",
    locale: "en",
  });
  assert.deepEqual(
    symbolCmdKCompact.map((e) => e.id),
    cmdKHits.map((e) => e.id),
    "⌘K must match the same entries as Cmd+K",
  );
  assert.deepEqual(
    symbolCmdKPlus.map((e) => e.id),
    cmdKHits.map((e) => e.id),
    "⌘+K must match the same entries as Cmd+K",
  );

  const optionKHits = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "Option+K",
    locale: "zh",
  });
  const symbolOptionKCompact = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌥K",
    locale: "zh",
  });
  const symbolOptionKPlus = filterKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, {
    query: "⌥+K",
    locale: "zh",
  });
  assert.ok(optionKHits.length > 0);
  assert.deepEqual(
    symbolOptionKCompact.map((e) => e.id),
    optionKHits.map((e) => e.id),
    "⌥K must match the same entries as Option+K",
  );
  assert.deepEqual(
    symbolOptionKPlus.map((e) => e.id),
    optionKHits.map((e) => e.id),
    "⌥+K must match the same entries as Option+K",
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

test("mergeKeyboardShortcutsToc injects 5 localized depth-3 group items after the first H2", () => {
  const staticToc = [
    { title: "Shortcuts cheat sheet", url: "#shortcuts-cheat-sheet", depth: 2 },
    { title: "How to read binding types", url: "#how-to-read-binding-types", depth: 2 },
  ];

  for (const locale of DOC_LANGUAGES) {
    const merged = mergeKeyboardShortcutsToc(staticToc, locale);
    assert.equal(merged.length, staticToc.length + SHORTCUT_GROUPS.length);
    assert.equal(merged[0].url, "#shortcuts-cheat-sheet");
    assert.equal(merged[merged.length - 1].url, "#how-to-read-binding-types");

    for (let i = 0; i < SHORTCUT_GROUPS.length; i++) {
      const item = merged[i + 1];
      const group = SHORTCUT_GROUPS[i];
      assert.equal(item.depth, 3);
      assert.equal(item.url, `#${group.anchor}`);
      assert.equal(item.title, group.label[locale]);
    }

    // Re-merging is idempotent (no duplicate group anchors).
    const mergedAgain = mergeKeyboardShortcutsToc(merged, locale);
    assert.equal(mergedAgain.length, merged.length);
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
