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
  detectPlatformFromNavigator,
  filterKeyboardShortcuts,
  formatKeycapToken,
  getKeyboardShortcutsForChannel,
  groupKeyboardShortcuts,
  renderKeyboardShortcutsMarkdown,
} from "../lib/keyboard-shortcuts-data.mjs";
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
