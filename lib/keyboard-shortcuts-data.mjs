import { CHANNEL_BETA, CHANNEL_STABLE } from "./channel-routing.mjs";
import {
  SHORTCUT_KINDS,
  SHORTCUT_PLATFORMS,
  detectPlatformFromNavigator,
  matchesShortcutSearchTerms,
  parseShortcutSearchTerms,
} from "./keyboard-shortcuts-filter.mjs";

export { SHORTCUT_KINDS, SHORTCUT_PLATFORMS, detectPlatformFromNavigator };
const ALL_SHORTCUT_CHANNELS = Object.freeze([CHANNEL_STABLE, CHANNEL_BETA]);
const BETA_ONLY_CHANNELS = Object.freeze([CHANNEL_BETA]);

export const SHORTCUT_GROUPS = Object.freeze([
  {
    id: "global-command-palette",
    anchor: "shortcuts-global-command-palette",
    label: {
      en: "Global & Command Palette",
      zh: "全局与命令面板",
      ja: "グローバル・コマンドパレット",
      ko: "전역 및 명령 팔레트",
    },
    description: {
      en: "Built-in framework navigation, Command Palette controls, and main-viewport IME protection.",
      zh: "框架内置导航、命令面板操作以及主视图输入法锁提示。",
      ja: "フレームワーク内蔵ナビゲーション、コマンドパレット操作、およびメインビュー IME ロック。",
      ko: "내장 프레임워크 탐색, 명령 팔레트 조작 및 메인 뷰 IME 잠금.",
    },
  },
  {
    id: "modeling-deformation",
    anchor: "shortcuts-modeling-deformation",
    label: {
      en: "Modeling & Deformation",
      zh: "建模与变形",
      ja: "モデリング・変形",
      ko: "모델링 및 변형",
    },
    description: {
      en: "Interactive drag modifiers, mesh editing tools, and bindable modeling actions.",
      zh: "交互拖拽修饰键、网格编辑工具以及可自定义绑定的建模动作。",
      ja: "インタラクティブなドラッグ修飾キー、メッシュ編集ツール、割り当て可能なモデリングアクション。",
      ko: "인터랙티브 드래그 보조 키, 메시 편집 도구 및 단축키 할당 가능한 모델링 액션.",
    },
  },
  {
    id: "physics-animation",
    anchor: "shortcuts-physics-animation",
    label: {
      en: "Physics & Animation",
      zh: "物理与动画",
      ja: "物理演算・アニメーション",
      ko: "물리 및 애니메이션",
    },
    description: {
      en: "Default recording controls scoped to the focused Physics Settings preview.",
      zh: "聚焦于物理设置预览窗口时生效的默认录制快捷键。",
      ja: "物理演算設定プレビューにフォーカスがあるときに有効な既定の録画ショートカット。",
      ko: "물리 설정 미리 보기에 포커스가 있을 때 작동하는 기본 녹화 단축키.",
    },
  },
  {
    id: "workflow-panels-ai",
    anchor: "shortcuts-workflow-panels-ai",
    label: {
      en: "Workflow, Panels & AI",
      zh: "工作流、面板与 AI",
      ja: "ワークフロー・パネル・AI",
      ko: "워크플로, 패널 및 AI",
    },
    description: {
      en: "ACP Agent composer shortcuts, dialog controls, and bindable workspace panel actions.",
      zh: "ACP 代理输入框快捷键、对话框操作以及可绑定的工作区面板动作。",
      ja: "ACP エージェント入力欄のショートカット、ダイアログ操作、割り当て可能なワークスペースアクション。",
      ko: "ACP 에이전트 입력창 단축키, 대화 상자 조작 및 할당 가능한 작업 공간 패널 액션.",
    },
  },
  {
    id: "analysis-views",
    anchor: "shortcuts-analysis-views",
    label: {
      en: "Analysis & Views",
      zh: "分析与视图",
      ja: "分析・ビュー",
      ko: "분석 및 보기",
    },
    description: {
      en: "Inspector windows, performance monitors, and local automation dialogs runnable via Command Palette or Keybindings….",
      zh: "可通过命令面板直接运行或在 Keybindings… 中自由绑定热键的检查器、性能监视器与本地自动化窗口。",
      ja: "コマンドパレットから実行、または Keybindings… で自由に割り当てられるインスペクター・パフォーマンス・自動化ウィンドウ。",
      ko: "명령 팔레트에서 실행하거나 Keybindings…에서 자유롭게 바인딩할 수 있는 검사기, 성능 모니터 및 자동화 창.",
    },
  },
]);

/**
 * Each entry models a verified Turboism shortcut, interactive modifier, or bindable action.
 * `keys.winLinux` and `keys.mac` are arrays of alternative keystroke sequences, where each sequence
 * is an array of keycap tokens (e.g., `[["Ctrl", "K"]]` or `[["↑"], ["↓"], ["Shift", "Tab"]]`).
 * Empty arrays mean the action has no pre-occupied default shortcut (bindable or automatic).
 */
export const KEYBOARD_SHORTCUT_ENTRIES = Object.freeze([
  // ── Global & Command Palette ───────────────────────────────────────────────
  {
    id: "command-palette-open",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Ctrl", "K"]],
      mac: [["Ctrl", "K"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Open Command Palette",
      zh: "打开命令面板",
      ja: "コマンドパレットを開く",
      ko: "명령 팔레트 열기",
    },
    context: {
      en: "Global in Cubism Editor",
      zh: "Cubism Editor 全局",
      ja: "Cubism Editor グローバル",
      ko: "Cubism Editor 전역",
    },
    description: {
      en: "Search and run supported Cubism Editor commands, plugin actions, recent projects, and workspaces. Customizable in Turboism → Keybindings….",
      zh: "即时搜索并执行受支持的 Cubism Editor 命令、插件动作、最近项目与工作区。可在 Turboism → Keybindings… 中自定义。",
      ja: "対応する Cubism Editor コマンド、プラグインアクション、最近のプロジェクト、ワークスペースを検索して実行します。Turboism → Keybindings… で変更できます。",
      ko: "지원되는 Cubism Editor 명령, 플러그인 액션, 최근 프로젝트 및 작업 공간을 즉시 검색하고 실행합니다. Turboism → Keybindings…에서 변경할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPalettePlugin.java",
      symbol: "CommandPalettePlugin.ACTION_SHORTCUT",
      defaultShortcutLiteral: "Ctrl+K",
    },
    keywords: ["launcher", "search", "palette", "ctrl+k", "命令面板", "搜索"],
  },
  {
    id: "command-palette-run",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Enter"]],
      mac: [["Return"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Execute selected command or action",
      zh: "执行选中的命令或动作",
      ja: "選択中のコマンドまたはアクションを実行",
      ko: "선택한 명령 또는 액션 실행",
    },
    context: {
      en: "Inside Command Palette",
      zh: "命令面板打开时",
      ja: "コマンドパレット内",
      ko: "명령 팔레트 내부",
    },
    description: {
      en: "Runs the highlighted command or plugin action and closes the palette. Typing a full command ID also runs it directly.",
      zh: "运行当前高亮的命令或插件动作并关闭面板；输入完整命令 ID 时也可直接回车执行。",
      ja: "強調表示されているコマンドやプラグインアクションを実行してパレットを閉じます。完全なコマンド ID を入力して直接実行することもできます。",
      ko: "강조 표시된 명령이나 플러그인 액션을 실행하고 팔레트를 닫습니다. 전체 명령 ID를 입력해 바로 실행할 수도 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPaletteDialog.java",
      symbol: "CommandPaletteDialog#bindKeys",
      keyStrokeToken: "KeyEvent.VK_ENTER",
    },
    keywords: ["run", "execute", "enter", "return", "执行"],
  },
  {
    id: "command-palette-complete",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Tab"]],
      mac: [["Tab"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Accept inline completion hint",
      zh: "接受行内补全提示",
      ja: "インライン補完候補を確定",
      ko: "인라인 자동 완성 수락",
    },
    context: {
      en: "Inside Command Palette",
      zh: "命令面板打开时",
      ja: "コマンドパレット内",
      ko: "명령 팔레트 내부",
    },
    description: {
      en: "Fills the search box with the gray inline completion hint for the top matching command.",
      zh: "将顶部匹配项的灰色行内补全提示自动填入搜索框。",
      ja: "最上位の一致候補として表示されるグレーの補完ヒントを検索欄に反映します。",
      ko: "최상위 일치 항목의 회색 인라인 자동 완성 힌트를 검색창에 채웁니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPaletteDialog.java",
      symbol: "CommandPaletteDialog#bindKeys",
      keyStrokeToken: "KeyEvent.VK_TAB",
    },
    keywords: ["autocomplete", "tab", "补全"],
  },
  {
    id: "command-palette-navigate",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["↑"], ["↓"], ["Shift", "Tab"]],
      mac: [["↑"], ["↓"], ["Shift", "Tab"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Navigate command results",
      zh: "上下切换候选结果",
      ja: "候補リストを上下に移動",
      ko: "명령 결과 탐색",
    },
    context: {
      en: "Inside Command Palette",
      zh: "命令面板打开时",
      ja: "コマンドパレット内",
      ko: "명령 팔레트 내부",
    },
    description: {
      en: "Moves selection across executable rows in the Command Palette, wrapping at the top and bottom.",
      zh: "在命令面板的可执行候选行之间循环移动选中项。",
      ja: "コマンドパレット内の実行可能な候補行を循環移動します。",
      ko: "명령 팔레트의 실행 가능한 항목 사이를 순환 이동합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPaletteDialog.java",
      symbol: "CommandPaletteDialog#bindKeys",
      keyStrokeToken: "KeyEvent.VK_DOWN",
    },
    keywords: ["up", "down", "select", "navigate", "导航"],
  },
  {
    id: "command-palette-pin",
    channels: BETA_ONLY_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Alt", "P"]],
      mac: [["Option", "P"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Pin or unpin selected command",
      zh: "置顶或取消置顶选中命令",
      ja: "選択中のコマンドをピン留め / 解除",
      ko: "선택한 명령 고정 / 고정 해제",
    },
    context: {
      en: "Inside Command Palette",
      zh: "命令面板打开时",
      ja: "コマンドパレット内",
      ko: "명령 팔레트 내부",
    },
    description: {
      en: "Pins frequently used commands to the top of the Command Palette list for faster recall.",
      zh: "将高频命令固定在命令面板顶部，便于快速调用。",
      ja: "よく使うコマンドをコマンドパレットの上部にピン留めして素早く呼び出せます。",
      ko: "자주 쓰는 명령을 명령 팔레트 상단에 고정해 빠르게 호출합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPaletteDialog.java",
      symbol: "CommandPaletteDialog#togglePin",
      keyStrokeToken: "KeyEvent.VK_P",
    },
    keywords: ["pin", "favorite", "置顶", "收藏"],
  },
  {
    id: "command-palette-close",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Esc"]],
      mac: [["Esc"]],
    },
    pluginId: "command-palette",
    pluginName: {
      en: "Command Palette",
      zh: "命令面板 (Command Palette)",
      ja: "コマンドパレット (Command Palette)",
      ko: "명령 팔레트 (Command Palette)",
    },
    title: {
      en: "Dismiss Command Palette",
      zh: "关闭命令面板",
      ja: "コマンドパレットを閉じる",
      ko: "명령 팔레트 닫기",
    },
    context: {
      en: "Inside Command Palette",
      zh: "命令面板打开时",
      ja: "コマンドパレット内",
      ko: "명령 팔레트 내부",
    },
    description: {
      en: "Closes the Command Palette without executing any command.",
      zh: "关闭命令面板而不执行任何动作。",
      ja: "コマンドを実行せずにコマンドパレットを閉じます。",
      ko: "명령을 실행하지 않고 명령 팔레트를 닫습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["command-palette"],
      file: "plugins/command-palette/src/main/java/dev/turboism/plugin/commandpalette/CommandPaletteDialog.java",
      symbol: "CommandPaletteDialog#bindKeys",
      keyStrokeToken: "KeyEvent.VK_ESCAPE",
    },
    keywords: ["escape", "close", "dismiss", "关闭"],
  },
  {
    id: "shell-manage-plugins-details",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "default",
    keys: {
      winLinux: [["Enter"]],
      mac: [["Return"]],
    },
    pluginId: "turboism.core",
    pluginName: {
      en: "Framework Shell",
      zh: "内置框架外壳 (turboism.core)",
      ja: "フレームワークシェル (turboism.core)",
      ko: "프레임워크 셸 (turboism.core)",
    },
    title: {
      en: "View selected plugin details",
      zh: "查看选中插件详情",
      ja: "選択したプラグインの詳細を表示",
      ko: "선택한 플러그인 세부 정보 보기",
    },
    context: {
      en: "Turboism → Manage Plugins… table",
      zh: "Turboism → Manage Plugins… 列表",
      ja: "Turboism → Manage Plugins… 一覧",
      ko: "Turboism → Manage Plugins… 목록",
    },
    description: {
      en: "Opens the plugin details dialog showing SDK API range and declared Cubism Editor version compatibility (same as double-clicking).",
      zh: "打开插件详情弹窗，查看 SDK API 范围与声明的 Cubism Editor 版本兼容性（与双击相同）。",
      ja: "SDK API 範囲と宣言された Cubism Editor バージョン互換性を表示するプラグイン詳細ダイアログを開きます（ダブルクリックと同等）。",
      ko: "SDK API 범위와 선언된 Cubism Editor 버전 호환성을 보여주는 플러그인 세부 정보 대화 상자를 엽니다(더블클릭과 동일).",
    },
    docHref: "/docs/use/plugin-management",
    source: {
      pluginDirs: [],
      file: "runtime/src/main/java/dev/turboism/shell/PluginManagementWindows.java",
      symbol: "PluginManagementWindows",
      keyStrokeToken: "KeyEvent.VK_ENTER",
    },
    keywords: ["manage plugins", "details", "插件管理", "详情"],
  },
  {
    id: "main-view-ime-lock",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "global-command-palette",
    kind: "modifier",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "main-view-ime-lock",
    pluginName: {
      en: "Main View IME Lock",
      zh: "主视图输入法锁 (Main View IME Lock)",
      ja: "メインビュー IME ロック (Main View IME Lock)",
      ko: "메인 뷰 IME 잠금 (Main View IME Lock)",
    },
    title: {
      en: "Automatic CJK IME suppression in main view",
      zh: "主视图自动锁定输入法（防单键热键误触）",
      ja: "メインビューでの CJK IME 自動抑制",
      ko: "메인 뷰 자동 CJK IME 잠금",
    },
    context: {
      en: "Cubism main viewport (automatic)",
      zh: "Cubism 主视图画布（自动生效）",
      ja: "Cubism メインビュー（自動有効）",
      ko: "Cubism 메인 뷰포트 (자동 적용)",
    },
    description: {
      en: "No hotkey required: automatically suspends CJK input method composition on non-text canvas components so single-letter modeling shortcuts and Shift modifiers never trigger IME popups, while keeping IME active in text inputs.",
      zh: "无需按键：在主视图非文本区域自动暂停中文/日文/韩文输入法组合，避免单字母建模快捷键和 Shift 修饰键误触输入法候选框；切回文本输入框时自动保持输入法可用。",
      ja: "キー操作不要：メインビューの非テキスト領域で IME 変換を自動停止し、単一文字のモデリングショートカットや Shift 修飾キーの誤動作を防ぎます。テキスト入力欄では IME がそのまま使えます。",
      ko: "별도 키 불필요: 메인 뷰의 비텍스트 영역에서 한/중/일 IME 조합을 자동으로 일시 중지해 단일 문자 모델링 단축키와 Shift 보조 키 오작동을 방지합니다. 텍스트 입력창에서는 IME가 정상 동작합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["main-view-ime-lock"],
      file: "plugins/main-view-ime-lock/src/main/java/dev/turboism/plugin/mainviewimelock/MainViewImeLockPlugin.java",
      symbol: "MainViewImeLockPlugin",
    },
    keywords: ["ime", "input method", "cjk", "shift", "输入法", "误触"],
  },

  // ── Modeling & Deformation ─────────────────────────────────────────────────
  {
    id: "warp-alt-symmetry-vertical",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "modifier",
    keys: {
      winLinux: [["Alt", "Drag"]],
      mac: [["Option", "Drag"]],
    },
    pluginId: "warp-deformer-alt-symmetry",
    pluginName: {
      en: "Warp Deformer Alt Symmetry",
      zh: "弯曲变形器对称编辑 (Warp Deformer Alt Symmetry)",
      ja: "ワープデフォーマ Alt 対称編集 (Warp Deformer Alt Symmetry)",
      ko: "워프 디포머 Alt 대칭 편집 (Warp Deformer Alt Symmetry)",
    },
    title: {
      en: "Symmetric Warp Deformer drag (vertical axis)",
      zh: "弯曲变形器控制点左右对称拖拽（垂直轴）",
      ja: "ワープデフォーマ制御点の対称ドラッグ（垂直軸）",
      ko: "워프 디포머 제어점 대칭 드래그 (수직축)",
    },
    context: {
      en: "Modeling view, dragging Warp Deformer control points",
      zh: "建模视图中拖拽弯曲变形器控制点",
      ja: "モデリングビューでワープデフォーマの制御点をドラッグ時",
      ko: "모델링 뷰에서 워프 디포머 제어점 드래그 시",
    },
    description: {
      en: "Hold Alt (Option on macOS) while dragging a Warp Deformer control point to mirror the movement across the vertical axis inside the same native undo group. A canvas-top 3-state toggle button (off / vertical / horizontal) is also provided.",
      zh: "拖拽弯曲变形器控制点时按住 Alt（macOS 为 Option），可沿垂直轴对称移动对应控制点并合并入原生撤销组；画布顶部也提供三态对称轴切换按钮（关闭 / 垂直 / 水平）。",
      ja: "ワープデフォーマの制御点を Alt（macOS は Option）を押しながらドラッグすると、垂直軸に沿って対称に変形され、ネイティブのアンドゥグループに記録されます。キャンバス上部の 3 状態ボタン（オフ／垂直／水平）でも切り替え可能です。",
      ko: "워프 디포머 제어점을 Alt(macOS는 Option)를 누른 채 드래그하면 수직축 기준으로 대칭 이동하며 네이티브 실행 취소 그룹에 함께 기록됩니다. 캔버스 상단의 3단계 토글 버튼(끄기/수직/수평)도 제공합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["warp-deformer-alt-symmetry"],
      file: "plugins/warp-deformer-alt-symmetry/src/main/java/dev/turboism/plugin/warpdeformeraltsymmetry/WarpDeformerAltSymmetryPlugin.java",
      symbol: "WarpDeformerAltSymmetryPlugin",
    },
    keywords: [
      "symmetry",
      "mirror",
      "warp",
      "deformer",
      "alt",
      "option",
      "对称",
      "镜像",
      "弯曲变形器",
    ],
  },
  {
    id: "warp-alt-symmetry-horizontal",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "modifier",
    keys: {
      winLinux: [["Alt", "Shift", "Drag"]],
      mac: [["Option", "Shift", "Drag"]],
    },
    pluginId: "warp-deformer-alt-symmetry",
    pluginName: {
      en: "Warp Deformer Alt Symmetry",
      zh: "弯曲变形器对称编辑 (Warp Deformer Alt Symmetry)",
      ja: "ワープデフォーマ Alt 対称編集 (Warp Deformer Alt Symmetry)",
      ko: "워프 디포머 Alt 대칭 편집 (Warp Deformer Alt Symmetry)",
    },
    title: {
      en: "Symmetric Warp Deformer drag (horizontal axis)",
      zh: "弯曲变形器控制点上下对称拖拽（水平轴）",
      ja: "ワープデフォーマ制御点の対称ドラッグ（水平軸）",
      ko: "워프 디포머 제어점 대칭 드래그 (수평축)",
    },
    context: {
      en: "Modeling view, dragging Warp Deformer control points",
      zh: "建模视图中拖拽弯曲变形器控制点",
      ja: "モデリングビューでワープデフォーマの制御点をドラッグ時",
      ko: "모델링 뷰에서 워프 디포머 제어점 드래그 시",
    },
    description: {
      en: "Hold Alt+Shift (Option+Shift on macOS) while dragging a Warp Deformer control point to mirror across the horizontal axis.",
      zh: "拖拽弯曲变形器控制点时同时按住 Alt+Shift（macOS 为 Option+Shift），沿水平轴进行上下对称变形。",
      ja: "ワープデフォーマの制御点を Alt+Shift（macOS は Option+Shift）を押しながらドラッグすると、水平軸に沿って対称に変形します。",
      ko: "워프 디포머 제어점을 Alt+Shift(macOS는 Option+Shift)를 누른 채 드래그하면 수평축 기준으로 상하 대칭 변형합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["warp-deformer-alt-symmetry"],
      file: "plugins/warp-deformer-alt-symmetry/src/main/java/dev/turboism/plugin/warpdeformeraltsymmetry/WarpDeformerAltSymmetryPlugin.java",
      symbol: "WarpDeformerAltSymmetryPlugin",
    },
    keywords: ["symmetry", "horizontal", "warp", "alt+shift", "option+shift", "对称", "水平"],
  },
  {
    id: "warp-row-column-constrain",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "modifier",
    keys: {
      winLinux: [["Shift", "Drag"]],
      mac: [["Shift", "Drag"]],
    },
    pluginId: "warp-row-column-deform",
    pluginName: {
      en: "Warp Row/Column Deform",
      zh: "弯曲变形器整行/整列变形 (Warp Row/Column Deform)",
      ja: "ワープ行・列一括変形 (Warp Row/Column Deform)",
      ko: "워프 행/열 일괄 변형 (Warp Row/Column Deform)",
    },
    title: {
      en: "Constrain row/column drag orthogonally",
      zh: "正交约束整行/整列拖拽方向",
      ja: "行・列ドラッグの移動方向を直交方向に固定",
      ko: "행/열 드래그 방향 직교 고정",
    },
    context: {
      en: "Temporary Row / Column Deform tool active",
      zh: "启用临时整行/整列变形工具时",
      ja: "一時変形ツール（行・列一括変形）使用中",
      ko: "임시 행/열 변형 도구 활성 상태",
    },
    description: {
      en: "Hold Shift while dragging an outward row/column edge handle or grid line to constrain motion along horizontal or vertical axes.",
      zh: "拖拽外侧行/列控制柄或网格线时按住 Shift，可将位移约束在纯水平或纯垂直方向。",
      ja: "外側の行・列ハンドルやグリッド線をドラッグするときに Shift を押すと、移動方向を水平または垂直に固定できます。",
      ko: "바깥쪽 행/열 핸들이나 그리드 선을 드래그할 때 Shift를 누르면 이동 방향을 수평 또는 수직으로 고정합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["warp-row-column-deform"],
      file: "plugins/warp-row-column-deform/src/main/java/dev/turboism/plugin/warprowcolumndeform/WarpRowColumnDeformPlugin.java",
      symbol: "WarpRowColumnDeformPlugin",
    },
    keywords: ["row", "column", "warp", "constrain", "shift", "整行", "整列", "正交"],
  },
  {
    id: "selection-brush-exit",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "default",
    keys: {
      winLinux: [["Esc"]],
      mac: [["Esc"]],
    },
    pluginId: "selection-brush",
    pluginName: {
      en: "Selection Brush",
      zh: "笔刷选择工具 (Selection Brush)",
      ja: "選択ブラシ (Selection Brush)",
      ko: "선택 브러시 (Selection Brush)",
    },
    title: {
      en: "Deactivate Selection Brush",
      zh: "退出笔刷选择工具",
      ja: "選択ブラシを終了",
      ko: "선택 브러시 비활성화",
    },
    context: {
      en: "Mesh editing or Modeling view with Selection Brush active",
      zh: "网格编辑或普通建模视图中启用笔刷选择时",
      ja: "メッシュ編集または通常モデリングで選択ブラシ有効時",
      ko: "메시 편집 또는 일반 모델링에서 선택 브러시 활성 시",
    },
    description: {
      en: "Exits the Selection Brush cleanly and removes the brush overlay (switching to any native tool also deactivates it).",
      zh: "退出笔刷选择模式并清除画布覆盖层（切换至任意原生工具同样会自动退出）。",
      ja: "選択ブラシを終了してオーバーレイを解除します（ネイティブツールへの切り替えでも終了します）。",
      ko: "선택 브러시를 종료하고 캔버스 오버레이를 제거합니다(네이티브 도구로 전환해도 종료됩니다).",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["selection-brush"],
      file: "plugins/selection-brush/src/main/java/dev/turboism/plugin/selectionbrush/SelectionBrushPlugin.java",
      symbol: "SelectionBrushPlugin",
    },
    keywords: ["brush", "selection", "mesh", "escape", "笔刷", "选择"],
  },
  {
    id: "mesh-mirror-inspect",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "default",
    keys: {
      winLinux: [["Ctrl", "Alt", "M"]],
      mac: [["Ctrl", "Option", "M"]],
    },
    pluginId: "mesh-edit-mirror-axis-enhance",
    pluginName: {
      en: "Mesh Edit Mirror Axis Enhance",
      zh: "网格镜像轴增强 (Mesh Edit Mirror Axis Enhance)",
      ja: "メッシュ編集ミラー軸強化 (Mesh Edit Mirror Axis Enhance)",
      ko: "메시 편집 미러 축 강화 (Mesh Edit Mirror Axis Enhance)",
    },
    title: {
      en: "Inspect Meshes",
      zh: "检查网格状态",
      ja: "メッシュを検査",
      ko: "메시 검사",
    },
    context: {
      en: "Modeling / Mesh edit view",
      zh: "建模 / 网格编辑视图",
      ja: "モデリング／メッシュ編集ビュー",
      ko: "모델링 / 메시 편집 뷰",
    },
    description: {
      en: "Runs the mesh inspection action registered by Mesh Edit Mirror Axis Enhance. Customizable in Turboism → Keybindings….",
      zh: "执行网格镜像轴增强插件注册的网格检查动作。可在 Turboism → Keybindings… 中自定义。",
      ja: "Mesh Edit Mirror Axis Enhance が登録するメッシュ検査アクションを実行します。Turboism → Keybindings… で変更可能です。",
      ko: "Mesh Edit Mirror Axis Enhance가 등록한 메시 검사 액션을 실행합니다. Turboism → Keybindings…에서 변경할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["mesh-edit-mirror-axis-enhance"],
      file: "plugins/mesh-edit-mirror-axis-enhance/src/main/java/dev/turboism/plugin/mesheditmirroraxisenhance/MeshEditMirrorAxisEnhancePlugin.java",
      symbol: "MeshEditMirrorAxisEnhancePlugin",
      defaultShortcutLiteral: "Ctrl+Alt+M",
    },
    keywords: ["mesh", "mirror", "inspect", "ctrl+alt+m", "ctrl+option+m", "镜像", "网格"],
  },
  {
    id: "turbo-mesh-bindable",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "turbo-mesh",
    pluginName: {
      en: "Turbo Mesh",
      zh: "Turbo Mesh 智能布点",
      ja: "Turbo Mesh",
      ko: "Turbo Mesh",
    },
    title: {
      en: "Generate / Re-mesh ArtMesh outline",
      zh: "智能布点 / 重建网格轮廓",
      ja: "ArtMesh 布点生成 / アウトライン再メッシュ",
      ko: "ArtMesh 포인트 생성 / 외곽선 리메시",
    },
    context: {
      en: "ArtMesh selected (Command Palette or Keybindings…)",
      zh: "选中 ArtMesh 时（命令面板或 Keybindings…）",
      ja: "ArtMesh 選択時（コマンドパレットまたは Keybindings…）",
      ko: "ArtMesh 선택 시 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "Registers turbo-mesh.generate and turbo-mesh.apply with no pre-assigned global hotkey. Run them from Command Palette or bind your preferred key in Turboism → Keybindings….",
      zh: "注册了 turbo-mesh.generate 与 turbo-mesh.apply 动作，默认不占用全局热键；可通过命令面板执行，或在 Turboism → Keybindings… 中自由绑定。",
      ja: "turbo-mesh.generate および turbo-mesh.apply を登録します（既定ショートカット未割り当て）。コマンドパレットから実行するか、Turboism → Keybindings… で割り当ててください。",
      ko: "turbo-mesh.generate 및 turbo-mesh.apply 액션을 등록하며 기본 전역 단축키를 점유하지 않습니다. 명령 팔레트에서 실행하거나 Turboism → Keybindings…에서 직접 바인딩하세요.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["turbo-mesh"],
      file: "plugins/turbo-mesh/src/main/java/dev/turboism/plugin/turbomesh/TurboMeshPlugin.java",
      symbol: "TurboMeshPlugin",
    },
    keywords: ["turbo-mesh", "mesh", "delaunay", "布点", "网格"],
  },
  {
    id: "paste-in-place-bindable",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "paste-in-place",
    pluginName: {
      en: "Paste in Place",
      zh: "原位粘贴 (Paste in Place)",
      ja: "元の位置にペースト (Paste in Place)",
      ko: "제자리 붙여넣기 (Paste in Place)",
    },
    title: {
      en: "Paste in Place / Paste to Targets",
      zh: "原位粘贴 / 粘贴到目标位置",
      ja: "元の位置に複製 / 指定先へペースト",
      ko: "제자리 붙여넣기 / 대상에 붙여넣기",
    },
    context: {
      en: "Parts, Deformers, or ArtMeshes selected",
      zh: "选中部件、变形器或 ArtMesh 时",
      ja: "パーツ・デフォーマ・ArtMesh 選択時",
      ko: "파츠, 디포머 또는 ArtMesh 선택 시",
    },
    description: {
      en: "Registers paste-in-place.duplicate and paste-in-place.paste-to-targets with no default shortcut. Trigger via context menu, Command Palette, or assign a hotkey in Turboism → Keybindings….",
      zh: "注册了 paste-in-place.duplicate 与 paste-in-place.paste-to-targets，默认不预占热键；可通过右键菜单、命令面板触发，或在 Turboism → Keybindings… 中绑定快捷键。",
      ja: "paste-in-place.duplicate と paste-in-place.paste-to-targets を登録します（既定ショートカットなし）。コンテキストメニューやコマンドパレットから実行するか、Keybindings… で割り当てられます。",
      ko: "paste-in-place.duplicate 및 paste-in-place.paste-to-targets 액션을 등록합니다(기본 단축키 없음). 컨텍스트 메뉴나 명령 팔레트에서 실행하거나 Keybindings…에서 단축키를 지정할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["paste-in-place"],
      file: "plugins/paste-in-place/src/main/java/dev/turboism/plugin/pasteinplace/PasteInPlacePlugin.java",
      symbol: "PasteInPlacePlugin",
    },
    keywords: ["paste", "duplicate", "in place", "原位粘贴", "复制"],
  },
  {
    id: "modeling-batch-bindable",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "modeling-deformation",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "deformer-batch-rename / parameter-batch-transfer / parameter-sync",
    pluginName: {
      en: "Deformer & Parameter Utilities",
      zh: "变形器与参数批量工具",
      ja: "デフォーマ・パラメータ一括ユーティリティ",
      ko: "디포머 및 파라미터 일괄 도구",
    },
    title: {
      en: "Batch Rename Deformers, Parameter Batch Transfer, Parameter Sync",
      zh: "变形器批量重命名、参数批量传输、参数同步",
      ja: "デフォーマ一括リネーム、パラメータ一括転送、パラメータ同期",
      ko: "디포머 일괄 이름 변경, 파라미터 일괄 전송, 파라미터 동기화",
    },
    context: {
      en: "Modeling workspace (Command Palette or Keybindings…)",
      zh: "建模工作区（命令面板或 Keybindings…）",
      ja: "モデリングワークスペース（コマンドパレットまたは Keybindings…）",
      ko: "모델링 작업 공간 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "These plugins register named actions without occupying default hotkeys so they never clash with your Cubism keymap. Launch via Command Palette or bind keys in Turboism → Keybindings….",
      zh: "这些插件均已注册可检索动作且默认不占用全局热键，避免与原有 Cubism 键位冲突；可通过命令面板快速调用或在 Keybindings… 中自定义快捷键。",
      ja: "これらのプラグインは既定のショートカットを占有せず、Cubism 標準キーマップとの競合を避けています。コマンドパレットから起動するか Keybindings… で割り当て可能です。",
      ko: "이 플러그인들은 기본 단축키를 선점하지 않아 기존 Cubism 키맵과 충돌하지 않습니다. 명령 팔레트로 실행하거나 Keybindings…에서 원하는 키를 바인딩하세요.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["deformer-batch-rename", "parameter-batch-transfer", "parameter-sync"],
      file: "plugins/deformer-batch-rename/src/main/java/dev/turboism/plugin/deformerbatchrename/DeformerBatchRenamePlugin.java",
      symbol: "DeformerBatchRenamePlugin",
    },
    keywords: ["rename", "parameter", "transfer", "sync", "重命名", "参数", "同步"],
  },

  // ── Physics & Animation ────────────────────────────────────────────────────
  {
    id: "physics-gif-record",
    channels: BETA_ONLY_CHANNELS,
    group: "physics-animation",
    kind: "default",
    keys: {
      winLinux: [["F7"]],
      mac: [["F7"]],
    },
    pluginId: "physics-gif-recorder",
    pluginName: {
      en: "Physics GIF Recorder",
      zh: "物理预览 GIF 录制 (Physics GIF Recorder)",
      ja: "物理プレビュー GIF 録画 (Physics GIF Recorder)",
      ko: "물리 미리 보기 GIF 녹화 (Physics GIF Recorder)",
    },
    title: {
      en: "Record / pause / resume Physics preview GIF",
      zh: "开始 / 暂停 / 继续录制物理预览 GIF",
      ja: "物理プレビュー GIF の録画開始・一時停止・再開",
      ko: "물리 미리 보기 GIF 녹화 시작 / 일시정지 / 재개",
    },
    context: {
      en: "Physics Settings preview window focused",
      zh: "物理设置预览窗口获得焦点时",
      ja: "物理演算設定プレビューにフォーカスがあるとき",
      ko: "물리 설정 미리 보기 창에 포커스가 있을 때",
    },
    description: {
      en: "Starts recording the focused Physics preview or toggles pause/resume while active. Customizable in Turboism → Keybindings….",
      zh: "在物理设置预览窗口中开始录制，或在录制中切换暂停/继续。可在 Turboism → Keybindings… 中修改。",
      ja: "フォーカス中の物理プレビュー録画を開始し、録画中は一時停止と再開を切り替えます。Turboism → Keybindings… で変更できます。",
      ko: "포커스된 물리 미리 보기 녹화를 시작하거나 녹화 중 일시정지/재개를 전환합니다. Turboism → Keybindings…에서 변경 가능합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["physics-gif-recorder"],
      file: "plugins/physics-gif-recorder/src/main/java/dev/turboism/plugin/physicsgifrecorder/PhysicsGifRecorderPlugin.java",
      symbol: "PhysicsGifRecorderPlugin#record-pause",
      defaultShortcutLiteral: "F7",
    },
    keywords: ["gif", "apng", "physics", "record", "f7", "物理", "录制"],
  },
  {
    id: "physics-gif-pause",
    channels: BETA_ONLY_CHANNELS,
    group: "physics-animation",
    kind: "default",
    keys: {
      winLinux: [["Shift", "F7"]],
      mac: [["Shift", "F7"]],
    },
    pluginId: "physics-gif-recorder",
    pluginName: {
      en: "Physics GIF Recorder",
      zh: "物理预览 GIF 录制 (Physics GIF Recorder)",
      ja: "物理プレビュー GIF 録画 (Physics GIF Recorder)",
      ko: "물리 미리 보기 GIF 녹화 (Physics GIF Recorder)",
    },
    title: {
      en: "Pause Physics preview GIF recording",
      zh: "暂停物理预览 GIF 录制",
      ja: "物理プレビュー GIF 録画を一時停止",
      ko: "물리 미리 보기 GIF 녹화 일시정지",
    },
    context: {
      en: "Physics Settings preview window focused",
      zh: "物理设置预览窗口获得焦点时",
      ja: "物理演算設定プレビューにフォーカスがあるとき",
      ko: "물리 설정 미리 보기 창에 포커스가 있을 때",
    },
    description: {
      en: "Explicitly pauses an in-progress Physics preview recording without stopping or exporting.",
      zh: "显式暂停当前进行中的物理预览录制，不触发停止或导出。",
      ja: "進行中の物理プレビュー録画を終了・書き出しせずに一時停止します。",
      ko: "진행 중인 물리 미리 보기 녹화를 중지하거나 내보내지 않고 일시정지합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["physics-gif-recorder"],
      file: "plugins/physics-gif-recorder/src/main/java/dev/turboism/plugin/physicsgifrecorder/PhysicsGifRecorderPlugin.java",
      symbol: "PhysicsGifRecorderPlugin#pause",
      defaultShortcutLiteral: "Shift+F7",
    },
    keywords: ["gif", "physics", "pause", "shift+f7", "暂停"],
  },
  {
    id: "physics-gif-stop",
    channels: BETA_ONLY_CHANNELS,
    group: "physics-animation",
    kind: "default",
    keys: {
      winLinux: [["F8"]],
      mac: [["F8"]],
    },
    pluginId: "physics-gif-recorder",
    pluginName: {
      en: "Physics GIF Recorder",
      zh: "物理预览 GIF 录制 (Physics GIF Recorder)",
      ja: "物理プレビュー GIF 録画 (Physics GIF Recorder)",
      ko: "물리 미리 보기 GIF 녹화 (Physics GIF Recorder)",
    },
    title: {
      en: "Stop and export Physics preview GIF",
      zh: "停止并导出物理预览 GIF",
      ja: "物理プレビュー GIF 録画を停止して書き出し",
      ko: "물리 미리 보기 GIF 녹화 중지 및 내보내기",
    },
    context: {
      en: "Physics Settings preview window focused",
      zh: "物理设置预览窗口获得焦点时",
      ja: "物理演算設定プレビューにフォーカスがあるとき",
      ko: "물리 설정 미리 보기 창에 포커스가 있을 때",
    },
    description: {
      en: "Stops the active recording session and exports the captured GIF / APNG frames.",
      zh: "结束当前录制并导出捕获的 GIF / APNG 动画。",
      ja: "現在の録画を停止し、キャプチャした GIF / APNG を書き出します。",
      ko: "현재 녹화를 중지하고 캡처한 GIF / APNG를 내보냅니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["physics-gif-recorder"],
      file: "plugins/physics-gif-recorder/src/main/java/dev/turboism/plugin/physicsgifrecorder/PhysicsGifRecorderPlugin.java",
      symbol: "PhysicsGifRecorderPlugin#stop",
      defaultShortcutLiteral: "F8",
    },
    keywords: ["gif", "physics", "stop", "export", "f8", "停止", "导出"],
  },
  {
    id: "physics-gif-discard",
    channels: BETA_ONLY_CHANNELS,
    group: "physics-animation",
    kind: "default",
    keys: {
      winLinux: [["F9"]],
      mac: [["F9"]],
    },
    pluginId: "physics-gif-recorder",
    pluginName: {
      en: "Physics GIF Recorder",
      zh: "物理预览 GIF 录制 (Physics GIF Recorder)",
      ja: "物理プレビュー GIF 録画 (Physics GIF Recorder)",
      ko: "물리 미리 보기 GIF 녹화 (Physics GIF Recorder)",
    },
    title: {
      en: "Discard Physics preview GIF recording",
      zh: "丢弃当前物理预览 GIF 录制",
      ja: "物理プレビュー GIF 録画を破棄",
      ko: "물리 미리 보기 GIF 녹화 폐기",
    },
    context: {
      en: "Physics Settings preview window focused",
      zh: "物理设置预览窗口获得焦点时",
      ja: "物理演算設定プレビューにフォーカスがあるとき",
      ko: "물리 설정 미리 보기 창에 포커스가 있을 때",
    },
    description: {
      en: "Cancels and discards the current buffered recording without saving a file.",
      zh: "取消并丢弃当前缓存的录制帧，不保存文件。",
      ja: "現在の録画バッファを保存せずに破棄します。",
      ko: "현재 녹화 버퍼를 저장하지 않고 폐기합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["physics-gif-recorder"],
      file: "plugins/physics-gif-recorder/src/main/java/dev/turboism/plugin/physicsgifrecorder/PhysicsGifRecorderPlugin.java",
      symbol: "PhysicsGifRecorderPlugin#discard",
      defaultShortcutLiteral: "F9",
    },
    keywords: ["gif", "physics", "discard", "cancel", "f9", "丢弃"],
  },

  // ── Workflow, Panels & AI ──────────────────────────────────────────────────
  {
    id: "acp-send-prompt",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "default",
    keys: {
      winLinux: [["Enter"]],
      mac: [["Return"]],
    },
    pluginId: "acp",
    pluginName: {
      en: "ACP Agent Client",
      zh: "ACP 代理客户端 (ACP Agent Client)",
      ja: "ACP エージェントクライアント (ACP Agent Client)",
      ko: "ACP 에이전트 클라이언트 (ACP Agent Client)",
    },
    title: {
      en: "Send prompt to ACP agent",
      zh: "发送消息给 ACP 代理",
      ja: "ACP エージェントへプロンプトを送信",
      ko: "ACP 에이전트에 프롬프트 전송",
    },
    context: {
      en: "ACP chat composer focused",
      zh: "ACP 对话输入框聚焦时",
      ja: "ACP チャット入力欄フォーカス時",
      ko: "ACP 채팅 입력창 포커스 시",
    },
    description: {
      en: "Submits the current message in the ACP Agent Client composer.",
      zh: "在 ACP 代理客户端输入框中发送当前提示词。",
      ja: "ACP エージェントクライアントの入力欄から現在のプロンプトを送信します。",
      ko: "ACP 에이전트 클라이언트 입력창의 현재 프롬프트를 전송합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["acp"],
      file: "plugins/acp/src/main/java/dev/turboism/plugin/acp/AcpComposerPanel.java",
      symbol: "AcpComposerPanel",
    },
    keywords: ["acp", "ai", "chat", "send", "enter", "发送"],
  },
  {
    id: "acp-newline",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "default",
    keys: {
      winLinux: [
        ["Shift", "Enter"],
        ["Ctrl", "Enter"],
      ],
      mac: [
        ["Shift", "Return"],
        ["Ctrl", "Return"],
      ],
    },
    pluginId: "acp",
    pluginName: {
      en: "ACP Agent Client",
      zh: "ACP 代理客户端 (ACP Agent Client)",
      ja: "ACP エージェントクライアント (ACP Agent Client)",
      ko: "ACP 에이전트 클라이언트 (ACP Agent Client)",
    },
    title: {
      en: "Insert newline in ACP composer",
      zh: "在 ACP 输入框中换行",
      ja: "ACP 入力欄で改行を挿入",
      ko: "ACP 입력창에서 줄바꿈 삽입",
    },
    context: {
      en: "ACP chat composer focused",
      zh: "ACP 对话输入框聚焦时",
      ja: "ACP チャット入力欄フォーカス時",
      ko: "ACP 채팅 입력창 포커스 시",
    },
    description: {
      en: "Inserts a line break without sending the prompt.",
      zh: "在输入框中插入换行符而不立即发送消息。",
      ja: "送信せずに改行を挿入します。",
      ko: "전송하지 않고 줄바꿈을 삽입합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["acp"],
      file: "plugins/acp/src/main/java/dev/turboism/plugin/acp/AcpComposerPanel.java",
      symbol: "AcpComposerPanel",
    },
    keywords: ["acp", "newline", "shift+enter", "换行"],
  },
  {
    id: "acp-prompt-history",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "default",
    keys: {
      winLinux: [["↑"], ["↓"]],
      mac: [["↑"], ["↓"]],
    },
    pluginId: "acp",
    pluginName: {
      en: "ACP Agent Client",
      zh: "ACP 代理客户端 (ACP Agent Client)",
      ja: "ACP エージェントクライアント (ACP Agent Client)",
      ko: "ACP 에이전트 클라이언트 (ACP Agent Client)",
    },
    title: {
      en: "Browse ACP prompt history",
      zh: "翻阅 ACP 历史输入记录",
      ja: "ACP プロンプト履歴を切り替え",
      ko: "ACP 프롬프트 기록 탐색",
    },
    context: {
      en: "ACP chat composer focused",
      zh: "ACP 对话输入框聚焦时",
      ja: "ACP チャット入力欄フォーカス時",
      ko: "ACP 채팅 입력창 포커스 시",
    },
    description: {
      en: "Recalls older or newer prompts from your current ACP session when not composing with an IME.",
      zh: "在非输入法组合状态下上下翻阅当前会话中发送过的历史提示词。",
      ja: "IME 変換中でないときに、現在のセッションで送信した過去・次のプロンプトを呼び出します。",
      ko: "IME 조합 중이 아닐 때 현재 세션의 이전/다음 프롬프트 기록을 불러옵니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["acp"],
      file: "plugins/acp/src/main/java/dev/turboism/plugin/acp/AcpComposerPanel.java",
      symbol: "AcpComposerPanel",
    },
    keywords: ["acp", "history", "prompt", "历史"],
  },
  {
    id: "acp-slash-complete",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "default",
    keys: {
      winLinux: [["Tab"], ["Esc"]],
      mac: [["Tab"], ["Esc"]],
    },
    pluginId: "acp",
    pluginName: {
      en: "ACP Agent Client",
      zh: "ACP 代理客户端 (ACP Agent Client)",
      ja: "ACP エージェントクライアント (ACP Agent Client)",
      ko: "ACP 에이전트 클라이언트 (ACP Agent Client)",
    },
    title: {
      en: "Complete or dismiss ACP slash commands",
      zh: "补全或关闭 ACP 斜杠命令弹窗",
      ja: "ACP スラッシュコマンドの補完 / 閉じる",
      ko: "ACP 슬래시 명령 자동 완성 / 닫기",
    },
    context: {
      en: "ACP slash-command popup open",
      zh: "ACP 斜杠命令弹窗打开时",
      ja: "ACP スラッシュコマンド候補表示時",
      ko: "ACP 슬래시 명령 팝업 표시 시",
    },
    description: {
      en: "Press Tab to accept the highlighted slash command, or Esc to dismiss the popup.",
      zh: "按 Tab 补全当前高亮的斜杠命令，按 Esc 关闭候选弹窗。",
      ja: "Tab で強調表示されたスラッシュコマンドを補完し、Esc で候補ポップアップを閉じます。",
      ko: "Tab으로 강조 표시된 슬래시 명령을 완성하고 Esc로 팝업을 닫습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["acp"],
      file: "plugins/acp/src/main/java/dev/turboism/plugin/acp/AcpComposerPanel.java",
      symbol: "AcpComposerPanel",
    },
    keywords: ["acp", "slash", "tab", "esc", "斜杠命令"],
  },
  {
    id: "psd-clipmask-toggle",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "default",
    keys: {
      winLinux: [["Space"], ["Esc"]],
      mac: [["Space"], ["Esc"]],
    },
    pluginId: "psd-clip-mask-import",
    pluginName: {
      en: "PSD Clip Mask Import",
      zh: "PSD 剪贴蒙版导入 (PSD Clip Mask Import)",
      ja: "PSD クリッピングマスク取り込み (PSD Clip Mask Import)",
      ko: "PSD 클리핑 마스크 가져오기 (PSD Clip Mask Import)",
    },
    title: {
      en: "Toggle relationship item / cancel dialog",
      zh: "勾选剪贴关系条目 / 取消对话框",
      ja: "クリッピング関係のチェック切替 / キャンセル",
      ko: "클리핑 관계 항목 선택 토글 / 대화 상자 취소",
    },
    context: {
      en: "PSD Clip Mask Import dialog",
      zh: "PSD 剪贴蒙版导入对话框",
      ja: "PSD クリッピングマスク取り込みダイアログ",
      ko: "PSD 클리핑 마스크 가져오기 대화 상자",
    },
    description: {
      en: "Press Space to toggle the selected clipping-mask assignment checkbox, or Esc to cancel the source dialog.",
      zh: "按 Space 切换选中剪贴蒙版映射的勾选状态，按 Esc 取消并关闭源文件对话框。",
      ja: "Space で選択中のクリッピングマスク割り当てチェックを切り替え、Esc でソースダイアログをキャンセルします。",
      ko: "Space로 선택한 클리핑 마스크 매핑 체크박스를 토글하고 Esc로 소스 대화 상자를 취소합니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["psd-clip-mask-import"],
      file: "plugins/psd-clip-mask-import/src/main/java/dev/turboism/plugin/psdclipmaskimport/PsdSourceDialog.java",
      symbol: "PsdSourceDialog",
    },
    keywords: ["psd", "clip mask", "space", "剪贴蒙版"],
  },
  {
    id: "workflow-panels-bindable",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "workflow-panels-ai",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "history-panel / palette-flyout / external-psd-edit / ui-theme / webdav-backup",
    pluginName: {
      en: "Workflow & Panel Plugins",
      zh: "工作流与面板插件",
      ja: "ワークフロー・パネルプラグイン",
      ko: "워크플로 및 패널 플러그인",
    },
    title: {
      en: "History Panel, Sidebar Panels, External PSD Edit, UI Theme, WebDAV Sync, Protected Export",
      zh: "历史记录面板、侧边栏面板、外部 PSD 编辑、UI 主题、WebDAV 同步、受保护导出",
      ja: "履歴パネル、サイドバーパネル、外部 PSD 編集、UI テーマ、WebDAV 同期、保護エクスポート",
      ko: "히스토리 패널, 사이드바 패널, 외부 PSD 편집, UI 테마, WebDAV 동기화, 보호 내보내기",
    },
    context: {
      en: "Global / Workspace (Command Palette or Keybindings…)",
      zh: "全局 / 工作区（命令面板或 Keybindings…）",
      ja: "グローバル／ワークスペース（コマンドパレットまたは Keybindings…）",
      ko: "전역 / 작업 공간 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "All panel toggles and workflow actions are searchable in Command Palette and can be assigned custom shortcuts in Turboism → Keybindings….",
      zh: "上述面板开关与工作流动作均可在命令面板中按名称搜索执行，也可在 Turboism → Keybindings… 中按需绑定个人快捷键。",
      ja: "これらのパネル切替やワークフローアクションはコマンドパレットで検索・実行でき、Turboism → Keybindings… で任意のショートカットを割り当てられます。",
      ko: "이러한 패널 토글과 워크플로 액션은 명령 팔레트에서 검색해 실행할 수 있으며 Turboism → Keybindings…에서 원하는 단축키를 지정할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: [
        "history-panel",
        "palette-flyout",
        "external-psd-edit",
        "ui-theme",
        "webdav-backup",
      ],
      file: "plugins/history-panel/src/main/java/dev/turboism/plugin/historypanel/HistoryPanelPlugin.java",
      symbol: "HistoryPanelPlugin",
    },
    keywords: [
      "history",
      "sidebar",
      "flyout",
      "psd",
      "theme",
      "webdav",
      "panel",
      "面板",
      "历史",
      "主题",
    ],
  },

  // ── Analysis & Views ───────────────────────────────────────────────────────
  {
    id: "analysis-clipmask-viewer",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "analysis-views",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "clipmask-viewer",
    pluginName: {
      en: "Clip Mask Viewer",
      zh: "剪贴蒙版查看器 (Clip Mask Viewer)",
      ja: "クリッピングマスクビューアー (Clip Mask Viewer)",
      ko: "클리핑 마스크 뷰어 (Clip Mask Viewer)",
    },
    title: {
      en: "Open Clip Mask Viewer",
      zh: "打开剪贴蒙版查看器",
      ja: "クリッピングマスクビューアーを開く",
      ko: "클리핑 마스크 뷰어 열기",
    },
    context: {
      en: "Modeling workspace (Command Palette or Keybindings…)",
      zh: "建模工作区（命令面板或 Keybindings…）",
      ja: "モデリングワークスペース（コマンドパレットまたは Keybindings…）",
      ko: "모델링 작업 공간 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "Registers clipmask-viewer.open.viewer with no default shortcut. Open from the Turboism menu, Command Palette, or bind a key in Keybindings….",
      zh: "注册了 clipmask-viewer.open.viewer 动作，默认无全局热键；可从 Turboism 菜单、命令面板打开或在 Keybindings… 中绑定快捷键。",
      ja: "clipmask-viewer.open.viewer を登録します（既定ショートカットなし）。Turboism メニューやコマンドパレットから開くか、Keybindings… で割り当てられます。",
      ko: "clipmask-viewer.open.viewer 액션을 등록합니다(기본 단축키 없음). Turboism 메뉴나 명령 팔레트에서 열거나 Keybindings…에서 바인딩할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["clipmask-viewer"],
      file: "plugins/clipmask-viewer/src/main/java/dev/turboism/plugin/clipmaskviewer/ClipMaskViewerPlugin.java",
      symbol: "ClipMaskViewerPlugin",
    },
    keywords: ["clipmask", "mask", "inspector", "剪贴蒙版", "查看器"],
  },
  {
    id: "analysis-perf-stats",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "analysis-views",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "perf-stats",
    pluginName: {
      en: "Performance Statistics",
      zh: "性能统计监视器 (Performance Statistics)",
      ja: "パフォーマンス統計 (Performance Statistics)",
      ko: "성능 통계 (Performance Statistics)",
    },
    title: {
      en: "Open Performance Monitor window",
      zh: "打开性能监视器窗口",
      ja: "パフォーマンスモニターウィンドウを開く",
      ko: "성능 모니터 창 열기",
    },
    context: {
      en: "Global in Cubism Editor (Command Palette or Keybindings…)",
      zh: "Cubism Editor 全局（命令面板或 Keybindings…）",
      ja: "Cubism Editor グローバル（コマンドパレットまたは Keybindings…）",
      ko: "Cubism Editor 전역 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "Registers perf-stats.window.show to inspect live CPU, FPS, and JVM memory charts. Assign a shortcut in Keybindings… if you toggle it frequently.",
      zh: "注册了 perf-stats.window.show 动作以查看实时 CPU、FPS 与 JVM 内存图表；若高频开关可在 Keybindings… 中绑定快捷键。",
      ja: "CPU・FPS・JVM メモリのリアルタイムグラフを表示する perf-stats.window.show を登録します。頻繁に開閉する場合は Keybindings… で割り当て可能です。",
      ko: "실시간 CPU, FPS, JVM 메모리 차트를 보는 perf-stats.window.show 액션을 등록합니다. 자주 열면 Keybindings…에서 단축키를 지정할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["perf-stats"],
      file: "plugins/perf-stats/src/main/java/dev/turboism/plugin/perfstats/PerfStatsPlugin.java",
      symbol: "PerfStatsPlugin",
    },
    keywords: ["performance", "fps", "cpu", "memory", "perf-stats", "性能", "帧率"],
  },
  {
    id: "analysis-atlas-stats",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "analysis-views",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "texture-atlas-stats",
    pluginName: {
      en: "Texture Atlas Statistics",
      zh: "纹理图集统计 (Texture Atlas Statistics)",
      ja: "テクスチャアトラス統計 (Texture Atlas Statistics)",
      ko: "텍스처 아틀라스 통계 (Texture Atlas Statistics)",
    },
    title: {
      en: "Texture Atlas Statistics actions",
      zh: "纹理图集统计动作",
      ja: "テクスチャアトラス統計アクション",
      ko: "텍스처 아틀라스 통계 액션",
    },
    context: {
      en: "Texture Atlas Editor (Command Palette or Keybindings…)",
      zh: "纹理图集编辑器（命令面板或 Keybindings…）",
      ja: "テクスチャアトラス編集画面（コマンドパレットまたは Keybindings…）",
      ko: "텍스처 아틀라스 편집기 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "Shows total and current-texture model-image counts in the native atlas window; registered actions are bindable in Keybindings….",
      zh: "在原生纹理图集窗口中统计模型图像数量；已注册动作支持在 Keybindings… 中自定义绑定。",
      ja: "ネイティブのテクスチャアトラス画面にモデル画像数を表示します。登録アクションは Keybindings… で割り当て可能です。",
      ko: "네이티브 텍스처 아틀라스 창에 모델 이미지 수를 표시하며, 등록된 액션은 Keybindings…에서 바인딩할 수 있습니다.",
    },
    docHref: "/docs/use/first-party-plugins",
    source: {
      pluginDirs: ["texture-atlas-stats"],
      file: "plugins/texture-atlas-stats/src/main/java/dev/turboism/plugin/textureatlasstats/TextureAtlasStatisticsPlugin.java",
      symbol: "TextureAtlasStatisticsPlugin",
    },
    keywords: ["atlas", "texture", "stats", "纹理", "图集"],
  },
  {
    id: "analysis-mcp-window",
    channels: ALL_SHORTCUT_CHANNELS,
    group: "analysis-views",
    kind: "bindable",
    keys: {
      winLinux: [],
      mac: [],
    },
    pluginId: "mcp",
    pluginName: {
      en: "Turboism MCP Server",
      zh: "Turboism MCP 服务器",
      ja: "Turboism MCP サーバー",
      ko: "Turboism MCP 서버",
    },
    title: {
      en: "Open local MCP Connection window",
      zh: "打开本地 MCP 连接窗口",
      ja: "ローカル MCP 接続ウィンドウを開く",
      ko: "로컬 MCP 연결 창 열기",
    },
    context: {
      en: "Global in Cubism Editor (Command Palette or Keybindings…)",
      zh: "Cubism Editor 全局（命令面板或 Keybindings…）",
      ja: "Cubism Editor グローバル（コマンドパレットまたは Keybindings…）",
      ko: "Cubism Editor 전역 (명령 팔레트 또는 Keybindings…)",
    },
    description: {
      en: "Opens the local loopback MCP Server status and bearer-token connection window. Available via Command Palette or Keybindings….",
      zh: "打开本地回环 MCP 服务器状态与令牌连接窗口；可通过命令面板打开或在 Keybindings… 中绑定快捷键。",
      ja: "ローカルループバック MCP サーバーの接続状態・トークン画面を開きます。コマンドパレットまたは Keybindings… から利用できます。",
      ko: "로컬 루프백 MCP 서버 상태 및 토큰 연결 창을 엽니다. 명령 팔레트 또는 Keybindings…에서 이용할 수 있습니다.",
    },
    docHref: "/docs/build-a-plugin/mcp",
    source: {
      pluginDirs: ["mcp"],
      file: "plugins/mcp/src/main/java/dev/turboism/plugin/mcp/McpPlugin.java",
      symbol: "McpPlugin",
    },
    keywords: ["mcp", "server", "automation", "token", "服务器", "自动化"],
  },
]);

export const KEYBOARD_SHORTCUTS_UI_STRINGS = Object.freeze({
  en: {
    regionLabel: "Keyboard shortcuts filter and platform switcher",
    platformLabel: "Operating system modifier keys",
    platformWinLinux: "Windows / Linux",
    platformMac: "macOS",
    platformNoteMac:
      "Showing macOS keycap symbols (⌃ Ctrl / ⌥ Option). Default Ctrl shortcuts (such as ⌃ Ctrl+K and ⌃ Ctrl+⌥ Option+M) match the literal Ctrl key on macOS and can be remapped to ⌘ Cmd in Turboism → Keybindings….",
    searchLabel: "Search shortcuts, plugins, or actions",
    searchPlaceholder: "Search shortcut, plugin, or action (e.g. Ctrl+K, symmetry, mirror, panel)…",
    clearSearchLabel: "Clear search query",
    resetLabel: "Reset filters",
    printLabel: "Print cheat sheet",
    groupFilterLabel: "Filter by workflow group",
    allGroupsLabel: "All groups",
    kindFilterLabel: "Filter by binding type",
    allKindsLabel: "All types",
    kindLabels: {
      default: "Default shortcut",
      modifier: "Interactive modifier",
      bindable: "Bindable in Keybindings…",
    },
    noDefaultKeyLabel: "Unassigned (bindable)",
    automaticKeyLabel: "Automatic",
    colShortcut: "Shortcut / Trigger",
    colAction: "Action & Description",
    colContext: "Context / Mode",
    colPlugin: "Plugin",
    docLinkLabel: "Plugin docs",
    orSeparator: "or",
    emptyTitle: "No matching shortcuts found",
    emptyDescription:
      "Try a broader keyword (such as Command Palette, Alt, Esc, or a plugin name) or reset active filters.",
    summaryText: (matched, total, groupCount) =>
      `Showing ${matched} of ${total} entries across ${groupCount} ${groupCount === 1 ? "group" : "groups"}`,
    markdownPlatformHeader: "Win / Linux · macOS",
    anchorLinkLabel: (title) => `Link to ${title}`,
    copyLinkLabel: (title) => `Copy link to ${title}`,
    copiedLinkStatus: (title) => `Copied link to ${title}`,
    copyLinkFailedStatus: (title) => `Failed to copy link to ${title}`,
  },
  zh: {
    regionLabel: "快捷键筛选与操作系统切换",
    platformLabel: "操作系统修饰键显示",
    platformWinLinux: "Windows / Linux",
    platformMac: "macOS",
    platformNoteMac:
      "当前显示 macOS 键帽符号（⌃ Ctrl / ⌥ Option）。默认 Ctrl 组合键（如 ⌃ Ctrl+K 与 ⌃ Ctrl+⌥ Option+M）在 macOS 上按字面 Ctrl 键生效，你也可以随时在 Turboism → Keybindings… 中改绑为 ⌘ Cmd。",
    searchLabel: "搜索快捷键、插件或功能",
    searchPlaceholder: "搜索快捷键、插件或功能（如 Ctrl+K、对称、镜像、面板）…",
    clearSearchLabel: "清空搜索词",
    resetLabel: "重置筛选",
    printLabel: "打印速查页",
    groupFilterLabel: "按工作流分组筛选",
    allGroupsLabel: "全部分组",
    kindFilterLabel: "按绑定类型筛选",
    allKindsLabel: "全部类型",
    kindLabels: {
      default: "默认热键",
      modifier: "交互修饰键",
      bindable: "可在 Keybindings… 绑定",
    },
    noDefaultKeyLabel: "未预设（可绑定）",
    automaticKeyLabel: "自动生效",
    colShortcut: "快捷键 / 触发方式",
    colAction: "功能与说明",
    colContext: "触发上下文 / 模式",
    colPlugin: "所属插件",
    docLinkLabel: "插件说明",
    orSeparator: "或",
    emptyTitle: "未找到匹配的快捷键",
    emptyDescription:
      "请尝试更宽泛的关键词（例如 命令面板、Alt、Esc 或插件名），或重置当前筛选条件。",
    summaryText: (matched, total, groupCount) =>
      `共显示 ${matched} / ${total} 条记录（覆盖 ${groupCount} 个分组）`,
    markdownPlatformHeader: "Win / Linux · macOS",
    anchorLinkLabel: (title) => `定位到「${title}」`,
    copyLinkLabel: (title) => `复制「${title}」的锚点链接`,
    copiedLinkStatus: (title) => `已复制「${title}」的锚点链接`,
    copyLinkFailedStatus: (title) => `复制「${title}」的锚点链接失败`,
  },
  ja: {
    regionLabel: "ショートカット検索と OS 切り替え",
    platformLabel: "OS 修飾キー表示",
    platformWinLinux: "Windows / Linux",
    platformMac: "macOS",
    platformNoteMac:
      "macOS のキー表記（⌃ Ctrl / ⌥ Option）を表示しています。既定の Ctrl ショートカット（⌃ Ctrl+K や ⌃ Ctrl+⌥ Option+M など）は macOS でも文字どおり Ctrl キーで動作し、Turboism → Keybindings… で ⌘ Cmd に変更できます。",
    searchLabel: "ショートカット・プラグイン・機能を検索",
    searchPlaceholder:
      "ショートカット、プラグイン、機能を検索（例: Ctrl+K、対称、ミラー、パネル）…",
    clearSearchLabel: "検索語をクリア",
    resetLabel: "フィルターをリセット",
    printLabel: "チートシートを印刷",
    groupFilterLabel: "ワークフローグループで絞り込み",
    allGroupsLabel: "すべてのグループ",
    kindFilterLabel: "割り当て種別で絞り込み",
    allKindsLabel: "すべての種別",
    kindLabels: {
      default: "既定ショートカット",
      modifier: "操作修飾キー",
      bindable: "Keybindings… で割り当て可能",
    },
    noDefaultKeyLabel: "未割り当て（設定可）",
    automaticKeyLabel: "自動適用",
    colShortcut: "ショートカット / トリガー",
    colAction: "アクション・説明",
    colContext: "コンテキスト / モード",
    colPlugin: "プラグイン",
    docLinkLabel: "プラグイン説明",
    orSeparator: "または",
    emptyTitle: "一致するショートカットが見つかりません",
    emptyDescription:
      "別のキーワード（例: コマンドパレット、Alt、Esc、プラグイン名）を試すか、フィルターをリセットしてください。",
    summaryText: (matched, total, groupCount) =>
      `${groupCount} グループ中 ${matched} / ${total} 件を表示`,
    markdownPlatformHeader: "Win / Linux · macOS",
    anchorLinkLabel: (title) => `「${title}」へのリンク`,
    copyLinkLabel: (title) => `「${title}」のリンクをコピー`,
    copiedLinkStatus: (title) => `「${title}」のリンクをコピーしました`,
    copyLinkFailedStatus: (title) => `「${title}」のリンクのコピーに失敗しました`,
  },
  ko: {
    regionLabel: "단축키 필터 및 OS 전환",
    platformLabel: "운영체제 보조 키 표시",
    platformWinLinux: "Windows / Linux",
    platformMac: "macOS",
    platformNoteMac:
      "macOS 키캡 표기(⌃ Ctrl / ⌥ Option)를 표시 중입니다. 기본 Ctrl 단축키(⌃ Ctrl+K, ⌃ Ctrl+⌥ Option+M 등)는 macOS에서도 문자 그대로 Ctrl 키로 동작하며 Turboism → Keybindings…에서 ⌘ Cmd로 변경할 수 있습니다.",
    searchLabel: "단축키, 플러그인 또는 기능 검색",
    searchPlaceholder: "단축키, 플러그인, 기능 검색 (예: Ctrl+K, 대칭, 미러, 패널)…",
    clearSearchLabel: "검색어 지우기",
    resetLabel: "필터 초기화",
    printLabel: "치트시트 인쇄",
    groupFilterLabel: "워크플로 그룹별 필터",
    allGroupsLabel: "전체 그룹",
    kindFilterLabel: "바인딩 유형별 필터",
    allKindsLabel: "전체 유형",
    kindLabels: {
      default: "기본 단축키",
      modifier: "인터랙티브 보조 키",
      bindable: "Keybindings…에서 바인딩 가능",
    },
    noDefaultKeyLabel: "미지정 (바인딩 가능)",
    automaticKeyLabel: "자동 적용",
    colShortcut: "단축키 / 트리거",
    colAction: "동작 및 설명",
    colContext: "컨텍스트 / 모드",
    colPlugin: "플러그인",
    docLinkLabel: "플러그인 문서",
    orSeparator: "또는",
    emptyTitle: "일치하는 단축키가 없습니다",
    emptyDescription:
      "더 넓은 키워드(예: 명령 팔레트, Alt, Esc 또는 플러그인 이름)를 입력하거나 필터를 초기화해 보세요.",
    summaryText: (matched, total, groupCount) =>
      `${groupCount}개 그룹에서 ${matched} / ${total}개 항목 표시 중`,
    markdownPlatformHeader: "Win / Linux · macOS",
    anchorLinkLabel: (title) => `${title} 링크로 이동`,
    copyLinkLabel: (title) => `${title} 링크 복사`,
    copiedLinkStatus: (title) => `${title} 링크를 복사했습니다`,
    copyLinkFailedStatus: (title) => `${title} 링크 복사에 실패했습니다`,
  },
});

const MAC_KEYCAP_DISPLAY = Object.freeze({
  Cmd: "⌘ Cmd",
  Option: "⌥ Option",
  Shift: "⇧ Shift",
  Ctrl: "⌃ Ctrl",
  Return: "↩ Return",
});

const MAC_KEYCAP_SYMBOLS = Object.freeze({
  Cmd: "⌘",
  Option: "⌥",
  Shift: "⇧",
  Ctrl: "⌃",
  Return: "↩",
});

/**
 * Formats a single keycap token for the selected OS platform.
 *
 * @param {string} token
 * @param {"win-linux" | "mac"} platform
 */
export function formatKeycapToken(token, platform) {
  if (platform === "mac" && Object.prototype.hasOwnProperty.call(MAC_KEYCAP_DISPLAY, token)) {
    return MAC_KEYCAP_DISPLAY[token];
  }
  return token;
}

const SUMMARY_TEMPLATES_BY_LOCALE = Object.freeze({
  en: Object.freeze({
    one: "Showing {matched} of {total} entries across {groups} group",
    other: "Showing {matched} of {total} entries across {groups} groups",
  }),
  zh: Object.freeze({
    one: "共显示 {matched} / {total} 条记录（覆盖 {groups} 个分组）",
    other: "共显示 {matched} / {total} 条记录（覆盖 {groups} 个分组）",
  }),
  ja: Object.freeze({
    one: "{groups} グループ中 {matched} / {total} 件を表示",
    other: "{groups} グループ中 {matched} / {total} 件を表示",
  }),
  ko: Object.freeze({
    one: "{groups}개 그룹에서 {matched} / {total}개 항목 표시 중",
    other: "{groups}개 그룹에서 {matched} / {total}개 항목 표시 중",
  }),
});

/**
 * Returns a strictly serializable, single-locale UI string bundle for the client
 * interactive shell without crossing the RSC boundary with functions or other locales.
 *
 * @param {string} [locale]
 */
export function getKeyboardShortcutsClientStrings(locale = "en") {
  const safeLocale = Object.prototype.hasOwnProperty.call(KEYBOARD_SHORTCUTS_UI_STRINGS, locale)
    ? locale
    : "en";
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[safeLocale];
  const summaryTemplates =
    SUMMARY_TEMPLATES_BY_LOCALE[safeLocale] ?? SUMMARY_TEMPLATES_BY_LOCALE.en;
  return {
    regionLabel: s.regionLabel,
    platformLabel: s.platformLabel,
    platformWinLinux: s.platformWinLinux,
    platformMac: s.platformMac,
    platformNoteMac: s.platformNoteMac,
    searchLabel: s.searchLabel,
    searchPlaceholder: s.searchPlaceholder,
    clearSearchLabel: s.clearSearchLabel,
    resetLabel: s.resetLabel,
    printLabel: s.printLabel,
    groupFilterLabel: s.groupFilterLabel,
    allGroupsLabel: s.allGroupsLabel,
    kindFilterLabel: s.kindFilterLabel,
    allKindsLabel: s.allKindsLabel,
    kindLabels: { ...s.kindLabels },
    emptyTitle: s.emptyTitle,
    emptyDescription: s.emptyDescription,
    summaryTemplates: { ...summaryTemplates },
    copyLinkLabelTemplate: s.copyLinkLabel("{title}"),
    copiedLinkStatusTemplate: s.copiedLinkStatus("{title}"),
    copyLinkFailedStatusTemplate: s.copyLinkFailedStatus("{title}"),
  };
}

/**
 * Safely resolves a localized value from a 4-locale map.
 *
 * @param {Record<string, string>} map
 * @param {string} locale
 */
export function getLocalizedShortcutText(map, locale) {
  if (!map) return "";
  return map[locale] ?? map.en ?? "";
}

/**
 * Builds macOS symbol search variants (e.g. `⌘K`, `⌘+K`, `⌘ K`, `⌘ Cmd K`) for a key combo
 * so users searching rendered macOS keycap symbols match the same entries as `Cmd+K` / `Option+K`.
 *
 * @param {readonly string[]} combo
 */
function buildMacSymbolVariants(combo) {
  let hasSymbol = false;
  const symbolTokens = combo.map((token) => {
    if (Object.prototype.hasOwnProperty.call(MAC_KEYCAP_SYMBOLS, token)) {
      hasSymbol = true;
      return MAC_KEYCAP_SYMBOLS[token];
    }
    return token;
  });
  if (!hasSymbol) {
    return [];
  }
  return [
    symbolTokens.join(""),
    symbolTokens.join("+"),
    symbolTokens.join(" "),
    combo.map((token) => formatKeycapToken(token, "mac")).join(" "),
  ];
}

/**
 * Builds a lowercase searchable text blob for a shortcut entry across the active locale,
 * English fallback, plugin ID, key tokens (including macOS rendered symbols), and cross-language keywords.
 *
 * @param {typeof KEYBOARD_SHORTCUT_ENTRIES[number]} entry
 * @param {string} locale
 */
function buildSearchHaystack(entry, locale) {
  const parts = [
    entry.id,
    entry.pluginId,
    entry.group,
    entry.kind,
    getLocalizedShortcutText(entry.pluginName, locale),
    entry.pluginName.en,
    getLocalizedShortcutText(entry.title, locale),
    entry.title.en,
    getLocalizedShortcutText(entry.context, locale),
    entry.context.en,
    getLocalizedShortcutText(entry.description, locale),
    entry.description.en,
    ...entry.keys.winLinux.map((combo) => combo.join("+")),
    ...entry.keys.mac.map((combo) => combo.join("+")),
    ...entry.keys.mac.flatMap(buildMacSymbolVariants),
    ...(entry.keywords ?? []),
  ];
  return parts.join(" ").toLowerCase();
}

const searchHaystackCache = new WeakMap();

/**
 * Returns a cached array of precomputed lowercase search haystacks for `(entries, locale)`.
 *
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} entries
 * @param {string} locale
 * @returns {string[]}
 */
function getCachedSearchHaystacks(entries, locale) {
  let byLocale = searchHaystackCache.get(entries);
  if (byLocale) {
    const cached = byLocale.get(locale);
    if (cached && cached.length === entries.length) {
      return cached;
    }
  } else {
    byLocale = new Map();
    searchHaystackCache.set(entries, byLocale);
  }

  const haystacks = new Array(entries.length);
  for (let i = 0; i < entries.length; i += 1) {
    haystacks[i] = buildSearchHaystack(entries[i], locale);
  }
  byLocale.set(locale, haystacks);
  return haystacks;
}

/**
 * Builds a compact, single-locale, JSON-serializable filter index for the client
 * interactive shell without sending other locales' data across the RSC boundary.
 *
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} [entries]
 * @param {string} [locale]
 */
export function buildKeyboardShortcutsFilterIndex(
  entries = KEYBOARD_SHORTCUT_ENTRIES,
  locale = "en",
) {
  const safeLocale = Object.prototype.hasOwnProperty.call(KEYBOARD_SHORTCUTS_UI_STRINGS, locale)
    ? locale
    : "en";
  const haystacks = getCachedSearchHaystacks(entries, safeLocale);
  const groupTotals = new Map();
  const indexedEntries = new Array(entries.length);

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    groupTotals.set(entry.group, (groupTotals.get(entry.group) ?? 0) + 1);
    indexedEntries[i] = {
      id: entry.id,
      group: entry.group,
      kind: entry.kind,
      searchText: haystacks[i],
    };
  }

  const groups = SHORTCUT_GROUPS.map((group) => ({
    id: group.id,
    anchor: group.anchor,
    label: getLocalizedShortcutText(group.label, safeLocale),
    total: groupTotals.get(group.id) ?? 0,
  })).filter((group) => group.total > 0);

  return {
    total: entries.length,
    groups,
    entries: indexedEntries,
  };
}

/**
 * Returns keyboard shortcut entries available in the requested documentation channel.
 *
 * @param {string} [channel]
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} [entries]
 */
export function getKeyboardShortcutsForChannel(
  channel = CHANNEL_STABLE,
  entries = KEYBOARD_SHORTCUT_ENTRIES,
) {
  const safeChannel = channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
  return entries.filter((entry) => entry.channels.includes(safeChannel));
}

/**
 * Filters keyboard shortcut entries by channel, keyword query, workflow group, and binding kind.
 *
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} entries
 * @param {{ channel?: string; query?: string; group?: string; kind?: string; locale?: string }} [options]
 */
export function filterKeyboardShortcuts(
  entries = KEYBOARD_SHORTCUT_ENTRIES,
  { channel, query = "", group = "all", kind = "all", locale = "en" } = {},
) {
  const safeChannel = channel ? (channel === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE) : null;
  const terms = parseShortcutSearchTerms(query);
  const hasGroup = Boolean(group && group !== "all");
  const hasKind = Boolean(kind && kind !== "all");
  const haystacks = terms.length > 0 ? getCachedSearchHaystacks(entries, locale) : null;

  const matched = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (safeChannel && !entry.channels.includes(safeChannel)) {
      continue;
    }
    if (hasGroup && entry.group !== group) {
      continue;
    }
    if (hasKind && entry.kind !== kind) {
      continue;
    }
    if (haystacks !== null && !matchesShortcutSearchTerms(haystacks[i], terms)) {
      continue;
    }
    matched.push(entry);
  }
  return matched;
}

/**
 * Groups shortcut entries in canonical `SHORTCUT_GROUPS` order, omitting empty groups.
 *
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} entries
 * @param {{ channel?: string }} [options]
 */
export function groupKeyboardShortcuts(entries = KEYBOARD_SHORTCUT_ENTRIES, { channel } = {}) {
  const scopedEntries = channel ? getKeyboardShortcutsForChannel(channel, entries) : entries;
  const byGroup = new Map();
  for (const entry of scopedEntries) {
    const list = byGroup.get(entry.group);
    if (list) list.push(entry);
    else byGroup.set(entry.group, [entry]);
  }
  return SHORTCUT_GROUPS.map((group) => ({
    ...group,
    entries: byGroup.get(group.id) ?? [],
  })).filter((group) => group.entries.length > 0);
}

function escapeCell(value) {
  return String(value ?? "")
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("|", "\\|")
    .trim();
}

function formatKeyCombosMarkdown(combos, separator) {
  return combos.map((combo) => `\`${combo.join("+")}\``).join(` ${separator} `);
}

const SHORTCUT_GROUP_ANCHOR_TO_ID = new Map(
  SHORTCUT_GROUPS.map((group) => [group.anchor, group.id]),
);
const KNOWN_SHORTCUT_ENTRY_IDS = new Set(KEYBOARD_SHORTCUT_ENTRIES.map((entry) => entry.id));

/**
 * Returns `true` when `anchor` refers to a known keyboard shortcut group (`shortcuts-*`) or
 * entry row (`shortcut-*`) that is currently hidden by active filters.
 *
 * @param {string} anchor
 * @param {readonly (typeof KEYBOARD_SHORTCUT_ENTRIES[number])[]} visibleEntries
 */
export function isShortcutAnchorHidden(anchor, visibleEntries = KEYBOARD_SHORTCUT_ENTRIES) {
  const trimmed = String(anchor ?? "")
    .replace(/^#/, "")
    .trim();
  if (!trimmed) return false;

  if (SHORTCUT_GROUP_ANCHOR_TO_ID.has(trimmed)) {
    const groupId = SHORTCUT_GROUP_ANCHOR_TO_ID.get(trimmed);
    return !visibleEntries.some((entry) => entry.group === groupId);
  }

  if (trimmed.startsWith("shortcut-")) {
    const entryId = trimmed.slice("shortcut-".length);
    if (!KNOWN_SHORTCUT_ENTRY_IDS.has(entryId)) {
      return false;
    }
    return !visibleEntries.some((entry) => entry.id === entryId);
  }

  return false;
}

/**
 * Merges the localized `SHORTCUT_GROUPS` headings (`depth: 3`, `url: #${group.anchor}`)
 * into a page's static TOC right after the first `depth: 2` heading ("Shortcuts cheat sheet").
 * When `channel` is provided, only groups with entries in that channel are included.
 *
 * @template {{ title: unknown; url: string; depth: number }} T
 * @param {readonly T[]} toc
 * @param {string} [locale]
 * @param {string} [channel]
 */
export function mergeKeyboardShortcutsToc(toc = [], locale = "en", channel) {
  const safeLocale = Object.prototype.hasOwnProperty.call(KEYBOARD_SHORTCUTS_UI_STRINGS, locale)
    ? locale
    : "en";
  const baseToc = Array.isArray(toc) ? [...toc] : [];
  const existingUrls = new Set(baseToc.map((item) => item?.url));
  const groups = channel
    ? groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, { channel })
    : SHORTCUT_GROUPS;

  const groupItems = groups
    .map((group) => ({
      title: getLocalizedShortcutText(group.label, safeLocale),
      url: `#${group.anchor}`,
      depth: 3,
    }))
    .filter((item) => !existingUrls.has(item.url));

  if (groupItems.length === 0) {
    return baseToc;
  }

  const firstH2Index = baseToc.findIndex((item) => item?.depth === 2);
  const insertAt = firstH2Index >= 0 ? firstH2Index + 1 : 0;
  return [...baseToc.slice(0, insertAt), ...groupItems, ...baseToc.slice(insertAt)];
}

/**
 * Renders the keyboard shortcuts reference as plain Markdown for `llms.txt`, Markdown exports,
 * and full-site search indexing. Preserves `SHORTCUT_GROUPS` anchors (`[#shortcuts-*]`),
 * `entry.pluginId`, and dual-platform key combinations.
 *
 * @param {{ locale?: string; channel?: string }} [options]
 */
export function renderKeyboardShortcutsMarkdown({ locale = "en", channel = CHANNEL_STABLE } = {}) {
  const safeLocale = Object.prototype.hasOwnProperty.call(KEYBOARD_SHORTCUTS_UI_STRINGS, locale)
    ? locale
    : "en";
  const s = KEYBOARD_SHORTCUTS_UI_STRINGS[safeLocale];
  const groups = groupKeyboardShortcuts(KEYBOARD_SHORTCUT_ENTRIES, { channel });
  const channelPrefix = channel === CHANNEL_BETA ? "/docs/beta" : "/docs";

  const sections = groups.map((group) => {
    const header = `### ${getLocalizedShortcutText(group.label, safeLocale)} [#${group.anchor}]`;
    const desc = getLocalizedShortcutText(group.description, safeLocale);
    const tableHeader = `| ${escapeCell(s.markdownPlatformHeader)} | ${escapeCell(s.colAction)} | ${escapeCell(s.colContext)} | ${escapeCell(s.colPlugin)} |`;
    const tableSep = "| --- | --- | --- | --- |";
    const rows = group.entries.map((entry) => {
      let shortcutCell;
      if (entry.keys.winLinux.length === 0) {
        shortcutCell = entry.kind === "modifier" ? s.automaticKeyLabel : s.noDefaultKeyLabel;
      } else {
        const winText = formatKeyCombosMarkdown(entry.keys.winLinux, s.orSeparator);
        const macText = formatKeyCombosMarkdown(entry.keys.mac, s.orSeparator);
        shortcutCell = winText === macText ? winText : `${winText} / ${macText}`;
      }
      const actionTitle = getLocalizedShortcutText(entry.title, safeLocale);
      const actionDesc = getLocalizedShortcutText(entry.description, safeLocale);
      const context = getLocalizedShortcutText(entry.context, safeLocale);
      const plugin = getLocalizedShortcutText(entry.pluginName, safeLocale);
      const docUrl = entry.docHref.replace(/^\/docs(?=\/|$)/, channelPrefix);
      return `| ${escapeCell(shortcutCell)} | **${escapeCell(actionTitle)}** — ${escapeCell(actionDesc)} | ${escapeCell(context)} | [${escapeCell(plugin)}](${docUrl}) (\`${escapeCell(entry.pluginId)}\`) |`;
    });

    return [header, "", desc, "", tableHeader, tableSep, ...rows].join("\n");
  });

  return sections.join("\n\n");
}
