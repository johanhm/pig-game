import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  chunkFeatures,
  chunkKey,
  emptyJournal,
  generateChunk,
  globalCell,
  MAX_EDIT_CELLS,
  sampleBaseCell,
  sampleCell,
  splitCell,
  TerrainMaterial,
  terrainCellId,
  terrainHeight,
  type CellCoord,
  type TerrainEdit,
} from "../terrain";
import {
  boardDrill,
  createDrillState,
  decodeDrillState,
  DRILL_BODY_RADIUS,
  DRILL_SUPPORT_HEIGHT,
  drillSweptCells,
  drillHalfHeight,
  drillArcHalfHeight,
  exitDrill,
  isDrillBodyClear,
  MAX_FALL_TICKS,
  MAX_PROBED_CELLS,
  MOVEMENT_STEP,
  planTreeHarvest,
  recallDrill,
  recallProtection,
  scanNearby,
  SCAN_RADIUS,
  SCAN_STRIDE,
  stepDrill,
  applyHandTool,
  type DrillInput,
  type DrillState,
  type MiningAccess,
  type MiningWorld,
} from "./index";
import { removeCells } from "./resources";
import { sweptCells } from "./occupancy";
const spec = { seed: 20894, generatorVersion: 1 } as const;
function world(): MiningWorld {
  return { spec, journal: emptyJournal(), resourceClaims: [] };
}
function ready(w: MiningWorld, center: CellCoord = [0, -80, 0], radius = 2): MiningAccess {
  const { chunk } = splitCell(center),
    readyRevisions: Record<string, number> = {};
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++)
      for (let z = -radius; z <= radius; z++)
        readyRevisions[chunkKey([chunk[0] + x, chunk[1] + y, chunk[2] + z])] = w.journal.revision;
  return { readyRevisions };
}
function edited(w: MiningWorld, edits: readonly TerrainEdit[]): MiningWorld {
  if (w.spec.generatorVersion !== 1) throw Error("Raw V1 fixture required");
  let journal = w.journal;
  for (let i = 0; i < edits.length; i += MAX_EDIT_CELLS)
    journal = applyTerrainEdits(w.spec, journal, edits.slice(i, i + MAX_EDIT_CELLS)).journal;
  return { ...w, journal };
}
function boxAir(w: MiningWorld, low: CellCoord, high: CellCoord): MiningWorld {
  const edits: TerrainEdit[] = [];
  for (let x = low[0]; x <= high[0]; x++)
    for (let y = low[1]; y <= high[1]; y++)
      for (let z = low[2]; z <= high[2]; z++)
        edits.push({ cell: [x, y, z], material: TerrainMaterial.Air });
  return edited(w, edits);
}
const forward: DrillInput = { direction: [0, 0, 1], throttle: 1, dig: true };
function parkedTunnel() {
  const w = boxAir(world(), [-5, -82, -7], [5, -77, -1]);
  const access = ready(w),
    state = createDrillState([0, -82 + DRILL_SUPPORT_HEIGHT, -3]);
  const boarded = boardDrill(w, access, state, [4, -81.2, -3]);
  expect(boarded.status).toBe("boarded");
  return { w, state: boarded.state, access };
}

describe("hand tools and durable resource identities", () => {
  it("checks reach, line of sight, tool type, readiness and protection", () => {
    const w = world(),
      h = terrainHeight(spec, 0, 0),
      target: CellCoord = [0, h, 0];
    const access = ready(w, target),
      origin: CellCoord = [0.5, h + 1.5, 0.5];
    expect(sampleBaseCell(spec, target)).toBe(TerrainMaterial.Grass);
    expect(applyHandTool(w, access, origin, target, "pickaxe").status).toBe("wrong-tool");
    expect(applyHandTool(w, access, [100, h + 1, 0], target, "shovel").status).toBe("out-of-reach");
    expect(applyHandTool(w, { readyRevisions: {} }, origin, target, "shovel").status).toBe(
      "waiting-chunks",
    );
    expect(
      applyHandTool(
        w,
        { ...access, protectedCellIds: new Set([terrainCellId(spec, target)]) },
        origin,
        target,
        "shovel",
      ).status,
    ).toBe("blocked");
    const mined = applyHandTool(w, access, origin, target, "shovel");
    expect(mined.status).toBe("removed");
    expect(mined.grants).toEqual([{ id: terrainCellId(spec, target), material: "soil" }]);
    expect(sampleCell(spec, target, mined.world.journal)).toBe(TerrainMaterial.Air);
    expect(applyHandTool(w, access, origin, [0, h - 3, 0], "shovel").status).toBe("out-of-reach");
    expect(applyHandTool(w, access, origin, [0, h - 2, 0], "shovel").status).toBe("blocked");
    const tunnel = boxAir(w, [0, -80, -1], [0, -80, -1]);
    expect(
      applyHandTool(tunnel, ready(tunnel), [0.5, -79.5, -0.5], [0, -80, 1], "pickaxe").status,
    ).toBe("blocked");
    expect(
      applyHandTool(tunnel, ready(tunnel), [0.5, -79.5, -0.5], [0, -80, 0], "pickaxe").status,
    ).toBe("removed");
  });
  it("cannot farm restored original gems or manufactured materials", () => {
    const w = world(),
      chunk = generateChunk(spec, [0, -5, 0]),
      index = chunk.materials.indexOf(TerrainMaterial.Gem);
    expect(index).toBeGreaterThanOrEqual(0);
    const cell = globalCell(chunk.coord, index);
    const first = removeCells(w, ready(w), [cell]);
    expect(first.grants).toEqual([{ id: terrainCellId(spec, cell), material: "gem" }]);
    const restored = edited(first.world, [{ cell, material: TerrainMaterial.Gem }]);
    const replay = removeCells(restored, ready(restored), [cell]);
    expect(replay.status).toBe("removed");
    expect(replay.grants).toEqual([]);
    expect(replay.world.resourceClaims).toEqual(first.world.resourceClaims);
    const placed = edited(w, [{ cell: [0, 40, 0], material: TerrainMaterial.Stone }]);
    expect(removeCells(placed, ready(placed, [0, 40, 0]), [[0, 40, 0]]).grants).toEqual([]);
    expect(removeCells(w, ready(w), [[0, -96, 0]]).status).toBe("blocked");
    expect(() =>
      removeCells(w, ready(w), new Array<CellCoord>(MAX_EDIT_CELLS + 1).fill(cell)),
    ).toThrow(RangeError);
  });
  it("returns tree tombstone and wood grant together, with no repeat grant", () => {
    const w = world(),
      tree = {
        entityId: "tree.origin.1",
        position: [1, 0, 0] as CellCoord,
        removed: false,
        protected: false,
      };
    const harvest = planTreeHarvest(w, [0, 0, 0], tree);
    expect(harvest.objectTombstone).toEqual({ entityId: tree.entityId, kind: "removed" });
    expect(harvest.grants).toEqual([{ id: `tree.${tree.entityId}`, material: "wood" }]);
    expect(planTreeHarvest(harvest.world, [0, 0, 0], tree).grants).toEqual([]);
    expect(planTreeHarvest(w, [0, 0, 0], { ...tree, removed: true }).status).toBe(
      "already-removed",
    );
    expect(planTreeHarvest(w, [0, 0, 0], { ...tree, protected: true }).status).toBe("blocked");
  });
});

describe("arcade drill bounded occupancy and resource transactions", () => {
  it("decodes exact serialized drill state and rejects inconsistent or invalid poses", () => {
    const { state } = parkedTunnel();
    expect(decodeDrillState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(decodeDrillState({ ...state, heading: [0, 0, 0] })).toBeNull();
    expect(decodeDrillState({ ...state, occupied: false })).toBeNull();
    expect(decodeDrillState({ ...state, mode: "falling", fallTicks: 0 })).toBeNull();
    expect(decodeDrillState({ ...state, position: [0, Infinity, 0] })).toBeNull();
  });
  it("swept cells include every dense-sampled intermediate body at local and distant coordinates", () => {
    for (const base of [0, 1e9, -1e9]) {
      const from: CellCoord = [base + 0.13, -80.1, base + 0.23];
      const to: CellCoord = [from[0] + 0.12, from[1] - 0.12, from[2] + 0.16];
      const swept = new Set(sweptCells(from, to, DRILL_BODY_RADIUS).map((c) => c.join(",")));
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          at: CellCoord = [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
            from[2] + (to[2] - from[2]) * t,
          ];
        for (const cell of sweptCells(at, at, DRILL_BODY_RADIUS))
          expect(swept.has(cell.join(","))).toBe(true);
      }
    }
  });
  it("grounds on measured track envelope without sphere hover and encloses all rotation/motion samples", () => {
    const from = [0.13, DRILL_SUPPORT_HEIGHT, 0.23] as const;
    const horizontal = [0, 0, 1] as const;
    const flat = drillSweptCells(from, from, horizontal);
    expect(flat.some((cell) => cell[1] < 0)).toBe(false);
    expect(flat.some((cell) => cell[1] === 0)).toBe(true);
    expect(drillHalfHeight(horizontal)).toBe(DRILL_SUPPORT_HEIGHT);
    const to = [from[0] + 0.12, from[1] - 0.12, from[2] + 0.16] as const;
    const vertical = [0, -1, 0] as const;
    const swept = new Set(drillSweptCells(from, to, horizontal, vertical).map((c) => c.join(",")));
    expect(drillArcHalfHeight(horizontal, vertical)).toBeGreaterThan(drillHalfHeight(vertical));
    for (let i = 0; i <= 48; i++) {
      const t = i / 48,
        theta = -Math.PI * 0.5 * t;
      const at = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ] as const;
      const heading = [0, Math.sin(theta), Math.cos(theta)] as const;
      for (const cell of drillSweptCells(at, at, heading))
        expect(swept.has(cell.join(","))).toBe(true);
    }
    expect(swept.size).toBeLessThan(MAX_PROBED_CELLS);
  });
  it("never pitches into solid floor before verified excavation and never rotates when blocked", () => {
    const { w, state, access } = parkedTunnel();
    const down = { direction: [0, -1, 0] as const, throttle: 1 as const, dig: false };
    const blocked = stepDrill(w, access, state, down);
    expect(blocked.status).toBe("blocked");
    expect(blocked.state).toEqual(state);
    const cut = stepDrill(w, access, state, { ...down, dig: true });
    expect(cut.status).toBe("excavating");
    expect(cut.state).toEqual(state);
    expect(stepDrill(cut.world, access, cut.state, { ...down, dig: true }).status).toBe(
      "waiting-chunks",
    );
    const fresh = stepDrill(cut.world, ready(cut.world), cut.state, { ...down, dig: true });
    expect(["moved", "falling", "excavating"]).toContain(fresh.status);
    expect(isDrillBodyClear(fresh.world, ready(fresh.world), fresh.state)).toBe(true);
  });
  it("checks exact swept sphere without horizontal floor clipping or diagonal tunnelling", () => {
    const from: CellCoord = [0, -80, -3],
      to: CellCoord = [0, -80, -3 + MOVEMENT_STEP];
    const cells = sweptCells(from, to, DRILL_BODY_RADIUS);
    expect(cells).toContainEqual([0, -80, 0]);
    expect(cells.some((cell) => cell[1] < -83)).toBe(false);
    expect(cells.length).toBeLessThan(MAX_PROBED_CELLS);
    expect(() => sweptCells(from, [0, -80, 10], DRILL_BODY_RADIUS)).toThrow(RangeError);
    const diagonal = sweptCells(from, [0.15, -80, -2.8], DRILL_BODY_RADIUS);
    expect(diagonal).toContainEqual([0, -80, 0]);
  });
  it("excavates across chunk boundaries before moving, refusing stale revisions", () => {
    const { w, state, access } = parkedTunnel();
    expect(stepDrill(w, access, state, { ...forward, dig: false }).status).toBe("blocked");
    const cut = stepDrill(w, access, state, forward);
    expect(cut.status).toBe("excavating");
    expect(cut.state.position).toEqual(state.position);
    expect(cut.changedCells.length).toBeGreaterThan(0);
    expect(cut.changedCells.length).toBeLessThanOrEqual(MAX_EDIT_CELLS);
    expect(cut.dirtyChunks).toContain("0,-5,0");
    expect(cut.dirtyChunks).toContain("0,-5,-1");
    expect(stepDrill(cut.world, access, cut.state, forward).status).toBe("waiting-chunks");
    const moved = stepDrill(cut.world, ready(cut.world), cut.state, forward);
    expect(moved.status).toBe("moved");
    expect(moved.state.position).toEqual([0, state.position[1], -2.75]);
    expect(isDrillBodyClear(moved.world, ready(moved.world), moved.state)).toBe(true);
    const reverse = stepDrill(moved.world, ready(moved.world), moved.state, {
      ...forward,
      throttle: -1,
    });
    expect(reverse.status).toBe("moved");
    expect(reverse.state.position).toEqual(state.position);
    expect(reverse.world).toBe(moved.world);
    expect(stepDrill(w, access, state, forward)).toEqual(cut);
  });
  it("drives over a one-voxel terrace, never cutting or climbing a taller wall or obstacle", () => {
    const floor: TerrainEdit[] = [];
    for (let x = -6; x <= 6; x++)
      for (let z = -6; z <= 6; z++) {
        floor.push({ cell: [x, 63, z], material: TerrainMaterial.Stone });
        if (z >= 3) floor.push({ cell: [x, 64, z], material: TerrainMaterial.Stone });
      }
    const w = edited(world(), floor);
    const input = { ...forward, dig: false };
    const pose = createDrillState([0, 64 + DRILL_SUPPORT_HEIGHT, 0]);
    const access = ready(w, [0, 64, 0]);
    const boarded = boardDrill(w, access, pose, [4, 64.8, 0]);
    expect(boarded.status).toBe("boarded");
    const climbed = stepDrill(w, access, boarded.state, input);
    expect(climbed.status).toBe("moved");
    expect(climbed.state.position).toEqual([0, 65 + DRILL_SUPPORT_HEIGHT, MOVEMENT_STEP]);
    expect(climbed.world).toBe(w);
    expect(climbed.changedCells).toEqual([]);
    expect(isDrillBodyClear(w, access, climbed.state)).toBe(true);
    const wall: TerrainEdit[] = [];
    for (let x = -6; x <= 6; x++) wall.push({ cell: [x, 65, 3], material: TerrainMaterial.Stone });
    const taller = edited(w, wall);
    const refused = stepDrill(taller, ready(taller, [0, 64, 0]), boarded.state, input);
    expect(refused.status).toBe("blocked");
    expect(refused.state).toBe(boarded.state);
    expect(refused.world).toBe(taller);
    expect(
      stepDrill(
        w,
        { ...access, blockedCell: (cell) => cell[2] === 3 && cell[1] >= 64 },
        boarded.state,
        input,
      ).status,
    ).toBe("blocked");
    const cutting = stepDrill(w, access, boarded.state, forward);
    expect(cutting.status).toBe("excavating");
    expect(cutting.state.position).toEqual(boarded.state.position);
  });
  it("does not alter terrain when any swept cell is protected or not ready", () => {
    const { w, state, access } = parkedTunnel();
    const key = terrainCellId(spec, [0, -80, 0]);
    expect(
      stepDrill(w, { ...access, protectedCellIds: new Set([key]) }, state, forward).status,
    ).toBe("blocked");
    const incomplete = { ...access.readyRevisions };
    delete incomplete["0,-5,0"];
    const waiting = stepDrill(w, { readyRevisions: incomplete }, state, forward);
    expect(waiting.status).toBe("waiting-chunks");
    expect(waiting.world).toBe(w);
    expect(waiting.state.position).toEqual(state.position);
  });
  it("safe exit, recall and explicit protection; no silent terrain reset", () => {
    const { w, state, access } = parkedTunnel();
    const exited = exitDrill(w, access, state);
    expect(exited.status).toBe("exited");
    expect(exited.state.occupied).toBe(false);
    expect(exited.exitPosition).toBeDefined();
    const displaced: DrillState = {
      ...state,
      position: [0, -80, -4],
      mode: "falling",
      fallTicks: 4,
    };
    const recalled = recallDrill(w, access, displaced);
    expect(recalled.status).toBe("recalled");
    expect(recalled.state.position).toEqual(state.recallAnchor);
    expect(recalled.state.fallTicks).toBe(0);
    expect(recalled.world).toBe(w);
    expect(recallDrill(w, { readyRevisions: {} }, displaced).status).toBe("waiting-chunks");
    const protection = recallProtection(w, state);
    expect(protection.size).toBeGreaterThan(0);
    const sealed = edited(w, [{ cell: [0, -80, -3], material: TerrainMaterial.Stone }]);
    const refused = recallDrill(sealed, ready(sealed), displaced);
    // Recovery may find another safe pose, but never silently overwrite blocks.
    expect(refused.world).toBe(sealed);
    expect(sampleCell(spec, [0, -80, -3], sealed.journal)).toBe(TerrainMaterial.Stone);
    if (refused.status === "recalled")
      expect(isDrillBodyClear(sealed, ready(sealed), refused.state)).toBe(true);
  });
  it("falls harmlessly into a genuine seeded cave and lands or recalls without damage", () => {
    const { w, state } = parkedTunnel();
    let chamber: CellCoord | undefined;
    for (let x = -5; x <= 5 && !chamber; x++)
      for (let z = -5; z <= 5 && !chamber; z++)
        for (const feature of chunkFeatures(spec, [x, -2, z]))
          if (feature.kind === "chamber" && feature.radius >= 8) {
            chamber = feature.from;
            break;
          }
    expect(chamber).toBeDefined();
    if (!chamber) throw new Error("Missing generated cave");
    const access = {
      readyRevisions: { ...ready(w).readyRevisions, ...ready(w, chamber).readyRevisions },
    };
    let falling: DrillState = { ...state, position: chamber };
    const first = stepDrill(w, access, falling, { ...forward, throttle: 0 });
    expect(first.status).toBe("falling");
    falling = first.state;
    let terminal = "";
    for (let tick = 0; tick < MAX_FALL_TICKS + 2; tick++) {
      const next = stepDrill(w, access, falling, { ...forward, throttle: 0 });
      expect(next.world).toBe(w);
      falling = next.state;
      if (next.status === "landed" || next.status === "recalled") {
        terminal = next.status;
        break;
      }
      expect(next.status).toBe("falling");
    }
    expect(["landed", "recalled"]).toContain(terminal);
    expect(isDrillBodyClear(w, access, falling)).toBe(true);
    expect(falling.fallTicks).toBe(0);
  });
});

describe("fictional nearby scanner", () => {
  it("reports only bounded coarse samples from authoritative ready cells and hides claimed gems", () => {
    const w = world(),
      chunk = generateChunk(spec, [0, -5, 0]),
      index = chunk.materials.indexOf(TerrainMaterial.Gem),
      gem = globalCell(chunk.coord, index);
    const field = scanNearby(w, ready(w, gem), gem);
    expect(field.radius).toBe(SCAN_RADIUS);
    expect(field.stride).toBe(SCAN_STRIDE);
    expect(field.origin).toEqual(gem);
    expect(field.samples.some((s) => s.kind === "gem" && s.offset.every((v) => v === 0))).toBe(
      true,
    );
    expect(
      field.samples.every(
        (s) =>
          s.offset.every((v) => v % SCAN_STRIDE === 0) &&
          s.offset.reduce((sum, v) => sum + v * v, 0) <= SCAN_RADIUS ** 2,
      ),
    ).toBe(true);
    expect(field.samples.length).toBeLessThanOrEqual(((2 * SCAN_RADIUS) / SCAN_STRIDE + 1) ** 3);
    const claimed = { ...w, resourceClaims: [terrainCellId(spec, gem)] };
    expect(
      scanNearby(claimed, ready(claimed, gem), gem).samples.some(
        (s) => s.kind === "gem" && s.offset.every((v) => v === 0),
      ),
    ).toBe(false);
    expect(
      scanNearby(w, { readyRevisions: {} }, gem).samples.every((s) => s.kind === "unknown"),
    ).toBe(true);
    const dug = boxAir(w, [-1, -81, -1], [1, -79, 1]);
    expect(
      scanNearby(dug, ready(dug), [0, -80, 0]).samples.some(
        (s) => s.kind === "cavity" && s.offset.every((v) => v === 0),
      ),
    ).toBe(true);
    expect(scanNearby(w, ready(w, [0, 40, 0]), [0, 40, 0]).samples).toEqual([]);
  });
});
