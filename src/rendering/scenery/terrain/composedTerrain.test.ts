import { describe, expect, it } from "vitest";
import { starterSiteTemplates } from "../../../content/world/siteTemplates";
import {
  chunkKey,
  chunkOrigin,
  emptyJournal,
  splitCell,
  TerrainMaterial,
  type CellCoord,
  type ChunkCoord,
} from "../../../domain/terrain";
import {
  createNewComposedTerrain,
  createRawTerrainAuthority,
} from "../../../domain/world/terrainAuthority";
import { bindTerrainDescriptor, terrainDescriptor } from "../../../domain/world/terrainDescriptor";
import { TerrainCollisionCache } from "../../../domain/world/terrainCollision";
import { TerrainStream } from "./TerrainStream";
import {
  executeTerrainMesh,
  paddedChunk,
  terrainMeshJob,
  type TerrainMeshJob,
  type TerrainMeshResult,
} from "./terrainMeshJob";
import type { AsyncMeshWorker, MeshTicket } from "./meshQueue";
import { paddedIndex } from "./voxelMesher";

const bound = createNewComposedTerrain(12345, starterSiteTemplates);
if (!bound.plan) throw Error("Expected generated terrain plan");
const fill = bound.plan.gradeColumns.find((column) => column.targetY > column.naturalY);
if (!fill) throw Error("No composed fill fixture");
const cell: CellCoord = [fill.x, fill.targetY - 1, fill.z],
  coord = splitCell(cell).chunk,
  key = chunkKey(coord);
const descriptor = terrainDescriptor(bound),
  authority = bindTerrainDescriptor(descriptor);
class InlineWorker implements AsyncMeshWorker<TerrainMeshJob, TerrainMeshResult> {
  readonly jobs: MeshTicket<TerrainMeshJob>[] = [];
  async run(ticket: MeshTicket<TerrainMeshJob>) {
    this.jobs.push(ticket);
    return executeTerrainMesh(ticket, authority);
  }
  dispose() {}
}
async function settle() {
  for (let i = 0; i < 80; i++) await Promise.resolve();
}
describe("composed terrain worker/readiness", () => {
  it("uses the bound composed base for complete core and six face halos after a graded-fill edit", () => {
    const journal = authority.applyEdits(emptyJournal(), [
      { cell, material: TerrainMaterial.Air },
    ]).journal;
    const job = terrainMeshJob(authority.identity, coord, journal, "detailed");
    expect(() => paddedChunk(job)).toThrow(/bound authority/);
    expect(() =>
      paddedChunk(job, createRawTerrainAuthority({ seed: 12345, generatorVersion: 1 })),
    ).toThrow(/bound authority/);
    const padded = paddedChunk(job, authority),
      origin = chunkOrigin(coord);
    for (let z = -1; z <= 16; z++)
      for (let y = -1; y <= 16; y++)
        for (let x = -1; x <= 16; x++) {
          if ([x, y, z].filter((value) => value < 0 || value >= 16).length > 1) continue;
          if (
            padded.materials[paddedIndex(16, x, y, z)] !==
            authority.sample([origin[0] + x, origin[1] + y, origin[2] + z], journal)
          )
            throw Error("Composed halo mismatch");
        }
    const result = executeTerrainMesh({ job, token: 1 }, authority);
    expect(result.identity).toEqual(authority.identity);
    expect(result.buffers.quads).toBeGreaterThan(0);
  });
  it("requires fetched halo and visible exact revision before logical collision reads; remeshes committed hole", async () => {
    const worker = new InlineWorker(),
      stream = new TerrainStream(descriptor, 3, [worker]),
      collision = new TerrainCollisionCache(authority);
    const focus: [number, number, number] = [cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5];
    const journal = emptyJournal(),
      known = new Set(stream.requiredKeys(focus));
    expect(() => stream.refresh(focus, journal)).toThrow(/loaded core and halo/);
    stream.refresh(focus, journal, undefined, new Set([key]));
    await settle();
    expect(stream.status.resident).toBe(0);
    collision.update(journal, new Set([key]), stream.visualReadyRevisions);
    expect(collision.read(cell)).toBe("unready");
    stream.refresh(focus, journal, undefined, known);
    await settle();
    collision.update(journal, known, stream.visualReadyRevisions);
    expect(collision.read(cell)).toBe(TerrainMaterial.Grass);
    expect(collision.readyRevisions[key]).toBe(0);
    const edited = authority.applyEdits(journal, [{ cell, material: TerrainMaterial.Air }]);
    stream.refresh(focus, edited.journal, edited.dirtyChunks, known);
    collision.update(edited.journal, known, stream.visualReadyRevisions);
    expect(collision.read(cell)).toBe("unready");
    await settle();
    collision.update(edited.journal, known, stream.visualReadyRevisions);
    expect(collision.read(cell)).toBe(TerrainMaterial.Air);
    expect(collision.readyRevisions[key]).toBe(1);
    expect(worker.jobs.some((ticket) => ticket.job.revision === 1 && ticket.job.key === key)).toBe(
      true,
    );
    stream.dispose();
  });
  it("keeps core+halo query within storage key budget while retaining nearby chunks", () => {
    const worker = new InlineWorker(),
      stream = new TerrainStream(descriptor, 96, [worker]);
    const focus: [number, number, number] = [0, 0, 0],
      keys = stream.requiredKeys(focus);
    expect(keys.length).toBeLessThanOrEqual(256);
    stream.refresh(focus, emptyJournal(), undefined, new Set());
    for (const offset of [
      [16, 0, 0],
      [-16, 16, -16],
      [0, -16, 16],
    ] as ChunkCoord[])
      expect(stream.requiredKeys(offset).length).toBeLessThanOrEqual(256);
    stream.dispose();
  });
});
