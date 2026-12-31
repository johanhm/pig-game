// Browser-only test fixture bundled into an isolated synthetic same-origin document.
// This is never imported by the game entrypoint or production source.
export { openWorldStorage } from "../../../src/platform/worldStorage";
export { deriveWorldCommit } from "../../../src/domain/world/persistence";
export {
  applyTerrainEdits,
  decodeTerrainSpec,
  parseChunkKey,
  validateTerrainJournal,
  sampleBaseCell,
  terrainCellId,
  TerrainMaterial,
} from "../../../src/domain/terrain";
