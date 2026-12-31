import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkArchitecture } from "./check-architecture.mjs";

function check(files, compilerOptions = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pig-architecture-"));
  try {
    fs.writeFileSync(
      path.join(directory, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { moduleResolution: "bundler", module: "esnext", ...compilerOptions },
      }),
    );
    for (const [filename, body] of Object.entries(files)) {
      const target = path.join(directory, "src", filename);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, body);
    }
    return checkArchitecture(directory).violations;
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test("valid domain → no infrastructure, application binds content and app uses app-level interfaces", () => {
  assert.deepEqual(
    check({
      "domain/model.ts": "export type State = number;",
      "content/data.ts": 'import type { State } from "../domain/model"; export const data:State=1;',
      "application/game.ts": 'export { data } from "../content/data";',
      "app/App.tsx": 'import { data } from "../application/game";',
    }),
    [],
  );
});
test("blocks reverse dependence through static, type, alias, re-export and dynamic imports", () => {
  for (const body of [
    'import { data } from "../content/data";',
    'import type { Data } from "../content/data";',
    'type Bad = import("../content/data").Data;',
    'export { data } from "../content/data";',
    'void import("../content/data");',
    'import { data } from "@content/data";',
  ]) {
    assert.match(
      check(
        {
          "domain/model.ts": body,
          "content/data.ts": "export const data=1; export type Data=number;",
        },
        { baseUrl: ".", paths: { "@content/*": ["src/content/*"] } },
      ).join("\n"),
      /domain cannot import content/,
    );
  }
});
test("rejects packages in pure domain and nonliteral dynamic or require/glob bypass", () => {
  assert.match(
    check({
      "domain/model.ts":
        'import React from "react"; void import(variable); require("../ui/A"); import.meta.glob("../**");',
    }).join("\n"),
    /domain cannot import external package react/,
  );
  assert.equal(
    check({
      "domain/model.ts": 'void import(variable); require("../ui/A"); import.meta.glob("../**");',
    }).length,
    3,
  );
});
test("rejects cycles and production imports of tests", () => {
  const errors = check({
    "domain/a.ts": 'import "./b";',
    "domain/b.ts": 'import "./a"; import "./a.test";',
    "domain/a.test.ts": 'import "./a";',
  });
  assert.match(errors.join("\n"), /dependency cycle/);
  assert.match(errors.join("\n"), /domain cannot import test/);
});
test("rejects rendering internal imports and unknown layer", () => {
  const errors = check({
    "app/App.tsx": 'import "../rendering/actors/Pig";',
    "rendering/actors/Pig.tsx": 'import "../runtime/Renderer";',
    "rendering/runtime/Renderer.tsx": "export {};",
    "misc.ts": "export {};",
  });
  assert.match(errors.join("\n"), /public entry points/);
  assert.match(errors.join("\n"), /actors cannot import rendering\/runtime/);
  assert.match(errors.join("\n"), /unclassified source/);
});
