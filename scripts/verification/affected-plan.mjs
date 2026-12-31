import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import {
  runtimeReview,
  restrictedRuntimeImport,
  externalRuntimeImport,
  inspectPropInputs,
  propPathsFor,
  terrainWorkerOwner,
  terrainWorkerTarget,
} from "./runtime-inputs.mjs";

const codePattern = /^src\/.*\.(?:ts|tsx)$/;
const testPattern = /^src\/.*\.test\.(?:ts|tsx)$/;
const setupPattern = /^src\/(?:test\/|.*\.d\.ts$)/;
export const schemaVersion = 3;

export function hash(value) {
  return createHash("sha256")
    .update(typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest("hex");
}

function slash(filename) {
  return filename.split(path.sep).join("/");
}
function absoluteIn(root, name) {
  const resolved = path.resolve(root, name);
  if (
    !name ||
    name.includes("\\") ||
    resolved === root ||
    path.relative(root, resolved) === ".." ||
    path.relative(root, resolved).startsWith(".." + path.sep) ||
    path.isAbsolute(path.relative(root, resolved))
  )
    throw new Error("unsafe inventory path: " + name);
  return resolved;
}

export async function captureSnapshot(root) {
  const tracked = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  )
    .split("\0")
    .filter(Boolean);
  // Vite may load .env variants which are intentionally gitignored.
  const envFiles = (await fs.readdir(root)).filter((name) => /^\.env(?:\.|$)/.test(name));
  // Ignore the dependency mount itself (linked worktrees may use a node_modules
  // symlink). Its installed lock and runtime identity are fingerprinted separately.
  const witnessed = [];
  async function walk(relative) {
    try {
      const entries = await fs.readdir(absoluteIn(root, relative), { withFileTypes: true });
      for (const entry of entries) {
        const name = relative + "/" + entry.name;
        if (entry.isDirectory() && !entry.isSymbolicLink()) await walk(name);
        else witnessed.push(name);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  await walk("src");
  await walk("public");
  const trackedSet = new Set(tracked);
  const ignored = witnessed.filter((name) => !trackedSet.has(name));
  const names = [...new Set([...tracked, ...envFiles, ...witnessed])]
    .filter((name) => name !== "node_modules")
    .sort();
  const files = new Map();
  const uncertain = ignored.map((name) => "ignored source/runtime asset: " + name);
  for (const name of names) {
    const absolute = absoluteIn(root, name);
    try {
      const entry = await fs.lstat(absolute);
      if (!entry.isFile() || entry.isSymbolicLink()) {
        uncertain.push("non-regular input: " + name);
        files.set(name, "opaque");
        continue;
      }
      // Never retain raw input contents (including .env) in the result ledger.
      files.set(name, hash(await fs.readFile(absolute)));
    } catch (error) {
      if (error.code === "ENOENT") files.set(name, "deleted");
      else throw error;
    }
  }
  return { files, uncertain };
}

export function changedInputs(previous, current) {
  const before = new Map(previous ?? []);
  return [...new Set([...before.keys(), ...current.keys()])]
    .filter((name) => before.get(name) !== current.get(name))
    .sort();
}

export function snapshotDigest(snapshot) {
  return hash([...snapshot.files]);
}

function dependencyOptions(root) {
  const config = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
  if (config.error) throw new Error("cannot read TypeScript config");
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  if (parsed.errors.length)
    throw new Error(
      "cannot parse TypeScript config: " +
        parsed.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, "\n")).join("; "),
    );
  return parsed.options;
}

function readSpecifiers(text, name) {
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const imports = [];
  const findings = [];
  const runtimeFiles = [];
  const matchedWorkerNodes = new Set();
  const opaque = (node, reason) => {
    if (!matchedWorkerNodes.has(node))
      findings.push({
        reason,
        message:
          name +
          ":" +
          (source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1) +
          " " +
          reason,
      });
  };
  const literal = (node) =>
    node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node));
  const callableName = (node) =>
    ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : "";
  function matchTerrainWorker(node) {
    if (
      name !== terrainWorkerOwner ||
      !ts.isIdentifier(node.expression) ||
      node.expression.text !== "Worker" ||
      node.arguments?.length !== 2
    )
      return false;
    const [url, options] = node.arguments;
    if (
      !ts.isNewExpression(url) ||
      !ts.isIdentifier(url.expression) ||
      url.expression.text !== "URL" ||
      url.arguments?.length !== 2
    )
      return false;
    const [target, meta] = url.arguments;
    if (
      !ts.isStringLiteral(target) ||
      target.text !== terrainWorkerTarget ||
      !ts.isPropertyAccessExpression(meta) ||
      meta.name.text !== "url" ||
      !ts.isMetaProperty(meta.expression) ||
      meta.expression.keywordToken !== ts.SyntaxKind.ImportKeyword
    )
      return false;
    if (!ts.isObjectLiteralExpression(options) || options.properties.length !== 1) return false;
    const [property] = options.properties;
    if (
      !ts.isPropertyAssignment(property) ||
      !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ||
      property.name.text !== "type" ||
      !ts.isStringLiteral(property.initializer) ||
      property.initializer.text !== "module"
    )
      return false;
    matchedWorkerNodes.add(node);
    matchedWorkerNodes.add(url);
    matchedWorkerNodes.add(meta);
    matchedWorkerNodes.add(node.expression);
    matchedWorkerNodes.add(url.expression);
    // Vite resolves the literal URL itself, not TypeScript module suffixes or aliases.
    runtimeFiles.push(path.posix.join(path.posix.dirname(name), target.text));
    return true;
  }
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      if (literal(node.moduleSpecifier)) imports.push(node.moduleSpecifier.text);
      else opaque(node, "dynamic declaration");
    } else if (ts.isImportEqualsDeclaration(node)) {
      if (
        ts.isExternalModuleReference(node.moduleReference) &&
        literal(node.moduleReference.expression)
      )
        imports.push(node.moduleReference.expression.text);
      else opaque(node, "nonliteral import equals");
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument) && literal(node.argument.literal))
        imports.push(node.argument.literal.text);
      else opaque(node, "nonliteral import type");
    } else if (ts.isCallExpression(node)) {
      const expr = node.expression,
        callable = callableName(expr);
      if (expr.kind === ts.SyntaxKind.ImportKeyword || callable === "require") {
        if (literal(node.arguments[0])) imports.push(node.arguments[0].text);
        else opaque(node, "nonliteral import/require");
      } else if (
        [
          "glob",
          "readFile",
          "readFileSync",
          "readdir",
          "readdirSync",
          "createReadStream",
          "fetch",
          "importActual",
          "importMock",
          "doMock",
          "mock",
          "requireActual",
          "requireMock",
          "loadAsync",
          "importScripts",
        ].includes(callable)
      )
        opaque(node, "runtime input or mock: " + callable);
    } else if (ts.isNewExpression(node)) {
      const callable = callableName(node.expression);
      if (["URL", "Worker", "SharedWorker", "XMLHttpRequest"].includes(callable)) {
        if (!matchTerrainWorker(node)) opaque(node, "runtime URL/worker dependency");
      } else if (
        [
          "GLTFLoader",
          "FileLoader",
          "TextureLoader",
          "AudioLoader",
          "ImageLoader",
          "ImageBitmapLoader",
          "CubeTextureLoader",
        ].includes(callable)
      )
        opaque(node, "runtime asset loader constructor: " + callable);
    }
    if (
      name === terrainWorkerOwner &&
      ts.isIdentifier(node) &&
      ["Worker", "URL"].includes(node.text)
    )
      opaque(node, "unreviewed terrain-worker constructor reference or shadowing: " + node.text);
    if (ts.isIdentifier(node) && node.text === "indexedDB")
      opaque(node, "unreviewed browser database input: indexedDB");
    if (
      ts.isIdentifier(node) &&
      ["process", "__dirname", "__filename", "module"].includes(node.text)
    )
      opaque(node, "process or path introspection: " + node.text);
    if (
      ts.isPropertyAccessExpression(node) &&
      node.expression.kind === ts.SyntaxKind.MetaProperty &&
      node.name.text !== "env"
    )
      opaque(node, "import.meta path/introspection: " + node.name.text);
    if (
      ts.isPropertyAccessExpression(node) &&
      node.name.text === "resolve" &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    )
      opaque(node, "require.resolve path dependency");
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (source.referencedFiles.length || source.typeReferenceDirectives.length)
    findings.push({ reason: "triple-slash reference", message: name + ": triple-slash reference" });
  return { imports, findings, runtimeFiles };
}

/**
 * Use the same compiler resolver as the architecture guard. A source/test graph
 * with unknown runtime dependencies deliberately disables test-result reuse.
 */
export async function planTests(root, snapshot, runtimeKey, sealedDependencyRoot) {
  const extras = [...snapshot.uncertain];
  const options = dependencyOptions(root);
  const rawConfig = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile).config;
  if (rawConfig.extends || rawConfig.references)
    extras.push("extended/referenced TypeScript config requires review");
  const files = snapshot.files;
  const code = [...files.keys()].filter(
    (name) =>
      codePattern.test(name) && files.get(name) !== "deleted" && files.get(name) !== "opaque",
  );
  const available = new Set(code);
  const tests = code.filter((name) => testPattern.test(name));
  if (!tests.length) throw new Error("no Vitest tests discovered; refuse empty result");
  const graph = new Map();
  let propInspection;
  for (const name of code) {
    const contents = await fs.readFile(absoluteIn(root, name));
    if (hash(contents) !== files.get(name))
      throw new Error("input changed while planning: " + name);
    const imports = readSpecifiers(contents.toString("utf8"), name);
    const review = runtimeReview(name, files.get(name), imports.findings);
    extras.push(...review.extra);
    if (!review.accepted) extras.push(...imports.findings.map((finding) => finding.message));
    const dependencies = [];
    if (review.accepted && review.entry.assets) {
      propInspection ??= await inspectPropInputs(root, files);
      extras.push(...propInspection.errors);
      dependencies.push(...propPathsFor(review.entry, propInspection));
    }
    for (const runtimeFile of imports.runtimeFiles) {
      if (!available.has(runtimeFile))
        extras.push(name + ": literal terrain worker missing or opaque: " + runtimeFile);
      else dependencies.push(runtimeFile);
    }
    for (const specifier of imports.imports) {
      if (
        externalRuntimeImport(specifier) &&
        !(review.accepted && review.entry.external?.includes(specifier))
      )
        extras.push(name + ": external runtime file/process dependency " + specifier);
      const resolved = ts.resolveModuleName(
        specifier,
        absoluteIn(root, name),
        options,
        ts.sys,
      ).resolvedModule;
      const local = resolved ? slash(path.relative(root, resolved.resolvedFileName)) : null;
      if (local && available.has(local)) {
        if (!restrictedRuntimeImport(name, local, files))
          extras.push(name + ": unreviewed consumer of audited runtime loader " + local);
        dependencies.push(local);
        continue;
      }
      // Non-code local assets are hashed as global inputs.
      if (
        local &&
        files.has(local) &&
        files.get(local) !== "deleted" &&
        files.get(local) !== "opaque"
      )
        continue;
      if (specifier.startsWith(".")) {
        const plain = slash(
          path.relative(root, path.resolve(path.dirname(absoluteIn(root, name)), specifier)),
        );
        if (files.has(plain) && files.get(plain) !== "deleted" && files.get(plain) !== "opaque")
          continue;
        extras.push(name + ": unresolved local import " + specifier);
      } else if (!resolved && !specifier.startsWith("node:")) {
        // Alias or unknown module: cannot establish closure.
        extras.push(name + ": unresolved import " + specifier);
      } else if (
        resolved &&
        (resolved.isExternalLibraryImport || local?.startsWith("node_modules/"))
      ) {
        try {
          const physical = await fs.realpath(resolved.resolvedFileName);
          const relative = sealedDependencyRoot
            ? path.relative(sealedDependencyRoot, physical)
            : "..";
          if (
            relative === ".." ||
            relative.startsWith(".." + path.sep) ||
            path.isAbsolute(relative) ||
            relative === ""
          )
            extras.push(name + ": dependency outside sealed package tree " + specifier);
        } catch {
          extras.push(name + ": unsealed external module " + specifier);
        }
      } else if (local) {
        extras.push(name + ": dependency outside inventory " + specifier);
      }
    }
    graph.set(name, [...new Set(dependencies)].sort());
  }
  function closure(roots) {
    const seen = new Set(),
      pending = [...roots];
    while (pending.length) {
      const name = pending.pop();
      if (seen.has(name)) continue;
      seen.add(name);
      pending.push(...(graph.get(name) ?? []));
    }
    return [...seen].sort();
  }
  const globalNames = new Set(
    [...files.keys()].filter((name) => !codePattern.test(name) || setupPattern.test(name)),
  );
  for (const name of closure(code.filter((name) => setupPattern.test(name)))) globalNames.add(name);
  // A deleted/renamed currently missing tracked source is not safe to silently reuse.
  for (const [name, value] of files) if (value === "deleted") globalNames.add(name);
  const globalInputs = [...globalNames].sort().map((name) => [name, files.get(name)]);
  const globalKey = hash([schemaVersion, runtimeKey, globalInputs]);
  const allKey = hash([globalKey, [...files]]);
  const perTest = tests.map((file) => {
    const names = closure([file]);
    return {
      file,
      dependencies: names,
      key: hash([schemaVersion, globalKey, file, names.map((name) => [name, files.get(name)])]),
    };
  });
  return { tests: perTest, globalKey, allKey, uncertain: [...new Set(extras)].sort() };
}
