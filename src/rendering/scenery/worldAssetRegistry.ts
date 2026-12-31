import type { Vector3Like, WorldInteractable } from "../../domain/model";
import type {
  AssetManifestEntry,
  OpenWorldRenderView,
  WorldPlacement,
} from "../../domain/world/types";
import { placementFootprint } from "../../domain/world/spatial";

export type AssetLod = AssetManifestEntry["lods"][number];
export type AssetLodLevel = AssetLod["level"];
export interface PlacementSelection {
  readonly placement: WorldPlacement;
  readonly asset: AssetManifestEntry;
  readonly lod: AssetLod;
  readonly interaction?: WorldInteractable;
}

const lodHysteresis = 2;

/** Distance to the footprint, not its center; independent of camera tilt and vertical jumps. */
export function placementDistance(
  asset: AssetManifestEntry,
  placement: WorldPlacement,
  focus: Vector3Like,
): number {
  const box = placementFootprint(asset, placement);
  const x = Math.max(box.minX - focus.x, 0, focus.x - box.maxX);
  const z = Math.max(box.minZ - focus.z, 0, focus.z - box.maxZ);
  return Math.hypot(x, z);
}

export function selectAssetLod(
  asset: AssetManifestEntry,
  distance: number,
  previous?: AssetLodLevel,
): AssetLod | undefined {
  if (!Number.isFinite(distance) || distance < 0) return undefined;
  const previousIndex = asset.lods.findIndex((lod) => lod.level === previous);
  // A tier only drops after its outward margin. It improves immediately once well
  // inside the finer tier, avoiding repeated asset fetch/geometry churn at a boundary.
  return asset.lods.find((lod, index) => {
    const margin =
      index === previousIndex ? lodHysteresis : index < previousIndex ? -lodHysteresis : 0;
    return distance <= lod.maxDistance + margin;
  });
}

/** Only the stage-filtered canonical world read model decides which props are
 * interactive. Legacy bridge meshes already belong to the region renderer. */
export function selectPlacementRenders(
  worldView: OpenWorldRenderView,
  assets: readonly AssetManifestEntry[],
  focus: Vector3Like,
  previous?: ReadonlyMap<string, AssetLodLevel>,
): readonly PlacementSelection[] {
  const catalog = new Map(assets.map((asset) => [asset.assetId, asset]));
  const interactions = new Map(worldView.worldScene.interactables.map((item) => [item.id, item]));
  return worldView.placements.flatMap((placement) => {
    if (placement.renderOwnership === "legacy-bridge") return [];
    const asset = catalog.get(placement.assetId);
    if (!asset) return []; // The content validator catches unknown registry IDs at build time.
    const lod = selectAssetLod(
      asset,
      placementDistance(asset, placement, focus),
      previous?.get(placement.entityId),
    );
    if (!lod) return [];
    const interaction = placement.interactionId
      ? interactions.get(placement.interactionId)
      : undefined;
    // Unbound evidence markers never render, including a stale stage or incomplete view.
    if (placement.entityId.startsWith("marker.") && !interaction) return [];
    return [{ placement, asset, lod, interaction }];
  });
}

export function nativeYawCorrection(asset: AssetManifestEntry): number {
  return { "+Z": 0, "+X": -Math.PI / 2, "-Z": Math.PI, "-X": Math.PI / 2 }[asset.origin.forward];
}

export function placementSeed(entityId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < entityId.length; i++) {
    hash ^= entityId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** All registered binary models are self-contained prop GLBs; reject arbitrary
 * path/URL strings rather than accidentally fetching external assets. Vite's
 * BASE_URL must be honored when deployed at /pig-game/ on GitHub Pages. */
export function propModelUrl(source: string, publicBase: string, pageHref: string): string {
  if (!/^[a-z0-9][a-z0-9-]*\.(high|medium|low)\.glb$/.test(source))
    throw new Error(`Invalid registry GLB source: ${source}`);
  const page = new URL(pageHref);
  const base = new URL(publicBase, page);
  if (base.origin !== page.origin || !base.pathname.endsWith("/") || base.search || base.hash)
    throw new Error("Asset base must be a same-origin directory");
  return new URL(`assets/models/props/${source}`, base).href;
}
