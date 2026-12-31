import { describe, expect, it } from "vitest";
import { starterSiteTemplates } from "../../content/world/siteTemplates";
import {
  createNewComposedTerrain,
  bindTerrainHeader,
  createRawTerrainAuthority,
  decodeTerrainIdentity,
} from "./terrainAuthority";
import { terrainDescriptor, bindTerrainDescriptor } from "./terrainDescriptor";
import { createWorldSnapshot } from "./persistence";
import {
  chunkKey,
  splitCell,
  globalCell,
  terrainHeight,
  TerrainMaterial,
  emptyJournal,
  type CellCoord,
} from "../terrain";
import { planTerrainMutation } from "./terrainMutation";

const world = createNewComposedTerrain(12345, starterSiteTemplates);
if (!world.plan) throw Error("new mountains require generated site plan");
const plan = world.plan,
  authority = world.authority;
describe("fresh V4 mountain world authority", () => {
  it("pins final raw3 composed4 and exact site records, rejects mismatched identities", () => {
    expect(authority.identity).toMatchObject({
      seed: 12345,
      generatorVersion: 4,
      rawGeneratorVersion: 3,
      siteBaseVersion: 2,
    });
    const snapshot = createWorldSnapshot(
      authority.codec,
      "mountains",
      authority.identity,
      plan.savedSites,
    );
    if (!snapshot.ok) throw Error(snapshot.message);
    const rebound = bindTerrainHeader(snapshot.value.header, starterSiteTemplates);
    expect(rebound.authority.identity).toEqual(authority.identity);
    expect(rebound.plan?.savedSites).toEqual(plan.savedSites);
    expect(bindTerrainDescriptor(terrainDescriptor(world)).identity).toEqual(authority.identity);
    expect(decodeTerrainIdentity({ ...authority.identity, rawGeneratorVersion: 1 })).toBeNull();
    expect(
      authority.codec.decodeSpec({
        ...authority.identity,
        sitePlanFingerprint: "sitebase.v2.0000000000000000",
      }),
    ).toBeNull();
  });
  it("matches high surface to actual material, composed chunk and one-time V4 edit claim", () => {
    let peak: CellCoord = [0, -95, 0];
    for (let x = -32; x <= 32; x += 4)
      for (let z = 112; z <= 224; z += 4) {
        const y = authority.surfaceHeight(x, z) - 1;
        if (y > peak[1] && authority.sampleBase([x, y, z]) === TerrainMaterial.Grass)
          peak = [x, y, z];
      }
    expect(peak[1]).toBeGreaterThan(45);
    expect(authority.sampleBase([peak[0], peak[1] + 1, peak[2]])).toBe(TerrainMaterial.Air);
    const coord = splitCell(peak).chunk,
      chunk = authority.generateChunk(coord);
    for (let index = 0; index < chunk.materials.length; index++)
      if (chunk.materials[index] !== authority.sampleBase(globalCell(coord, index)))
        throw Error("High mountain chunk scalar mismatch");
    const header = {
      schemaVersion: 1 as const,
      worldId: "mountains",
      spec: authority.identity,
      revision: 0,
      terrainRevision: 0,
      sites: plan.savedSites,
    };
    const mined = planTerrainMutation(
      authority,
      { header, journal: emptyJournal(), knownKeys: new Set([chunkKey(coord)]) },
      new Set(),
      [{ cell: peak, material: TerrainMaterial.Air }],
    );
    if (!mined.ok || mined.kind !== "commit") throw Error("No high mountain edit");
    expect(mined.grants).toEqual([{ id: authority.claimId(peak), material: "soil" }]);
    expect(authority.claimId(peak)).toMatch(/^voxel\.v4\.12345\.sitebase\.v2\./);
    expect(authority.generateChunk(coord, mined.journal).materials[splitCell(peak).index]).toBe(
      TerrainMaterial.Air,
    );
    expect(authority.codec.validateJournal(authority.identity, mined.journal)).toBe(true);
    const raw = createRawTerrainAuthority({ seed: 12345, generatorVersion: 3 });
    expect(raw.surfaceHeight(peak[0], peak[2])).toBe(
      terrainHeight({ seed: 12345, generatorVersion: 3 }, peak[0], peak[2]) + 1,
    );
    expect(raw.classifyClaim(authority.claimId(peak))).toBeNull();
  });
});
