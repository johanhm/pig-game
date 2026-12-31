import { describe, expect, it } from "vitest";
import { decodeTerrainSpec, parseChunkKey, validateTerrainJournal } from "../../domain/terrain";
import type { TerrainSpec, TerrainMaterial } from "../../domain/terrain";
import type { TerrainPersistenceCodec } from "../../domain/world/persistence";
import { classifyWorldStorageError, openWorldStorage } from "./index";
const codec: TerrainPersistenceCodec<TerrainSpec, TerrainMaterial> = {
  decodeSpec: decodeTerrainSpec,
  validateJournal: validateTerrainJournal,
  isChunkKey: (key) => parseChunkKey(key) !== null,
};
describe("platform world storage error handling", () => {
  it("classifies explicit quota, version, security and abort errors", () => {
    expect(classifyWorldStorageError(new DOMException("full", "QuotaExceededError"))).toMatchObject(
      { ok: false, kind: "quota" },
    );
    expect(classifyWorldStorageError(new DOMException("future", "VersionError"))).toMatchObject({
      ok: false,
      kind: "unsupported-version",
    });
    expect(classifyWorldStorageError(new DOMException("denied", "SecurityError"))).toMatchObject({
      ok: false,
      kind: "unavailable",
    });
    expect(classifyWorldStorageError(new DOMException("aborted", "AbortError"))).toMatchObject({
      ok: false,
      kind: "aborted",
    });
  });
  it("reports a deterministic inaccessible/quota factory without claiming persistence", async () => {
    const quota = {
      open() {
        throw new DOMException("full", "QuotaExceededError");
      },
    } as unknown as IDBFactory;
    expect(await openWorldStorage(codec, { factory: quota })).toMatchObject({
      ok: false,
      kind: "quota",
    });
    const unavailable = {
      open() {
        throw new DOMException("denied", "SecurityError");
      },
    } as unknown as IDBFactory;
    expect(await openWorldStorage(codec, { factory: unavailable })).toMatchObject({
      ok: false,
      kind: "unavailable",
    });
  });
});
