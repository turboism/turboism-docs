export const LOCALES = ["en", "zh", "ja", "ko"];

export const PAGE_METADATA = {
  en: {
    title: "Error Codes & Exit Codes",
    description:
      "Searchable reference for all {runtimeCount} Turboism runtime structured error codes and {exitCount} Windows installer exit codes, with triggers and recovery steps.",
    intro:
      "Look up any structured runtime error code from `Turboism → Logs…`, Plugin Management, or Plugin Market, or any non-zero exit code from `TurboismInstaller-<version>.exe` and `configure_turboism.ps1`. Use the site search bar with either a full code (such as `PLUGIN_ARTIFACT_HASH_MISMATCH`) or a keyword fragment to jump straight to its recovery steps.",
    note: "Do not bypass validation, edit plugin/config/pending-state files while Turboism is running, or replace Cubism JARs, DLLs, BAT files, or licensing components.",
    columns: {
      exitCode: "Exit Code",
      errorCode: "Error Code",
      source: "Source",
      trigger: "Trigger & Meaning",
      blocking: "Blocking",
      recovery: "Recovery Steps",
      guide: "Related Guide",
    },
    blockingLabels: {
      yes: "Yes",
      no: "No",
      partial: "Partial",
    },
    guides: {
      troubleshooting: { label: "Troubleshooting", href: "/docs/troubleshooting" },
      installation: { label: "Installation", href: "/docs/use/installation" },
      installerModes: { label: "Installer & ZIP", href: "/docs/use/installer-modes" },
      pluginManagement: { label: "Plugin Management", href: "/docs/use/plugin-management" },
      compatibility: { label: "Compatibility", href: "/docs/use/compatibility" },
      updatePolicy: { label: "Release Channels", href: "/docs/use/update-policy" },
      downgradeRecovery: { label: "Downgrade & Recovery", href: "/docs/use/downgrade-recovery" },
      loadFailures: {
        label: "Load Failures",
        href: "/docs/build-a-plugin/key-mechanisms/load-failures",
      },
      manifest: { label: "Plugin Manifest", href: "/docs/build-a-plugin/manifest" },
    },
  },
  zh: {
    title: "错误码与退出码参考",
    description:
      "汇总 Turboism 运行时全部 {runtimeCount} 个结构化错误码与 Windows 安装器 {exitCount} 个退出码的触发条件、阻断状态与恢复步骤。",
    intro:
      "在 `Turboism → Logs…`、插件管理或插件市场中遇到结构化错误码，或在运行 `TurboismInstaller-<version>.exe` / `configure_turboism.ps1` 时收到非零退出码，可在此按业务域快速定位成因与恢复动作。顶部搜索框支持直接粘贴完整错误码（例如 `PLUGIN_ARTIFACT_HASH_MISMATCH`）或输入片段关键词（例如 `HASH_MISMATCH`）。",
    note: "请勿在 Turboism 运行期间手动编辑插件、配置或待处理状态文件，也不要通过替换 Cubism 的 JAR、DLL、BAT 或授权组件来绕过校验。",
    columns: {
      exitCode: "退出码",
      errorCode: "错误码",
      source: "来源脚本",
      trigger: "触发场景与说明",
      blocking: "是否阻断",
      recovery: "恢复步骤",
      guide: "延伸文档",
    },
    blockingLabels: {
      yes: "是",
      no: "否",
      partial: "部分",
    },
    guides: {
      troubleshooting: { label: "故障排查", href: "/docs/troubleshooting" },
      installation: { label: "安装指南", href: "/docs/use/installation" },
      installerModes: { label: "安装器与便携 ZIP", href: "/docs/use/installer-modes" },
      pluginManagement: { label: "插件管理", href: "/docs/use/plugin-management" },
      compatibility: { label: "兼容性", href: "/docs/use/compatibility" },
      updatePolicy: { label: "发布频道", href: "/docs/use/update-policy" },
      downgradeRecovery: { label: "降级与恢复", href: "/docs/use/downgrade-recovery" },
      loadFailures: {
        label: "插件加载失败",
        href: "/docs/build-a-plugin/key-mechanisms/load-failures",
      },
      manifest: { label: "插件清单与打包", href: "/docs/build-a-plugin/manifest" },
    },
  },
  ja: {
    title: "エラーコード・終了コードリファレンス",
    description:
      "Turboism ランタイムの構造化エラーコード全 {runtimeCount} 件と Windows インストーラーの終了コード {exitCount} 件の発生条件と復旧手順。",
    intro:
      "`Turboism → Logs…`、プラグイン管理、プラグインマーケットで構造化エラーコードが表示された場合や、`TurboismInstaller-<version>.exe` / `configure_turboism.ps1` が非ゼロ終了コードを返した場合の原因と復旧手順を一覧できます。サイト内検索では完全なコード（例: `PLUGIN_ARTIFACT_HASH_MISMATCH`）や部分キーワード（例: `HASH_MISMATCH`）のどちらでも検索できます。",
    note: "検証を迂回したり、Turboism 実行中にプラグイン・設定・保留状態ファイルを手動編集したり、Cubism の JAR・DLL・BAT・ライセンス関連ファイルを差し替えたりしないでください。",
    columns: {
      exitCode: "終了コード",
      errorCode: "エラーコード",
      source: "発生元",
      trigger: "発生条件と説明",
      blocking: "処理中断",
      recovery: "復旧手順",
      guide: "関連ガイド",
    },
    blockingLabels: {
      yes: "あり",
      no: "なし",
      partial: "一部",
    },
    guides: {
      troubleshooting: { label: "トラブルシューティング", href: "/docs/troubleshooting" },
      installation: { label: "インストール", href: "/docs/use/installation" },
      installerModes: { label: "インストーラーと ZIP", href: "/docs/use/installer-modes" },
      pluginManagement: { label: "プラグイン管理", href: "/docs/use/plugin-management" },
      compatibility: { label: "互換性", href: "/docs/use/compatibility" },
      updatePolicy: { label: "リリースチャンネル", href: "/docs/use/update-policy" },
      downgradeRecovery: { label: "ダウングレードと復旧", href: "/docs/use/downgrade-recovery" },
      loadFailures: {
        label: "読み込み失敗ガイド",
        href: "/docs/build-a-plugin/key-mechanisms/load-failures",
      },
      manifest: { label: "マニフェストとパッケージング", href: "/docs/build-a-plugin/manifest" },
    },
  },
  ko: {
    title: "오류 코드 및 종료 코드 레퍼런스",
    description:
      "Turboism 런타임 구조화 오류 코드 {runtimeCount}개와 Windows 설치 관리자 종료 코드 {exitCount}개의 발생 조건 및 복구 절차.",
    intro:
      "`Turboism → Logs…`, 플러그인 관리 또는 플러그인 마켓에서 구조화 오류 코드를 만나거나, `TurboismInstaller-<version>.exe` / `configure_turboism.ps1` 실행 시 0이 아닌 종료 코드를 받았을 때 원인과 복구 단계를 빠르게 찾을 수 있습니다. 상단 검색창에서 전체 코드(예: `PLUGIN_ARTIFACT_HASH_MISMATCH`) 또는 부분 키워드(예: `HASH_MISMATCH`)로 바로 검색하세요.",
    note: "검증을 우회하거나 Turboism 실행 중 플러그인·설정·보류 상태 파일을 수동 편집하지 말고, Cubism JAR·DLL·BAT·라이선스 구성 요소를 교체하지 마세요.",
    columns: {
      exitCode: "종료 코드",
      errorCode: "오류 코드",
      source: "발생 스크립트",
      trigger: "발생 조건 및 설명",
      blocking: "작업 차단",
      recovery: "복구 절차",
      guide: "관련 가이드",
    },
    blockingLabels: {
      yes: "예",
      no: "아니요",
      partial: "부분",
    },
    guides: {
      troubleshooting: { label: "문제 해결", href: "/docs/troubleshooting" },
      installation: { label: "설치 가이드", href: "/docs/use/installation" },
      installerModes: { label: "설치 관리자와 ZIP", href: "/docs/use/installer-modes" },
      pluginManagement: { label: "플러그인 관리", href: "/docs/use/plugin-management" },
      compatibility: { label: "호환성", href: "/docs/use/compatibility" },
      updatePolicy: { label: "릴리스 채널", href: "/docs/use/update-policy" },
      downgradeRecovery: { label: "다운그레이드 및 복구", href: "/docs/use/downgrade-recovery" },
      loadFailures: {
        label: "플러그인 로드 실패",
        href: "/docs/build-a-plugin/key-mechanisms/load-failures",
      },
      manifest: { label: "매니페스트 및 패키징", href: "/docs/build-a-plugin/manifest" },
    },
  },
};

export const GROUP_METADATA = {
  "installer-exit-codes": {
    en: {
      heading: "Installer Exit Codes",
      summary:
        "Non-zero exit codes emitted by `TurboismInstaller-<version>.exe` (`installer.nsi`) and `configure_turboism.ps1` during installation, silent discovery, UAC elevation, and official Cubism BAT integration.",
    },
    zh: {
      heading: "安装器退出码",
      summary:
        "`TurboismInstaller-<version>.exe`（`installer.nsi`）与 `configure_turboism.ps1` 在静默探测、Cubism 进程检查、UAC 提权及官方 BAT 集成阶段返回的非零退出码。",
    },
    ja: {
      heading: "インストーラー終了コード",
      summary:
        "`TurboismInstaller-<version>.exe`（`installer.nsi`）および `configure_turboism.ps1` がサイレント検出、Cubism プロセス確認、UAC 昇格、公式 BAT 統合時に返す非ゼロ終了コードです。",
    },
    ko: {
      heading: "설치 관리자 종료 코드",
      summary:
        "`TurboismInstaller-<version>.exe`(`installer.nsi`) 및 `configure_turboism.ps1`가 무인 검색, Cubism 프로세스 확인, UAC 권한 상승, 공식 BAT 통합 단계에서 반환하는 0이 아닌 종료 코드입니다.",
    },
  },
  "startup-plugin-loading": {
    en: {
      heading: "Startup & Plugin Loading",
      summary:
        "Errors emitted during startup discovery, manifest parsing, dependency resolution, and API compatibility checks (`KernelReportSnapshotFactory` and runtime plugin management).",
    },
    zh: {
      heading: "启动与插件加载",
      summary:
        "在启动扫描、清单解析、依赖解析以及 API 兼容性检查期间返回的错误码（来自 `KernelReportSnapshotFactory` 与运行时插件管理）。",
    },
    ja: {
      heading: "起動とプラグイン読み込み",
      summary:
        "起動時のプラグイン検出、マニフェスト解析、依存関係解決、API 互換性チェックで返されるエラーコードです（`KernelReportSnapshotFactory` およびランタイムプラグイン管理）。",
    },
    ko: {
      heading: "시작 및 플러그인 로드",
      summary:
        "시작 시 검색, 매니페스트 구문 분석, 종속성 해결 및 API 호환성 검사 중에 반환되는 오류 코드입니다(`KernelReportSnapshotFactory` 및 런타임 플러그인 관리).",
    },
  },
  "plugin-install-verification": {
    en: {
      heading: "Plugin Installation & Verification",
      summary:
        "Errors emitted when staging, unpacking, verifying checksums/metadata, or applying local or marketplace plugin archives.",
    },
    zh: {
      heading: "插件安装与校验",
      summary: "在暂存、解压、校验哈希/元数据或应用本地与市场插件包时返回的错误码。",
    },
    ja: {
      heading: "プラグインのインストールと検証",
      summary:
        "ローカルまたはマーケットからのプラグインアーカイブをステージング・展開・ハッシュ検証・適用する際に返されるエラーコードです。",
    },
    ko: {
      heading: "플러그인 설치 및 검증",
      summary:
        "로컬 또는 마켓 플러그인 아카이브를 스테이징, 압축 해제, 해시/메타데이터 검증 또는 적용할 때 반환되는 오류 코드입니다.",
    },
  },
  "download-mirror-network": {
    en: {
      heading: "Download & Mirror Network",
      summary:
        "Errors emitted when fetching plugin packages or descriptors from release mirrors and remote endpoints.",
    },
    zh: {
      heading: "下载与镜像网络",
      summary:
        "从官方镜像或远程端点下载插件包与描述文件时遇到的网络、超时、HTTP 与磁盘写入错误码。",
    },
    ja: {
      heading: "ダウンロードとミラーネットワーク",
      summary:
        "公式ミラーやリモートエンドポイントからプラグインパッケージや記述子を取得する際のネットワーク・タイムアウト・HTTP・I/O エラーコードです。",
    },
    ko: {
      heading: "다운로드 및 미러 네트워크",
      summary:
        "공식 미러나 원격 엔드포인트에서 플러그인 패키지 및 설명자를 다운로드할 때 발생하는 네트워크·시간 초과·HTTP·I/O 오류 코드입니다.",
    },
  },
  "pending-queue-recovery": {
    en: {
      heading: "Pending Queue & Recovery",
      summary:
        "Errors emitted when staged plugin operations conflict, require review or recovery, or overlap with an active framework update transaction.",
    },
    zh: {
      heading: "挂起队列与恢复",
      summary:
        "待处理的插件变更队列发生冲突、需要审查或恢复，或与框架更新恢复事务重叠时返回的错误码。",
    },
    ja: {
      heading: "保留キューと復旧",
      summary:
        "保留中のプラグイン変更キューに競合がある、レビューまたは復旧が必要、あるいはフレームワーク更新の復旧トランザクションと重複した場合のエラーコードです。",
    },
    ko: {
      heading: "보류 대기열 및 복구",
      summary:
        "보류 중인 플러그인 변경 대기열이 충돌하거나 검토·복구가 필요하거나 프레임워크 업데이트 복구 트랜잭션과 겹칠 때 반환되는 오류 코드입니다.",
    },
  },
  "batch-operations-protection": {
    en: {
      heading: "Batch Operations & Protection",
      summary:
        "Errors emitted when modifying protected core plugins, running bulk enable/disable/uninstall operations, or updating plugin configuration.",
    },
    zh: {
      heading: "批量操作与权限保护",
      summary: "在修改受保护的内置核心插件、执行批量启用/禁用/卸载，或更新插件配置时返回的错误码。",
    },
    ja: {
      heading: "一括操作と保護",
      summary:
        "保護対象のコアプラグイン変更、一括有効化・無効化・アンインストール、またはプラグイン設定の更新時に返されるエラーコードです。",
    },
    ko: {
      heading: "일괄 작업 및 보호",
      summary:
        "보호된 핵심 플러그인을 변경하거나 일괄 활성화·비활성화·제거를 실행하거나 플러그인 구성을 업데이트할 때 반환되는 오류 코드입니다.",
    },
  },
  "python-interpreter-preflight": {
    en: {
      heading: "Python Interpreter Preflight",
      summary:
        "Errors emitted by `PythonInterpreterPreflight` when checking for a compatible local Python interpreter before activating plugins that require one.",
    },
    zh: {
      heading: "Python 解释器预检",
      summary:
        "`PythonInterpreterPreflight` 在检查本机是否存在兼容的 Python 解释器及版本时返回的预检错误码。",
    },
    ja: {
      heading: "Python インタープリター事前チェック",
      summary:
        "`PythonInterpreterPreflight` が互換性のあるローカル Python インタープリターおよびバージョンを検証した際に返すエラーコードです。",
    },
    ko: {
      heading: "Python 인터프리터 사전 점검",
      summary:
        "`PythonInterpreterPreflight`가 호환되는 로컬 Python 인터프리터와 버전을 확인할 때 반환하는 사전 점검 오류 코드입니다.",
    },
  },
};

export const INSTALLER_EXIT_CODE_CATALOG = {
  2: {
    blocking: "partial",
    guide: "installation",
    en: {
      trigger:
        "Silent Cubism discovery failed (`SecSilentDiscovery` aborts before writing files), or post-install configuration, shortcut setup, or BAT integration failed (including when `installer.nsi` maps `configure_turboism.ps1` UAC cancel/timeout codes `3`/`4` to exit code `2`).",
      recovery:
        "Inspect `<turboism.home>\\logs\\installer\\configure-turboism.log` (especially `BAT_INTEGRATION_ISSUE` / `BAT_INTEGRATION_HINT`), close conflicting processes, and re-run `Turboism_Configurator` or the installer.",
    },
    zh: {
      trigger:
        "静默安装阶段 Cubism 探测失败（`SecSilentDiscovery` 在写入文件前中止），或安装后初始化配置、快捷方式、BAT 集成失败（`installer.nsi` 也会将 `configure_turboism.ps1` 的 UAC 取消/超时退出码 `3`/`4` 汇总为退出码 `2`）。",
      recovery:
        "打开 `<turboism.home>\\logs\\installer\\configure-turboism.log` 检查报错与 `BAT_INTEGRATION_ISSUE` / `BAT_INTEGRATION_HINT` 行，处理后在 `Turboism_Configurator` 中重新执行配置或重新运行安装器。",
    },
    ja: {
      trigger:
        "サイレントインストール時の Cubism 検出に失敗（`SecSilentDiscovery` がファイル変更前に中断）、またはインストール後の初期設定・ショートカット作成・BAT 統合に失敗（`installer.nsi` は `configure_turboism.ps1` の UAC 拒否/タイムアウト `3`/`4` も終了コード `2` として返します）。",
      recovery:
        "`<turboism.home>\\logs\\installer\\configure-turboism.log`（特に `BAT_INTEGRATION_ISSUE` / `BAT_INTEGRATION_HINT`）を確認し、問題を解消してから `Turboism_Configurator` またはインストーラーを再実行してください。",
    },
    ko: {
      trigger:
        "무인 설치 단계의 Cubism 검색 실패(`SecSilentDiscovery`가 파일 변경 전 중단) 또는 설치 후 초기 구성·바로 가기·BAT 통합 실패(`installer.nsi`는 `configure_turboism.ps1`의 UAC 취소/시간 초과 코드 `3`/`4`도 종료 코드 `2`로 반환합니다).",
      recovery:
        "`<turboism.home>\\logs\\installer\\configure-turboism.log`의 오류와 `BAT_INTEGRATION_ISSUE` / `BAT_INTEGRATION_HINT` 줄을 확인한 뒤 `Turboism_Configurator` 또는 설치 관리자를 다시 실행하세요.",
    },
  },
  3: {
    blocking: "yes",
    guide: "installerModes",
    en: {
      trigger:
        "In `installer.nsi` (`SecCheckCubismClosed`): a running Cubism Editor or Turboism Java process was detected via `Win32_Process` and the user chose **Cancel** (blocks installation). In `configure_turboism.ps1` (`ElevationCanceledExitCode`): the user declined the UAC administrator prompt during BAT integration (Turboism stays installed; BAT integration is skipped).",
      recovery:
        "For running Cubism: save your project, fully close Cubism Editor, and rerun the installer. For declined UAC: run `Turboism_Configurator`, re-enable official BAT integration, and approve the UAC prompt.",
    },
    zh: {
      trigger:
        "在 `installer.nsi`（`SecCheckCubismClosed`）中：通过 `Win32_Process` 检测到正在运行的 Cubism Editor 或 Turboism Java 进程且用户点击**取消**（阻断安装）。在 `configure_turboism.ps1`（`ElevationCanceledExitCode`）中：用户拒绝了 BAT 集成的 UAC 管理员授权（Turboism 本体已安装，仅跳过 BAT 集成）。",
      recovery:
        "若因 Cubism 占用取消：保存工程并完全关闭 Cubism Editor 后重新运行安装器。若因拒绝 UAC 跳过：运行 `Turboism_Configurator`，重新勾选 BAT 集成并批准 UAC 提示。",
    },
    ja: {
      trigger:
        "`installer.nsi`（`SecCheckCubismClosed`）では実行中の Cubism Editor または Turboism Java プロセスを `Win32_Process` で検出しユーザーが**キャンセル**を選択（インストール中断）。`configure_turboism.ps1`（`ElevationCanceledExitCode`）では BAT 統合時の UAC 管理者承認を拒否（本体はインストール済みで BAT 統合のみスキップ）。",
      recovery:
        "Cubism 実行中の場合は作業を保存して完全に終了してからインストーラーを再実行してください。UAC 拒否の場合は `Turboism_Configurator` で BAT 統合を再度有効にし、UAC プロンプトを承認してください。",
    },
    ko: {
      trigger:
        "`installer.nsi`(`SecCheckCubismClosed`)에서는 실행 중인 Cubism Editor 또는 Turboism Java 프로세스를 `Win32_Process`로 감지한 뒤 사용자가 **취소**를 선택함(설치 중단). `configure_turboism.ps1`(`ElevationCanceledExitCode`)에서는 BAT 통합 중 UAC 관리자 승인이 거부됨(Turboism 본체는 설치되고 BAT 통합만 건너뜀).",
      recovery:
        "Cubism 실행 중인 경우 작업을 저장하고 Cubism Editor를 완전히 종료한 뒤 설치 관리자를 다시 실행하세요. UAC 거부인 경우 `Turboism_Configurator`에서 BAT 통합을 다시 활성화하고 UAC 프롬프트를 승인하세요.",
    },
  },
  4: {
    blocking: "no",
    guide: "installerModes",
    en: {
      trigger:
        "In `configure_turboism.ps1` (`ElevationTimeoutExitCode`): administrator approval (UAC) was not granted within 1 minute (`60000 ms`), so official Cubism BAT integration was skipped while Turboism itself remained installed.",
      recovery:
        "Run `Turboism_Configurator`, enable official Cubism BAT integration, and approve the UAC prompt within 1 minute (watch for the shield icon on the taskbar).",
    },
    zh: {
      trigger:
        "在 `configure_turboism.ps1`（`ElevationTimeoutExitCode`）中：1 分钟（`60000 ms`）内未收到 UAC 管理员授权，已跳过官方 Cubism BAT 集成，但 Turboism 本体已安装且快捷方式可用。",
      recovery:
        "运行 `Turboism_Configurator`，重新启用官方 Cubism BAT 集成并在 1 分钟内确认 UAC 授权提示（留意任务栏闪烁的盾牌图标）。",
    },
    ja: {
      trigger:
        "`configure_turboism.ps1`（`ElevationTimeoutExitCode`）で 1 分（`60000 ms`）以内に UAC 管理者承認が得られなかったため公式 Cubism BAT 統合をスキップしました。Turboism 本体はインストール済みです。",
      recovery:
        "`Turboism_Configurator` を起動して公式 Cubism BAT 統合を有効にし、1 分以内に UAC プロンプトを承認してください（タスクバーの盾アイコンも確認してください）。",
    },
    ko: {
      trigger:
        "`configure_turboism.ps1`(`ElevationTimeoutExitCode`)에서 1분(`60000 ms`) 이내에 UAC 관리자 승인이 이루어지지 않아 공식 Cubism BAT 통합을 건너뛰었습니다. Turboism 본체는 정상 설치되었습니다.",
      recovery:
        "`Turboism_Configurator`를 실행해 공식 Cubism BAT 통합을 다시 활성화하고 1분 이내에 UAC 프롬프트를 승인하세요(작업 표시줄의 방패 아이콘 확인).",
    },
  },
  6: {
    blocking: "no",
    guide: "troubleshooting",
    en: {
      trigger:
        "`BAT_INTEGRATION_ATTENTION_EXIT_CODE` / `BatIntegrationAttentionExitCode`: Turboism installation succeeded and its shortcuts work, but at least one official Cubism startup BAT file has custom edits or a conflict requiring a user decision.",
      recovery:
        "Open `<turboism.home>\\logs\\installer\\configure-turboism.log`, follow the `BAT_INTEGRATION_HINT` instructions without overwriting unbacked-up edits, then rerun BAT integration in `Turboism_Configurator`.",
    },
    zh: {
      trigger:
        "`BAT_INTEGRATION_ATTENTION_EXIT_CODE` / `BatIntegrationAttentionExitCode`：Turboism 已成功安装且快捷方式可用，但至少有一个官方 Cubism 启动 BAT 文件存在自定义修改或冲突，需要用户确认处理。",
      recovery:
        "打开 `<turboism.home>\\logs\\installer\\configure-turboism.log`，按其中的 `BAT_INTEGRATION_HINT` 提示处理（切勿盲目覆盖未备份文件），随后在 `Turboism_Configurator` 中重新启用 BAT 集成。",
    },
    ja: {
      trigger:
        "`BAT_INTEGRATION_ATTENTION_EXIT_CODE` / `BatIntegrationAttentionExitCode`：Turboism のインストール自体は成功しショートカットも利用可能ですが、1 つ以上の公式 Cubism 起動 BAT に独自編集や競合があり確認が必要です。",
      recovery:
        "`<turboism.home>\\logs\\installer\\configure-turboism.log` を開き、`BAT_INTEGRATION_HINT` の手順に従って対応（バックアップのない編集を上書きしない）したうえで、`Turboism_Configurator` で BAT 統合を再実行してください。",
    },
    ko: {
      trigger:
        "`BAT_INTEGRATION_ATTENTION_EXIT_CODE` / `BatIntegrationAttentionExitCode`: Turboism 설치는 성공했고 바로 가기도 정상 동작하지만, 하나 이상의 공식 Cubism 시작 BAT 파일에 사용자 편집이나 충돌이 있어 확인이 필요합니다.",
      recovery:
        "`<turboism.home>\\logs\\installer\\configure-turboism.log`를 열어 `BAT_INTEGRATION_HINT` 안내를 따른 뒤(백업 없는 파일 덮어쓰기 금지) `Turboism_Configurator`에서 BAT 통합을 다시 실행하세요.",
    },
  },
};

export const RUNTIME_ERROR_CODE_CATALOG = {
  // === startup-plugin-loading (11) ===
  PLUGIN_DESCRIPTOR_MISSING: {
    blocking: "yes",
    guide: "manifest",
    en: {
      trigger:
        "The plugin artifact does not contain a required `META-INF/turboism/plugin.json` descriptor.",
      recovery:
        "Add a valid `META-INF/turboism/plugin.json` to your plugin resources, rebuild with `./gradlew clean build`, and reinstall.",
    },
    zh: {
      trigger: "插件制品中缺少必需的 `META-INF/turboism/plugin.json` 描述文件。",
      recovery:
        "在插件资源目录中补全有效的 `META-INF/turboism/plugin.json`，执行 `./gradlew clean build` 重新打包并安装。",
    },
    ja: {
      trigger: "プラグイン成果物に必須の `META-INF/turboism/plugin.json` が含まれていません。",
      recovery:
        "有効な `META-INF/turboism/plugin.json` をリソースに追加し、`./gradlew clean build` で再ビルドして再インストールしてください。",
    },
    ko: {
      trigger: "플러그인 아티팩트에 필수 `META-INF/turboism/plugin.json` 설명자가 없습니다.",
      recovery:
        "유효한 `META-INF/turboism/plugin.json`을 리소스에 추가한 뒤 `./gradlew clean build`로 다시 빌드하여 설치하세요.",
    },
  },
  DUPLICATE_PLUGIN_ID: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "Two or more plugin artifacts in `<turboism.home>/plugins/` declare the same plugin `id`.",
      recovery:
        "Close Cubism, remove the older or duplicate JAR from `<turboism.home>/plugins/` so only one artifact exists per plugin ID, and restart.",
    },
    zh: {
      trigger: "`<turboism.home>/plugins/` 目录中存在两个或多个声明相同插件 `id` 的制品。",
      recovery:
        "完全关闭 Cubism，删除 `<turboism.home>/plugins/` 中重复或旧版本的 JAR，确保每个插件 ID 仅保留一份后重启。",
    },
    ja: {
      trigger:
        "`<turboism.home>/plugins/` 内に同じプラグイン `id` を宣言する成果物が複数存在します。",
      recovery:
        "Cubism を完全に終了し、`<turboism.home>/plugins/` から古いまたは重複した JAR を削除して 1 つだけ残してから再起動してください。",
    },
    ko: {
      trigger:
        "`<turboism.home>/plugins/` 디렉터리에 동일한 플러그인 `id`를 선언하는 아티팩트가 둘 이상 있습니다.",
      recovery:
        "Cubism을 완전히 종료하고 `<turboism.home>/plugins/`에서 중복되거나 오래된 JAR을 제거해 ID당 하나만 남긴 뒤 다시 시작하세요.",
    },
  },
  PLUGIN_RESERVED_ID: {
    blocking: "yes",
    guide: "manifest",
    en: {
      trigger:
        "An external plugin declared a plugin ID reserved for the Turboism Runtime or built-in core.",
      recovery:
        "Change the plugin `id` in `plugin.json` to your own unique namespace (for example `com.example.my-plugin`), rebuild, and reinstall.",
    },
    zh: {
      trigger: "外部插件声明了 Turboism Runtime 或内置核心保留的插件 ID。",
      recovery:
        "将 `plugin.json` 中的 `id` 修改为您自己的唯一命名空间（例如 `com.example.my-plugin`），重新构建后安装。",
    },
    ja: {
      trigger:
        "外部プラグインが Turboism Runtime または組み込みコア予約済みのプラグイン ID を宣言しています。",
      recovery:
        "`plugin.json` の `id` を独自の一意な名前空間（例: `com.example.my-plugin`）に変更し、再ビルドしてインストールしてください。",
    },
    ko: {
      trigger: "외부 플러그인이 Turboism Runtime 또는 내장 코어용 예약 플러그인 ID를 선언했습니다.",
      recovery:
        "`plugin.json`의 `id`를 고유한 네임스페이스(예: `com.example.my-plugin`)로 변경한 뒤 다시 빌드하여 설치하세요.",
    },
  },
  DEPENDENCY_FAILED: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "A required plugin dependency declared in `plugin.json` could not be resolved during startup.",
      recovery:
        "Install and enable the missing dependency plugin with a matching version range in **Turboism → Manage Plugins…**, then restart Cubism.",
    },
    zh: {
      trigger: "启动阶段无法解析 `plugin.json` 中声明的必需依赖插件。",
      recovery:
        "在 **Turboism → Manage Plugins…** 中安装并启用满足版本范围的依赖插件，随后重启 Cubism。",
    },
    ja: {
      trigger: "起動時に `plugin.json` で宣言された必須依存プラグインを解決できませんでした。",
      recovery:
        "**Turboism → Manage Plugins…** でバージョン範囲を満たす依存プラグインをインストールして有効化し、Cubism を再起動してください。",
    },
    ko: {
      trigger: "시작 시 `plugin.json`에 선언된 필수 종속 플러그인을 해결할 수 없습니다.",
      recovery:
        "**Turboism → Manage Plugins…**에서 버전 범위에 맞는 종속 플러그인을 설치하고 활성화한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  DEPENDENCY_LOAD_FAILED: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "A required dependency plugin was found, but failed to load or initialize before dependent plugins started.",
      recovery:
        "Inspect `Turboism → Logs…` for the upstream dependency's own error code, fix or update that dependency first, and restart Cubism.",
    },
    zh: {
      trigger: "已找到所需的依赖插件，但该依赖自身在加载或初始化阶段失败，导致依赖方无法启动。",
      recovery: "在 `Turboism → Logs…` 中先排查上游依赖插件的报错，修复或更新该依赖后重启 Cubism。",
    },
    ja: {
      trigger:
        "必須の依存プラグインは見つかりましたが、依存元の読み込みまたは初期化に失敗したため依存先を起動できませんでした。",
      recovery:
        "`Turboism → Logs…` で上流の依存プラグイン側のエラーを確認して修正・更新し、Cubism を再起動してください。",
    },
    ko: {
      trigger:
        "필수 종속 플러그인을 찾았지만 해당 종속 플러그인의 로드 또는 초기화가 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 상위 종속 플러그인의 오류를 먼저 확인해 수정하거나 업데이트한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  TURBOISM_API_INCOMPATIBLE: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "The plugin's declared `turboismApi` version range does not include the running Turboism API version.",
      recovery:
        "Update Turboism or install a plugin release targeting your Turboism version; for custom plugins, update `turboismApi` in `plugin.json` and rebuild.",
    },
    zh: {
      trigger: "插件声明的 `turboismApi` 版本范围不包含当前运行的 Turboism API 版本。",
      recovery:
        "升级 Turboism 或安装匹配当前版本的插件发布版；自定义插件请更新 `plugin.json` 中的 `turboismApi` 范围并重新构建。",
    },
    ja: {
      trigger:
        "プラグインが宣言した `turboismApi` のバージョン範囲に、実行中の Turboism API バージョンが含まれていません。",
      recovery:
        "Turboism を更新するか対応バージョンのプラグインを導入してください。自作プラグインは `plugin.json` の `turboismApi` を更新して再ビルドしてください。",
    },
    ko: {
      trigger:
        "플러그인이 선언한 `turboismApi` 버전 범위에 현재 실행 중인 Turboism API 버전이 포함되지 않습니다.",
      recovery:
        "Turboism을 업데이트하거나 현재 버전과 호환되는 플러그인 릴리스를 설치하세요. 직접 개발한 플러그인은 `plugin.json`의 `turboismApi`를 수정해 다시 빌드하세요.",
    },
  },
  PLUGIN_META_BAD_VERSION_RANGE: {
    blocking: "yes",
    guide: "manifest",
    en: {
      trigger:
        "The plugin manifest contains a syntactically invalid `turboismApi` or dependency version range.",
      recovery:
        "Fix the interval syntax in `plugin.json` (for example `[0.67.0,)`), rebuild the archive, and reinstall.",
    },
    zh: {
      trigger: "插件清单中的 `turboismApi` 或依赖版本范围语法无效。",
      recovery: "按照区间语法修正 `plugin.json` 中的版本范围（例如 `[0.67.0,)`），重新打包后安装。",
    },
    ja: {
      trigger:
        "プラグインマニフェスト内の `turboismApi` または依存バージョン範囲の構文が不正です。",
      recovery:
        "`plugin.json` のバージョン範囲構文（例: `[0.67.0,)`）を修正し、再ビルドしてインストールしてください。",
    },
    ko: {
      trigger: "플러그인 매니페스트의 `turboismApi` 또는 종속성 버전 범위 구문이 잘못되었습니다.",
      recovery:
        "`plugin.json`의 버전 범위 구문(예: `[0.67.0,)`)을 수정하고 다시 빌드한 뒤 설치하세요.",
    },
  },
  PLUGIN_DEPENDENCY_MISSING: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "Plugin installation or activation was rejected because a required dependency plugin is not installed.",
      recovery:
        "Install the required dependency plugin from Plugin Market or local JAR first, then retry installing this plugin.",
    },
    zh: {
      trigger: "安装或启用插件时缺少必需的依赖插件，操作被拒绝。",
      recovery: "先通过插件市场或本地 JAR 安装所需的依赖插件，再重试当前插件的安装或启用。",
    },
    ja: {
      trigger:
        "必須の依存プラグインが未インストールのため、インストールまたは有効化が拒否されました。",
      recovery:
        "先にプラグインマーケットまたはローカル JAR から必須の依存プラグインをインストールしてから再試行してください。",
    },
    ko: {
      trigger: "필수 종속 플러그인이 설치되어 있지 않아 설치 또는 활성화가 거부되었습니다.",
      recovery:
        "먼저 플러그인 마켓 또는 로컬 JAR에서 필수 종속 플러그인을 설치한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_DEPENDENCY_INCOMPATIBLE: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "An installed dependency plugin does not satisfy the version range required by the target plugin.",
      recovery:
        "Update the dependency plugin (or pick a compatible release of the target plugin) in **Turboism → Plugin Market…**, then restart Cubism.",
    },
    zh: {
      trigger: "已安装的依赖插件版本不满足目标插件声明的版本范围要求。",
      recovery:
        "在 **Turboism → Plugin Market…** 中更新依赖插件，或选择与当前依赖版本兼容的目标插件版本后重启 Cubism。",
    },
    ja: {
      trigger:
        "インストール済みの依存プラグインのバージョンが、対象プラグインの要求範囲を満たしていません。",
      recovery:
        "**Turboism → Plugin Market…** で依存プラグインを更新するか、互換性のある対象プラグインのバージョンを選択して再起動してください。",
    },
    ko: {
      trigger:
        "설치된 종속 플러그인 버전이 대상 플러그인이 요구하는 버전 범위를 충족하지 않습니다.",
      recovery:
        "**Turboism → Plugin Market…**에서 종속 플러그인을 업데이트하거나 호환되는 대상 플러그인 버전을 선택한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  PLUGIN_INCOMPATIBLE: {
    blocking: "yes",
    guide: "compatibility",
    en: {
      trigger:
        "The plugin is incompatible with the current platform, release channel, or Cubism host environment.",
      recovery:
        "Check the plugin's platform, channel, and Cubism Editor requirements against [Compatibility](/docs/use/compatibility), and install a compatible release.",
    },
    zh: {
      trigger: "该插件与当前操作系统平台、发布频道或 Cubism 宿主环境不兼容。",
      recovery:
        "对照 [兼容性](/docs/use/compatibility) 检查插件要求的平台、频道与 Cubism Editor 版本，改用兼容的发布版本。",
    },
    ja: {
      trigger:
        "このプラグインは現在のプラットフォーム、リリースチャンネル、または Cubism ホスト環境と互換性がありません。",
      recovery:
        "[互換性](/docs/use/compatibility) を確認し、お使いのプラットフォーム・チャンネル・Cubism Editor に対応するリリースを選択してください。",
    },
    ko: {
      trigger:
        "이 플러그인은 현재 플랫폼, 릴리스 채널 또는 Cubism 호스트 환경과 호환되지 않습니다.",
      recovery:
        "[호환성](/docs/use/compatibility)에서 지원 플랫폼·채널·Cubism Editor 버전을 확인하고 호환되는 릴리스를 설치하세요.",
    },
  },
  PLUGIN_RETIRED_ID: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "The plugin ID has been retired and is no longer eligible for installation.",
      recovery:
        "Remove the obsolete package and install its replacement plugin from **Turboism → Plugin Market…** if one is published.",
    },
    zh: {
      trigger: "该插件 ID 已被正式停用，无法继续安装。",
      recovery:
        "移除旧版插件包；如官方已发布替代插件，请在 **Turboism → Plugin Market…** 中安装替代版本。",
    },
    ja: {
      trigger: "このプラグイン ID は廃止されており、インストールできません。",
      recovery:
        "古いパッケージを削除し、後継プラグインが公開されている場合は **Turboism → Plugin Market…** から導入してください。",
    },
    ko: {
      trigger: "이 플러그인 ID는 더 이상 지원되지 않는(은퇴된) ID이므로 설치할 수 없습니다.",
      recovery:
        "구형 패키지를 제거하고 대체 플러그인이 게시되어 있다면 **Turboism → Plugin Market…**에서 설치하세요.",
    },
  },

  // === plugin-install-verification (17) ===
  PLUGIN_INSTALL_CANCELLED: {
    blocking: "no",
    guide: "pluginManagement",
    en: {
      trigger:
        "The user canceled the plugin installation confirmation dialog or in-progress install.",
      recovery:
        "No changes were applied. Re-open **Install plugin…** or **Plugin Market…** whenever you want to install it.",
    },
    zh: {
      trigger: "用户在确认弹窗或安装过程中主动取消了插件安装。",
      recovery:
        "未对现有文件做任何修改；如需安装，随时重新打开 **Install plugin…** 或 **Plugin Market…** 即可。",
    },
    ja: {
      trigger:
        "ユーザーがプラグインインストールの確認ダイアログまたは進行中の処理をキャンセルしました。",
      recovery:
        "変更は適用されていません。必要なときに **Install plugin…** または **Plugin Market…** から再度実行してください。",
    },
    ko: {
      trigger: "사용자가 플러그인 설치 확인 대화 상자 또는 진행 중인 설치를 취소했습니다.",
      recovery:
        "변경 사항이 적용되지 않았습니다. 필요할 때 **Install plugin…** 또는 **Plugin Market…**에서 다시 시도하세요.",
    },
  },
  PLUGIN_INSTALL_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "Plugin installation failed during preflight validation or staging.",
      recovery:
        "Open `Turboism → Logs…` to inspect the specific validation failure, verify disk permissions, and retry with a clean package.",
    },
    zh: {
      trigger: "插件安装预检或暂存阶段失败。",
      recovery:
        "打开 `Turboism → Logs…` 查看具体失败原因，确认目录权限与磁盘空间正常后使用完整插件包重试。",
    },
    ja: {
      trigger: "プラグインのインストール事前検証またはステージングに失敗しました。",
      recovery:
        "`Turboism → Logs…` で具体的なエラーを確認し、権限や空き容量を確認したうえで正しいパッケージで再試行してください。",
    },
    ko: {
      trigger: "플러그인 설치 사전 검증 또는 스테이징 단계가 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 구체적인 오류 원인을 확인하고 디스크 권한을 점검한 뒤 정상 패키지로 다시 시도하세요.",
    },
  },
  PLUGIN_INSTALL_BUSY: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "Another plugin installation or update operation is already running.",
      recovery: "Wait for the current plugin operation to finish, then retry.",
    },
    zh: {
      trigger: "当前已有另一项插件安装或更新任务正在执行。",
      recovery: "等待当前插件操作完成后再重试。",
    },
    ja: {
      trigger: "別のプラグインインストールまたは更新処理がすでに実行中です。",
      recovery: "実行中のプラグイン操作が完了するまで待ってから再試行してください。",
    },
    ko: {
      trigger: "다른 플러그인 설치 또는 업데이트 작업이 이미 진행 중입니다.",
      recovery: "현재 진행 중인 플러그인 작업이 끝날 때까지 기다린 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_STAGE_REJECTED: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "The managed staging preflight rejected the plugin archive (for example symlinks, invalid manifest, shaded SDK classes, or disallowed entries).",
      recovery:
        "Inspect `Turboism → Logs…` for the exact preflight rejection reason, rebuild the archive from clean source, and reinstall.",
    },
    zh: {
      trigger:
        "托管暂存预检拒绝了该插件包（例如包含符号链接、非法清单、混入 SDK/Runtime 类或非法条目）。",
      recovery: "在 `Turboism → Logs…` 查看预检拒绝详情，按规范修正后从源码重新构建并安装。",
    },
    ja: {
      trigger:
        "マネージドステージング事前検証がプラグインアーカイブを拒否しました（シンボリックリンク、不正マニフェスト、SDK クラス混入など）。",
      recovery:
        "`Turboism → Logs…` で拒否理由を確認し、クリーンなソースから再ビルドして再インストールしてください。",
    },
    ko: {
      trigger:
        "관리형 스테이징 사전 검증에서 플러그인 아카이브가 거부되었습니다(심볼릭 링크, 잘못된 매니페스트, SDK 클래스 혼입 등).",
      recovery:
        "`Turboism → Logs…`에서 정확한 거부 사유를 확인한 뒤 소스에서 다시 빌드하여 설치하세요.",
    },
  },
  PLUGIN_STAGE_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "Staging the verified plugin archive into the pending area failed due to an I/O or filesystem error.",
      recovery:
        "Check free disk space, antivirus file locks, and write permissions on `<turboism.home>`, then retry.",
    },
    zh: {
      trigger: "将校验通过的插件包写入待处理暂存目录时发生 I/O 或文件系统错误。",
      recovery: "检查 `<turboism.home>` 所在磁盘剩余空间、杀毒软件文件占用与目录写权限后重试。",
    },
    ja: {
      trigger:
        "検証済みプラグインアーカイブを保留領域へステージングする際に I/O またはファイルシステムエラーが発生しました。",
      recovery:
        "`<turboism.home>` の空き容量、セキュリティソフトのファイルロック、書き込み権限を確認して再試行してください。",
    },
    ko: {
      trigger:
        "검증된 플러그인 아카이브를 보류 영역에 스테이징하는 중 I/O 또는 파일 시스템 오류가 발생했습니다.",
      recovery:
        "`<turboism.home>`의 디스크 여유 공간, 백신 파일 잠금, 쓰기 권한을 확인한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_HOT_UPDATE_ROLLED_BACK: {
    blocking: "no",
    guide: "pluginManagement",
    en: {
      trigger:
        "A hot-reload plugin update failed during live reload and Runtime automatically rolled back to the previous working version.",
      recovery:
        "Inspect `Turboism → Logs…` for the reload failure, then restart Cubism to apply the update cleanly or stay on the rolled-back version.",
    },
    zh: {
      trigger: "热更新在实时重载期间失败，运行时已自动回滚到先前的可用版本。",
      recovery:
        "在 `Turboism → Logs…` 查看重载失败详情；可重启 Cubism 以常规方式重新应用更新，或继续使用已回滚版本。",
    },
    ja: {
      trigger:
        "ホットアップデートがライブ再読み込み中に失敗し、ランタイムが直前の正常バージョンへ自動ロールバックしました。",
      recovery:
        "`Turboism → Logs…` で失敗内容を確認し、Cubism を再起動して通常適用するかロールバック済みバージョンを継続使用してください。",
    },
    ko: {
      trigger:
        "핫 업데이트가 실시간 다시 로드 중 실패하여 런타임이 이전 정상 버전으로 자동 롤백했습니다.",
      recovery:
        "`Turboism → Logs…`에서 실패 로그를 확인하고, Cubism을 다시 시작해 일반 방식으로 업데이트를 적용하거나 롤백된 버전을 유지하세요.",
    },
  },
  PLUGIN_DOWNGRADE_NOT_ALLOWED: {
    blocking: "yes",
    guide: "downgradeRecovery",
    en: {
      trigger:
        "The requested operation attempted to install an older plugin version over a newer installed version where downgrade is disallowed.",
      recovery:
        "Uninstall the newer version first (or follow [Downgrade & Recovery](/docs/use/downgrade-recovery)) before installing an older version.",
    },
    zh: {
      trigger: "当前操作试图用更旧的插件版本覆盖已安装的较新版本，但该路径不允许直接降级。",
      recovery:
        "先卸载较新版本（或按 [降级与恢复](/docs/use/downgrade-recovery) 指引操作），重启后再安装目标旧版本。",
    },
    ja: {
      trigger:
        "インストール済みの新しいバージョンに対して古いバージョンへの直接ダウングレードを試みたため拒否されました。",
      recovery:
        "先に新しいバージョンをアンインストールするか、[ダウングレードと復旧](/docs/use/downgrade-recovery) の手順に従って切り替えてください。",
    },
    ko: {
      trigger:
        "설치된 최신 버전 위에 이전 버전을 직접 덮어쓰려 했으나 이 작업에서는 다운그레이드가 허용되지 않습니다.",
      recovery:
        "먼저 최신 버전을 제거하거나 [다운그레이드 및 복구](/docs/use/downgrade-recovery) 절차에 따라 이전 버전을 설치하세요.",
    },
  },
  PLUGIN_ARTIFACT_SIZE_MISMATCH: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The downloaded plugin file size did not match the catalog release metadata.",
      recovery:
        "Retry the download; if the mismatch persists, check proxy/network interference or download from an official release mirror.",
    },
    zh: {
      trigger: "下载得到的插件文件字节大小与目录发布元数据不一致。",
      recovery: "重新尝试下载；若持续不一致，请检查网络代理或改用官方镜像源后重试。",
    },
    ja: {
      trigger:
        "ダウンロードしたプラグインファイルのサイズがカタログのリリース情報と一致しませんでした。",
      recovery:
        "ダウンロードを再試行してください。解消しない場合はプロキシ・ネットワーク環境を確認するか公式ミラーから取得してください。",
    },
    ko: {
      trigger: "다운로드한 플러그인 파일 크기가 카탈로그 릴리스 메타데이터와 일치하지 않습니다.",
      recovery:
        "다운로드를 다시 시도하세요. 문제가 계속되면 프록시/네트워크 간섭을 확인하거나 공식 미러에서 다시 받으세요.",
    },
  },
  PLUGIN_ARTIFACT_HASH_MISMATCH: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The plugin artifact SHA-256 hash failed integrity verification against the signed release metadata.",
      recovery:
        "Do not force-install the corrupted file. Retry the download or verify the file manually against the published `.sha256` checksum.",
    },
    zh: {
      trigger: "插件制品的 SHA-256 哈希与已签名发布元数据不匹配，完整性校验失败。",
      recovery:
        "切勿强行安装损坏文件；请重新下载，或对照官方发布的 `.sha256` 校验值手动核验后再安装。",
    },
    ja: {
      trigger:
        "プラグイン成果物の SHA-256 ハッシュが署名済みリリース情報と一致せず、整合性検証に失敗しました。",
      recovery:
        "破損したファイルを強制導入せず、再ダウンロードするか公開されている `.sha256` チェックサムと手動照合してください。",
    },
    ko: {
      trigger:
        "플러그인 아티팩트의 SHA-256 해시가 서명된 릴리스 메타데이터와 일치하지 않아 무결성 검증에 실패했습니다.",
      recovery:
        "손상된 파일을 강제 설치하지 마세요. 다시 다운로드하거나 게시된 `.sha256` 체크섬과 수동으로 대조한 뒤 설치하세요.",
    },
  },
  DESCRIPTOR_SHA256_MISMATCH: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The plugin descriptor SHA-256 digest did not match the expected digest recorded for the release.",
      recovery:
        "Retry the download to fetch a consistent catalog and package pair; if it persists, report the release checksum mismatch.",
    },
    zh: {
      trigger: "插件描述文件的 SHA-256 摘要与发布元数据记录的预期值不一致。",
      recovery:
        "重试下载以获取一致的目录与安装包；若持续复现，请向插件作者或维护者反馈校验不匹配问题。",
    },
    ja: {
      trigger:
        "プラグイン記述子の SHA-256 ダイジェストがリリースに記録された期待値と一致しませんでした。",
      recovery:
        "再ダウンロードして最新のカタログとパッケージを取得してください。継続する場合はチェックサム不一致を報告してください。",
    },
    ko: {
      trigger:
        "플러그인 설명자의 SHA-256 다이제스트가 릴리스에 기록된 예상 값과 일치하지 않습니다.",
      recovery:
        "다시 다운로드하여 일치하는 카탈로그와 패키지를 가져오세요. 문제가 지속되면 체크섬 불일치를 신고하세요.",
    },
  },
  PLUGIN_ID_MISMATCH: {
    blocking: "yes",
    guide: "manifest",
    en: {
      trigger:
        "The `id` inside the downloaded or staged plugin manifest does not match the expected plugin ID.",
      recovery:
        "Verify you selected the correct plugin archive; if developing a plugin, align `plugin.json` `id` with the release catalog entry.",
    },
    zh: {
      trigger: "下载或暂存的插件包内清单 `id` 与目标插件 ID 不一致。",
      recovery:
        "确认未选错插件包文件；插件开发者请确保 `plugin.json` 中的 `id` 与发布目录条目完全一致。",
    },
    ja: {
      trigger:
        "取得またはステージングしたプラグイン内マニフェストの `id` が期待されるプラグイン ID と一致しません。",
      recovery:
        "正しいアーカイブを選択したか確認してください。開発者の場合は `plugin.json` の `id` とカタログ登録情報を一致させてください。",
    },
    ko: {
      trigger:
        "다운로드하거나 스테이징한 플러그인 매니페스트의 `id`가 예상 플러그인 ID와 일치하지 않습니다.",
      recovery:
        "올바른 아카이브를 선택했는지 확인하세요. 개발자는 `plugin.json`의 `id`를 카탈로그 항목과 일치시켜야 합니다.",
    },
  },
  PLUGIN_VERSION_MISMATCH: {
    blocking: "yes",
    guide: "manifest",
    en: {
      trigger:
        "The `version` inside the plugin manifest does not match the release version requested for installation.",
      recovery:
        "Retry from the refreshed Plugin Market listing; for custom builds, ensure `plugin.json` `version` matches the packaged release version.",
    },
    zh: {
      trigger: "插件清单中的 `version` 与请求安装的目标发布版本不一致。",
      recovery:
        "刷新插件市场列表后重试；插件开发者请确保 `plugin.json` 中的 `version` 与发布版本号一致。",
    },
    ja: {
      trigger:
        "プラグインマニフェスト内の `version` がインストール要求されたリリースバージョンと一致しません。",
      recovery:
        "プラグインマーケットを更新して再試行してください。自作ビルドでは `plugin.json` の `version` をリリース版と一致させてください。",
    },
    ko: {
      trigger: "플러그인 매니페스트의 `version`이 설치 요청된 릴리스 버전과 일치하지 않습니다.",
      recovery:
        "플러그인 마켓 목록을 새로 고친 뒤 다시 시도하세요. 직접 빌드한 경우 `plugin.json`의 `version`을 릴리스 버전과 맞추세요.",
    },
  },
  PLUGIN_ZIP_EXTRACT_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "Extracting a plugin archive failed due to archive corruption, unsafe paths, or filesystem I/O errors.",
      recovery:
        "Re-download or rebuild the archive, confirm sufficient disk space and write permissions, and retry installation.",
    },
    zh: {
      trigger: "解压插件压缩包失败，可能由于压缩包损坏、包含不安全路径或磁盘 I/O 错误。",
      recovery: "重新下载或重新构建插件包，确认磁盘空间与目录写权限充足后重试安装。",
    },
    ja: {
      trigger:
        "アーカイブの破損、不正なパス、または I/O エラーによりプラグインアーカイブの展開に失敗しました。",
      recovery:
        "アーカイブを再ダウンロードまたは再ビルドし、ディスク空き容量と書き込み権限を確認して再試行してください。",
    },
    ko: {
      trigger:
        "아카이브 손상, 안전하지 않은 경로 또는 파일 시스템 I/O 오류로 인해 플러그인 아카이브 압축 해제에 실패했습니다.",
      recovery:
        "아카이브를 다시 다운로드하거나 다시 빌드하고 디스크 여유 공간 및 쓰기 권한을 확인한 뒤 다시 설치하세요.",
    },
  },
  PLUGIN_ZIP_UNREADABLE: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The selected plugin archive could not be opened or read as a valid ZIP/JAR file.",
      recovery:
        "Confirm the file finished downloading, is not locked by another program, and is a valid archive, then retry.",
    },
    zh: {
      trigger: "无法将所选文件作为有效的 ZIP/JAR 压缩包打开或读取。",
      recovery: "确认文件已完整下载且未被其他程序占用，重新获取有效插件包后再试。",
    },
    ja: {
      trigger:
        "選択したプラグインアーカイブを有効な ZIP/JAR として開く、または読み込むことができませんでした。",
      recovery:
        "ダウンロードが完了していること・他プロセスにロックされていないことを確認し、有効なアーカイブで再試行してください。",
    },
    ko: {
      trigger: "선택한 플러그인 아카이브를 유효한 ZIP/JAR 파일로 열거나 읽을 수 없습니다.",
      recovery:
        "파일 다운로드가 완료되었는지, 다른 프로그램이 점유 중이지 않은지 확인하고 유효한 아카이브로 다시 시도하세요.",
    },
  },
  PLUGIN_ZIP_TOO_LARGE: {
    blocking: "yes",
    guide: "loadFailures",
    en: {
      trigger:
        "The plugin archive exceeded Turboism's compressed size, uncompressed expansion, or entry-count safety limits.",
      recovery:
        "Remove unnecessary bundled assets or shaded libraries, rebuild a lean archive within published limits, and reinstall.",
    },
    zh: {
      trigger: "插件压缩包的压缩体积、解压后总大小或条目数量超出了安全上限。",
      recovery: "移除多余的打包资源或误打入的依赖库，重新构建符合体积上限的精简插件包后再安装。",
    },
    ja: {
      trigger:
        "プラグインアーカイブが圧縮サイズ、展開後サイズ、またはエントリ数の安全上限を超えました。",
      recovery:
        "不要な同梱ファイルやシェード済みライブラリを除外し、上限内に収まるよう再ビルドして再インストールしてください。",
    },
    ko: {
      trigger:
        "플러그인 아카이브가 압축 크기, 압축 해제 크기 또는 항목 수 안전 한도를 초과했습니다.",
      recovery:
        "불필요한 번들 리소스나 셰이딩된 라이브러리를 제거해 한도 내로 다시 빌드한 뒤 설치하세요.",
    },
  },
  PLUGIN_UNSUPPORTED_PACKAGE_FORMAT: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "The selected file is not a supported plugin package format.",
      recovery:
        "Select a supported plugin package (such as a `.jar` built for Turboism) rather than an installer executable or source archive.",
    },
    zh: {
      trigger: "所选文件不属于受支持的插件包格式。",
      recovery:
        "请选择受支持的插件包文件（例如为 Turboism 构建的 `.jar`），切勿选择安装器可执行文件或源码压缩包。",
    },
    ja: {
      trigger: "選択したファイルはサポート対象のプラグインパッケージ形式ではありません。",
      recovery:
        "インストーラー本体やソースアーカイブではなく、Turboism 向けにビルドされた対応パッケージ（`.jar` など）を選択してください。",
    },
    ko: {
      trigger: "선택한 파일은 지원되는 플러그인 패키지 형식이 아닙니다.",
      recovery:
        "설치 관리자 실행 파일이나 소스 아카이브가 아닌 Turboism용으로 빌드된 지원 패키지(예: `.jar`)를 선택하세요.",
    },
  },
  PYTHON_PLUGIN_ZIP_INVALID: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The Python archive failed structural, manifest, permission-audit, or path-confinement validation.",
      recovery:
        "Check `Turboism → Logs…` for the exact validation error, fix the archive layout and manifest, rebuild cleanly, and retry.",
    },
    zh: {
      trigger: "Python 压缩包未通过结构、清单、权限审计或路径边界校验。",
      recovery: "在 `Turboism → Logs…` 查看具体校验报错，修正压缩包目录结构与清单后重新打包安装。",
    },
    ja: {
      trigger:
        "Python アーカイブが構造、マニフェスト、権限監査、またはパス境界の検証に失敗しました。",
      recovery:
        "`Turboism → Logs…` で具体的な検証エラーを確認し、アーカイブ構成とマニフェストを修正して再ビルドしてください。",
    },
    ko: {
      trigger: "Python 아카이브가 구조, 매니페스트, 권한 감사 또는 경로 격리 검증에 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 구체적인 검증 오류를 확인하고 아카이브 구조와 매니페스트를 수정해 다시 패키징하세요.",
    },
  },

  // === download-mirror-network (12) ===
  PLUGIN_DOWNLOAD_CANCELLED: {
    blocking: "no",
    guide: "pluginManagement",
    en: {
      trigger: "The user canceled a plugin package download in progress.",
      recovery:
        "No partial file was installed. Start the download again from **Plugin Market…** when ready.",
    },
    zh: {
      trigger: "用户在下载插件包的过程中主动取消了下载。",
      recovery: "未安装任何不完整文件；需要时可在 **Plugin Market…** 中重新发起下载。",
    },
    ja: {
      trigger: "プラグインパッケージのダウンロードがユーザーによってキャンセルされました。",
      recovery:
        "不完全なファイルは導入されていません。必要なときに **Plugin Market…** から再度ダウンロードしてください。",
    },
    ko: {
      trigger: "사용자가 진행 중인 플러그인 패키지 다운로드를 취소했습니다.",
      recovery:
        "불완전한 파일은 설치되지 않았습니다. 준비되면 **Plugin Market…**에서 다시 다운로드하세요.",
    },
  },
  DOWNLOAD_CANCELLED: {
    blocking: "no",
    guide: "updatePolicy",
    en: {
      trigger: "An in-progress download was canceled before completion.",
      recovery: "Retry the update or plugin download when your network connection is ready.",
    },
    zh: {
      trigger: "正在进行的下载任务在完成前被取消。",
      recovery: "待网络就绪后重新发起更新或插件下载即可。",
    },
    ja: {
      trigger: "進行中のダウンロードが完了前にキャンセルされました。",
      recovery:
        "ネットワーク準備が整ったタイミングで更新またはプラグインのダウンロードを再試行してください。",
    },
    ko: {
      trigger: "진행 중이던 다운로드가 완료 전에 취소되었습니다.",
      recovery: "네트워크 상태가 준비되면 업데이트 또는 플러그인 다운로드를 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_RESPONSE_TIMEOUT: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The remote server or mirror did not return HTTP response headers before the timeout expired.",
      recovery:
        "Check your internet/proxy settings and retry shortly; if the mirror is slow, switch mirrors or download manually from GitHub Releases.",
    },
    zh: {
      trigger: "远程服务器或镜像在超时时间内未返回 HTTP 响应头。",
      recovery:
        "检查网络与代理设置后稍后重试；若镜像拥塞，可稍后切换或从 GitHub Releases 手动下载。",
    },
    ja: {
      trigger:
        "リモートサーバーまたはミラーからタイムアウト時間内に HTTP レスポンスヘッダーが返りませんでした。",
      recovery:
        "ネットワーク・プロキシ設定を確認して少し待ってから再試行するか、GitHub Releases から手動取得してください。",
    },
    ko: {
      trigger: "원격 서버 또는 미러가 제한 시간 내에 HTTP 응답 헤더를 반환하지 않았습니다.",
      recovery:
        "네트워크 및 프록시 설정을 확인하고 잠시 후 다시 시도하거나 GitHub Releases에서 수동으로 다운로드하세요.",
    },
  },
  PLUGIN_DOWNLOAD_READ_TIMEOUT: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "Reading bytes from the download stream stalled past the read timeout.",
      recovery: "Check network stability and retry the download.",
    },
    zh: {
      trigger: "读取下载数据流停滞并超过读取超时阈值。",
      recovery: "检查网络连接稳定性后重新发起下载。",
    },
    ja: {
      trigger: "ダウンロードストリームの読み取りが停止し、読み取りタイムアウトを超過しました。",
      recovery: "ネットワークの安定性を確認してからダウンロードを再試行してください。",
    },
    ko: {
      trigger: "다운로드 스트림 읽기가 중단되어 읽기 제한 시간을 초과했습니다.",
      recovery: "네트워크 연결 안정성을 확인한 뒤 다운로드를 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_DEADLINE_EXCEEDED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The overall download exceeded its total deadline before finishing.",
      recovery:
        "Retry on a faster or more stable connection, or download the verified package manually and install via **Install plugin…**.",
    },
    zh: {
      trigger: "整个下载任务在总截止时间内未能完成。",
      recovery:
        "更换更稳定的网络后重试，或手动下载并校验插件包后通过 **Install plugin…** 本地安装。",
    },
    ja: {
      trigger: "ダウンロード全体が総期限時間内に完了しませんでした。",
      recovery:
        "安定した回線で再試行するか、手動ダウンロード・検証したパッケージを **Install plugin…** から導入してください。",
    },
    ko: {
      trigger: "전체 다운로드가 총 제한 시간 내에 완료되지 않았습니다.",
      recovery:
        "더 안정적인 네트워크에서 다시 시도하거나 패키지를 수동 다운로드·검증 후 **Install plugin…**으로 설치하세요.",
    },
  },
  PLUGIN_MIRROR_UNAVAILABLE: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The configured download mirror is temporarily unavailable or unreachable.",
      recovery:
        "Wait a few minutes and retry, or download the verified package from GitHub Releases.",
    },
    zh: {
      trigger: "配置的下载镜像暂时不可用或无法访问。",
      recovery: "等待片刻后重试，或直接从 GitHub Releases 下载并核验 `.sha256` 后安装。",
    },
    ja: {
      trigger: "設定されたダウンロードミラーが一時的に利用できないか到達できません。",
      recovery:
        "数分待ってから再試行するか、GitHub Releases から検証済みパッケージを取得してください。",
    },
    ko: {
      trigger: "구성된 다운로드 미러를 일시적으로 사용할 수 없거나 연결할 수 없습니다.",
      recovery: "잠시 후 다시 시도하거나 GitHub Releases에서 검증된 패키지를 직접 다운로드하세요.",
    },
  },
  PLUGIN_DOWNLOAD_HTTP_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The download server returned an unexpected non-2xx HTTP status code.",
      recovery:
        "Refresh the Plugin Market catalog and retry; if the HTTP error persists, inspect `Turboism → Logs…` for the status code.",
    },
    zh: {
      trigger: "下载服务器返回了非预期的错误 HTTP 状态码。",
      recovery: "刷新插件市场目录后重试；若持续失败，请查看 `Turboism → Logs…` 中的具体状态码。",
    },
    ja: {
      trigger: "ダウンロードサーバーが想定外のエラー HTTP ステータスコードを返しました。",
      recovery:
        "プラグインマーケットを更新して再試行し、継続する場合は `Turboism → Logs…` でステータスコードを確認してください。",
    },
    ko: {
      trigger: "다운로드 서버가 예기치 않은 오류 HTTP 상태 코드를 반환했습니다.",
      recovery:
        "플러그인 마켓 카탈로그를 새로 고친 뒤 다시 시도하고, 계속되면 `Turboism → Logs…`에서 상태 코드를 확인하세요.",
    },
  },
  PLUGIN_DOWNLOAD_CONNECTION_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "Turboism could not establish a TCP/TLS connection to the download host.",
      recovery:
        "Check your internet connection, firewall, system clock, and proxy settings, then retry.",
    },
    zh: {
      trigger: "Turboism 无法与下载主机建立 TCP/TLS 连接。",
      recovery: "检查本机网络连接、防火墙、系统时间及代理设置后重试。",
    },
    ja: {
      trigger: "ダウンロード先ホストへの TCP/TLS 接続を確立できませんでした。",
      recovery:
        "インターネット接続、ファイアウォール、システム時刻、プロキシ設定を確認して再試行してください。",
    },
    ko: {
      trigger: "다운로드 호스트와 TCP/TLS 연결을 설정할 수 없습니다.",
      recovery: "인터넷 연결, 방화벽, 시스템 시간 및 프록시 설정을 확인한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_READ_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The network connection dropped or errored while reading the response body.",
      recovery: "Verify network stability and retry the download.",
    },
    zh: {
      trigger: "读取响应体期间网络连接中断或出错。",
      recovery: "确认网络稳定后重新发起下载。",
    },
    ja: {
      trigger: "レスポンス本文の読み取り中にネットワーク接続が切断またはエラーになりました。",
      recovery: "ネットワーク接続を確認してダウンロードを再試行してください。",
    },
    ko: {
      trigger: "응답 본문을 읽는 동안 네트워크 연결이 끊어졌거나 오류가 발생했습니다.",
      recovery: "네트워크 안정성을 확인한 뒤 다운로드를 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "The plugin package download failed for a general transfer or verification reason.",
      recovery:
        "Check `Turboism → Logs…` for the underlying cause, verify network access, and retry.",
    },
    zh: {
      trigger: "插件包下载因传输或通用异常而失败。",
      recovery: "在 `Turboism → Logs…` 查看底层原因，确认网络畅通后重试下载。",
    },
    ja: {
      trigger: "転送または一般的なエラーによりプラグインパッケージのダウンロードに失敗しました。",
      recovery:
        "`Turboism → Logs…` で原因を確認し、ネットワーク接続を確認のうえ再試行してください。",
    },
    ko: {
      trigger: "전송 또는 일반 오류로 인해 플러그인 패키지 다운로드에 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 근본 원인을 확인하고 네트워크 상태를 점검한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_IO_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "A local I/O error occurred while buffering or transferring the downloaded package.",
      recovery:
        "Check free disk space and permissions on `<turboism.home>`, close conflicting tools, and retry.",
    },
    zh: {
      trigger: "在缓冲或传输下载包时发生本地 I/O 错误。",
      recovery: "检查 `<turboism.home>` 磁盘空间与读写权限，关闭占用目录的程序后重试。",
    },
    ja: {
      trigger:
        "ダウンロードしたパッケージのバッファリングまたは転送中にローカル I/O エラーが発生しました。",
      recovery:
        "`<turboism.home>` の空き容量と権限を確認し、競合するツールを閉じてから再試行してください。",
    },
    ko: {
      trigger: "다운로드한 패키지를 버퍼링하거나 전송하는 중 로컬 I/O 오류가 발생했습니다.",
      recovery:
        "`<turboism.home>`의 디스크 공간과 권한을 확인하고 충돌하는 도구를 닫은 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_DOWNLOAD_WRITE_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "Turboism could not write the downloaded plugin bytes to the temporary cache directory.",
      recovery:
        "Free disk space, check antivirus exclusions and NTFS/POSIX write permissions on `<turboism.home>`, and retry.",
    },
    zh: {
      trigger: "Turboism 无法将下载的插件字节写入本地临时缓存目录。",
      recovery: "清理磁盘空间，检查 `<turboism.home>` 的 NTFS/POSIX 写权限与杀毒软件拦截后重试。",
    },
    ja: {
      trigger:
        "ダウンロードしたプラグインデータを一時キャッシュディレクトリへ書き込めませんでした。",
      recovery:
        "ディスク空き容量を確保し、`<turboism.home>` の書き込み権限やセキュリティソフトの干渉を確認して再試行してください。",
    },
    ko: {
      trigger: "다운로드한 플러그인 데이터를 임시 캐시 디렉터리에 쓸 수 없습니다.",
      recovery:
        "디스크 공간을 확보하고 `<turboism.home>`의 NTFS/POSIX 쓰기 권한과 백신 차단을 확인한 뒤 다시 시도하세요.",
    },
  },

  // === pending-queue-recovery (9) ===
  PLUGIN_PENDING_REVIEW_REQUIRED: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "Coordinated updates paused because existing pending plugin changes must be reviewed before adding new updates.",
      recovery:
        "Open **Turboism → Manage Plugins…**, review or discard existing pending changes (or restart Cubism to apply them), then retry the update.",
    },
    zh: {
      trigger: "存在尚未审查的待处理插件变更，协调更新已暂停以防覆盖。",
      recovery:
        "打开 **Turboism → Manage Plugins…** 审查或放弃待处理变更（或先重启 Cubism 应用现有变更），再继续更新。",
    },
    ja: {
      trigger: "未確認の保留プラグイン変更が存在するため、協調更新が一時停止されました。",
      recovery:
        "**Turboism → Manage Plugins…** で保留中の変更を確認・破棄するか、Cubism を再起動して適用してから更新を再試行してください。",
    },
    ko: {
      trigger:
        "검토되지 않은 보류 플러그인 변경 사항이 있어 조정된 업데이트가 일시 중지되었습니다.",
      recovery:
        "**Turboism → Manage Plugins…**에서 보류 중인 변경을 검토·취소하거나 Cubism을 다시 시작해 적용한 뒤 업데이트를 다시 시도하세요.",
    },
  },
  CONFLICT_PENDING_PLUGIN: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "A framework or plugin update conflicted with a plugin that already has a pending operation queued.",
      recovery:
        "Restart Cubism to apply the queued change—or discard it in **Manage Plugins…**—then retry.",
    },
    zh: {
      trigger: "当前更新与某个已处于待处理队列中的插件操作发生冲突。",
      recovery: "重启 Cubism 使已排队的变更生效，或在 **Manage Plugins…** 中放弃待处理变更后重试。",
    },
    ja: {
      trigger: "実行しようとした更新が、すでに保留キューにあるプラグイン操作と競合しました。",
      recovery:
        "Cubism を再起動して保留中の変更を適用するか、**Manage Plugins…** で破棄してから再試行してください。",
    },
    ko: {
      trigger: "요청한 업데이트가 이미 보류 대기열에 있는 플러그인 작업과 충돌했습니다.",
      recovery:
        "Cubism을 다시 시작해 대기 중인 변경을 적용하거나 **Manage Plugins…**에서 취소한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_PENDING_RECOVERY_REQUIRED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "A previous pending plugin journal did not finish cleanly and requires recovery before further plugin changes are allowed.",
      recovery:
        "Open **Turboism → Manage Plugins…** to review and recover the pending journal, or restart Cubism via the managed launcher. Do not manually edit pending files.",
    },
    zh: {
      trigger: "先前的待处理插件操作日志未正常完成，当前已暂停插件变更直到完成恢复。",
      recovery:
        "在 **Turboism → Manage Plugins…** 中审查并恢复待处理状态，或通过托管启动器重启 Cubism；切勿手动编辑待处理状态文件。",
    },
    ja: {
      trigger:
        "前回の保留プラグイン操作ログが正常完了しておらず、復旧が完了するまで追加変更が停止されています。",
      recovery:
        "**Turboism → Manage Plugins…** で保留ログを確認・復旧するか、マネージドランチャーから Cubism を再起動してください。保留ファイルは手動編集しないでください。",
    },
    ko: {
      trigger:
        "이전 보류 플러그인 작업 로그가 정상 완료되지 않아 복구가 끝날 때까지 추가 플러그인 변경이 중지되었습니다.",
      recovery:
        "**Turboism → Manage Plugins…**에서 보류 상태를 검토·복구하거나 관리형 런처로 Cubism을 다시 시작하세요. 보류 파일은 수동 편집하지 마세요.",
    },
  },
  PLUGIN_FRAMEWORK_RECOVERY_PENDING: {
    blocking: "yes",
    guide: "downgradeRecovery",
    en: {
      trigger:
        "An unfinished framework update recovery transaction is active, blocking plugin queue modifications.",
      recovery:
        "Close Cubism and restart through the managed Turboism launcher so framework recovery completes, then manage plugins.",
    },
    zh: {
      trigger: "存在未完成的框架更新恢复事务，当前禁止修改或放弃插件待处理队列。",
      recovery:
        "完全关闭 Cubism 并通过 Turboism 托管启动器重新启动以完成框架恢复，再继续插件操作。",
    },
    ja: {
      trigger:
        "未完了のフレームワーク更新復旧トランザクションが存在するため、プラグイン保留キューの変更がブロックされています。",
      recovery:
        "Cubism を終了し、マネージドランチャーから再起動してフレームワーク復旧を完了させてからプラグイン操作を行ってください。",
    },
    ko: {
      trigger:
        "완료되지 않은 프레임워크 업데이트 복구 트랜잭션이 있어 플러그인 보류 대기열 변경이 차단되었습니다.",
      recovery:
        "Cubism을 종료하고 관리형 런처로 다시 시작해 프레임워크 복구를 완료한 뒤 플러그인 작업을 진행하세요.",
    },
  },
  PLUGIN_PENDING_CONFLICT: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "The requested plugin action conflicts with an already staged operation for the same plugin.",
      recovery:
        "Restart Cubism to apply the existing pending operation, or discard pending changes in **Manage Plugins…** and retry.",
    },
    zh: {
      trigger: "请求的插件操作与同一插件已暂存的待处理变更冲突。",
      recovery:
        "重启 Cubism 以应用现有待处理操作，或在 **Manage Plugins…** 中放弃待处理变更后再重试。",
    },
    ja: {
      trigger: "要求された操作が、同じプラグインに対してすでに保留中の変更と競合しています。",
      recovery:
        "Cubism を再起動して既存の保留操作を適用するか、**Manage Plugins…** で破棄してから再試行してください。",
    },
    ko: {
      trigger: "요청한 작업이 동일 플러그인에 이미 스테이징된 보류 작업과 충돌합니다.",
      recovery:
        "Cubism을 다시 시작해 기존 보류 작업을 적용하거나 **Manage Plugins…**에서 보류 변경을 취소한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_PENDING_BUSY: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "Another plugin update or pending-queue recovery task is currently executing.",
      recovery:
        "Wait a moment for the active task to complete, refresh **Manage Plugins…**, and retry.",
    },
    zh: {
      trigger: "当前正有另一项插件更新或待处理队列恢复任务在运行。",
      recovery: "稍等当前任务完成并刷新 **Manage Plugins…** 后再重试。",
    },
    ja: {
      trigger: "別のプラグイン更新または保留キュー復旧タスクが実行中です。",
      recovery:
        "実行中のタスクが完了するまで待ち、**Manage Plugins…** を更新してから再試行してください。",
    },
    ko: {
      trigger: "다른 플러그인 업데이트 또는 보류 대기열 복구 작업이 현재 실행 중입니다.",
      recovery:
        "진행 중인 작업이 끝날 때까지 잠시 기다린 뒤 **Manage Plugins…**를 새로 고치고 다시 시도하세요.",
    },
  },
  PLUGIN_PENDING_UNAVAILABLE: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The pending plugin operations manager is unavailable in the current runtime session or home state.",
      recovery:
        "Verify `<turboism.home>` permissions and check `Turboism → Logs…`, then restart Cubism.",
    },
    zh: {
      trigger: "当前运行时会话或目录状态下无法访问待处理插件变更管理器。",
      recovery: "检查 `<turboism.home>` 读写权限并查看 `Turboism → Logs…`，随后重启 Cubism。",
    },
    ja: {
      trigger:
        "現在のランタイムセッションまたはホーム状態では保留プラグイン変更管理を利用できません。",
      recovery:
        "`<turboism.home>` の権限と `Turboism → Logs…` を確認し、Cubism を再起動してください。",
    },
    ko: {
      trigger:
        "현재 런타임 세션 또는 홈 상태에서 보류 플러그인 변경 관리 기능을 사용할 수 없습니다.",
      recovery: "`<turboism.home>` 권한과 `Turboism → Logs…`를 확인한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  PLUGIN_PENDING_WORKER_REQUIRED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "A pending-queue query or mutation was invoked on the UI thread instead of a background worker thread.",
      recovery:
        "Retry the action from the UI; if reproducible, report it with `Turboism → Logs…` via [Feedback and Requests](/docs/report-a-bug).",
    },
    zh: {
      trigger: "待处理队列查询或变更在 UI 线程而非后台工作线程中被调用。",
      recovery: "从界面重试操作；若可稳定复现，请附上 `Turboism → Logs…` 日志通过反馈渠道上报。",
    },
    ja: {
      trigger:
        "保留キューの照会または変更がバックグラウンドワーカースレッドではなく UI スレッドで呼び出されました。",
      recovery:
        "UI から操作を再試行し、再現する場合は `Turboism → Logs…` を添えて不具合報告してください。",
    },
    ko: {
      trigger:
        "보류 대기열 조회 또는 변경이 백그라운드 작업자 스레드가 아닌 UI 스레드에서 호출되었습니다.",
      recovery:
        "UI에서 작업을 다시 시도하고, 재현되면 `Turboism → Logs…` 로그와 함께 버그를 제보하세요.",
    },
  },
  PLUGIN_PENDING_EMPTY: {
    blocking: "no",
    guide: "pluginManagement",
    en: {
      trigger:
        "A discard request was triggered when there are no pending plugin operations queued.",
      recovery: "No action needed—your pending queue is already empty.",
    },
    zh: {
      trigger: "尝试放弃待处理变更时，当前队列中没有任何待处理插件操作。",
      recovery: "无需处理，待处理队列当前已为空。",
    },
    ja: {
      trigger: "保留中の変更を破棄しようとしましたが、保留キューはすでに空でした。",
      recovery: "対応は不要です。保留中のプラグイン変更はありません。",
    },
    ko: {
      trigger: "보류 중인 변경 취소를 요청했지만 대기열에 보류된 플러그인 작업이 없습니다.",
      recovery: "별도 조치가 필요하지 않습니다. 보류 대기열이 이미 비어 있습니다.",
    },
  },

  // === batch-operations-protection (8) ===
  PLUGIN_CORE_PROTECTED: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger:
        "The requested operation attempted to disable, modify, or uninstall a protected built-in core plugin.",
      recovery:
        "Leave core plugins intact; only optional bundled or third-party plugins can be disabled or uninstalled.",
    },
    zh: {
      trigger: "当前操作试图禁用、修改或卸载受保护的内置核心插件。",
      recovery: "内置核心插件不可修改或卸载，仅可对可选插件或第三方插件执行禁用与卸载。",
    },
    ja: {
      trigger: "保護対象の組み込みコアプラグインを無効化・変更・アンインストールしようとしました。",
      recovery:
        "コアプラグインは保護されています。無効化・アンインストールは任意のプラグインまたはサードパーティ製プラグインのみ実行できます。",
    },
    ko: {
      trigger: "보호된 내장 핵심 플러그인을 비활성화, 수정 또는 제거하려고 했습니다.",
      recovery:
        "핵심 플러그인은 변경하거나 제거할 수 없습니다. 선택적 번들 또는 서드파티 플러그인만 비활성화·제거하세요.",
    },
  },
  PLUGIN_NOT_INSTALLED: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "The targeted plugin ID is not currently installed in this Turboism home.",
      recovery:
        "Refresh **Turboism → Manage Plugins…** and verify you launched with the intended `turboism.home`.",
    },
    zh: {
      trigger: "目标插件 ID 当前未安装在此 Turboism 主目录中。",
      recovery:
        "刷新 **Turboism → Manage Plugins…** 列表，并确认当前启动使用的是正确的 `turboism.home`。",
    },
    ja: {
      trigger: "対象のプラグイン ID は現在の Turboism ホームにインストールされていません。",
      recovery:
        "**Turboism → Manage Plugins…** を更新し、意図した `turboism.home` で起動しているか確認してください。",
    },
    ko: {
      trigger: "대상 플러그인 ID가 현재 Turboism 홈에 설치되어 있지 않습니다.",
      recovery:
        "**Turboism → Manage Plugins…**를 새로 고치고 의도한 `turboism.home`으로 실행했는지 확인하세요.",
    },
  },
  PLUGIN_CONFIG_REJECTED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "Updating `config.json` (such as `disabledPlugins` or runtime plugin configuration) was rejected because the config was invalid or read-only.",
      recovery:
        "Check `<turboism.home>/config.json` permissions and syntax (do not edit while running), inspect `Turboism → Logs…`, and retry.",
    },
    zh: {
      trigger:
        "更新 `config.json`（例如 `disabledPlugins` 或插件配置项）被拒绝，可能因为配置文件只读或格式异常。",
      recovery:
        "确认 `<turboism.home>/config.json` 权限与 JSON 格式正常（运行期间请勿手动编辑），查看日志后重试。",
    },
    ja: {
      trigger:
        "`config.json`（`disabledPlugins` やプラグイン設定）の更新が、設定不正または読み取り専用状態により拒否されました。",
      recovery:
        "`<turboism.home>/config.json` の権限と構文を確認し（実行中の手動編集は避ける）、ログを確認して再試行してください。",
    },
    ko: {
      trigger:
        "구성 파일이 잘못되었거나 읽기 전용이어서 `config.json`(`disabledPlugins` 등) 업데이트가 거부되었습니다.",
      recovery:
        "`<turboism.home>/config.json`의 권한과 구문을 확인하고(실행 중 수동 편집 금지) 로그를 점검한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_BATCH_PARTIAL_FAILED: {
    blocking: "partial",
    guide: "pluginManagement",
    en: {
      trigger:
        "Some items in a batch enable, disable, or uninstall request succeeded while one or more items failed.",
      recovery:
        "Inspect `Turboism → Logs…` to see which plugin IDs failed (for example protected or conflicting entries), resolve them, and rerun.",
    },
    zh: {
      trigger: "批量启用、禁用或卸载操作中部分插件成功，但有一个或多个插件失败。",
      recovery:
        "在 `Turboism → Logs…` 中查看具体失败的插件 ID（例如受保护核心插件或冲突条目），分别处理后重试。",
    },
    ja: {
      trigger:
        "一括有効化・無効化・アンインストールで一部は成功しましたが、1 つ以上のプラグインが失敗しました。",
      recovery:
        "`Turboism → Logs…` で失敗したプラグイン ID（保護対象や競合など）を確認し、個別に解消して再実行してください。",
    },
    ko: {
      trigger:
        "일괄 활성화·비활성화·제거 작업 중 일부는 성공했으나 하나 이상의 플러그인이 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 실패한 플러그인 ID(보호 대상 또는 충돌 항목 등)를 확인해 해결한 뒤 다시 실행하세요.",
    },
  },
  PLUGIN_BATCH_EMPTY: {
    blocking: "no",
    guide: "pluginManagement",
    en: {
      trigger: "A batch plugin action was invoked with no eligible plugins selected.",
      recovery:
        "Select at least one eligible plugin in **Manage Plugins…** and run the action again.",
    },
    zh: {
      trigger: "执行批量插件操作时未选中任何符合条件的插件。",
      recovery: "在 **Manage Plugins…** 中至少勾选一个可操作的插件后再执行批量操作。",
    },
    ja: {
      trigger: "対象となるプラグインが 1 つも選択されていない状態で一括操作が実行されました。",
      recovery:
        "**Manage Plugins…** で操作可能なプラグインを 1 つ以上選択してから再実行してください。",
    },
    ko: {
      trigger: "적용 가능한 플러그인을 선택하지 않은 상태로 일괄 작업이 호출되었습니다.",
      recovery: "**Manage Plugins…**에서 대상 플러그인을 하나 이상 선택한 뒤 다시 실행하세요.",
    },
  },
  PLUGIN_BATCH_UNINSTALL_FAILED: {
    blocking: "yes",
    guide: "pluginManagement",
    en: {
      trigger: "The batch uninstall request failed to stage removal for the selected plugins.",
      recovery:
        "Check `Turboism → Logs…` for locked files, pending conflicts, or protected core plugins, then retry.",
    },
    zh: {
      trigger: "批量卸载请求未能将所选插件加入待卸载队列。",
      recovery: "查看 `Turboism → Logs…` 排查文件占用、待处理冲突或受保护插件后重试。",
    },
    ja: {
      trigger: "選択したプラグインの一括アンインストールをステージングできませんでした。",
      recovery:
        "`Turboism → Logs…` でファイルロック、保留競合、または保護対象プラグインの有無を確認して再試行してください。",
    },
    ko: {
      trigger: "선택한 플러그인의 일괄 제거를 스테이징하지 못했습니다.",
      recovery:
        "`Turboism → Logs…`에서 파일 잠금, 보류 충돌 또는 보호된 플러그인 여부를 확인한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_OPERATION_FAILED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger: "A plugin management operation failed with an unexpected runtime error.",
      recovery:
        "Open `Turboism → Logs…` for the full diagnostic trace, confirm `<turboism.home>` is healthy, and retry.",
    },
    zh: {
      trigger: "插件管理操作因未预期的运行时异常而失败。",
      recovery:
        "打开 `Turboism → Logs…` 查看完整诊断日志，确认 `<turboism.home>` 目录状态正常后重试。",
    },
    ja: {
      trigger: "予期しないランタイムエラーによりプラグイン管理操作が失敗しました。",
      recovery:
        "`Turboism → Logs…` で詳細な診断ログを確認し、`<turboism.home>` の状態を確認してから再試行してください。",
    },
    ko: {
      trigger: "예기치 않은 런타임 오류로 인해 플러그인 관리 작업이 실패했습니다.",
      recovery:
        "`Turboism → Logs…`에서 전체 진단 로그를 확인하고 `<turboism.home>` 상태를 점검한 뒤 다시 시도하세요.",
    },
  },
  PLUGIN_OPERATION_REJECTED: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "The plugin management operation was rejected by runtime policy or precondition checks.",
      recovery:
        "Review the message in **Manage Plugins…** and `Turboism → Logs…` to satisfy the precondition before retrying.",
    },
    zh: {
      trigger: "插件管理操作因运行时策略或前置条件校验未通过而被拒绝。",
      recovery: "查看 **Manage Plugins…** 提示及 `Turboism → Logs…` 日志，满足前置条件后再重试。",
    },
    ja: {
      trigger: "ランタイムポリシーまたは前提条件チェックによりプラグイン管理操作が拒否されました。",
      recovery:
        "**Manage Plugins…** の表示および `Turboism → Logs…` を確認し、前提条件を満たしてから再試行してください。",
    },
    ko: {
      trigger: "런타임 정책 또는 사전 조건 검사에 의해 플러그인 관리 작업이 거부되었습니다.",
      recovery:
        "**Manage Plugins…** 안내와 `Turboism → Logs…`를 확인해 사전 조건을 충족한 뒤 다시 시도하세요.",
    },
  },

  // === python-interpreter-preflight (3) ===
  PYTHON_RUNTIME_UNAVAILABLE: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "No usable local Python interpreter was discovered on `PATH` or configured settings during preflight.",
      recovery:
        "Install a supported local Python interpreter, ensure it is discoverable on `PATH` (or configured in Turboism settings), and restart Cubism.",
    },
    zh: {
      trigger: "预检阶段未在 `PATH` 或已配置路径中发现可用的本机 Python 解释器。",
      recovery:
        "安装受支持的本机 Python 解释器并确保其位于 `PATH` 中（或在 Turboism 设置中指定路径），然后重启 Cubism。",
    },
    ja: {
      trigger:
        "事前チェックで `PATH` または設定済みパス上に利用可能なローカル Python インタープリターが見つかりませんでした。",
      recovery:
        "対応するローカル Python インタープリターをインストールして `PATH` に追加（または Turboism 設定で指定）し、Cubism を再起動してください。",
    },
    ko: {
      trigger:
        "사전 점검 중 `PATH` 또는 구성된 경로에서 사용 가능한 로컬 Python 인터프리터를 찾지 못했습니다.",
      recovery:
        "지원되는 로컬 Python 인터프리터를 설치해 `PATH`에 등록(또는 Turboism 설정에서 지정)한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  PYTHON_VERSION_UNAVAILABLE: {
    blocking: "yes",
    guide: "troubleshooting",
    en: {
      trigger:
        "A Python executable was found, but preflight could not query or parse its version output.",
      recovery:
        "Verify the configured Python executable runs cleanly from a terminal (`python --version`) and is not a broken alias or Microsoft Store stub, then restart Cubism.",
    },
    zh: {
      trigger: "找到了 Python 可执行文件，但预检无法查询或解析其版本输出。",
      recovery:
        "在终端中确认目标 Python 可执行文件可正常执行（`python --version`）且不是失效别名或 Microsoft Store 占位符，修正后重启 Cubism。",
    },
    ja: {
      trigger:
        "Python 実行ファイルは見つかりましたが、事前チェックでバージョン出力を取得または解析できませんでした。",
      recovery:
        "端末で `python --version` が正常に動作し、破損したエイリアスや Microsoft Store スタブでないことを確認してから Cubism を再起動してください。",
    },
    ko: {
      trigger:
        "Python 실행 파일은 찾았지만 사전 점검에서 버전 출력을 조회하거나 구문 분석할 수 없었습니다.",
      recovery:
        "터미널에서 `python --version`이 정상 실행되며 손상된 별칭이나 Microsoft Store 스텁이 아닌지 확인한 뒤 Cubism을 다시 시작하세요.",
    },
  },
  PYTHON_VERSION_INCOMPATIBLE: {
    blocking: "yes",
    guide: "compatibility",
    en: {
      trigger:
        "The discovered local Python interpreter version does not satisfy the minimum version required by the plugin or Turboism preflight.",
      recovery:
        "Upgrade or switch to a supported Python interpreter version matching the plugin's requirements, then restart Cubism.",
    },
    zh: {
      trigger: "检测到的本机 Python 解释器版本低于插件或 Turboism 预检要求的最低版本。",
      recovery: "升级或切换至满足插件版本要求的本机 Python 解释器后重启 Cubism。",
    },
    ja: {
      trigger:
        "検出されたローカル Python インタープリターのバージョンが、プラグインまたは事前チェックの要求バージョンを満たしていません。",
      recovery:
        "プラグイン要件を満たす対応バージョンの Python インタープリターへ更新または切り替えてから Cubism を再起動してください。",
    },
    ko: {
      trigger:
        "감지된 로컬 Python 인터프리터 버전이 플러그인 또는 사전 점검의 최소 요구 버전을 충족하지 않습니다.",
      recovery:
        "플러그인 요구 사항에 맞는 지원 버전의 Python 인터프리터로 업그레이드하거나 전환한 뒤 Cubism을 다시 시작하세요.",
    },
  },
};
