import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputPath = join(docsRoot, "lib", "compatibility", "data.json");
const defaultBetaOutputPath = join(docsRoot, "lib", "compatibility", "beta-data.json");

const FEATURE_LABELS = {
  "dev.turboism.sdk.cubism.textureatlas.TextureAtlasPolygonLayoutService": {
    en: "Polygon-aware atlas layout",
    zh: "多边形图集布局",
    ja: "ポリゴン対応アトラスレイアウト",
    ko: "폴리곤 인식 아틀라스 레이아웃",
  },
  "dev.turboism.sdk.cubism.textureatlas.TextureAtlasEditorSession": {
    en: "Native atlas editor session access",
    zh: "原生纹理图集编辑器会话访问",
    ja: "ネイティブアトラスエディタセッションへのアクセス",
    ko: "네이티브 아틀라스 편집기 세션 액세스",
  },
  "dev.turboism.sdk.cubism.textureatlas.TextureAtlasEditorUi": {
    en: "Native atlas editor UI contribution",
    zh: "原生纹理图集编辑器 UI 贡献",
    ja: "ネイティブアトラスエディタ UI 貢献",
    ko: "네이티브 아틀라스 편집기 UI 기여",
  },
  "dev.turboism.sdk.cubism.textureatlas.TextureAtlasEditorPanel": {
    en: "Atlas editor panel",
    zh: "图集编辑器面板",
    ja: "アトラスエディタパネル",
    ko: "아틀라스 편집기 패널",
  },
  "dev.turboism.sdk.cubism.model.ModelTextures#exportRawImagePsd": {
    en: "Export PSD raw image",
    zh: "导出 PSD 原图",
    ja: "PSD 原画像のエクスポート",
    ko: "PSD 원본 이미지 내보내기",
  },
  "dev.turboism.sdk.cubism.model.ModelTextures#replaceRawImagePsd": {
    en: "Replace PSD raw image",
    zh: "替换 PSD 原图",
    ja: "PSD 原画像の置き換え",
    ko: "PSD 원본 이미지 교체",
  },
  "dev.turboism.sdk.cubism.export.ExportSettingsContributionService": {
    en: "Export settings contribution",
    zh: "导出设置贡献",
    ja: "エクスポート設定貢献",
    ko: "내보내기 설정 기여",
  },
  "dev.turboism.sdk.cubism.backup.EditorAutoBackupService": {
    en: "Editor auto-backup",
    zh: "编辑器自动备份",
    ja: "エディタ自動バックアップ",
    ko: "에디터 자동 백업",
  },
  "dev.turboism.sdk.cubism.backup.EditorAutoBackupService#artifacts": {
    en: "Auto-backup artifacts",
    zh: "自动备份工件",
    ja: "自動バックアップ成果物",
    ko: "자동 백업 아티팩트",
  },
  "dev.turboism.sdk.cubism.backup.EditorAutoBackupService#backupAfterSave": {
    en: "Save-triggered auto-backup",
    zh: "保存触发的自动备份",
    ja: "保存時の自動バックアップ",
    ko: "저장 시 자동 백업",
  },
  "turboism.editor_commands.execute": {
    en: "MCP editor command execution",
    zh: "MCP 编辑器命令执行",
    ja: "MCP Editor コマンド実行",
    ko: "MCP Editor 명령 실행",
  },
  "turboism://host/editor-commands": {
    en: "MCP editor-command listing",
    zh: "MCP 编辑器命令清单",
    ja: "MCP Editor コマンド一覧",
    ko: "MCP Editor 명령 목록",
  },
  "cubism.editor-ui.top-menu": {
    en: "Top menu integration",
    zh: "顶部菜单集成",
    ja: "トップメニュー統合",
    ko: "상단 메뉴 통합",
  },
  "cubism.geometry.read": {
    en: "Mesh geometry read",
    zh: "网格几何读取",
    ja: "メッシュジオメトリ読み取り",
    ko: "메시 지오메트리 읽기",
  },
  "cubism.modeling-tool.selection-brush": {
    en: "Modeling selection brush",
    zh: "建模选区笔刷",
    ja: "モデリング選択ブラシ",
    ko: "모델링 선택 브러시",
  },
  "cubism.protected-export.orchestration": {
    en: "Protected-export orchestration",
    zh: "受保护导出编排",
    ja: "保護付きエクスポートオーケストレーション",
    ko: "보호된 내보내기 오케스트레이션",
  },
  "cubism.autobackup.backup": {
    en: "Auto-backup creation",
    zh: "自动备份创建",
    ja: "自動バックアップ作成",
    ko: "자동 백업 생성",
  },
  "cubism.autobackup.settings": {
    en: "Auto-backup settings",
    zh: "自动备份设置",
    ja: "自動バックアップ設定",
    ko: "자동 백업 설정",
  },
  "cubism.editor-model.auto-yure.read": {
    en: "Auto sway (yure) read",
    zh: "自动摇动读取",
    ja: "自動揺れ読み取り",
    ko: "자동 흔들림 읽기",
  },
  "cubism.integration.external-app-settings.edit-toggle": {
    en: "External-app editing toggle",
    zh: "外部应用编辑开关",
    ja: "外部アプリ編集トグル",
    ko: "외부 앱 편집 토글",
  },
  "cubism.integration.edit-api-bridge.dispatch": {
    en: "Edit protocol bridge dispatch",
    zh: "编辑协议桥接派发",
    ja: "編集プロトコルブリッジディスパッチ",
    ko: "편집 프로토콜 브리지 디스패치",
  },
  "cubism.editor-model.animation-eval": {
    en: "Animation evaluated-parameter bake",
    zh: "动画求值参数烘焙",
    ja: "アニメーション評価パラメータベイク",
    ko: "애니메이션 평가 파라미터 베이크",
  },
  "cubism.editor-model.animation-timeline.write": {
    en: "Animation timeline curve writes",
    zh: "动画时间线曲线写入",
    ja: "アニメーションタイムラインカーブ書き込み",
    ko: "애니메이션 타임라인 커브 쓰기",
  },
  "cubism.editor-model.moc-export.read": {
    en: "Official MOC 5.3 export settings",
    zh: "官方 MOC 5.3 导出设置",
    ja: "公式 MOC 5.3 エクスポート設定",
    ko: "공식 MOC 5.3 내보내기 설정",
  },
  "cubism.editor-model.part-inspector.write": {
    en: "Part inspector writes",
    zh: "部件检查器写入",
    ja: "パーツインスペクタ書き込み",
    ko: "파트 인스펙터 쓰기",
  },
  "cubism.editor-model.part-opacity.write": {
    en: "Part opacity writes",
    zh: "部件不透明度写入",
    ja: "パーツ不透明度書き込み",
    ko: "파트 불투명도 쓰기",
  },
  "cubism.editor-model.moc-export.display-info": {
    en: "MOC export display info",
    zh: "MOC 导出显示信息",
    ja: "MOC エクスポート表示情報",
    ko: "MOC 내보내기 표시 정보",
  },
  "cubism.integration.external-app.command": {
    en: "External-app WebSocket commands",
    zh: "外部应用 WebSocket 命令",
    ja: "外部アプリ WebSocket コマンド",
    ko: "외부 앱 WebSocket 명령",
  },
  "dev.turboism.sdk.cubism.model.Part#maskIds": {
    en: "Part clipping mask IDs",
    zh: "部件剪贴蒙版 ID",
    ja: "パーツクリッピングマスク ID",
    ko: "파트 클리핑 마스크 ID",
  },
  "dev.turboism.sdk.cubism.model.Part#setOpacity": {
    en: "Part opacity writes",
    zh: "部件不透明度写入",
    ja: "パーツ不透明度書き込み",
    ko: "파트 불투명도 쓰기",
  },
  "dev.turboism.sdk.cubism.CubismFacade#edit": {
    en: "External edit-session API (edit())",
    zh: "外部编辑会话 API（edit()）",
    ja: "外部編集セッション API（edit()）",
    ko: "외부 편집 세션 API(edit())",
  },
  "dev.turboism.sdk.cubism.CubismFacade#textureAtlasEditorSession": {
    en: "Native atlas editor session access",
    zh: "原生纹理图集编辑器会话访问",
    ja: "ネイティブアトラスエディタセッションへのアクセス",
    ko: "네이티브 아틀라스 편집기 세션 액세스",
  },
};

const OFFICIAL_SOURCE_TRANSLATIONS = {
  "Part offscreen drawing (part opacity and clipping masks)": {
    ja: "パーツのオフスクリーン描画（パーツの不透明度・クリッピングマスク設定）",
    ko: "파트 오프스크린 그리기(파트 불투명도 및 클리핑 마스크 설정)",
  },
  "Deformation brush expand/shrink and circle/square/line brush shapes": {
    ja: "変形ブラシの拡大・縮小および円・四角・線ブラシ形状",
    ko: "변형 브러시 확대/축소 및 원/사각형/선 브러시 모양",
  },
  "Blend modes (independent RGB & Alpha composition)": {
    ja: "ブレンドモード（RGB と Alpha の独立合成）",
    ko: "블렌드 모드(RGB 및 Alpha 독립 합성)",
  },
};

const LIVE2D_DOCS_URL_RE = /^https:\/\/docs\.live2d\.com\/(?:(?:zh-CHS|en|ko)\/)?(.*)$/;
const RELEASE_PLUGINS_REL = join("packaging", "release-plugins.txt");
const BOUNDARY_TRIAGE = new Set(["CAPABILITY_BOUNDARY", "ADMISSION_STATIC"]);
const STABLE_VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const STABLE_TAG_RE = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/;
const BETA_VERSION_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?!0\.nightly\.)[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const BETA_TAG_RE =
  /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?!0\.nightly\.)[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)$/;
const GENERATED_MATRIX_REL = join(
  "build",
  "generated",
  "compatibility",
  "cubism",
  "compatibility-matrix.json",
);
const BOUNDARIES_REL = join("compatibility", "cubism", "version-boundaries.json");
const MATERIALIZE_SCRIPT_REL = join("scripts", "materialize_verification_records.py");
const GENERATE_MATRIX_SCRIPT_REL = join("scripts", "generate_compatibility_matrix.py");
const DEFAULT_PUBLICATION_TARGETS = [
  join(docsRoot, "build", "sdk-publication-target.json"),
  join(docsRoot, "public", "api", "sdk", "publication.json"),
];
const DEFAULT_BETA_PUBLICATION_TARGETS = [
  join(docsRoot, "build", "beta-sdk-publication-target.json"),
  join(docsRoot, "build", "python-sdk-publication-target.json"),
  join(docsRoot, "public", "api", "sdk-beta", "publication.json"),
  join(docsRoot, "public", "api", "python-sdk", "publication.json"),
];

function versionKey(version) {
  return version.split(".").map((part) => Number.parseInt(part, 10));
}

function compareVersions(a, b) {
  const ka = versionKey(a);
  const kb = versionKey(b);
  for (let i = 0; i < 3; i += 1) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return 0;
}

function compactRanges(versions, reviewed) {
  const chosen = new Set(versions);
  const ordered = reviewed.filter((v) => chosen.has(v));
  if (ordered.length === 0) return "—";
  if (ordered.length === reviewed.length) {
    return `${reviewed[0]}–${reviewed[reviewed.length - 1]}`;
  }
  const index = new Map(reviewed.map((v, i) => [v, i]));
  const runs = [[ordered[0]]];
  for (const v of ordered.slice(1)) {
    const currentRun = runs[runs.length - 1];
    const prev = currentRun[currentRun.length - 1];
    if (index.get(v) === index.get(prev) + 1) {
      currentRun.push(v);
    } else {
      runs.push([v]);
    }
  }
  return runs
    .map((run) => (run.length === 1 ? run[0] : `${run[0]}–${run[run.length - 1]}`))
    .join(", ");
}

function normalizeLocalizedLabel(label) {
  if (!label || typeof label !== "object") return label;
  if (typeof label.ja !== "string" || !label.ja.includes("贡献")) {
    return label;
  }
  return {
    ...label,
    ja: label.ja.replaceAll("贡献", "貢献"),
  };
}

function resolveFeatureLabel(key) {
  const normalized = key.replace(/\(\)$/, "");
  const label = FEATURE_LABELS[key] ?? FEATURE_LABELS[normalized] ?? null;
  return label ? normalizeLocalizedLabel(label) : null;
}

export function localizeOfficialSourceUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    throw new Error(`Invalid officialSource URL: ${String(url)}`);
  }
  const trimmed = url.trim();
  const match = trimmed.match(LIVE2D_DOCS_URL_RE);
  if (!match) {
    return {
      en: trimmed,
      zh: trimmed,
      ja: trimmed,
      ko: trimmed,
    };
  }
  const pathSuffix = match[1];
  return {
    en: `https://docs.live2d.com/en/${pathSuffix}`,
    zh: `https://docs.live2d.com/zh-CHS/${pathSuffix}`,
    ja: `https://docs.live2d.com/${pathSuffix}`,
    ko: `https://docs.live2d.com/ko/${pathSuffix}`,
  };
}

export function normalizeOfficialSource(source) {
  if (!source) return null;
  const rawUrl = source.url ?? source.urls?.zh ?? source.urls?.en;
  const urls = localizeOfficialSourceUrl(rawUrl);
  const translation = source.nameEn ? OFFICIAL_SOURCE_TRANSLATIONS[source.nameEn] : null;
  const nameZh = source.nameZh ?? null;
  const nameEn = source.nameEn ?? null;
  const nameJa = source.nameJa ?? translation?.ja ?? null;
  const nameKo = source.nameKo ?? translation?.ko ?? null;

  return {
    version: source.version,
    urls,
    ...(nameZh ? { nameZh } : {}),
    ...(nameEn ? { nameEn } : {}),
    ...(nameJa ? { nameJa } : {}),
    ...(nameKo ? { nameKo } : {}),
  };
}

export function readBundledPlugins(sourceRoot) {
  const releasePluginsPath = join(sourceRoot, RELEASE_PLUGINS_REL);
  if (!existsSync(releasePluginsPath)) {
    throw new Error(`Missing required release plugins manifest: ${releasePluginsPath}`);
  }
  const content = readFileSync(releasePluginsPath, "utf8");
  const bundled = new Set();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const dir = line.startsWith(":plugins:") ? line.slice(":plugins:".length) : line;
    if (dir) {
      bundled.add(dir);
    }
  }
  if (bundled.size === 0) {
    throw new Error(`Release plugins manifest is empty: ${releasePluginsPath}`);
  }
  return bundled;
}

function isPrefixBoundaryOnly(missingNature, versions) {
  const entries = Object.entries(missingNature ?? {});
  if (entries.length === 0 || !versions || versions.length === 0) return false;
  const earliest = [...versions].sort(compareVersions)[0];
  const boundaryVersions = entries.filter(([, kind]) => kind === "boundary").map(([v]) => v);
  if (boundaryVersions.length === 0) return false;
  return boundaryVersions.every((v) => compareVersions(v, earliest) < 0);
}

function summarizeHostValidation(tasks, reviewed) {
  const passed = new Set();
  const boundary = new Set();
  for (const versions of Object.values(tasks ?? {})) {
    for (const [version, result] of Object.entries(versions ?? {})) {
      const status = result?.validationStatus ?? "";
      const category = result?.triageCategory ?? "";
      if (status === "PASS") {
        passed.add(version);
      } else if (BOUNDARY_TRIAGE.has(category)) {
        boundary.add(version);
      }
    }
  }
  for (const v of passed) {
    boundary.delete(v);
  }
  return {
    verified: passed.size > 0 ? compactRanges([...passed], reviewed) : null,
    boundary: boundary.size > 0 ? compactRanges([...boundary], reviewed) : null,
  };
}

function isUsableSourceRoot(resolved) {
  if (!existsSync(join(resolved, BOUNDARIES_REL))) return false;
  if (existsSync(join(resolved, GENERATED_MATRIX_REL))) return true;
  return (
    existsSync(join(resolved, MATERIALIZE_SCRIPT_REL)) &&
    existsSync(join(resolved, GENERATE_MATRIX_SCRIPT_REL))
  );
}

function resolveSourceRoot(sourceArgument) {
  if (sourceArgument) {
    const resolved = resolve(sourceArgument);
    if (!existsSync(join(resolved, BOUNDARIES_REL))) {
      throw new Error(
        `Missing required version boundaries file: ${join(resolved, BOUNDARIES_REL)}`,
      );
    }
    if (!isUsableSourceRoot(resolved)) {
      throw new Error(
        `Turboism source at ${resolved} is missing ${GENERATED_MATRIX_REL} and upstream generator scripts (${MATERIALIZE_SCRIPT_REL}, ${GENERATE_MATRIX_SCRIPT_REL}).`,
      );
    }
    return resolved;
  }

  const conventionalCandidates = [join(docsRoot, ".sdk-source"), "/opt/dev/projects/turboism"];
  let current = docsRoot;
  while (true) {
    conventionalCandidates.push(
      join(current, "turboism"),
      join(current, "Turboism"),
      resolve(current, "..", "turboism"),
      resolve(current, "..", "Turboism"),
    );
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const candidates = [process.env.TURBOISM_SOURCE_ROOT, ...conventionalCandidates].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (isUsableSourceRoot(resolved)) {
      return resolved;
    }
  }

  throw new Error(
    `Turboism source repository with ${BOUNDARIES_REL} and either ${GENERATED_MATRIX_REL} or upstream generator scripts not found. Pass --source=<dir> or set TURBOISM_SOURCE_ROOT.`,
  );
}

function readJsonFile(filePath, description) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required ${description}: ${filePath}`);
  }
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Malformed JSON in ${description} (${filePath}): ${error.message}`);
  }
}

export function ensureCompatibilityMatrix(sourceRoot) {
  const matrixPath = join(sourceRoot, GENERATED_MATRIX_REL);
  if (existsSync(matrixPath)) {
    return matrixPath;
  }

  const materializeScript = join(sourceRoot, MATERIALIZE_SCRIPT_REL);
  const generateScript = join(sourceRoot, GENERATE_MATRIX_SCRIPT_REL);
  if (!existsSync(materializeScript) || !existsSync(generateScript)) {
    throw new Error(
      `Missing generated compatibility matrix (${matrixPath}) and upstream generator scripts (${materializeScript}, ${generateScript}).`,
    );
  }

  execFileSync("python3", [materializeScript], {
    cwd: sourceRoot,
    stdio: "inherit",
  });
  execFileSync("python3", [generateScript, "--generated-only", "--root", sourceRoot], {
    cwd: sourceRoot,
    stdio: "inherit",
  });

  if (!existsSync(matrixPath)) {
    throw new Error(`Upstream matrix generator completed without producing ${matrixPath}.`);
  }
  return matrixPath;
}

function compareSemver(a, b) {
  const [aCore, aPre] = a.split("-", 2);
  const [bCore, bPre] = b.split("-", 2);
  const coreCmp = compareVersions(aCore, bCore);
  if (coreCmp !== 0) return coreCmp;
  if (!aPre && !bPre) return 0;
  if (!aPre) return 1;
  if (!bPre) return -1;
  const aParts = aPre.split(".");
  const bParts = bPre.split(".");
  for (let i = 0; i < Math.max(aParts.length, bParts.length); i += 1) {
    if (i >= aParts.length) return -1;
    if (i >= bParts.length) return 1;
    const ap = aParts[i];
    const bp = bParts[i];
    if (ap === bp) continue;
    const aNum = /^\d+$/.test(ap);
    const bNum = /^\d+$/.test(bp);
    if (aNum && bNum) return Number.parseInt(ap, 10) - Number.parseInt(bp, 10);
    if (aNum !== bNum) return aNum ? -1 : 1;
    return ap > bp ? 1 : -1;
  }
  return 0;
}

export function resolveReleaseVersion({
  releaseVersion,
  publicationTargetPath,
  sourceRoot,
  sourceCommitFull,
  channel = "stable",
} = {}) {
  if (channel !== "stable" && channel !== "beta") {
    throw new Error(`Invalid compatibility channel "${channel}". Expected "stable" or "beta".`);
  }
  const versionRe = channel === "beta" ? BETA_VERSION_RE : STABLE_VERSION_RE;
  const tagRe = channel === "beta" ? BETA_TAG_RE : STABLE_TAG_RE;
  const channelTitle = channel === "beta" ? "Beta" : "Stable";
  const expectedFormat = channel === "beta" ? "X.Y.Z or X.Y.Z-beta.N" : "X.Y.Z";

  if (releaseVersion !== undefined) {
    const trimmed = String(releaseVersion).trim();
    if (!versionRe.test(trimmed)) {
      throw new Error(
        `Invalid ${channelTitle} release version "${releaseVersion}". Expected semantic version ${expectedFormat}.`,
      );
    }
    return trimmed;
  }

  const defaultTargets =
    channel === "beta" ? DEFAULT_BETA_PUBLICATION_TARGETS : DEFAULT_PUBLICATION_TARGETS;
  const targetCandidates = publicationTargetPath
    ? [{ path: resolve(publicationTargetPath), explicit: true }]
    : defaultTargets.map((path) => ({ path, explicit: false }));

  for (const { path: targetPath, explicit } of targetCandidates) {
    if (!existsSync(targetPath)) {
      if (explicit) {
        throw new Error(`Publication target metadata file not found: ${targetPath}`);
      }
      continue;
    }
    const target = readJsonFile(targetPath, "publication target metadata");
    const version = typeof target?.version === "string" ? target.version.trim() : "";
    if (!versionRe.test(version)) {
      throw new Error(
        `Invalid or missing ${channelTitle} release version in publication target metadata (${targetPath}): "${target?.version ?? ""}".`,
      );
    }
    if (
      !explicit &&
      sourceCommitFull &&
      typeof target?.sourceRevision === "string" &&
      target.sourceRevision !== sourceCommitFull
    ) {
      continue;
    }
    return version;
  }

  if (sourceRoot) {
    try {
      const tags = execFileSync("git", ["-C", sourceRoot, "tag", "--points-at", "HEAD"], {
        encoding: "utf8",
      })
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const matchedVersions = tags
        .map((tag) => tag.match(tagRe)?.[1] ?? null)
        .filter(Boolean)
        .sort(compareSemver);
      if (matchedVersions.length > 0) {
        return matchedVersions[matchedVersions.length - 1];
      }
    } catch {
      // Fall through to fail-closed error below.
    }
  }

  throw new Error(
    `Missing ${channelTitle} release version. Pass --release-version=<${expectedFormat}>, provide --publication-target=<path>, or check out a ${channelTitle} release tag.`,
  );
}

function readGitCommit(sourceRoot) {
  const full = execFileSync("git", ["-C", sourceRoot, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const short = execFileSync("git", ["-C", sourceRoot, "rev-parse", "--short=9", "HEAD"], {
    encoding: "utf8",
  }).trim();
  return { short, full };
}

export function readPluginTurboismApi(sourceRoot, directory) {
  if (!directory || typeof directory !== "string") {
    return null;
  }
  const manifestPath = join(
    sourceRoot,
    "plugins",
    directory,
    "src",
    "main",
    "resources",
    "META-INF",
    "turboism",
    "plugin.json",
  );
  if (!existsSync(manifestPath)) {
    return null;
  }
  const manifest = readJsonFile(manifestPath, `plugin manifest for ${directory}`);
  const raw = manifest?.compatibility?.turboismApi ?? manifest?.turboismApi;
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildCompatibilityData(sourceRoot, options = {}) {
  const boundariesPath = join(sourceRoot, BOUNDARIES_REL);
  const boundariesDoc = readJsonFile(boundariesPath, "version boundaries file");
  if (boundariesDoc?.format !== "turboism.version-boundaries/v1") {
    throw new Error(`Unexpected version boundaries format: ${boundariesDoc?.format}`);
  }

  const matrixPath = ensureCompatibilityMatrix(sourceRoot);
  const matrix = readJsonFile(matrixPath, "compatibility matrix file");
  if (matrix?.format !== "turboism.compatibility-matrix/v1") {
    throw new Error(`Unexpected compatibility matrix format: ${matrix?.format}`);
  }
  if (!Array.isArray(matrix.reviewedVersions) || matrix.reviewedVersions.length === 0) {
    throw new Error("Compatibility matrix is missing a non-empty reviewedVersions array.");
  }
  if (
    !Array.isArray(matrix.capabilities) ||
    !Array.isArray(matrix.capabilityGroups) ||
    !Array.isArray(matrix.plugins)
  ) {
    throw new Error(
      "Compatibility matrix is missing required capabilities, capabilityGroups, or plugins arrays.",
    );
  }

  const channel = options.channel ?? "stable";
  const bundledPlugins = readBundledPlugins(sourceRoot);
  const { short: sourceCommit, full: sourceCommitFull } = readGitCommit(sourceRoot);
  const resolvedReleaseVersion = resolveReleaseVersion({
    releaseVersion: options.releaseVersion,
    publicationTargetPath: options.publicationTargetPath,
    sourceRoot,
    sourceCommitFull,
    channel,
  });

  const reviewed = matrix.reviewedVersions;
  const reviewedRange = `${reviewed[0]}–${reviewed[reviewed.length - 1]}`;
  const capById = new Map(matrix.capabilities.map((c) => [c.id, c]));
  const boundaryById = new Map((boundariesDoc.boundaries ?? []).map((b) => [b.id, b]));

  const minorPrefixes = [];
  const seenMinor = new Set();
  for (const version of reviewed) {
    const parts = version.split(".");
    const majorMinor = `${parts[0]}.${parts[1]}`;
    if (!seenMinor.has(majorMinor)) {
      seenMinor.add(majorMinor);
      minorPrefixes.push({ line: `${majorMinor}.x`, prefix: `${majorMinor}.` });
    }
  }

  const capabilityGroups = matrix.capabilityGroups.map((group) => {
    const total = group.capabilities.length;
    const minorCoverage = {};
    for (const { line, prefix } of minorPrefixes) {
      const lineVersions = reviewed.filter((v) => v.startsWith(prefix));
      const counts = lineVersions.map(
        (v) =>
          group.capabilities.filter((capId) => capById.get(capId)?.admitted.includes(v)).length,
      );
      const minAdmitted = Math.min(...counts);
      const maxAdmitted = Math.max(...counts);
      let status = "partial";
      let fullFrom = null;
      if (minAdmitted === total) {
        status = "full";
      } else if (maxAdmitted === 0) {
        status = "none";
      } else if (minAdmitted !== maxAdmitted && maxAdmitted === total) {
        const idx = counts.findIndex((c) => c === total);
        fullFrom = lineVersions[idx] ?? null;
      }
      minorCoverage[line] = {
        status,
        minAdmitted,
        maxAdmitted,
        total,
        ...(fullFrom ? { fullFrom } : {}),
      };
    }
    return {
      id: group.id,
      label: normalizeLocalizedLabel(group.label),
      totalCapabilities: total,
      minorCoverage,
    };
  });

  const minorLines = minorPrefixes.map(({ line, prefix }) => {
    const versions = reviewed.filter((v) => v.startsWith(prefix));
    const latestInLine = versions[versions.length - 1];
    const earliestInLine = versions[0];
    const admittedAtStart = matrix.capabilities.filter((c) =>
      c.admitted.includes(earliestInLine),
    ).length;
    const admittedAtEnd = matrix.capabilities.filter((c) =>
      c.admitted.includes(latestInLine),
    ).length;
    let fullGroups = 0;
    let partialGroups = 0;
    let noneGroups = 0;
    for (const group of capabilityGroups) {
      const cov = group.minorCoverage[line];
      if (cov.status === "full") fullGroups += 1;
      else if (cov.status === "none") noneGroups += 1;
      else partialGroups += 1;
    }
    return {
      line,
      range: `${earliestInLine}–${latestInLine}`,
      count: versions.length,
      versions,
      admittedCapabilitiesStart: admittedAtStart,
      admittedCapabilitiesEnd: admittedAtEnd,
      totalCapabilities: matrix.capabilities.length,
      fullGroups,
      partialGroups,
      noneGroups,
    };
  });

  const plugins = matrix.plugins.map((plugin) => {
    const supported = plugin.supportedVersions ?? [];
    const full = plugin.fullFeatureVersions ?? [];
    const allReviewed = supported.length === reviewed.length;
    const supportedRange = allReviewed ? "all" : compactRanges(supported, reviewed);
    const supportedBoundaryPrefix =
      !allReviewed && isPrefixBoundaryOnly(plugin.supportedGaps, supported);

    let fullFeatureSince = null;
    if (full.length > 0 && full.length < supported.length) {
      const earliestFull = [...full].sort(compareVersions)[0];
      const expectedSuffix = reviewed.filter((v) => compareVersions(v, earliestFull) >= 0);
      if (full.length === expectedSuffix.length) {
        fullFeatureSince = earliestFull;
      }
    }

    const partialFeatures = [];
    for (const note of (plugin.partialFeatures ?? []).slice(0, 5)) {
      const label = resolveFeatureLabel(note.key);
      if (!label) continue;
      const versions = note.versions ?? [];
      const missingOn = note.missingOn ?? [];
      const onlyMode = versions.length <= Math.floor(reviewed.length / 2);
      const range = onlyMode
        ? compactRanges(versions, reviewed)
        : compactRanges(missingOn, reviewed);
      const boundaryPrefix = isPrefixBoundaryOnly(note.missingNature, versions);
      const item = {
        key: note.key.replace(/\(\)$/, ""),
        mode: onlyMode ? "only" : "not_on",
        range,
        boundaryPrefix,
        label,
      };
      if (note.officialSource) {
        item.officialSource = normalizeOfficialSource(note.officialSource);
      }
      partialFeatures.push(item);
    }

    const turboismApi = readPluginTurboismApi(sourceRoot, plugin.directory);

    return {
      directory: plugin.directory,
      id: plugin.id,
      name: plugin.name,
      bundled: bundledPlugins.has(plugin.directory),
      requiresCubism: Boolean(plugin.requiresCubism),
      ...(turboismApi ? { turboismApi } : {}),
      supportedRange,
      supportedCount: supported.length,
      supportedBoundaryPrefix,
      ...(fullFeatureSince ? { fullFeatureSince } : {}),
      partialFeatures,
      hostValidation: summarizeHostValidation(plugin.hostValidation, reviewed),
    };
  });

  const restrictedCapabilities = matrix.capabilities
    .filter((cap) => cap.admitted.length < reviewed.length)
    .map((cap) => {
      const missing = reviewed.filter((v) => !cap.admitted.includes(v));
      const boundary = boundaryById.get(cap.id);
      const introducedIn = [...cap.admitted].sort(compareVersions)[0] ?? null;
      return {
        id: cap.id,
        group: cap.group,
        label: resolveFeatureLabel(cap.id) ?? {
          en: cap.id,
          zh: cap.id,
          ja: cap.id,
          ko: cap.id,
        },
        admittedRange: compactRanges(cap.admitted, reviewed),
        missingRange: compactRanges(missing, reviewed),
        introducedIn,
        ...(boundary?.officialSource
          ? { officialSource: normalizeOfficialSource(boundary.officialSource) }
          : {}),
      };
    });

  const isPrerelease = resolvedReleaseVersion.includes("-");
  const releases = [
    {
      version: resolvedReleaseVersion,
      channel: channel === "beta" && isPrerelease ? "beta" : "stable",
      cubismVersions: reviewed,
      cubismRange: reviewedRange,
      platforms: ["windows-x64"],
    },
  ];
  if (channel === "beta") {
    let stableEntry = null;
    if (options.stableVersion && STABLE_VERSION_RE.test(options.stableVersion)) {
      stableEntry = {
        version: options.stableVersion,
        channel: "stable",
        cubismVersions: reviewed,
        cubismRange: reviewedRange,
        platforms: ["windows-x64"],
      };
    } else if (existsSync(defaultOutputPath)) {
      try {
        const stableDoc = JSON.parse(readFileSync(defaultOutputPath, "utf8"));
        const existingStable = stableDoc?.releases?.find(
          (entry) => entry?.channel === "stable" && entry?.version !== "0.44.0",
        );
        if (existingStable && existingStable.version !== resolvedReleaseVersion) {
          stableEntry = existingStable;
        }
      } catch {
        // Ignore unreadable stable data when building standalone fixtures.
      }
    }
    if (stableEntry && stableEntry.version !== resolvedReleaseVersion) {
      releases.push(stableEntry);
    }
  }
  releases.push({
    version: "0.44.0",
    channel: "stable",
    cubismVersions: ["5.2.03", "5.3.02", "5.3.03"],
    cubismRange: "5.2.03, 5.3.02, 5.3.03",
    platforms: ["windows-x64"],
  });

  return {
    format: "turboism-docs.compatibility/v1",
    sourceCommit,
    sourceCommitFull,
    matrixFormat: matrix.format,
    boundariesFormat: boundariesDoc.format,
    reviewedVersions: reviewed,
    reviewedRange,
    releases,
    minorLines,
    plugins,
    capabilityGroups,
    restrictedCapabilities,
  };
}

function main() {
  const args = process.argv.slice(2);
  let sourceArgument;
  let releaseVersion;
  let stableVersion;
  let publicationTargetPath;
  let channel = "stable";
  let check = false;
  let outputPath;

  for (const arg of args) {
    if (arg === "--check") {
      check = true;
    } else if (arg.startsWith("--channel=")) {
      channel = arg.slice("--channel=".length).trim();
    } else if (arg.startsWith("--source=")) {
      sourceArgument = arg.slice("--source=".length).trim();
    } else if (arg.startsWith("--release-version=")) {
      releaseVersion = arg.slice("--release-version=".length).trim();
    } else if (arg.startsWith("--version=")) {
      releaseVersion = arg.slice("--version=".length).trim();
    } else if (arg.startsWith("--stable-version=")) {
      stableVersion = arg.slice("--stable-version=".length).trim();
    } else if (arg.startsWith("--publication-target=")) {
      publicationTargetPath = arg.slice("--publication-target=".length).trim();
    } else if (arg.startsWith("--output=")) {
      outputPath = resolve(arg.slice("--output=".length).trim());
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (sourceArgument === undefined) {
      sourceArgument = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  outputPath ??= channel === "beta" ? defaultBetaOutputPath : defaultOutputPath;

  const sourceRoot = resolveSourceRoot(sourceArgument);
  const data = buildCompatibilityData(sourceRoot, {
    releaseVersion,
    stableVersion,
    publicationTargetPath,
    channel,
  });
  const serialized = `${JSON.stringify(data, null, 2)}\n`;

  if (check) {
    if (!existsSync(outputPath)) {
      throw new Error(`Compatibility data file is missing: ${outputPath}`);
    }
    const existing = readFileSync(outputPath, "utf8");
    if (existing !== serialized) {
      throw new Error(
        `Compatibility data is out of date: ${outputPath}. Run 'node scripts/sync-compatibility.mjs'.`,
      );
    }
    console.log(
      `OK: ${outputPath} matches Turboism ${data.sourceCommit} (${data.reviewedVersions.length} versions, ${data.plugins.length} plugins, ${data.capabilityGroups.length} capability groups).`,
    );
    return;
  }

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  console.log(
    `Wrote ${outputPath} from Turboism ${data.sourceCommit} (${data.reviewedVersions.length} versions, ${data.plugins.length} plugins, ${data.capabilityGroups.length} capability groups).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
