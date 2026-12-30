import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertCanonicalSourceRef,
  isUsableGitSourceRoot,
  parseRequiredOptionValue,
  readGitCommit,
  resolveTurboismSourceRoot,
  writeOrCheckJsonArtifact,
} from "./sync-source-helpers.mjs";

const DOCS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_STABLE_OUTPUT = join(DOCS_ROOT, "lib", "mcp", "catalog-stable.json");
const DEFAULT_BETA_OUTPUT = join(DOCS_ROOT, "lib", "mcp", "catalog-beta.json");

export const MCP_CATALOG_FORMAT = "turboism-docs.mcp-catalog/v1";
export const MCP_PROTOCOL_VERSION = "2025-11-25";

const DOMAIN_LABELS = {
  model_objects: {
    en: "Model Objects",
    zh: "模型对象",
    ja: "モデルオブジェクト",
    ko: "모델 오브젝트",
  },
  parameters: { en: "Parameters", zh: "参数", ja: "パラメーター", ko: "파라미터" },
  parameter_bindings: {
    en: "Parameter Bindings",
    zh: "参数绑定",
    ja: "パラメーターバインディング",
    ko: "파라미터 바인딩",
  },
  parameter_controller: {
    en: "Parameter Controllers",
    zh: "参数控制器",
    ja: "パラメーターコントローラー",
    ko: "파라미터 컨트롤러",
  },
  documents: { en: "Documents", zh: "文档", ja: "ドキュメント", ko: "문서" },
  transaction: { en: "Transactions", zh: "事务", ja: "トランザクション", ko: "트랜잭션" },
  draft: {
    en: "Draft Staging",
    zh: "草稿暂存",
    ja: "ドラフトステージング",
    ko: "드래프트 스테이징",
  },
  history: {
    en: "History (Undo/Redo)",
    zh: "历史记录（撤销/重做）",
    ja: "履歴（元に戻す/やり直し）",
    ko: "히스토리(실행 취소/다시 실행)",
  },
  authoring: {
    en: "Authoring & Geometry",
    zh: "建模与几何编辑",
    ja: "オーサリング・ジオメトリ",
    ko: "오소링 및 지오메트리",
  },
  rig: {
    en: "Rigging & Keyforms",
    zh: "绑定与关键形",
    ja: "リギング・キーフォーム",
    ko: "리깅 및 키폼",
  },
  animation: { en: "Animation", zh: "动画", ja: "アニメーション", ko: "애니메이션" },
  physics: { en: "Physics", zh: "物理", ja: "物理演算", ko: "물리" },
  render: {
    en: "Render & Visual Inspect",
    zh: "渲染与视觉检查",
    ja: "レンダー・視覚検証",
    ko: "렌더 및 시각 검사",
  },
  textures: { en: "Textures & PSD", zh: "纹理与 PSD", ja: "テクスチャ・PSD", ko: "텍스처 및 PSD" },
  atlas: { en: "Texture Atlas", zh: "纹理图集", ja: "テクスチャアトラス", ko: "텍스처 아틀라스" },
  export: {
    en: "Export & Preflight",
    zh: "导出与预检",
    ja: "エクスポート・プリフライト",
    ko: "내보내기 및 사전 검사",
  },
  files: { en: "File Grants", zh: "文件授权", ja: "ファイル許可", ko: "파일 권한" },
  drawables: { en: "Drawables", zh: "可绘制对象", ja: "描画オブジェクト", ko: "드로어블" },
  art_paths: { en: "ArtPaths", zh: "艺术路径", ja: "アートパス", ko: "아트패스" },
  glues: { en: "Glues", zh: "胶水（Glue）", ja: "グルー（Glue）", ko: "글루(Glue)" },
  assets: {
    en: "Assets & Sources",
    zh: "资产与源文件",
    ja: "アセット・ソース",
    ko: "에셋 및 소스",
  },
  reference: { en: "Reference Model", zh: "参考模型", ja: "リファレンスモデル", ko: "참조 모델" },
  validation: { en: "Validation", zh: "校验", ja: "検証", ko: "검증" },
  capabilities: {
    en: "Capabilities",
    zh: "能力清单",
    ja: "ケイパビリティ",
    ko: "기능(Capability)",
  },
  editor_commands: {
    en: "Editor Commands",
    zh: "编辑器命令",
    ja: "エディターコマンド",
    ko: "에디터 명령",
  },
  external_app: {
    en: "External App Link",
    zh: "外部应用联动",
    ja: "外部アプリ連携",
    ko: "외부 앱 연동",
  },
  expression_pose: {
    en: "Expressions & Poses",
    zh: "表情与姿势",
    ja: "表情・ポーズ",
    ko: "표정 및 포즈",
  },
  motion_sync: { en: "MotionSync", zh: "MotionSync 口型同步", ja: "MotionSync", ko: "MotionSync" },
  ow: {
    en: "Ow / Viewer Preview",
    zh: "Viewer 预览",
    ja: "Viewer プレビュー",
    ko: "Viewer 미리보기",
  },
  deformer: { en: "Deformers", zh: "变形器", ja: "デフォーマ", ko: "디포머" },
  auto_yure: { en: "Auto Sway (Yure)", zh: "自动摇摆", ja: "自動揺れ", ko: "자동 흔들림" },
  auto_face: { en: "Auto Face", zh: "自动面部", ja: "自動フェイシャル", ko: "자동 얼굴" },
  rotate_3d: { en: "3D Rotation", zh: "3D 旋转表现", ja: "3D 回転表現", ko: "3D 회전 표현" },
  shape: {
    en: "Shape Copy/Paste",
    zh: "形状复制/粘贴",
    ja: "形状コピー/ペースト",
    ko: "형태 복사/붙여넣기",
  },
  templates: { en: "Templates", zh: "模板", ja: "テンプレート", ko: "템플릿" },
  effect_parameter_groups: {
    en: "Effect Parameter Groups",
    zh: "效果参数组",
    ja: "エフェクトパラメーターグループ",
    ko: "이펙트 파라미터 그룹",
  },
  plugins: { en: "Plugin Development", zh: "插件开发", ja: "プラグイン開発", ko: "플러그인 개발" },
  general: { en: "General", zh: "通用", ja: "一般", ko: "일반" },
};

const STRUCTURED_ERROR_CODES = [
  {
    code: "-32700",
    layer: "json-rpc",
    summary: {
      en: "Parse error — request body is not valid JSON.",
      zh: "解析错误 —— 请求体不是合法的 JSON。",
      ja: "パースエラー — リクエスト本文が有効な JSON ではありません。",
      ko: "구문 분석 오류 — 요청 본문이 유효한 JSON이 아닙니다.",
    },
    recovery: {
      en: "Send valid UTF-8 JSON-RPC 2.0 payloads within the body-size limit.",
      zh: "在请求体大小限制内发送有效的 UTF-8 JSON-RPC 2.0 载荷。",
      ja: "本文サイズ上限内で有効な UTF-8 JSON-RPC 2.0 ペイロードを送信してください。",
      ko: "본문 크기 제한 내에서 유효한 UTF-8 JSON-RPC 2.0 페이로드를 전송하세요.",
    },
  },
  {
    code: "-32600",
    layer: "json-rpc",
    summary: {
      en: "Invalid Request — malformed JSON-RPC envelope, missing method, or invalid id.",
      zh: "无效请求 —— JSON-RPC 信封格式错误、缺少 method 或 id 非法。",
      ja: "無効なリクエスト — JSON-RPC エンベロープ不正、method 欠落、または id 不正。",
      ko: "잘못된 요청 — JSON-RPC 봉투 형식 오류, method 누락 또는 잘못된 id.",
    },
    recovery: {
      en: 'Include jsonrpc: "2.0", a string method, and a string or integer id.',
      zh: '提供 jsonrpc: "2.0"、字符串 method 以及字符串或整数 id。',
      ja: 'jsonrpc: "2.0"、文字列の method、文字列または整数の id を含めてください。',
      ko: 'jsonrpc: "2.0", 문자열 method, 문자열 또는 정수 id를 포함하세요.',
    },
  },
  {
    code: "-32601",
    layer: "json-rpc",
    summary: {
      en: "Method not found — unsupported MCP JSON-RPC method.",
      zh: "方法不存在 —— 不支持的 MCP JSON-RPC 方法。",
      ja: "メソッド未検出 — 未対応の MCP JSON-RPC メソッドです。",
      ko: "메서드를 찾을 수 없음 — 지원되지 않는 MCP JSON-RPC 메서드입니다.",
    },
    recovery: {
      en: "Use standard MCP methods (initialize, tools/list, tools/call, resources/list, resources/read, prompts/list, prompts/get).",
      zh: "使用标准 MCP 方法（initialize、tools/list、tools/call、resources/list、resources/read、prompts/list、prompts/get）。",
      ja: "標準 MCP メソッド（initialize、tools/list、tools/call、resources/list、resources/read、prompts/list、prompts/get）を使用してください。",
      ko: "표준 MCP 메서드(initialize, tools/list, tools/call, resources/list, resources/read, prompts/list, prompts/get)를 사용하세요.",
    },
  },
  {
    code: "-32602",
    layer: "json-rpc",
    summary: {
      en: "Invalid params — unknown tool/prompt name or arguments failed inputSchema validation.",
      zh: "无效参数 —— 未知的工具/Prompt 名称，或参数未通过 inputSchema 校验。",
      ja: "無効なパラメーター — 未知のツール/プロンプト名、または inputSchema 検証エラー。",
      ko: "잘못된 파라미터 — 알 수 없는 도구/프롬프트 이름이거나 inputSchema 검증에 실패했습니다.",
    },
    recovery: {
      en: "Inspect tools/list or prompts/list for exact names and required inputSchema fields; no operation was submitted.",
      zh: "通过 tools/list 或 prompts/list 检查准确名称和必需的 inputSchema 字段；此次调用未提交任何操作。",
      ja: "tools/list または prompts/list で正確な名前と必須 inputSchema フィールドを確認してください。操作は実行されていません。",
      ko: "tools/list 또는 prompts/list에서 정확한 이름과 필수 inputSchema 필드를 확인하세요. 작업은 실행되지 않았습니다.",
    },
  },
  {
    code: "-32001",
    layer: "json-rpc",
    summary: {
      en: "Unauthorized or permission denied — missing/invalid bearer token or runtime permission.",
      zh: "未授权或权限被拒绝 —— 缺少/无效的 bearer 令牌或运行时权限不足。",
      ja: "認証失敗または権限拒否 — bearer トークン不足/不正、または実行時権限がありません。",
      ko: "인증 실패 또는 권한 거부 — 베어러 토큰 누락/오류 또는 런타임 권한 부족.",
    },
    recovery: {
      en: "Use TurboismMcpBridge (stdio) or attach Authorization: Bearer <token> from mcp.token; verify plugin permission grants.",
      zh: "改用 TurboismMcpBridge（stdio）或附带来自 mcp.token 的 Authorization: Bearer <token>；并确认插件权限授权。",
      ja: "TurboismMcpBridge（stdio）を使用するか、mcp.token の Authorization: Bearer <token> を付与し、プラグイン権限を確認してください。",
      ko: "TurboismMcpBridge(stdio)를 사용하거나 mcp.token의 Authorization: Bearer <token>을 첨부하고 플러그인 권한을 확인하세요.",
    },
  },
  {
    code: "-32002",
    layer: "resource",
    summary: {
      en: "Resource not found — URI does not match any registered resource or template.",
      zh: "资源未找到 —— URI 未匹配任何已注册的资源或资源模板。",
      ja: "リソース未検出 — URI が登録済みリソースまたはテンプレートに一致しません。",
      ko: "리소스를 찾을 수 없음 — URI가 등록된 리소스 또는 템플릿과 일치하지 않습니다.",
    },
    recovery: {
      en: "Call resources/list and resources/templates/list; percent-encode template segments such as parameterId.",
      zh: "调用 resources/list 与 resources/templates/list；对 parameterId 等模板段进行百分号编码。",
      ja: "resources/list と resources/templates/list を確認し、parameterId などのテンプレートセグメントをパーセントエンコードしてください。",
      ko: "resources/list와 resources/templates/list를 확인하고 parameterId 등 템플릿 세그먼트를 퍼센트 인코딩하세요.",
    },
  },
  {
    code: "-32003",
    layer: "resource",
    summary: {
      en: "Unsupported capability — host Cubism version or active session does not admit this capability.",
      zh: "不支持的能力 —— 当前 Cubism 宿主版本或会话未准入该能力。",
      ja: "未対応ケイパビリティ — 現在の Cubism ホストバージョンまたはセッションで許可されていません。",
      ko: "지원되지 않는 기능 — 현재 Cubism 호스트 버전 또는 세션에서 허용되지 않습니다.",
    },
    recovery: {
      en: "Read turboism.capabilities.read and turboism://environment/cubism-core to check exact version admission.",
      zh: "读取 turboism.capabilities.read 与 turboism://environment/cubism-core 检查精确版本准入状态。",
      ja: "turboism.capabilities.read と turboism://environment/cubism-core で正確なバージョン許可状態を確認してください。",
      ko: "turboism.capabilities.read와 turboism://environment/cubism-core에서 정확한 버전 허용 상태를 확인하세요.",
    },
  },
  {
    code: "-32004",
    layer: "resource",
    summary: {
      en: "Timeout — host EDT or asynchronous operation exceeded its deadline.",
      zh: "超时 —— 宿主 EDT 或异步操作超出执行时限。",
      ja: "タイムアウト — ホスト EDT または非同期処理が制限時間を超過しました。",
      ko: "시간 초과 — 호스트 EDT 또는 비동기 작업이 제한 시간을 초과했습니다.",
    },
    recovery: {
      en: "Check whether Cubism Editor has an open modal dialog, reduce batch size, and re-read state before retrying.",
      zh: "检查 Cubism Editor 是否打开了模态对话框，缩小批处理规模，并在重试前重新读取状态。",
      ja: "Cubism Editor にモーダルダイアログが開いていないか確認し、バッチ規模を小さくして状態を再取得してから再試行してください。",
      ko: "Cubism Editor에 모달 대화 상자가 열려 있는지 확인하고 배치 크기를 줄인 뒤 상태를 다시 읽고 재시도하세요.",
    },
  },
  {
    code: "-32800",
    layer: "json-rpc",
    summary: {
      en: "Request cancelled — client cancelled the in-flight request via notifications/cancelled.",
      zh: "请求已取消 —— 客户端通过 notifications/cancelled 取消了进行中的请求。",
      ja: "リクエストキャンセル — notifications/cancelled により進行中のリクエストが中断されました。",
      ko: "요청 취소됨 — 클라이언트가 notifications/cancelled로 진행 중인 요청을 취소했습니다.",
    },
    recovery: {
      en: "Re-read document/history state before issuing follow-up writes to confirm whether native state changed.",
      zh: "在发起后续写入前重新读取文档和历史状态，确认原生状态是否已发生变化。",
      ja: "後続の書き込みを行う前にドキュメント/履歴状態を再取得し、ネイティブ状態の変化有無を確認してください。",
      ko: "후속 쓰기를 수행하기 전에 문서/히스토리 상태를 다시 읽어 네이티브 상태 변경 여부를 확인하세요.",
    },
  },
  {
    code: "STALE_STATE",
    layer: "tool",
    summary: {
      en: "CAS guard mismatch — documentId, modelId, historyGeneration, or historyRevision changed since the last read.",
      zh: "状态过期（CAS 不匹配）—— 上次读取后 documentId、modelId、historyGeneration 或 historyRevision 已变化。",
      ja: "状態不一致（CAS エラー）— 前回読み取り以降に documentId・modelId・historyGeneration・historyRevision が変化しました。",
      ko: "상태 불일치(CAS 오류) — 마지막 읽기 이후 documentId, modelId, historyGeneration 또는 historyRevision이 변경되었습니다.",
    },
    recovery: {
      en: "Re-read the relevant resource or read tool to obtain fresh state, recompute edits, and retry with the new expectedState.",
      zh: "重新调用对应资源或读取工具获取最新 state，重新计算修改后携带新的 expectedState 重试。",
      ja: "該当リソースまたは読み取りツールを再呼び出しして最新の state を取得し、新しい expectedState で再試行してください。",
      ko: "해당 리소스나 읽기 도구를 다시 호출해 최신 state를 얻고 새 expectedState로 재시도하세요.",
    },
  },
  {
    code: "INVALID_ARGUMENT",
    layer: "tool",
    summary: {
      en: "Semantic argument validation failed (e.g. out-of-range value, missing confirmDelete, or invalid target ID).",
      zh: "语义参数校验失败（例如数值越界、缺少 confirmDelete 或目标 ID 无效）。",
      ja: "意味的な引数検証に失敗しました（範囲外の値、confirmDelete 欠落、無効なターゲット ID など）。",
      ko: "의미적 인수 검증에 실패했습니다(범위 초과 값, confirmDelete 누락, 잘못된 대상 ID 등).",
    },
    recovery: {
      en: "Correct the field reported in error.message and re-validate against the current model snapshot.",
      zh: "根据 error.message 报告的字段修正参数，并对照当前模型快照重新校验。",
      ja: "error.message に示されたフィールドを修正し、現在のモデルスナップショットと照合して再実行してください。",
      ko: "error.message에 보고된 필드를 수정하고 현재 모델 스냅샷과 대조해 다시 시도하세요.",
    },
  },
  {
    code: "PERMISSION_DENIED",
    layer: "tool",
    summary: {
      en: "Active session policy or host runtime permission blocked the requested tool or file grant.",
      zh: "当前会话策略或宿主运行时权限阻止了该工具调用或文件授权。",
      ja: "現在のセッションポリシーまたはホスト実行時権限によりツールまたはファイル許可が拒否されました。",
      ko: "현재 세션 정책 또는 호스트 런타임 권한이 요청된 도구 또는 파일 권한을 차단했습니다.",
    },
    recovery: {
      en: "Check ACP Read/Write mode, bearer token authentication, or request an explicit user file grant via turboism.files.request_grant.",
      zh: "检查 ACP Read/Write 模式、bearer 令牌认证，或通过 turboism.files.request_grant 请求显式用户文件授权。",
      ja: "ACP の Read/Write モードや bearer 認証を確認するか、turboism.files.request_grant で明示的なファイル許可を取得してください。",
      ko: "ACP Read/Write 모드, 베어러 토큰 인증을 확인하거나 turboism.files.request_grant로 명시적 파일 권한을 요청하세요.",
    },
  },
  {
    code: "UNAVAILABLE",
    layer: "tool",
    summary: {
      en: "Host capability, active document/model, or undo history is currently unavailable.",
      zh: "宿主能力、当前活动文档/模型或撤销历史当前不可用。",
      ja: "ホスト機能、アクティブなドキュメント/モデル、または Undo 履歴が現在利用できません。",
      ko: "호스트 기능, 활성 문서/모델 또는 실행 취소 히스토리를 현재 사용할 수 없습니다.",
    },
    recovery: {
      en: "Ensure a Cubism document/model is open and check turboism://active/document and turboism://environment/diagnostics; do not treat as empty success.",
      zh: "确认已在 Cubism 中打开文档/模型并检查 turboism://active/document 与 turboism://environment/diagnostics；切勿将其视为空结果成功。",
      ja: "Cubism でドキュメント/モデルが開いていることを確認し、turboism://active/document と turboism://environment/diagnostics を参照してください。",
      ko: "Cubism에서 문서/모델이 열려 있는지 확인하고 turboism://active/document 및 turboism://environment/diagnostics를 점검하세요.",
    },
  },
  {
    code: "NO_ACTIVE_MODEL",
    layer: "tool",
    summary: {
      en: "The active Cubism Editor tab is not a modeling (.cmo3) document.",
      zh: "当前活动的 Cubism Editor 标签页不是建模（.cmo3）文档。",
      ja: "現在アクティブな Cubism Editor タブがモデリング（.cmo3）ドキュメントではありません。",
      ko: "현재 활성화된 Cubism Editor 탭이 모델링(.cmo3) 문서가 아닙니다.",
    },
    recovery: {
      en: "Open or activate a .cmo3 model document before calling model-authoring tools.",
      zh: "在调用模型编辑工具前，先打开或激活一个 .cmo3 模型文档。",
      ja: "モデル編集ツールを呼び出す前に .cmo3 モデルドキュメントを開くかアクティブにしてください。",
      ko: "모델 편집 도구를 호출하기 전에 .cmo3 모델 문서를 열거나 활성화하세요.",
    },
  },
  {
    code: "OUTCOME_UNKNOWN",
    layer: "tool",
    summary: {
      en: "A write was submitted but transport/timeout interrupted confirmation before the final receipt arrived.",
      zh: "写入已提交，但在收到最终回执前因传输中断或超时导致结果未知。",
      ja: "書き込みは送信されましたが、最終応答を受信する前に通信中断またはタイムアウトが発生しました。",
      ko: "쓰기가 제출되었으나 최종 응답을 받기 전에 전송 중단 또는 시간 초과가 발생했습니다.",
    },
    recovery: {
      en: "Re-read document and history state or replay with the same idempotency/operationId when retryWithSameId is indicated; do not blindly issue a duplicate mutation.",
      zh: "重新读取文档与历史状态，或在提示 retryWithSameId 时使用相同幂等 operationId 重放；切勿盲目重复提交写入。",
      ja: "ドキュメントと履歴を再取得するか、retryWithSameId 指定時は同一 operationId で再送してください。重複書き込みを行わないでください。",
      ko: "문서 및 히스토리 상태를 다시 읽거나 retryWithSameId가 표시된 경우 동일한 operationId로 재전송하세요. 중복 쓰기를 임의로 반복하지 마세요.",
    },
  },
  {
    code: "BUDGET_EXCEEDED",
    layer: "tool",
    summary: {
      en: "Request exceeded item, vertex, frame, image byte, or time budget limits.",
      zh: "请求超出条目数、顶点数、帧数、图像字节或时间预算限制。",
      ja: "リクエストが項目数・頂点数・フレーム数・画像バイト数または時間予算の上限を超過しました。",
      ko: "요청이 항목 수, 정점 수, 프레임 수, 이미지 바이트 또는 시간 예산 한도를 초과했습니다.",
    },
    recovery: {
      en: "Paginate reads with page/pageSize or split large writes into smaller bounded batches.",
      zh: "使用 page/pageSize 分页读取，或将大型写入拆分为更小的受限批次。",
      ja: "page/pageSize でページングするか、大きな書き込みを小さなバッチに分割してください。",
      ko: "page/pageSize로 페이지네이션하거나 대용량 쓰기를 더 작은 배치로 분할하세요.",
    },
  },
  {
    code: "INTERNAL_OUTPUT_INVALID",
    layer: "tool",
    summary: {
      en: "Server fail-closed contract guard rejected a tool output that did not satisfy its declared outputSchema.",
      zh: "服务端 fail-closed 契约守卫拦截了不符合声明 outputSchema 的工具输出。",
      ja: "サーバーの fail-closed 契約ガードが outputSchema に違反するツール出力を拒否しました。",
      ko: "서버의 fail-closed 계약 가드가 선언된 outputSchema를 위반한 도구 출력을 차단했습니다.",
    },
    recovery: {
      en: "Capture error.details and report a bug against the installed Turboism MCP Server plugin version.",
      zh: "保存 error.details 并针对已安装的 Turboism MCP Server 插件版本提交问题反馈。",
      ja: "error.details を記録し、インストール済みの Turboism MCP Server プラグインバージョンに対する不具合として報告してください。",
      ko: "error.details를 기록하고 설치된 Turboism MCP Server 플러그인 버전에 대한 이슈로 보고하세요.",
    },
  },
];

function gitShow(sourceRoot, ref, filePath) {
  return execFileSync("git", ["-C", sourceRoot, "show", `${ref}:${filePath}`], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
}

function tryGitShow(sourceRoot, ref, filePath) {
  try {
    return execFileSync("git", ["-C", sourceRoot, "show", `${ref}:${filePath}`], {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

function resolveRefCommit(sourceRoot, ref) {
  if (!ref || ref === "HEAD") {
    return readGitCommit(sourceRoot);
  }
  const full = execFileSync("git", ["-C", sourceRoot, "rev-parse", `${ref}^{commit}`], {
    encoding: "utf8",
  }).trim();
  return {
    full,
    short: full.slice(0, 9),
  };
}

export function slugifyAnchor(raw) {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/^turboism:\/\//, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function extractDomainFromToolName(toolName) {
  if (typeof toolName !== "string" || !toolName.startsWith("turboism.")) {
    return "general";
  }
  const rest = toolName.slice("turboism.".length);
  const firstDot = rest.indexOf(".");
  return firstDot === -1 ? rest : rest.slice(0, firstDot);
}

export function extractDomainFromResourceUri(uri) {
  if (typeof uri !== "string" || !uri.startsWith("turboism://")) {
    return "general";
  }
  const rest = uri.slice("turboism://".length);
  const firstSlash = rest.indexOf("/");
  return firstSlash === -1 ? rest : rest.slice(0, firstSlash);
}

function getDomainLabel(domainId) {
  if (DOMAIN_LABELS[domainId]) {
    return DOMAIN_LABELS[domainId];
  }
  const formatted = domainId
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
  return { en: formatted, zh: formatted, ja: formatted, ko: formatted };
}

function parseFrontmatterField(markdown, key) {
  const match = markdown.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

function slicePublicCatalogSection(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let startIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^##\s+.*MCP/i.test(trimmed)) {
      startIndex = i;
      break;
    }
  }
  if (startIndex === -1) {
    return markdown;
  }
  let endIndex = lines.length;
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i].trim())) {
      endIndex = i;
      break;
    }
  }
  return lines.slice(startIndex, endIndex).join("\n");
}

function parseTableRows(markdown, pattern) {
  const rows = [];
  const seen = new Set();
  for (const line of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const match = line.match(pattern);
    if (!match) continue;
    const key = match[1].trim();
    const desc = match[2].trim();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, desc });
  }
  return rows;
}

function parseBulletItems(markdown, headingPattern, itemPattern) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inSection = false;
  const items = [];
  for (const line of lines) {
    if (headingPattern.test(line.trim())) {
      inSection = true;
      continue;
    }
    if (inSection && /^#{1,3}\s+/.test(line.trim())) {
      break;
    }
    if (!inSection) continue;
    const match = line.match(itemPattern);
    if (match) {
      items.push(match[1].trim());
    }
  }
  return items;
}

function unescapeJavaString(raw) {
  return raw
    .replace(/\\"/g, '"')
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\\\/g, "\\");
}

function evaluateJavaStringExpr(expr) {
  const parts = [];
  for (const match of expr.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
    parts.push(unescapeJavaString(match[1]));
  }
  return parts.join("");
}

function parsePromptsFromJava(javaSource) {
  const prompts = [];
  if (!javaSource) return prompts;
  const promptCallRe =
    /prompt\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*((?:"(?:[^"\\]|\\.)*"\s*\+?\s*)+),/g;
  for (const match of javaSource.matchAll(promptCallRe)) {
    const name = match[1].trim();
    const title = match[2].trim();
    const description = evaluateJavaStringExpr(match[3]).replace(/\s+/g, " ").trim();
    prompts.push({
      name,
      title,
      anchor: `mcp-prompt-${slugifyAnchor(name)}`,
      description,
      arguments: [],
    });
  }
  return prompts;
}

function inferToolEffect(toolName, descriptionEn, javaEffects) {
  if (toolName.startsWith("turboism.transaction.")) return "TRANSACTION_CONTROL";
  if (toolName === "turboism.history.undo" || toolName === "turboism.history.redo") {
    return "HISTORY_CONTROL";
  }
  if (javaEffects.has(toolName)) {
    return javaEffects.get(toolName);
  }
  if (
    toolName.startsWith("turboism.files.") ||
    toolName.startsWith("turboism.export.") ||
    toolName.startsWith("turboism.editor_commands.") ||
    toolName.includes(".open") ||
    toolName.includes(".save") ||
    toolName.includes(".export") ||
    toolName.includes(".import") ||
    toolName.includes(".activate") ||
    toolName.includes(".close") ||
    toolName.includes(".window") ||
    toolName.includes(".playback") ||
    toolName.includes(".psd.")
  ) {
    if (
      toolName.endsWith(".read") ||
      toolName.endsWith(".status") ||
      toolName.endsWith(".result") ||
      toolName.endsWith(".plan") ||
      toolName.endsWith(".inspect") ||
      toolName.endsWith(".wait_ready") ||
      toolName.includes("inspect_") ||
      toolName.includes("grant_status")
    ) {
      return "READ";
    }
    return "EXTERNAL_SIDE_EFFECT";
  }
  if (
    toolName.endsWith(".read") ||
    toolName.endsWith(".inspect") ||
    toolName.endsWith(".plan") ||
    toolName.endsWith(".preview") ||
    toolName.endsWith(".state") ||
    toolName.endsWith(".capture") ||
    toolName.endsWith(".pose_grid") ||
    toolName.endsWith(".interpolation") ||
    toolName.endsWith(".result") ||
    toolName.endsWith(".status") ||
    toolName.endsWith(".check") ||
    toolName.endsWith(".analyze") ||
    toolName.endsWith(".compare") ||
    toolName.endsWith(".match_parts") ||
    toolName.endsWith(".evaluate") ||
    toolName.endsWith(".trace") ||
    toolName.endsWith(".simulate") ||
    toolName.endsWith(".mirror.warp") ||
    /\b(?:read|reads|list|lists|inspect|inspects|query|queries|poll|check|evaluate|trace|capture|render|compute|computes|compare|analyze)\b/i.test(
      descriptionEn.split(".")[0] ?? "",
    )
  ) {
    return "READ";
  }
  return "UNDOABLE_WRITE";
}

function extractJavaToolEffects(sourceRoot, ref) {
  const effects = new Map();
  let files = [];
  try {
    files = execFileSync(
      "git",
      ["-C", sourceRoot, "ls-tree", "-r", "--name-only", ref, "plugins/mcp/src/main/java"],
      { encoding: "utf8" },
    )
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.endsWith(".java"));
  } catch {
    return effects;
  }

  for (const relPath of files) {
    const content = tryGitShow(sourceRoot, ref, relPath);
    if (!content || !content.includes("McpOperationEffect.")) continue;

    // Match tool name string near McpOperationEffect.<EFFECT> within a ~500-char registration window
    const toolMatches = [...content.matchAll(/"(turboism\.[a-z0-9_]+(?:\.[a-z0-9_]+)+)"/g)];
    for (const m of toolMatches) {
      const toolName = m[1];
      if (effects.has(toolName)) continue;
      const windowStart = m.index;
      const windowEnd = Math.min(content.length, m.index + 500);
      const slice = content.slice(windowStart, windowEnd);
      const effMatch = slice.match(
        /McpOperationEffect\.(READ|UNDOABLE_WRITE|HISTORY_CONTROL|EXTERNAL_SIDE_EFFECT|TRANSACTION_CONTROL)/,
      );
      if (effMatch) {
        effects.set(toolName, effMatch[1]);
      }
    }
  }
  return effects;
}

function buildSchemaSummaries(toolName, effect, descriptionEn) {
  const readOnly = effect === "READ";
  const hasExpectedState =
    /expectedState|CAS/i.test(descriptionEn) ||
    (!readOnly &&
      (toolName.endsWith(".write") ||
        toolName.endsWith(".apply") ||
        toolName.endsWith(".update_definition")));
  const isPaginated = /paged|bounded|pagination/i.test(descriptionEn) || toolName.endsWith(".read");

  const inputParts = [];
  if (hasExpectedState) {
    inputParts.push("expectedState (CAS guard)");
  }
  if (isPaginated && readOnly) {
    inputParts.push("optional filter / pagination");
  }
  if (/confirmDelete/i.test(descriptionEn)) {
    inputParts.push("confirmDelete: true for deletions");
  }
  if (/grant/i.test(descriptionEn) && !toolName.endsWith(".request_grant")) {
    inputParts.push("authorized file grantId");
  }

  const inputSummary =
    inputParts.length > 0
      ? `JSON object (${inputParts.join("; ")})`
      : readOnly
        ? "JSON object (optional query/target selectors)"
        : "JSON object (typed operation payload)";

  const outputSummary = readOnly
    ? "Structured JSON envelope { ok, ... } (with state token where applicable)"
    : "Structured JSON envelope { ok, state / postState, receipt / error }";

  return { inputSummary, outputSummary };
}

export function buildMcpCatalogFromGitRef({
  sourceRoot,
  ref,
  gitRef = ref,
  sourceRef = ref,
  channel,
  releaseVersion,
}) {
  const canonicalSourceRef = assertCanonicalSourceRef(sourceRef, "sourceRef");
  const readRef = String(gitRef ?? canonicalSourceRef).trim();
  if (!readRef) {
    throw new Error(`Missing Git read ref for MCP catalog (${channel}).`);
  }
  const commit = resolveRefCommit(sourceRoot, readRef);
  const readmeEn = gitShow(sourceRoot, readRef, "plugins/mcp/README.md");
  const readmeZh = tryGitShow(sourceRoot, readRef, "plugins/mcp/README_zh.md") ?? readmeEn;
  const readmeJa = tryGitShow(sourceRoot, readRef, "plugins/mcp/README_ja.md") ?? readmeEn;
  const readmeKo = tryGitShow(sourceRoot, readRef, "plugins/mcp/README_ko.md") ?? readmeEn;

  const pluginVersion = parseFrontmatterField(readmeEn, "version");
  const toolRowRe = /^\|\s*`(turboism\.[a-z0-9_.]+)`\s*\|\s*(.+?)\s*\|$/;
  const resourceRowRe = /^\|\s*`(turboism:\/\/[^`]+)`\s*\|\s*(.+?)\s*\|$/;

  const catalogEn = slicePublicCatalogSection(readmeEn);
  const catalogZh = slicePublicCatalogSection(readmeZh);
  const catalogJa = slicePublicCatalogSection(readmeJa);
  const catalogKo = slicePublicCatalogSection(readmeKo);

  const enTools = parseTableRows(catalogEn, toolRowRe);
  const zhToolMap = new Map(parseTableRows(catalogZh, toolRowRe).map((r) => [r.key, r.desc]));
  const jaToolMap = new Map(parseTableRows(catalogJa, toolRowRe).map((r) => [r.key, r.desc]));
  const koToolMap = new Map(parseTableRows(catalogKo, toolRowRe).map((r) => [r.key, r.desc]));

  if (enTools.length === 0) {
    throw new Error(`No MCP tools parsed from ${readRef}:plugins/mcp/README.md`);
  }

  const javaEffects = extractJavaToolEffects(sourceRoot, readRef);

  const tools = enTools.map(({ key: name, desc: descEn }) => {
    const domain = extractDomainFromToolName(name);
    const effect = inferToolEffect(name, descEn, javaEffects);
    const readOnly = effect === "READ";
    const transactionEligible =
      /transactionEligible:\s*true/i.test(descEn) ||
      (effect === "UNDOABLE_WRITE" &&
        !/transactionEligible:\s*false/i.test(descEn) &&
        !name.endsWith(".apply"));
    const { inputSummary, outputSummary } = buildSchemaSummaries(name, effect, descEn);

    return {
      name,
      domain,
      anchor: `mcp-tool-${slugifyAnchor(name)}`,
      effect,
      readOnly,
      transactionEligible,
      description: {
        en: descEn,
        zh: zhToolMap.get(name) ?? descEn,
        ja: jaToolMap.get(name) ?? descEn,
        ko: koToolMap.get(name) ?? descEn,
      },
      inputSummary,
      outputSummary,
    };
  });

  const enResources = parseTableRows(readmeEn, resourceRowRe);
  const zhResMap = new Map(parseTableRows(readmeZh, resourceRowRe).map((r) => [r.key, r.desc]));
  const jaResMap = new Map(parseTableRows(readmeJa, resourceRowRe).map((r) => [r.key, r.desc]));
  const koResMap = new Map(parseTableRows(readmeKo, resourceRowRe).map((r) => [r.key, r.desc]));

  const resources = enResources.map(({ key: uri, desc: descEn }) => {
    const isMarkdown = uri.startsWith("turboism://guides/") || /text\/markdown/i.test(descEn);
    return {
      uri,
      kind: "resource",
      domain: extractDomainFromResourceUri(uri),
      anchor: `mcp-resource-${slugifyAnchor(uri)}`,
      mimeType: isMarkdown ? "text/markdown" : "application/json",
      description: {
        en: descEn,
        zh: zhResMap.get(uri) ?? descEn,
        ja: jaResMap.get(uri) ?? descEn,
        ko: koResMap.get(uri) ?? descEn,
      },
    };
  });

  const templateUris = parseBulletItems(
    readmeEn,
    /^###\s+Resource templates$/i,
    /^-\s+`(turboism:\/\/[^`]+)`/,
  );
  const templateDescByUri = {
    "turboism://active/model/parameters/{parameterId}": {
      en: "Actual state for one active-model parameter (percent-encode parameterId as a single URI segment).",
      zh: "单个活动模型参数的实际状态（将 parameterId 作为单个 URI 段进行百分号编码）。",
      ja: "アクティブモデルの単一パラメーターの現在の状態（parameterId を単一 URI セグメントとしてパーセントエンコード）。",
      ko: "활성 모델의 단일 파라미터 실제 상태(parameterId를 단일 URI 세그먼트로 퍼센트 인코딩).",
    },
    "turboism://active/model/parameters/{parameterId}/bindings": {
      en: "Actual binding state for one active-model parameter (percent-encode parameterId as a single URI segment).",
      zh: "单个活动模型参数的实际绑定状态（将 parameterId 作为单个 URI 段进行百分号编码）。",
      ja: "アクティブモデルの単一パラメーターのバインディング状態（parameterId を単一 URI セグメントとしてパーセントエンコード）。",
      ko: "활성 모델의 단일 파라미터 바인딩 상태(parameterId를 단일 URI 세그먼트로 퍼센트 인코딩).",
    },
  };

  for (const uri of templateUris) {
    const fallbackDesc = {
      en: `Parameterized MCP resource template (${uri}).`,
      zh: `参数化 MCP 资源模板（${uri}）。`,
      ja: `パラメーター化 MCP リソーステンプレート（${uri}）。`,
      ko: `파라미터화된 MCP 리소스 템플릿(${uri}).`,
    };
    resources.push({
      uri,
      kind: "template",
      domain: extractDomainFromResourceUri(uri),
      anchor: `mcp-resource-${slugifyAnchor(uri)}`,
      mimeType: "application/json",
      description: templateDescByUri[uri] ?? fallbackDesc,
    });
  }

  const promptJava =
    tryGitShow(
      sourceRoot,
      readRef,
      "plugins/mcp/src/main/java/dev/turboism/plugin/mcp/domain/common/McpPromptCatalog.java",
    ) ??
    tryGitShow(
      sourceRoot,
      readRef,
      "plugins/mcp/src/main/java/dev/turboism/plugin/mcp/McpPromptCatalog.java",
    );
  const prompts = parsePromptsFromJava(promptJava);

  const domainCounts = new Map();
  for (const tool of tools) {
    domainCounts.set(tool.domain, (domainCounts.get(tool.domain) ?? 0) + 1);
  }
  const domains = [...domainCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, toolCount]) => ({
      id,
      anchor: `mcp-domain-${slugifyAnchor(id)}`,
      label: getDomainLabel(id),
      toolCount,
    }));

  const errorCodes = STRUCTURED_ERROR_CODES.map((entry) => ({
    ...entry,
    anchor: `mcp-error-${slugifyAnchor(entry.code)}`,
  }));

  const staticResourcesCount = resources.filter((r) => r.kind === "resource").length;
  const templatesCount = resources.filter((r) => r.kind === "template").length;

  return {
    format: MCP_CATALOG_FORMAT,
    channel,
    version: releaseVersion,
    pluginVersion,
    protocolVersion: MCP_PROTOCOL_VERSION,
    sourceRef: canonicalSourceRef,
    sourceCommit: commit.short,
    sourceCommitFull: commit.full,
    counts: {
      tools: tools.length,
      resources: staticResourcesCount,
      templates: templatesCount,
      prompts: prompts.length,
      domains: domains.length,
      errorCodes: errorCodes.length,
    },
    domains,
    tools,
    resources,
    prompts,
    errorCodes,
  };
}

export function parseCliArgs(argv) {
  const args = {
    sourceRoot: undefined,
    stableRef: undefined,
    betaRef: undefined,
    gitRef: undefined,
    output: undefined,
    channel: "all",
    check: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--check") {
      args.check = true;
    } else if (token.startsWith("--source-root=")) {
      args.sourceRoot = parseRequiredOptionValue(token, "--source-root");
    } else if (token === "--source-root") {
      const value = argv[i + 1]?.trim();
      if (!value || value.startsWith("--")) {
        throw new Error("--source-root requires a non-empty value.");
      }
      args.sourceRoot = value;
      i += 1;
    } else if (token.startsWith("--stable-ref=")) {
      args.stableRef = parseRequiredOptionValue(token, "--stable-ref");
    } else if (token.startsWith("--beta-ref=")) {
      args.betaRef = parseRequiredOptionValue(token, "--beta-ref");
    } else if (token.startsWith("--git-ref=")) {
      args.gitRef = parseRequiredOptionValue(token, "--git-ref");
    } else if (token.startsWith("--output=")) {
      args.output = resolve(parseRequiredOptionValue(token, "--output"));
    } else if (token.startsWith("--channel=")) {
      args.channel = parseRequiredOptionValue(token, "--channel");
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }
  if (!["all", "stable", "beta"].includes(args.channel)) {
    throw new Error(`Invalid --channel value "${args.channel}". Expected stable, beta, or all.`);
  }
  if (args.channel === "all" && args.gitRef) {
    throw new Error("--git-ref can only be used with a single --channel=stable or --channel=beta.");
  }
  if (args.channel === "all" && args.output) {
    throw new Error("--output can only be used with a single --channel=stable or --channel=beta.");
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseCliArgs(argv);
  const manifest = JSON.parse(readFileSync(join(DOCS_ROOT, "docs-channels.json"), "utf8"));
  const stableVersion = manifest.channels.stable.version;
  const betaVersion = manifest.channels.beta.version;
  const stableRef = assertCanonicalSourceRef(args.stableRef ?? `v${stableVersion}`, "--stable-ref");
  const betaRef = assertCanonicalSourceRef(args.betaRef ?? `v${betaVersion}`, "--beta-ref");

  const sourceRoot = resolveTurboismSourceRoot({
    sourceArgument: args.sourceRoot,
    docsRoot: DOCS_ROOT,
    isValidRoot: isUsableGitSourceRoot,
    notFoundMessage:
      "Could not locate turboism/Turboism Git repository. Pass --source-root=<path> or set TURBOISM_SOURCE_ROOT.",
  });
  if (!sourceRoot || !existsSync(sourceRoot)) {
    throw new Error(
      "Could not locate turboism/Turboism checkout. Pass --source-root=<path> or set TURBOISM_SOURCE_ROOT.",
    );
  }

  const targets = [];
  if (args.channel === "all" || args.channel === "stable") {
    targets.push({
      channel: "stable",
      sourceRef: stableRef,
      gitRef: args.gitRef ?? stableRef,
      releaseVersion: stableVersion,
      outputPath: args.output ?? DEFAULT_STABLE_OUTPUT,
    });
  }
  if (args.channel === "all" || args.channel === "beta") {
    targets.push({
      channel: "beta",
      sourceRef: betaRef,
      gitRef: args.gitRef ?? betaRef,
      releaseVersion: betaVersion,
      outputPath: args.output ?? DEFAULT_BETA_OUTPUT,
    });
  }

  for (const target of targets) {
    const payload = buildMcpCatalogFromGitRef({
      sourceRoot,
      gitRef: target.gitRef,
      sourceRef: target.sourceRef,
      channel: target.channel,
      releaseVersion: target.releaseVersion,
    });
    writeOrCheckJsonArtifact({
      outputPath: target.outputPath,
      data: payload,
      check: args.check,
      artifactLabel: `MCP catalog (${target.channel})`,
      syncCommand: "npm run sync:mcp-catalog",
    });
    const refSummary =
      target.gitRef === target.sourceRef
        ? target.sourceRef
        : `${target.sourceRef} via ${target.gitRef}`;
    console.log(
      `${args.check ? "Verified" : "Synced"} MCP catalog (${target.channel} ${refSummary}): ` +
        `${payload.counts.tools} tools, ${payload.counts.resources} resources, ` +
        `${payload.counts.templates} templates, ${payload.counts.prompts} prompts -> ${target.outputPath}`,
    );
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
