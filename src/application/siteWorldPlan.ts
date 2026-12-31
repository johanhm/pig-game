import type { TerrainSpec } from "../domain/terrain";
import type { SavedSite } from "../domain/world/persistence";
import type {
  WorldLevelConfig,
  WorldRegionId,
  Vector3Like,
  OnkiActorConfig,
} from "../domain/model";
import type {
  CoordinateTuple,
  WorldPlacement,
  WorldEvidenceTarget,
  AuthoredWorldRegion,
} from "../domain/world/types";
import { buildStarterSitePlan, discoverRegionalSites } from "../domain/world/sitePlanning";
import {
  localToSite,
  siteToLocal,
  positionTuple,
  tuplePosition,
  transformSiteBounds,
  type StarterSitePlan,
  type PlannedSite,
} from "../domain/world/sitePlanGeometry";
import { starterSiteTemplates } from "../content/world/siteTemplates";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { authoredRegions } from "../content/world/regionLayout";
import {
  staticWorldPlacements,
  worldEvidenceTargets,
  authoredFootpathNodes,
  placementsForStage,
  type AuthoredFootpathNode,
} from "../content/world/placements";
import { getWorldLevelById } from "./selectors";

export function createProceduralStarterPlan(
  spec: TerrainSpec,
  options: { readonly savedSites?: readonly SavedSite[]; readonly legacyMigration?: boolean } = {},
): StarterSitePlan {
  return buildStarterSitePlan(
    spec,
    spec.generatorVersion === 3 ? mountainStarterSiteTemplates : starterSiteTemplates,
    options,
  );
}
export function createRegionalDiscovery(
  spec: TerrainSpec,
  starter: StarterSitePlan,
  rx: number,
  rz: number,
) {
  return discoverRegionalSites(
    spec,
    starter.sites.map((s) => s.template),
    starter,
    rx,
    rz,
  );
}
function getSite(plan: StarterSitePlan, role: string): PlannedSite {
  const match = plan.sites.find((s) => s.record.roleId === role);
  if (!match) throw new Error(`Missing authoritative site ${role}`);
  return match;
}
function legacyRecord(site: PlannedSite): SavedSite {
  return { ...site.record, position: site.template.legacyPosition, yaw: 0 };
}
function identity(site: PlannedSite): boolean {
  return (
    site.record.yaw === 0 &&
    site.record.position.every((n, i) => n === site.template.legacyPosition[i])
  );
}
/** Relocate an already-authored global coordinate using its original local
 * template frame. The first/migrated layout preserves exact numeric values. */
export function relocateAuthoredPoint(site: PlannedSite, point: CoordinateTuple): CoordinateTuple {
  if (identity(site)) return point;
  return localToSite(site.record, siteToLocal(legacyRecord(site), point));
}
function localPoint(site: PlannedSite, p: Vector3Like): Vector3Like {
  return tuplePosition(localToSite(site.record, positionTuple(p)));
}
function relativeVector(site: PlannedSite, p: Vector3Like): Vector3Like {
  const r = { ...site.record, position: [0, 0, 0] as const };
  return tuplePosition(localToSite(r, positionTuple(p)));
}
function relocatedOnki(site: PlannedSite, a: OnkiActorConfig): OnkiActorConfig {
  const beat = (b: NonNullable<OnkiActorConfig["reveal"]>["beats"][number]) => ({
    ...b,
    position: localPoint(site, b.position),
    facing: b.facing + site.record.yaw,
  });
  return {
    ...a,
    sightings: a.sightings?.map((s) => ({
      ...s,
      triggerPosition: localPoint(site, s.triggerPosition),
      beats: s.beats.map(beat),
    })),
    reveal: a.reveal ? { ...a.reveal, beats: a.reveal.beats.map(beat) } : undefined,
  };
}
/** Canonical relocated logic coordinates; keep original local scenic scene as
 * the renderer's reusable visual template. Do not mount two actor copies. */
export function relocateSiteScene(site: PlannedSite, local: WorldLevelConfig): WorldLevelConfig {
  return {
    ...local,
    spawnPosition: localPoint(site, local.spawnPosition),
    bounds: transformSiteBounds(site.record, local.bounds),
    navigationNodes: local.navigationNodes.map((n) => ({
      ...n,
      position: localPoint(site, n.position),
      links: [...n.links],
    })),
    interactables: local.interactables.map((i) => ({
      ...i,
      position: localPoint(site, i.position),
    })),
    npcActors: local.npcActors.map((a) => ({ ...a, position: localPoint(site, a.position) })),
    vehicleActors: local.vehicleActors?.map((a) => ({
      ...a,
      position: localPoint(site, a.position),
      rotationY: a.rotationY + site.record.yaw,
    })),
    camera: {
      ...local.camera,
      targetOffset: local.camera.targetOffset
        ? relativeVector(site, local.camera.targetOffset)
        : undefined,
    },
    onkiActor: local.onkiActor ? relocatedOnki(site, local.onkiActor) : undefined,
    cutscene: local.cutscene
      ? {
          ...local.cutscene,
          cameraStart: localPoint(site, local.cutscene.cameraStart),
          cameraEnd: localPoint(site, local.cutscene.cameraEnd),
          focusStart: localPoint(site, local.cutscene.focusStart),
          focusEnd: localPoint(site, local.cutscene.focusEnd),
        }
      : undefined,
  };
}
const approachOwners = new Map<string, WorldRegionId>(
  authoredRegions.flatMap((r) =>
    ["sign", "bench", "lantern"].map((kind) => [`${r.id}.approach-${kind}`, r.id] as const),
  ),
);
const pathOwners: Readonly<Record<string, WorldRegionId | "hub">> = Object.freeze({
  "hub.walkway": "hub",
  "hub.board-approach": "hub",
  "hub.east-walkway": "hub",
  "hub.display-approach": "hub",
  "sol.workbench-west": "solglantan",
  "tulip.orchard-junction": "tulpanfarmen",
  "tulip.orchard-south": "tulpanfarmen",
  "tulip.orchard-gate": "tulpanfarmen",
  "tulip.orchard-path": "tulpanfarmen",
  "tulip.greenhouse-approach": "tulpanfarmen",
  "tulip.greenhouse-door": "tulpanfarmen",
  "tulip.greenhouse-entry": "tulpanfarmen",
});
function relocatePlacement(plan: StarterSitePlan, p: WorldPlacement): WorldPlacement {
  const site = getSite(plan, p.regionId ?? approachOwners.get(p.entityId) ?? "hub");
  if (identity(site)) return p;
  return {
    ...p,
    pose: {
      ...p.pose,
      position: relocateAuthoredPoint(site, p.pose.position),
      yaw: p.pose.yaw + site.record.yaw,
    },
  };
}
function relocateEvidence(plan: StarterSitePlan, t: WorldEvidenceTarget): WorldEvidenceTarget {
  const site = getSite(plan, t.regionId ?? "hub");
  if (identity(site)) return t;
  return {
    ...t,
    position: relocateAuthoredPoint(site, t.position),
    standoff: relocateAuthoredPoint(site, t.standoff),
    marker: t.marker ? relocatePlacement(plan, t.marker) : undefined,
  };
}
function relocateFootpath(plan: StarterSitePlan, n: AuthoredFootpathNode): AuthoredFootpathNode {
  const role = pathOwners[n.id];
  if (!role) throw new Error(`No authored footpath owner: ${n.id}`);
  const site = getSite(plan, role);
  return identity(site) ? n : { ...n, position: relocateAuthoredPoint(site, n.position) };
}
export interface RelocatedTemplateRegion extends AuthoredWorldRegion {
  readonly yaw: number;
  readonly localScene: WorldLevelConfig;
  readonly globalScene: WorldLevelConfig;
}
export interface RelocatedStarterLayout {
  readonly regions: readonly RelocatedTemplateRegion[];
  readonly hub: PlannedSite;
  readonly placements: readonly WorldPlacement[];
  readonly evidenceTargets: readonly WorldEvidenceTarget[];
  readonly footpathNodes: readonly AuthoredFootpathNode[];
}
export function materializeStarterLayout(plan: StarterSitePlan): RelocatedStarterLayout {
  return {
    regions: authoredRegions.map((r) => {
      const site = getSite(plan, r.id);
      const localScene = getWorldLevelById(r.legacySceneId);
      if (!localScene) throw new Error(`Missing local template ${r.id}`);
      return {
        ...r,
        origin: tuplePosition(site.record.position),
        yaw: site.record.yaw,
        localScene,
        globalScene: relocateSiteScene(site, localScene),
      };
    }),
    hub: getSite(plan, "hub"),
    placements: staticWorldPlacements.map((p) => relocatePlacement(plan, p)),
    evidenceTargets: worldEvidenceTargets.map((t) => relocateEvidence(plan, t)),
    footpathNodes: authoredFootpathNodes.map((n) => relocateFootpath(plan, n)),
  };
}
export function plannedPlacementsForStage(
  plan: StarterSitePlan,
  stageId: string | null | undefined,
): readonly WorldPlacement[] {
  return placementsForStage(stageId).map((p) => relocatePlacement(plan, p));
}
