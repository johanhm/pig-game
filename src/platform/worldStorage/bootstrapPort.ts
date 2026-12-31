import { decodeTerrainIdentity, type TerrainAuthority } from "../../domain/world/terrainAuthority";
import type { SavedSite } from "../../domain/world/persistence";
import {
  openExistingWorldStorage,
  openWorldStorage,
  readWorldMetadata,
  type OpenWorldStorageOptions,
} from ".";
/** Storage-only port. Application constructs the verified terrain authority;
 * this adapter opens/closes connections without changing content or App state. */
export function createWorldBootstrapPort(options: OpenWorldStorageOptions = {}) {
  return {
    readMetadata: (worldId: string) => readWorldMetadata(worldId, decodeTerrainIdentity, options),
    async loadWorld(authority: TerrainAuthority, worldId: string) {
      const db = await openExistingWorldStorage(authority.codec, options);
      if (!db.ok) return db;
      try {
        return await db.value.loadWorld(worldId);
      } finally {
        db.value.close();
      }
    },
    async createWorld(authority: TerrainAuthority, worldId: string, sites: readonly SavedSite[]) {
      const db = await openWorldStorage(authority.codec, options);
      if (!db.ok) return db;
      try {
        return await db.value.createWorld(worldId, authority.identity, sites);
      } finally {
        db.value.close();
      }
    },
  };
}
