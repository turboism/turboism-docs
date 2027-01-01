import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  DIRECTORY_CONTRACT_FORMAT,
  buildDirectoryContractData,
  parseAuthorProfileConstants,
  parseJavaBytecodeRules,
  parsePermissionIds,
  parsePythonAstRules,
  parseReservedRouteSlugs,
  resolveDirectorySourceRoot,
} from "../scripts/sync-directory-contract.mjs";
import { checkBetaPublishDocs, checkStablePublishDocs } from "../scripts/docs-guards.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const SYNC_SCRIPT = join(REPO_ROOT, "scripts", "sync-directory-contract.mjs");

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "turboism-directory-contract-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const SAMPLE_PERMISSION_IDS = `# Canonical permission IDs
turboism.action.register
turboism.file.read
turboism.file.write
turboism.host.unsafe
`;

const SAMPLE_PYTHON_AST_RULES = JSON.stringify(
  {
    format: "turboism.python.ast-rules",
    schemaVersion: 1,
    quotas: {
      maxPythonFileBytes: 2097152,
      maxTotalPythonBytes: 16777216,
      maxPythonFiles: 512,
      maxVendoredPythonFiles: 1024,
      maxTotalVendoredPythonBytes: 33554432,
      maxAstDepth: 128,
      defaultVendorDir: "vendor",
      pythonSourceExtensions: [".py", ".pyw"],
    },
    rules: {
      sensitiveDunderAttrs: [
        "__class__",
        "__mro__",
        "__base__",
        "__bases__",
        "__subclasses__",
        "__globals__",
        "__builtins__",
        "__import__",
        "__loader__",
        "__spec__",
        "__code__",
        "__closure__",
        "__getattribute__",
        "__dict__",
      ],
      namespaceReflectionBuiltins: ["vars", "globals", "locals"],
      allowedPep263Encodings: ["utf-8", "utf8", "utf-8-sig", "utf8-sig"],
      filesystemModules: [
        "codecs",
        "fileinput",
        "tarfile",
        "zipfile",
        "gzip",
        "bz2",
        "lzma",
        "shelve",
        "dbm",
        "sqlite3",
      ],
      processModules: ["subprocess", "asyncio.subprocess", "multiprocessing", "_winapi"],
      osLikeModules: ["os", "posix", "nt"],
      ioLikeModules: ["io", "_io"],
      partialSensitiveModules: ["os", "io", "shutil", "tempfile", "asyncio", "sys", "operator"],
      ioOpenAttrs: ["open", "FileIO", "open_code"],
      asyncioProcessAttrs: ["create_subprocess_shell", "create_subprocess_exec"],
      asyncioNetworkAttrs: ["start_server", "open_connection", "create_connection"],
      sysDynamicAttrs: ["modules"],
      operatorDynamicAttrs: ["attrgetter"],
      tempfileWriteAttrs: ["TemporaryFile", "NamedTemporaryFile", "mkstemp"],
      osProcessAttrs: ["system", "popen", "startfile"],
      osWriteAttrs: ["remove", "unlink", "mkdir", "open"],
      osReadAttrs: ["listdir", "scandir", "walk"],
      shutilWriteAttrs: ["rmtree", "copy", "move"],
      networkModules: ["socket", "http.client", "urllib.request", "webbrowser"],
      nativeUnsafeModules: ["ctypes", "_ctypes", "cffi", "mmap"],
      dynamicModules: ["importlib", "runpy", "pickle", "timeit", "code", "pdb"],
      dynamicBuiltins: ["eval", "exec", "compile", "__import__"],
      reflectionBuiltins: ["getattr", "setattr", "delattr"],
      extraSensitiveBuiltins: ["open", "__builtins__", "globals", "locals", "vars"],
      sensitiveWildcardExtraModules: ["shutil", "tempfile", "asyncio", "sys", "operator"],
      pathlibReadMethods: ["read_text", "read_bytes", "open", "iterdir", "glob", "rglob"],
      pathlibWriteMethods: ["write_text", "write_bytes", "unlink", "mkdir"],
      maxAliasPasses: 8,
      maxAliasHops: 16,
    },
  },
  null,
  2,
);

const SAMPLE_PYTHON_AST_SCAN = `
if (method === "open") {
  const perms = args
    ? resolveOpenPermissions(args, { modeArgIndex: 0 })
    : [PERMISSION_FILE_READ, PERMISSION_FILE_WRITE];
  addFinding(CAPABILITY_CATEGORIES.FILESYSTEM_IO, "pathlib.Path.open", perms);
  return;
}
`;

const SAMPLE_OWNERSHIP = `
export const RESERVED_ROUTE_SLUGS = Object.freeze([
  "submit",
  "dashboard",
  "publishers",
  "api",
  "admin",
  "auth",
  "login",
  "logout",
  "not-found",
  "sitemap.xml",
  "robots.txt",
]);
`;

const SAMPLE_PROFILE_CONSTANTS = `
export const MAX_NICKNAME_LENGTH = 60;
export const MAX_WEBSITE_LENGTH = 200;
export const MAX_EMAIL_LENGTH = 120;
`;

const SAMPLE_BYTECODE_SCAN = `
const CAPABILITY_RULES = Object.freeze([
  {
    category: CAPABILITY_CATEGORIES.PROCESS_EXECUTION,
    matchType: "exact",
    owner: "java/awt/Desktop",
    methods: DESKTOP_PROCESS_METHODS,
    permissions: Object.freeze([PERMISSION_PROCESS_RUN]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "javax/net/SocketFactory",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "javax/net/ServerSocketFactory",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "prefix",
    owner: "com/sun/net/httpserver/",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "java/nio/channels/AsynchronousSocketChannel",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/nio/channels/AsynchronousFileChannel",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ, PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/io/FileInputStream",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/io/FileReader",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/nio/file/spi/FileSystemProvider",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ, PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/util/Formatter",
    methods: CONSTRUCTOR_METHODS,
    permissions: Object.freeze([PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/util/zip/ZipFile",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/util/jar/JarFile",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/imageio/ImageIO",
    methods: IMAGEIO_FILE_READ_METHODS,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.NATIVE_OR_UNSAFE,
    matchType: "prefix",
    owner: "java/lang/foreign/",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.NATIVE_OR_UNSAFE,
    matchType: "exact",
    owner: "java/lang/Runtime",
    methods: SYSTEM_NATIVE_LOAD_METHODS,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "java/beans/Expression",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "java/beans/Statement",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "java/beans/XMLDecoder",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "javax/tools/ToolProvider",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "prefix",
    owner: "javax/naming/",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "java/net/InetAddress",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "javax/swing/JEditorPane",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "javax/xml/parsers/DocumentBuilder",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.NETWORK_IO,
    matchType: "exact",
    owner: "javax/xml/parsers/SAXParser",
    methods: null,
    permissions: Object.freeze([PERMISSION_NETWORK_FETCH]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/util/logging/FileHandler",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/imageio/stream/FileImageInputStream",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/imageio/stream/FileImageOutputStream",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "java/nio/file/FileSystems",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ, PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/xml/parsers/DocumentBuilder",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/xml/parsers/SAXParser",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/xml/transform/stream/StreamSource",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_READ]),
  },
  {
    category: CAPABILITY_CATEGORIES.FILESYSTEM_IO,
    matchType: "exact",
    owner: "javax/xml/transform/stream/StreamResult",
    methods: null,
    permissions: Object.freeze([PERMISSION_FILE_WRITE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "javax/xml/transform/Transformer",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "exact",
    owner: "javax/xml/transform/TransformerFactory",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
  {
    category: CAPABILITY_CATEGORIES.DYNAMIC_LOADING_OR_REFLECTION,
    matchType: "prefix",
    owner: "jdk/jshell/",
    methods: null,
    permissions: Object.freeze([PERMISSION_HOST_UNSAFE]),
  },
]);
`;

function createFakeDirectoryRepo(
  rootDir,
  {
    permissionIds = SAMPLE_PERMISSION_IDS,
    pythonAstRules = SAMPLE_PYTHON_AST_RULES,
    pythonAstScan = SAMPLE_PYTHON_AST_SCAN,
    bytecodeScan = SAMPLE_BYTECODE_SCAN,
    ownership = SAMPLE_OWNERSHIP,
    profileConstants = SAMPLE_PROFILE_CONSTANTS,
    initGit = true,
  } = {},
) {
  mkdirSync(join(rootDir, "lib", "permissions"), { recursive: true });
  mkdirSync(join(rootDir, "lib", "submissions"), { recursive: true });
  mkdirSync(join(rootDir, "lib", "profile"), { recursive: true });
  writeFileSync(join(rootDir, "lib", "permissions", "permission-ids.txt"), permissionIds, "utf8");
  writeFileSync(
    join(rootDir, "lib", "submissions", "python-ast-rules.json"),
    pythonAstRules,
    "utf8",
  );
  writeFileSync(join(rootDir, "lib", "submissions", "python-ast-scan.mjs"), pythonAstScan, "utf8");
  writeFileSync(join(rootDir, "lib", "submissions", "bytecode-scan.mjs"), bytecodeScan, "utf8");
  writeFileSync(join(rootDir, "lib", "submissions", "ownership.mjs"), ownership, "utf8");
  writeFileSync(join(rootDir, "lib", "profile", "constants.mjs"), profileConstants, "utf8");

  if (initGit) {
    execFileSync("git", ["init", "-q"], { cwd: rootDir });
    execFileSync("git", ["config", "user.name", "Test Author"], { cwd: rootDir });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: rootDir });
    execFileSync("git", ["add", "."], { cwd: rootDir });
    execFileSync("git", ["commit", "-q", "-m", "Initial fixture"], { cwd: rootDir });
  }
  return rootDir;
}

test("parsePermissionIds ignores comments/blank lines and rejects duplicates or empty files", () => {
  const parsed = parsePermissionIds(SAMPLE_PERMISSION_IDS);
  assert.equal(parsed.canonicalCount, 4);
  assert.deepEqual(parsed.ids, [
    "turboism.action.register",
    "turboism.file.read",
    "turboism.file.write",
    "turboism.host.unsafe",
  ]);

  assert.throws(
    () => parsePermissionIds("turboism.file.read\nturboism.file.read\n"),
    /Duplicate permission ID/,
  );
  assert.throws(() => parsePermissionIds("# only comments\n\n"), /Could not parse any canonical/);
});

test("parsePythonAstRules extracts quotas, dunder attrs, module groups, pathlib.Path.open audit, and PEP 263 rules", () => {
  const parsed = parsePythonAstRules(SAMPLE_PYTHON_AST_RULES, SAMPLE_PYTHON_AST_SCAN);
  assert.equal(parsed.quotas.maxPythonFileMiB, 2);
  assert.equal(parsed.quotas.maxTotalPythonMiB, 16);
  assert.equal(parsed.quotas.maxPythonFiles, 512);
  assert.equal(parsed.quotas.maxVendoredPythonFiles, 1024);
  assert.equal(parsed.quotas.maxTotalVendoredPythonMiB, 32);
  assert.equal(parsed.quotas.maxAstDepth, 128);
  assert.deepEqual(parsed.quotas.pythonSourceExtensions, [".py", ".pyw"]);
  assert.equal(parsed.rules.sensitiveDunderAttrsCount, 14);
  assert.ok(parsed.rules.sensitiveDunderAttrs.includes("__dict__"));
  assert.deepEqual(parsed.rules.namespaceReflectionBuiltins, ["vars", "globals", "locals"]);
  assert.deepEqual(parsed.rules.allowedPep263Encodings, ["utf-8", "utf8", "utf-8-sig", "utf8-sig"]);
  assert.equal(parsed.rules.filesystemModulesCount, 10);
  assert.ok(parsed.rules.filesystemModules.includes("sqlite3"));
  assert.equal(parsed.rules.processModulesCount, 4);
  assert.equal(parsed.rules.partialSensitiveModulesCount, 7);
  assert.equal(parsed.rules.sensitiveWildcardExtraModulesCount, 5);
  assert.equal(parsed.rules.nativeUnsafeModulesCount, 4);
  assert.equal(parsed.rules.dynamicBuiltinsCount, 4);
  assert.equal(parsed.rules.reflectionBuiltinsCount, 3);
  assert.equal(parsed.rules.extraSensitiveBuiltinsCount, 5);
  assert.deepEqual(parsed.rules.operatorDynamicAttrs, ["attrgetter"]);
  assert.deepEqual(parsed.rules.sysDynamicAttrs, ["modules"]);
  assert.equal(parsed.rules.osProcessAttrsCount, 3);
  assert.equal(parsed.rules.networkModulesCount, 4);
  assert.equal(parsed.rules.dynamicModulesCount, 6);
  assert.ok(parsed.rules.pathlibReadMethods.includes("open"));
  assert.equal(parsed.rules.pathlibWriteMethodsCount, 4);
  assert.equal(parsed.rules.pathlibPathOpenAudited, true);

  const withoutScanSupport = parsePythonAstRules(SAMPLE_PYTHON_AST_RULES, "// no pathlib.open");
  assert.equal(withoutScanSupport.rules.pathlibPathOpenAudited, false);
});

test("parseJavaBytecodeRules extracts normalized categories and verifies representative JDK targets", () => {
  const parsed = parseJavaBytecodeRules(SAMPLE_BYTECODE_SCAN);
  assert.deepEqual(parsed.categories, [
    "process_execution",
    "network_io",
    "filesystem_io",
    "native_or_unsafe",
    "dynamic_loading_or_reflection",
  ]);
  assert.ok(parsed.targetsByCategory.process_execution.includes("java.awt.Desktop"));
  assert.ok(
    parsed.targetsByCategory.filesystem_io.includes("java.nio.file.spi.FileSystemProvider"),
  );
  assert.ok(parsed.targetsByCategory.native_or_unsafe.includes("java.lang.foreign.*"));
  assert.ok(parsed.targetsByCategory.native_or_unsafe.includes("java.lang.Runtime"));
  assert.ok(
    parsed.targetsByCategory.dynamic_loading_or_reflection.includes("javax.tools.ToolProvider"),
  );
  assert.ok(parsed.representativeTargets.includes("java.awt.Desktop"));
  assert.ok(parsed.representativeTargets.includes("java.beans.XMLDecoder"));
  assert.ok(parsed.representativeTargets.includes("java.net.InetAddress"));
  assert.ok(parsed.representativeTargets.includes("jdk.jshell.*"));
  assert.ok(parsed.targetsByCategory.network_io.includes("java.net.InetAddress"));
  assert.ok(parsed.targetsByCategory.filesystem_io.includes("java.util.logging.FileHandler"));
  assert.ok(parsed.targetsByCategory.dynamic_loading_or_reflection.includes("jdk.jshell.*"));

  assert.throws(
    () => parseJavaBytecodeRules(SAMPLE_BYTECODE_SCAN.replace("java/awt/Desktop", "java/lang/Foo")),
    /java\.awt\.Desktop/,
  );
  assert.throws(
    () =>
      parseJavaBytecodeRules(
        SAMPLE_BYTECODE_SCAN.replace("java/lang/Runtime", "java/lang/OtherNative"),
      ),
    /java\.lang\.Runtime/,
  );
  assert.throws(
    () => parseJavaBytecodeRules(SAMPLE_BYTECODE_SCAN.replace("jdk/jshell/", "jdk/other/")),
    /jdk\.jshell\.\*/,
  );
});

test("parseAuthorProfileConstants extracts profile length limits and rejects missing or non-positive values", () => {
  const parsed = parseAuthorProfileConstants(SAMPLE_PROFILE_CONSTANTS);
  assert.deepEqual(parsed, {
    maxNicknameLength: 60,
    maxWebsiteLength: 200,
    maxEmailLength: 120,
  });

  assert.throws(
    () => parseAuthorProfileConstants("export const MAX_NICKNAME_LENGTH = 60;\n"),
    /MAX_WEBSITE_LENGTH/,
  );
  assert.throws(
    () =>
      parseAuthorProfileConstants(
        SAMPLE_PROFILE_CONSTANTS.replace("MAX_EMAIL_LENGTH = 120", "MAX_EMAIL_LENGTH = 0"),
      ),
    /positive integer for MAX_EMAIL_LENGTH/,
  );
});

test("parseReservedRouteSlugs extracts RESERVED_ROUTE_SLUGS and rejects missing or duplicate entries", () => {
  const parsed = parseReservedRouteSlugs(SAMPLE_OWNERSHIP);
  assert.equal(parsed.reservedRouteSlugsCount, 11);
  assert.ok(parsed.reservedRouteSlugs.includes("publishers"));
  assert.ok(parsed.reservedRouteSlugs.includes("robots.txt"));

  assert.throws(() => parseReservedRouteSlugs("export const OTHER = [];"), /RESERVED_ROUTE_SLUGS/);
  assert.throws(
    () =>
      parseReservedRouteSlugs(
        'export const RESERVED_ROUTE_SLUGS = Object.freeze(["submit", "submit"]);',
      ),
    /Duplicate slug/,
  );
});

test("resolveDirectorySourceRoot prioritizes explicit argument, env var, and upward sibling traversal", () => {
  withTempDir((root) => {
    const docsRoot = join(root, "workspace", "turboism-docs");
    mkdirSync(docsRoot, { recursive: true });
    const siblingRepo = createFakeDirectoryRepo(
      join(root, "workspace", "turboism-plugin-directory"),
      { initGit: false },
    );
    const envRepo = createFakeDirectoryRepo(join(root, "env-dir-repo"), { initGit: false });
    const explicitRepo = createFakeDirectoryRepo(join(root, "explicit-dir-repo"), {
      initGit: false,
    });
    const invalidExplicit = join(root, "invalid-dir-repo");
    mkdirSync(invalidExplicit, { recursive: true });

    assert.equal(
      resolveDirectorySourceRoot({
        sourceArgument: explicitRepo,
        rootDir: docsRoot,
        env: { TURBOISM_PLUGIN_DIRECTORY_ROOT: envRepo },
      }),
      resolve(explicitRepo),
    );

    assert.throws(
      () =>
        resolveDirectorySourceRoot({
          sourceArgument: invalidExplicit,
          rootDir: docsRoot,
          env: { TURBOISM_PLUGIN_DIRECTORY_ROOT: envRepo },
        }),
      /turboism-plugin-directory source repository/,
    );

    assert.equal(
      resolveDirectorySourceRoot({
        rootDir: docsRoot,
        env: { TURBOISM_PLUGIN_DIRECTORY_ROOT: envRepo },
      }),
      resolve(envRepo),
    );

    assert.equal(
      resolveDirectorySourceRoot({
        rootDir: docsRoot,
        env: {},
      }),
      resolve(siblingRepo),
    );
  });
});

test("sync-directory-contract CLI writes snapshot and --check detects permission count and AST rule drift", () => {
  withTempDir((root) => {
    const repoDir = createFakeDirectoryRepo(join(root, "turboism-plugin-directory"));
    const outputPath = join(root, "out", "directory-contract.json");

    execFileSync(process.execPath, [SYNC_SCRIPT, `--source=${repoDir}`, `--output=${outputPath}`], {
      encoding: "utf8",
    });

    const generated = JSON.parse(readFileSync(outputPath, "utf8"));
    assert.equal(generated.format, DIRECTORY_CONTRACT_FORMAT);
    assert.equal(generated.permissions.canonicalCount, 4);
    assert.equal(generated.pythonAst.rules.sensitiveDunderAttrsCount, 14);
    assert.match(generated.sourceCommitFull, /^[0-9a-f]{40}$/);

    // Matching snapshot passes --check
    const checkOut = execFileSync(
      process.execPath,
      [SYNC_SCRIPT, "--check", `--source=${repoDir}`, `--output=${outputPath}`],
      { encoding: "utf8" },
    );
    assert.match(checkOut, /^OK:/);

    // Tampering with permission count causes --check to fail
    const tamperedPerm = structuredClone(generated);
    tamperedPerm.permissions.canonicalCount = 999;
    writeFileSync(outputPath, `${JSON.stringify(tamperedPerm, null, 2)}\n`, "utf8");
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [SYNC_SCRIPT, "--check", `--source=${repoDir}`, `--output=${outputPath}`],
          { encoding: "utf8", stdio: "pipe" },
        ),
      /Directory contract is out of date/,
    );

    // Tampering with AST rules causes --check to fail
    const tamperedAst = structuredClone(generated);
    tamperedAst.pythonAst.rules.sensitiveDunderAttrs.pop();
    tamperedAst.pythonAst.rules.sensitiveDunderAttrsCount =
      tamperedAst.pythonAst.rules.sensitiveDunderAttrs.length;
    writeFileSync(outputPath, `${JSON.stringify(tamperedAst, null, 2)}\n`, "utf8");
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [SYNC_SCRIPT, "--check", `--source=${repoDir}`, `--output=${outputPath}`],
          { encoding: "utf8", stdio: "pipe" },
        ),
      /Directory contract is out of date/,
    );
    // Tampering with reserved route slugs causes --check to fail
    const tamperedRoutes = structuredClone(generated);
    tamperedRoutes.routing.reservedRouteSlugs = tamperedRoutes.routing.reservedRouteSlugs.filter(
      (slug) => slug !== "publishers",
    );
    tamperedRoutes.routing.reservedRouteSlugsCount =
      tamperedRoutes.routing.reservedRouteSlugs.length;
    writeFileSync(outputPath, `${JSON.stringify(tamperedRoutes, null, 2)}\n`, "utf8");
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [SYNC_SCRIPT, "--check", `--source=${repoDir}`, `--output=${outputPath}`],
          { encoding: "utf8", stdio: "pipe" },
        ),
      /Directory contract is out of date/,
    );

    // Tampering with authorProfile limits causes --check to fail
    const tamperedProfile = structuredClone(generated);
    tamperedProfile.authorProfile.maxNicknameLength = 120;
    writeFileSync(outputPath, `${JSON.stringify(tamperedProfile, null, 2)}\n`, "utf8");
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [SYNC_SCRIPT, "--check", `--source=${repoDir}`, `--output=${outputPath}`],
          { encoding: "utf8", stdio: "pipe" },
        ),
      /Directory contract is out of date/,
    );
  });
});

test("checked-in lib/directory-contract/data.json matches expected schema and structural invariants", () => {
  const snapshotPath = join(REPO_ROOT, "lib", "directory-contract", "data.json");
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  assert.equal(snapshot.format, DIRECTORY_CONTRACT_FORMAT);
  assert.equal(snapshot.permissions.canonicalCount, snapshot.permissions.ids.length);
  assert.ok(snapshot.permissions.canonicalCount >= 85);
  for (const workspacePerm of [
    "turboism.ui.workspace.modify",
    "turboism.ui.workspace.observe",
    "turboism.ui.workspace.intercept",
  ]) {
    assert.ok(
      snapshot.permissions.ids.includes(workspacePerm),
      `Expected ${workspacePerm} to be present in the checked-in directory contract permissions`,
    );
  }
  assert.deepEqual(snapshot.authorProfile, {
    maxNicknameLength: 60,
    maxWebsiteLength: 200,
    maxEmailLength: 120,
  });
  assert.equal(snapshot.pythonAst.quotas.maxVendoredPythonFiles, 1024);
  assert.equal(snapshot.pythonAst.quotas.maxTotalVendoredPythonBytes, 33554432);
  assert.deepEqual(snapshot.pythonAst.quotas.pythonSourceExtensions, [".py", ".pyw"]);

  const rules = snapshot.pythonAst.rules;
  assert.equal(rules.sensitiveDunderAttrsCount, rules.sensitiveDunderAttrs.length);
  assert.ok(rules.sensitiveDunderAttrsCount >= 14);
  assert.ok(rules.sensitiveDunderAttrs.includes("__dict__"));
  assert.deepEqual(rules.namespaceReflectionBuiltins, ["vars", "globals", "locals"]);
  assert.deepEqual(rules.allowedPep263Encodings, ["utf-8", "utf8", "utf-8-sig", "utf8-sig"]);

  const arrayRuleChecks = [
    [
      "filesystemModules",
      16,
      ["codecs", "_codecs", "zipfile", "_bz2", "_lzma", "_dbm", "_gdbm", "sqlite3", "_sqlite3"],
    ],
    [
      "dynamicModules",
      26,
      [
        "importlib",
        "_imp",
        "_frozen_importlib",
        "zipimport",
        "pkgutil",
        "pydoc",
        "pickle",
        "_pickle",
        "_operator.attrgetter",
        "timeit",
      ],
    ],
    [
      "processModules",
      10,
      ["subprocess", "asyncio.subprocess", "multiprocessing", "_multiprocessing"],
    ],
    ["osProcessAttrs", 23, ["system", "popen", "startfile"]],
    ["networkModules", 27, ["socket", "_socket", "ssl", "_ssl", "webbrowser"]],
    ["partialSensitiveModules", 12, ["os", "io", "_io", "operator", "_operator", "pathlib"]],
    ["sensitiveWildcardExtraModules", 6, ["shutil", "operator", "_operator"]],
    ["nativeUnsafeModules", 7, ["ctypes", "_ctypes", "cffi", "mmap"]],
    ["dynamicBuiltins", 4, ["eval", "exec", "compile", "__import__"]],
    ["reflectionBuiltins", 3, ["getattr", "setattr", "delattr"]],
    ["extraSensitiveBuiltins", 8, ["open", "__builtins__", "globals", "locals", "vars"]],
    ["operatorDynamicAttrs", 1, ["attrgetter"]],
    ["sysDynamicAttrs", 1, ["modules"]],
    ["osLikeModules", 3, ["os", "posix", "nt"]],
    ["ioLikeModules", 2, ["io", "_io"]],
    ["ioOpenAttrs", 3, ["open", "FileIO", "open_code"]],
    ["asyncioProcessAttrs", 2, ["create_subprocess_shell", "create_subprocess_exec"]],
    ["asyncioNetworkAttrs", 3, ["start_server", "open_connection", "create_connection"]],
    ["tempfileWriteAttrs", 6, ["TemporaryFile", "NamedTemporaryFile"]],
    ["osWriteAttrs", 15, ["remove", "unlink", "open"]],
    ["osReadAttrs", 3, ["listdir", "scandir", "walk"]],
    ["shutilWriteAttrs", 9, ["rmtree", "copy", "move"]],
    ["pathlibReadMethods", 6, ["open", "read_text"]],
    ["pathlibWriteMethods", 11, ["write_text", "unlink"]],
  ];

  for (const [key, minLength, requiredItems] of arrayRuleChecks) {
    const arr = rules[key];
    assert.ok(Array.isArray(arr), `Expected pythonAst.rules.${key} to be an array`);
    assert.equal(
      rules[`${key}Count`],
      arr.length,
      `Expected pythonAst.rules.${key}Count to equal ${key}.length`,
    );
    assert.ok(
      arr.length >= minLength,
      `Expected pythonAst.rules.${key} to have at least ${minLength} items, got ${arr.length}`,
    );
    for (const item of requiredItems) {
      assert.ok(arr.includes(item), `Expected "${item}" in pythonAst.rules.${key}`);
    }
  }
  assert.equal(rules.pathlibPathOpenAudited, true);

  for (const target of [
    "java.awt.Desktop",
    "com.sun.net.httpserver.*",
    "java.nio.channels.AsynchronousFileChannel",
    "java.util.Formatter",
    "java.util.zip.ZipFile",
    "java.util.jar.JarFile",
    "javax.imageio.ImageIO",
    "javax.naming.*",
  ]) {
    assert.ok(
      snapshot.javaBytecode.representativeTargets.includes(target),
      `Expected ${target} in javaBytecode.representativeTargets`,
    );
  }
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.network_io.includes("com.sun.net.httpserver.*"),
  );
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.filesystem_io.includes(
      "java.nio.file.spi.FileSystemProvider",
    ),
  );
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.filesystem_io.includes("java.util.zip.ZipFile"),
  );
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.filesystem_io.includes("java.util.jar.JarFile"),
  );
  assert.ok(snapshot.javaBytecode.targetsByCategory.filesystem_io.includes("java.util.Formatter"));
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.filesystem_io.includes("javax.imageio.ImageIO"),
  );
  assert.ok(snapshot.javaBytecode.targetsByCategory.native_or_unsafe.includes("java.lang.Runtime"));
  for (const target of [
    "java.beans.Expression",
    "java.beans.Statement",
    "java.beans.XMLDecoder",
    "javax.tools.ToolProvider",
    "javax.naming.*",
    "javax.xml.transform.Transformer",
    "javax.xml.transform.TransformerFactory",
    "jdk.jshell.*",
  ]) {
    assert.ok(
      snapshot.javaBytecode.targetsByCategory.dynamic_loading_or_reflection.includes(target),
      `Expected ${target} in dynamic_loading_or_reflection`,
    );
  }
  for (const target of [
    "java.net.InetAddress",
    "javax.swing.JEditorPane",
    "javax.xml.parsers.DocumentBuilder",
    "javax.xml.parsers.SAXParser",
  ]) {
    assert.ok(
      snapshot.javaBytecode.targetsByCategory.network_io.includes(target),
      `Expected ${target} in network_io`,
    );
  }
  for (const target of [
    "java.util.logging.FileHandler",
    "javax.imageio.stream.FileImageInputStream",
    "javax.imageio.stream.FileImageOutputStream",
    "java.nio.file.FileSystems",
    "javax.xml.parsers.DocumentBuilder",
    "javax.xml.parsers.SAXParser",
    "javax.xml.transform.stream.StreamSource",
    "javax.xml.transform.stream.StreamResult",
  ]) {
    assert.ok(
      snapshot.javaBytecode.targetsByCategory.filesystem_io.includes(target),
      `Expected ${target} in filesystem_io`,
    );
  }
  assert.equal(
    snapshot.routing.reservedRouteSlugsCount,
    snapshot.routing.reservedRouteSlugs.length,
  );
  assert.ok(snapshot.routing.reservedRouteSlugsCount >= 11);
  assert.ok(snapshot.routing.reservedRouteSlugs.includes("publishers"));
});

test("checkStablePublishDocs and checkBetaPublishDocs reject missing PR #274 JDK APIs, missing profile/filter tokens, and stale per-plugin author edit claims across locales", () => {
  withTempDir((root) => {
    const stableContentRoot = join(root, "content", "docs", "stable");
    const stableSourceDir = join(REPO_ROOT, "content", "docs", "stable");
    const staleWizardSnippets = {
      "": "You can set the slug, category, tags, display nickname, homepage and support URLs.",
      ".zh": "你可以直接在向导中设置 slug、分类、标签、展示昵称、主页与支持 URL。",
      ".ja": "slug、カテゴリ、タグ、表示ニックネーム、ホームページを設定できます。",
      ".ko": "slug, 범주, 태그, 표시 닉네임, 홈페이지를 설정할 수 있습니다.",
    };
    const staleDashboardSnippets = {
      "": "Verified owners can update a published plugin's display `author`, `homepageUrl`.",
      ".zh": "已验证的插件所有者可以直接修改已发布插件的展示 `author`、`homepageUrl`。",
      ".ja": "認証済みの所有者は公開済みプラグインの表示 `author`、`homepageUrl` を編集できます。",
      ".ko": "인증된 소유자는 공개된 플러그인의 표시 `author`, `homepageUrl`을 수정할 수 있습니다.",
    };

    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const rel = `build-a-plugin/publish${suffix}.mdx`;
      const src = readFileSync(join(stableSourceDir, rel), "utf8");
      const mutated =
        src
          .replaceAll("jdk.jshell.*", "jdk.removed.*")
          .replaceAll("InetAddress", "RemovedAddr")
          .replaceAll("/api/profile", "/api/removed")
          .replaceAll("`perm`", "`removed`") +
        `\n${staleWizardSnippets[suffix]}\n${staleDashboardSnippets[suffix]}\n`;
      const dst = join(stableContentRoot, rel);
      mkdirSync(join(dst, ".."), { recursive: true });
      writeFileSync(dst, mutated, "utf8");
    }

    const errors = checkStablePublishDocs(stableContentRoot);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      assert.ok(
        errors.some((msg) => msg.includes('"jdk.jshell.*"') && msg.includes(pubFile)),
        `Expected missing jdk.jshell.* error for ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"InetAddress"') && msg.includes(pubFile)),
        `Expected missing InetAddress error for ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"/api/profile"') && msg.includes(pubFile)),
        `Expected missing /api/profile error for ${pubFile}`,
      );
      assert.ok(
        errors.some((msg) => msg.includes('"`perm`"') && msg.includes(pubFile)),
        `Expected missing \`perm\` error for ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes("stale per-plugin display nickname") && msg.includes(pubFile),
        ),
        `Expected stale per-plugin display nickname error for ${pubFile}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes("stale per-plugin display author") && msg.includes(pubFile),
        ),
        `Expected stale per-plugin display author error for ${pubFile}`,
      );
    }
  });
});

test("checkBetaPublishDocs rejects stale filesystemModules and dynamicModules counts across locales", () => {
  withTempDir((root) => {
    const contentRoot = join(root, "content", "docs", "beta");
    const betaSourceDir = join(REPO_ROOT, "content", "docs", "beta");
    const copyFixture = (relPath, transform = (text) => text) => {
      const src = join(betaSourceDir, relPath);
      const dst = join(contentRoot, relPath);
      mkdirSync(join(dst, ".."), { recursive: true });
      writeFileSync(dst, transform(readFileSync(src, "utf8")), "utf8");
    };

    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      copyFixture(`build-a-plugin/python-sdk${suffix}.mdx`);
      copyFixture(`build-a-plugin/overview${suffix}.mdx`);
      copyFixture(`build-a-plugin/llm-coding-context${suffix}.mdx`);
      copyFixture(`concepts/automation${suffix}.mdx`);
      copyFixture(`troubleshooting${suffix}.mdx`);
      copyFixture(`build-a-plugin/publish${suffix}.mdx`, (raw) =>
        raw
          .replace(/(`filesystemModules`\s*[（(])16/g, "$110")
          .replace(/(`dynamicModules`\s*[（(])26/g, "$118"),
      );
    }

    const errors = checkBetaPublishDocs(contentRoot);
    for (const suffix of ["", ".zh", ".ja", ".ko"]) {
      const pubFile = `build-a-plugin/publish${suffix}.mdx`;
      assert.ok(
        errors.some(
          (msg) => msg.includes("Found stale 10 filesystemModules count") && msg.includes(pubFile),
        ),
        `Expected stale filesystemModules count error for ${pubFile}, got: ${errors.join("\n")}`,
      );
      assert.ok(
        errors.some(
          (msg) => msg.includes("Found stale 18 dynamicModules count") && msg.includes(pubFile),
        ),
        `Expected stale dynamicModules count error for ${pubFile}, got: ${errors.join("\n")}`,
      );
    }
  });
});

test("buildDirectoryContractData produces complete contract from fixture repository", () => {
  withTempDir((root) => {
    const repoDir = createFakeDirectoryRepo(join(root, "turboism-plugin-directory"));
    const data = buildDirectoryContractData(repoDir);
    assert.equal(data.format, DIRECTORY_CONTRACT_FORMAT);
    assert.equal(data.permissions.canonicalCount, 4);
    assert.equal(data.pythonAst.rules.sensitiveDunderAttrsCount, 14);
    assert.equal(data.pythonAst.rules.filesystemModulesCount, 10);
    assert.equal(data.pythonAst.rules.pathlibPathOpenAudited, true);
    assert.equal(data.javaBytecode.categories.length, 5);
    assert.equal(data.routing.reservedRouteSlugsCount, 11);
    assert.ok(data.routing.reservedRouteSlugs.includes("publishers"));
    assert.deepEqual(data.authorProfile, {
      maxNicknameLength: 60,
      maxWebsiteLength: 200,
      maxEmailLength: 120,
    });
  });
});
