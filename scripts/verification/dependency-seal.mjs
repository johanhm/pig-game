import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

// Only known top-level generated tool caches; never exclude package source,
// internal dist directories, nested package caches or metadata.
const generated = new Set([".cache", ".vite", ".vite-temp", ".vitest-cache"]);
function contained(root, target) {
  const relative = path.relative(root, target);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(".." + path.sep) &&
    !path.isAbsolute(relative)
  );
}
function slash(filename) {
  return filename.split(path.sep).join("/");
}

/** Fingerprint the installed tree's actual contents, not merely its lock/mtime. */
export function fingerprintDependencies(projectRoot) {
  const root = fs.realpathSync(path.join(projectRoot, "node_modules"));
  const digest = createHash("sha256");
  let files = 0,
    bytes = 0;
  const uncertain = [];
  const update = (value) => digest.update(JSON.stringify(value) + "\n");
  function walk(directory) {
    for (const entry of fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (directory === root && entry.isDirectory() && generated.has(entry.name)) continue;
      const full = path.join(directory, entry.name),
        rel = slash(path.relative(root, full));
      if (entry.isSymbolicLink()) {
        const link = fs.readlinkSync(full);
        let target;
        try {
          target = fs.realpathSync(full);
        } catch {
          uncertain.push("broken dependency link: " + rel);
          continue;
        }
        if (
          !contained(root, target) ||
          generated.has(slash(path.relative(root, target)).split("/")[0])
        ) {
          uncertain.push("dependency link outside sealed package tree: " + rel);
          continue;
        }
        update(["link", rel, link, slash(path.relative(root, target))]);
      } else if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const before = fs.statSync(full, { bigint: true });
        const data = fs.readFileSync(full);
        const after = fs.statSync(full, { bigint: true });
        if (
          before.size !== after.size ||
          before.mtimeNs !== after.mtimeNs ||
          BigInt(data.length) !== after.size
        )
          throw new Error("dependency changed during seal: " + rel);
        update([
          "file",
          rel,
          createHash("sha256").update(data).digest("hex"),
          (before.mode & 0o111n).toString(),
        ]);
        files++;
        bytes += data.length;
      } else uncertain.push("non-regular dependency: " + rel);
    }
  }
  walk(root);
  if (!fs.existsSync(path.join(root, ".package-lock.json")))
    uncertain.push("installed npm lock missing");
  return { key: digest.digest("hex"), root, fileCount: files, bytes, uncertain };
}
