import {
  bindTerrainHeader,
  sameTerrainIdentity,
  type BoundTerrain,
  type TerrainIdentity,
  type TerrainAuthority,
} from "./terrainAuthority";
import type { SavedSite } from "./persistence";
import type { SiteTemplate } from "./sitePlanGeometry";

/** Structured-cloneable identity/bootstrap data. No closures, content import or
 * journal included. Rehydrate once per worker/session, never per mesh face. */
export interface TerrainDescriptor {
  readonly identity: TerrainIdentity;
  readonly sites: readonly SavedSite[];
  readonly templates: readonly SiteTemplate[];
}
export function terrainDescriptor(bound: BoundTerrain): TerrainDescriptor {
  return {
    identity: bound.authority.identity,
    sites: bound.plan?.savedSites ?? [],
    templates: bound.plan?.sites.map((site) => site.template) ?? [],
  };
}
export function bindTerrainDescriptor(descriptor: TerrainDescriptor): TerrainAuthority {
  const bound = bindTerrainHeader(
    {
      schemaVersion: 1,
      worldId: "terrain-worker",
      spec: descriptor.identity,
      revision: 0,
      terrainRevision: 0,
      sites: descriptor.sites,
    },
    descriptor.templates,
  );
  if (!sameTerrainIdentity(bound.authority.identity, descriptor.identity))
    throw Error("Terrain worker descriptor mismatch");
  return bound.authority;
}
