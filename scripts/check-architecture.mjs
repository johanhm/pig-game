import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// A production import graph, not a string-prefix lint rule. Resolve all local
// imports with the compiler's own module resolver (including aliases).
const allow = {
  entry: ["app", "ui"],
  app: ["app", "application", "domain", "platform", "rendering", "ui"],
  application: ["application", "domain", "content"],
  content: ["content", "domain"],
  domain: ["domain"],
  rendering: ["rendering", "domain"],
  ui: ["ui", "domain"],
  platform: ["platform", "domain"],
};
const external = {
  entry: ["react", "react-dom"],
  app: ["react"],
  application: [],
  content: [],
  domain: [],
  rendering: ["react", "three", "@react-three/fiber", "@react-three/drei"],
  ui: ["react"],
  platform: ["react"],
};
const renderingAllow = {
  root: ["root", "runtime", "shared"],
  runtime: ["root", "runtime", "shared", "simulation", "actors", "scenery", "overlays"],
  shared: ["shared"],
  simulation: ["simulation", "shared"],
  actors: ["actors", "shared"],
  scenery: ["scenery", "actors", "shared", "overlays"],
  overlays: ["overlays", "shared", "root"],
};
const extensions = /\.[cm]?[jt]sx?$/;
const tests = /(?:^|\/)test\/|\.(?:test|spec)\.[cm]?[jt]sx?$/;
const sourcePath = (filename) => filename.split(path.sep).join("/");

function classify(relative) {
  if (tests.test(relative)) return "test";
  if (relative === "main.tsx") return "entry";
  const first = relative.split("/")[0];
  return Object.hasOwn(allow, first) ? first : null;
}
function renderArea(relative) {
  const parts = relative.split("/");
  return parts.length === 2 ? "root" : parts[1];
}
function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) return [filename];
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

export function checkArchitecture(projectRoot) {
  const root = path.resolve(projectRoot);
  const src = path.join(root, "src");
  const config = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
  if (config.error)
    throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
  const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
  const all = walk(src);
  const files = all.filter((filename) => extensions.test(filename));
  const graph = new Map();
  const violations = [];
  const relative = (filename) => sourcePath(path.relative(src, filename));
  const fail = (filename, line, message) =>
    violations.push(`${relative(filename)}:${line}: ${message}`);
  for (const filename of all) {
    if (fs.lstatSync(filename).isSymbolicLink())
      fail(filename, 1, "source symlinks are not allowed");
  }
  for (const filename of files) {
    const rel = relative(filename);
    const layer = classify(rel);
    if (!layer) {
      fail(filename, 1, "unclassified source; put it in a declared layer");
      continue;
    }
    if (layer === "rendering" && !Object.hasOwn(renderingAllow, renderArea(rel))) {
      fail(filename, 1, "unknown rendering subsystem");
      continue;
    }
    if (layer !== "test") graph.set(filename, new Set());
    const source = ts.createSourceFile(
      filename,
      fs.readFileSync(filename, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function checkImport(specifier, node) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        fail(filename, line, "dynamic/import-type/module specifiers must be literal strings");
        return;
      }
      const value = specifier.text;
      // Explicit styles: Vite resolves them outside TypeScript's module graph.
      const isStyle = value.endsWith(".css");
      const resolved = ts.resolveModuleName(value, filename, options, ts.sys).resolvedModule
        ?.resolvedFileName;
      const candidate =
        isStyle && value.startsWith(".") ? path.resolve(path.dirname(filename), value) : resolved;
      const actual = candidate && fs.existsSync(candidate) ? fs.realpathSync(candidate) : undefined;
      if (actual && (actual === src || actual.startsWith(src + path.sep))) {
        const target = relative(actual);
        const targetLayer = classify(target);
        if (layer === "test") return;
        if (!targetLayer || !allow[layer].includes(targetLayer)) {
          fail(
            filename,
            line,
            `${layer} cannot import ${targetLayer ?? "unclassified"} (${value})`,
          );
          return;
        }
        if (
          targetLayer === "rendering" &&
          layer === "app" &&
          !["rendering/WorldViewport.tsx", "rendering/overlayDebug.ts"].includes(target)
        ) {
          fail(filename, line, "app must use the rendering public entry points");
        }
        if (
          layer === "rendering" &&
          targetLayer === "rendering" &&
          !renderingAllow[renderArea(rel)].includes(renderArea(target))
        ) {
          fail(
            filename,
            line,
            `rendering/${renderArea(rel)} cannot import rendering/${renderArea(target)}`,
          );
        }
        if (extensions.test(actual)) graph.get(filename)?.add(actual);
        return;
      }
      if (
        value.startsWith(".") ||
        value.startsWith("/") ||
        value.startsWith("#") ||
        (actual && !actual.includes(`${path.sep}node_modules${path.sep}`))
      ) {
        fail(filename, line, `unresolved or outside-source import (${value})`);
        return;
      }
      if (layer !== "test" && !external[layer].includes(packageName(value)))
        fail(filename, line, `${layer} cannot import external package ${value}`);
    }
    function visit(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        if (node.moduleSpecifier) checkImport(node.moduleSpecifier, node);
      } else if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference)
      ) {
        checkImport(node.moduleReference.expression, node);
      } else if (ts.isImportTypeNode(node)) {
        checkImport(ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined, node);
      } else if (ts.isCallExpression(node)) {
        const expression = node.expression;
        if (expression.kind === ts.SyntaxKind.ImportKeyword) checkImport(node.arguments[0], node);
        else if (
          (ts.isIdentifier(expression) && expression.text === "require") ||
          (ts.isPropertyAccessExpression(expression) &&
            expression.expression.getText(source) === "import.meta" &&
            expression.name.text === "glob")
        ) {
          fail(
            filename,
            source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
            "require/import.meta.glob bypass static boundaries; use explicit ESM imports",
          );
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  const completed = new Set();
  const stack = [];
  function dfs(filename) {
    if (completed.has(filename)) return;
    if (stack.includes(filename)) {
      fail(
        filename,
        1,
        `dependency cycle: ${[...stack.slice(stack.indexOf(filename)), filename].map(relative).join(" → ")}`,
      );
      return;
    }
    stack.push(filename);
    for (const child of graph.get(filename) ?? []) dfs(child);
    stack.pop();
    completed.add(filename);
  }
  for (const file of graph.keys()) dfs(file);
  return { files: graph.size, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkArchitecture(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  );
  if (result.violations.length) {
    console.error(result.violations.join("\n"));
    process.exitCode = 1;
  } else
    console.log(
      `Architecture verified: ${result.files} production modules, no illegal dependencies or cycles.`,
    );
}
