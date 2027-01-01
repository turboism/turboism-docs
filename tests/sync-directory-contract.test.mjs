import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  DIRECTORY_CONTRACT_FORMAT,
  buildDirectoryContractData,
  parseJavaBytecodeRules,
  parsePermissionIds,
  parsePythonAstRules,
  parseReservedRouteSlugs,
  resolveDirectorySourceRoot,
} from "../scripts/sync-directory-contract.mjs";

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
      osProcessAttrs: ["system", "popen", "startfile"],
      networkModules: ["socket", "http.client", "urllib.request", "webbrowser"],
      dynamicModules: ["importlib", "runpy", "pickle", "timeit", "code", "pdb"],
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
    initGit = true,
  } = {},
) {
  mkdirSync(join(rootDir, "lib", "permissions"), { recursive: true });
  mkdirSync(join(rootDir, "lib", "submissions"), { recursive: true });
  writeFileSync(join(rootDir, "lib", "permissions", "permission-ids.txt"), permissionIds, "utf8");
  writeFileSync(
    join(rootDir, "lib", "submissions", "python-ast-rules.json"),
    pythonAstRules,
    "utf8",
  );
  writeFileSync(join(rootDir, "lib", "submissions", "python-ast-scan.mjs"), pythonAstScan, "utf8");
  writeFileSync(join(rootDir, "lib", "submissions", "bytecode-scan.mjs"), bytecodeScan, "utf8");
  writeFileSync(join(rootDir, "lib", "submissions", "ownership.mjs"), ownership, "utf8");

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
  });
});

test("checked-in lib/directory-contract/data.json matches expected schema and authoritative counts", () => {
  const snapshotPath = join(REPO_ROOT, "lib", "directory-contract", "data.json");
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  assert.equal(snapshot.format, DIRECTORY_CONTRACT_FORMAT);
  assert.equal(snapshot.permissions.canonicalCount, 85);
  assert.equal(snapshot.permissions.ids.length, 85);
  for (const workspacePerm of [
    "turboism.ui.workspace.modify",
    "turboism.ui.workspace.observe",
    "turboism.ui.workspace.intercept",
  ]) {
    assert.ok(
      snapshot.permissions.ids.includes(workspacePerm),
      `Expected ${workspacePerm} in checked-in directory contract permissions`,
    );
  }
  assert.equal(snapshot.pythonAst.quotas.maxVendoredPythonFiles, 1024);
  assert.equal(snapshot.pythonAst.quotas.maxTotalVendoredPythonBytes, 33554432);
  assert.deepEqual(snapshot.pythonAst.quotas.pythonSourceExtensions, [".py", ".pyw"]);
  assert.equal(snapshot.pythonAst.rules.sensitiveDunderAttrsCount, 14);
  assert.ok(snapshot.pythonAst.rules.sensitiveDunderAttrs.includes("__dict__"));
  assert.deepEqual(snapshot.pythonAst.rules.namespaceReflectionBuiltins, [
    "vars",
    "globals",
    "locals",
  ]);
  assert.deepEqual(snapshot.pythonAst.rules.allowedPep263Encodings, [
    "utf-8",
    "utf8",
    "utf-8-sig",
    "utf8-sig",
  ]);
  assert.equal(snapshot.pythonAst.rules.filesystemModulesCount, 16);
  assert.ok(snapshot.pythonAst.rules.filesystemModules.includes("sqlite3"));
  assert.equal(snapshot.pythonAst.rules.dynamicModulesCount, 26);
  assert.ok(snapshot.pythonAst.rules.dynamicModules.includes("timeit"));
  assert.equal(snapshot.pythonAst.rules.processModulesCount, 10);
  assert.equal(snapshot.pythonAst.rules.osProcessAttrsCount, 23);
  assert.equal(snapshot.pythonAst.rules.networkModulesCount, 27);
  assert.ok(snapshot.pythonAst.rules.pathlibReadMethods.includes("open"));
  assert.equal(snapshot.pythonAst.rules.pathlibWriteMethodsCount, 11);
  assert.equal(snapshot.pythonAst.rules.pathlibPathOpenAudited, true);
  assert.ok(snapshot.javaBytecode.representativeTargets.includes("java.awt.Desktop"));
  assert.ok(
    snapshot.javaBytecode.representativeTargets.includes(
      "java.nio.channels.AsynchronousFileChannel",
    ),
  );
  assert.ok(
    snapshot.javaBytecode.targetsByCategory.filesystem_io.includes(
      "java.nio.file.spi.FileSystemProvider",
    ),
  );
  assert.ok(snapshot.javaBytecode.targetsByCategory.native_or_unsafe.includes("java.lang.Runtime"));
  for (const target of [
    "java.beans.Expression",
    "java.beans.Statement",
    "java.beans.XMLDecoder",
    "javax.tools.ToolProvider",
  ]) {
    assert.ok(
      snapshot.javaBytecode.targetsByCategory.dynamic_loading_or_reflection.includes(target),
      `Expected ${target} in dynamic_loading_or_reflection`,
    );
  }
  assert.equal(snapshot.routing.reservedRouteSlugsCount, 11);
  assert.equal(snapshot.routing.reservedRouteSlugs.length, 11);
  assert.ok(snapshot.routing.reservedRouteSlugs.includes("publishers"));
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
  });
});
