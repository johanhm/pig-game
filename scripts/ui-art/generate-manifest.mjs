import { readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { format } from "prettier";
const root = process.cwd();
const spec = (
  await readFile(resolve(root, "docs/design/ui-design-specification.md"), "utf8")
).split("## 17. Individual visual asset manifest")[1];
assert(spec, "Approved specification asset catalog not found");
const rows = Array.from(
  spec.matchAll(/^\|\s*`ui\.([^`]+)`\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|$/gm),
);
assert(rows.length > 150, "Missing approved detailed asset rows");
const sources = new Map();
for (const file of (await readdir(resolve(root, "src/ui/art/icons")))
  .filter((name) => name.endsWith("Icons.ts"))
  .sort()) {
  const text = await readFile(resolve(root, "src/ui/art/icons", file), "utf8");
  for (const [, id] of text.matchAll(/^\s*"([a-z][a-z0-9._]+)": \[/gm)) {
    assert(!sources.has(id), `Duplicate icon ${id}`);
    sources.set(id, `src/ui/art/icons/${file}`);
  }
}
const css = "src/ui/art/game-art.css";
const primitive = {
  "title.menu-plaque": ".game-panel--modal",
  "panel.hud": ".game-panel--hud",
  "panel.modal": ".game-panel--modal",
  "panel.paper": ".game-panel--paper",
  "panel.divider": ".game-divider",
  "button.primary": ".game-button--primary",
  "button.secondary": ".game-button--secondary",
  "button.icon": ".game-button--icon",
  "character.frame": ".game-character-frame",
  "hud.compass.bezel": ".game-compass",
  "hud.map.frame": ".game-map-frame",
  "hud.context.tag": ".game-context-tag",
  "detective.cover": ".game-panel[data-game-motif=owl]",
  "detective.pages": ".game-notebook-pages",
  "detective.evidence.card": ".game-panel--paper",
  "detective.conversation.frame": ".game-panel--modal",
  "detective.subtitle": ".game-subtitle",
  "toolbelt.frame": ".game-toolbelt",
  "tool.keycap": ".game-keycap",
  "build.panel": ".game-panel[data-game-motif=beaver]",
  "miner.scanner.frame": ".game-instrument-panel",
  "rocket.instruments": ".game-instrument-panel",
  "touch.pad.base": ".game-touch-pad",
  "touch.pad.thumb": ".game-touch-thumb",
  "status.alertframe": ".game-toast",
  "status.toast": ".game-toast",
};
const components = {
  "title.wordmark": "src/ui/art/GameWordmark.tsx",
  "title.countryside": "src/ui/art/GameTitleBackdrop.tsx",
};
const reused = {
  "character.johan": "src/ui/GameArt.tsx",
  "character.jennie": "public/portraits/jennie-player.svg",
  "character.hamna": "src/ui/GameArt.tsx",
  "character.henny": "src/ui/GameArt.tsx",
  "character.stella": "src/ui/GameArt.tsx",
  "character.ture": "src/ui/GameArt.tsx",
  "character.preview": "src/ui/GameArt.tsx",
  "npc.portrait.*": "public/portraits/",
  "story.onki": "src/ui/GameArt.tsx",
  "story.finale": "src/ui/screens/FinaleScreen.tsx",
};
const generated = new Set([
  "hud.compass.cardinals",
  "hud.map.road",
  "hud.map.water",
  "hud.map.unknown",
  "hud.map.cave",
]);
const defs = [];
for (const [, id, brief, target, states] of rows) {
  const actual = sources.has(id)
    ? { kind: "icon", source: sources.get(id), name: id, viewBox: [0, 0, 24, 24] }
    : id in primitive
      ? { kind: "style-primitive", source: css, selector: primitive[id] }
      : id in components
        ? { kind: "original-art", source: components[id] }
        : id in reused
          ? { kind: "existing-project-art", source: reused[id] }
          : generated.has(id)
            ? {
                kind: "generated-from-authoritative-state",
                owner: "map/compass integration; never mock data",
              }
            : null;
  assert(actual, `Unmapped approved asset: ${id}`);
  defs.push({
    assetId: `ui.${id}`,
    visualBrief: brief,
    plannedSize: target,
    states,
    implementation: actual,
    provenance: "original-project art or explicitly existing project asset",
  });
}
const aliases = [
  { assetId: "ui.menu.play", aliasOf: "ui.menu.resume" },
  { assetId: "ui.status.warning", aliasOf: "ui.status.warn" },
];
const titleArtFiles = await Promise.all(
  ["title-countryside.webp", "title-countryside-mobile.webp", "title-countryside.svg"].map(
    async (name) => {
      const source = `public/ui-art/${name}`,
        bytes = await readFile(resolve(root, source));
      return {
        source,
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        provenance: name.endsWith(".webp")
          ? "original generated title illustration, optimized from user-directed artwork"
          : "original authored vector fallback",
      };
    },
  ),
);
const out = {
  schemaVersion: 1,
  specification: "docs/design/ui-design-specification.md §17",
  license: "LicenseRef-ProjectOriginal",
  iconRuntime: "src/ui/art/GameIcon.tsx",
  artStatus:
    "Visual primitives and original symbols are implemented; live modes, map data, and wiring are owned by application integration. No asset implies an unavailable gameplay feature.",
  assets: defs,
  titleArtFiles,
  aliases,
};
const result = await format(JSON.stringify(out, null, 2), { parser: "json" });
const output = resolve(root, "docs/assets/ui-art-manifest.json");
if (process.argv.includes("--check"))
  assert.equal(await readFile(output, "utf8"), result, "UI art manifest is stale");
else await writeFile(output, result);
console.log(
  JSON.stringify({
    assets: defs.length,
    icons: defs.filter((x) => x.implementation.kind === "icon").length,
    aliases: aliases.length,
    complete: true,
  }),
);
