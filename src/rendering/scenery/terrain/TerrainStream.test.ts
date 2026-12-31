import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  emptyJournal,
  sampleCell,
  TerrainMaterial,
  type TerrainSpec,
} from "../../../domain/terrain";
import { TerrainStream } from "./TerrainStream";
import type { AsyncMeshWorker, MeshTicket } from "./meshQueue";
import { executeTerrainMesh, type TerrainMeshJob, type TerrainMeshResult } from "./terrainMeshJob";
const spec: TerrainSpec = { seed: 42, generatorVersion: 1 };
class InlineWorker implements AsyncMeshWorker<TerrainMeshJob, TerrainMeshResult> {
  jobs: MeshTicket<TerrainMeshJob>[] = [];
  async run(ticket: MeshTicket<TerrainMeshJob>) {
    this.jobs.push(ticket);
    return executeTerrainMesh(ticket);
  }
  dispose() {}
}
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
describe("terrain stream lifecycle", () => {
  it("converges bounded selected keys and remeshes actual edited terrain", async () => {
    const worker = new InlineWorker(),
      stream = new TerrainStream(spec, 3, [worker]);
    const journal = emptyJournal();
    stream.refresh([0, -8, 0], journal);
    await settle();
    expect(stream.status.resident).toBe(3);
    expect(stream.status.inFlight).toBe(0);
    const cell = [0, -12, 1] as const;
    const target =
      sampleCell(spec, cell) === TerrainMaterial.Air ? TerrainMaterial.Soil : TerrainMaterial.Air;
    const edited = applyTerrainEdits(spec, journal, [{ cell, material: target }]);
    stream.refresh([0, -8, 0], edited.journal, edited.dirtyChunks);
    await settle();
    expect(stream.status.resident).toBe(3);
    expect(Object.values(stream.visualReadyRevisions)).toEqual([1, 1, 1]);
    expect(worker.jobs.some((t) => t.job.revision === 1 && t.job.key === "0,-1,0")).toBe(true);
    expect(() => stream.refresh([0, -8, 0], journal)).toThrow();
    stream.refresh([1024, 0, 0], edited.journal);
    await settle();
    expect(stream.status.resident).toBe(3);
    expect(stream.group.children.every((mesh) => mesh.position.x > 900)).toBe(true);
    stream.dispose();
    expect(stream.status.resident).toBe(0);
  });
});
