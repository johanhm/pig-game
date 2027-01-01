import { mushroomId } from "../domain/activities/mushrooms";
import { starterAnimalHabitats } from "../content/world/animalHabitats";
import type { Vector3Like, WorldBounds } from "../domain/model";
import type { AnimalHabitat } from "../domain/world/animals";
import type { FarmVehicleSite } from "../domain/farmActivity/worldSession";
import { careId } from "../domain/activities/animalCare";
import { homePastureHabitat } from "../content/world/homeFarm";
import { activityText } from "../content/activities";
import type { WorldActivityTarget } from "../domain/activities/world";
import type { CoordinateTuple, OpenWorldRenderView } from "../domain/world/types";
import {
  localToSite,
  positionTuple,
  transformSiteBounds,
  tuplePosition,
  type PlannedSite,
  type StarterSitePlan,
} from "../domain/world/sitePlanGeometry";
import {
  habitatSiteRole,
  mountainAnimalHabitats,
  legacyLocalBounds,
  tractorPathLocal,
} from "../content/world/mountainSiteTemplates";
import { farmVehicleReservation, farmVehicleSite } from "../content/world/farmVehicleSite";
import { rocketDock, rocketDockYaw, rocketInteractionId } from "../content/world/rocketAsset";
import { siteExitTerminal } from "../domain/world/siteRoutes";
import { miningFacilityContent } from "../content/world/miningFacilities";
import { relocateAuthoredPoint } from "./siteWorldPlan";
import { authoredActivityLayout, type GeneratedActivityLayout } from "./activityWorldView";
import type { GeneratedFarmVehicleLayout } from "./farmVehicleWorld";

export function plannedSite(plan: StarterSitePlan, roleId: string): PlannedSite {
  const site = plan.sites.find((s) => s.record.roleId === roleId);
  if (!site) throw Error(`Missing planned site ${roleId}`);
  return site;
}
export function relocateAuthoredPosition(site: PlannedSite, p: Vector3Like): Vector3Like {
  return tuplePosition(relocateAuthoredPoint(site, positionTuple(p)));
}
export function relocateAuthoredBounds(site: PlannedSite, b: WorldBounds): WorldBounds {
  return transformSiteBounds(site.record, legacyLocalBounds(site.template, b));
}
export interface GeneratedMiningLayout {
  readonly drill: {
    readonly id: string;
    readonly interactionId: string;
    readonly nodeId: string;
    readonly ground: Vector3Like;
    readonly standoff: Vector3Like;
    readonly center: CoordinateTuple;
    readonly heading: CoordinateTuple;
    readonly yaw: number;
    readonly bounds: WorldBounds;
  };
  readonly construction: {
    readonly id: string;
    readonly interactionId: string;
    readonly nodeId: string;
    readonly position: Vector3Like;
    readonly standoff: Vector3Like;
    readonly bounds: WorldBounds;
  };
  readonly walkway: readonly {
    readonly id: string;
    readonly position: Vector3Like;
    readonly anchorId: string;
  }[];
}
export interface PlannedWorldFacilities {
  readonly mining: GeneratedMiningLayout;
  readonly activities: GeneratedActivityLayout;
  readonly farmVehicle: GeneratedFarmVehicleLayout;
  readonly rocketDock: NonNullable<OpenWorldRenderView["rocketDock"]>;
  readonly habitats: readonly AnimalHabitat[];
}
export function materializePlannedFacilities(plan: StarterSitePlan): PlannedWorldFacilities {
  const hub = plannedSite(plan, "hub"),
    sol = plannedSite(plan, "solglantan");
  const hubPoint = (p: Vector3Like) => relocateAuthoredPosition(hub, p);
  const solPoint = (p: Vector3Like) => relocateAuthoredPosition(sol, p);
  const hubBounds = (b: WorldBounds) => relocateAuthoredBounds(hub, b);
  const targets: WorldActivityTarget[] = authoredActivityLayout.targets.map((t) => ({
    ...t,
    position: hubPoint(t.position),
    approach: hubPoint(t.approach),
    yaw: (t.yaw ?? (t.position.x < 17 ? Math.PI / 2 : -Math.PI / 2)) + hub.record.yaw,
    reserved: t.reserved ? hubBounds(t.reserved) : null,
  }));
  // Activity marker at the established open, world-aligned paddock gate.
  // Reuse the graded home pasture; no new reserved footprint or terrain digest.
  const pasture = hubBounds(homePastureHabitat.bounds);
  const careGate = {
    x: (pasture.minX + pasture.maxX) / 2,
    y: hub.record.position[1],
    z: pasture.maxZ - 1,
  };
  targets.push({
    id: careId,
    label: activityText[careId].title,
    position: careGate,
    approach: careGate,
    nodeId: `activity-nav.${careId}`,
    anchorId: "ow-start",
    radius: 1.25,
    reserved: null,
    existingProp: true,
  });
  const woodland = starterAnimalHabitats.find(
    (habitat) => habitat.id === "hub.west-woodland-edge",
  )!;
  const forest = hubBounds(woodland.bounds);
  const clearing = {
    x: (forest.minX + forest.maxX) / 2,
    y: hub.record.position[1],
    z: (forest.minZ + forest.maxZ) / 2,
  };
  targets.push({
    id: mushroomId,
    label: activityText[mushroomId].title,
    position: clearing,
    approach: { ...clearing, z: clearing.z + 1.4 },
    nodeId: `activity-nav.${mushroomId}`,
    anchorId: "ow-start",
    radius: 1.35,
    reserved: null,
    existingProp: false,
    yaw: 0,
  });
  const activities: GeneratedActivityLayout = {
    targets,
    walkway: authoredActivityLayout.walkway.map((n) => ({
      ...n,
      position: hubPoint(n.position),
      anchorId: n.id === "activity-path.playground-road" ? "ow-start" : n.anchorId,
    })),
    playground: {
      ...authoredActivityLayout.playground,
      origin: hubPoint(authoredActivityLayout.playground.origin),
      yaw: authoredActivityLayout.playground.yaw + hub.record.yaw,
      bounds: hubBounds(authoredActivityLayout.playground.bounds),
    },
    reservations: authoredActivityLayout.reservations.map(hubBounds),
  };
  const transformZone = <T extends { readonly center: Vector3Like }>(zone: T) => ({
    ...zone,
    center: solPoint(zone.center),
  });
  const transformPose = (p: FarmVehicleSite["home"]) => ({
    position: solPoint(p.position),
    yaw: p.yaw + sol.record.yaw,
  });
  const transformTuple = (p: CoordinateTuple) => relocateAuthoredPoint(sol, p);
  const site: FarmVehicleSite = {
    ...farmVehicleSite,
    terrainBacked: true,
    field: relocateAuthoredBounds(sol, farmVehicleSite.field),
    home: transformPose(farmVehicleSite.home),
    trailerHome: transformPose(farmVehicleSite.trailerHome),
    hayPickupDisplay: farmVehicleSite.hayPickupDisplay.map(transformTuple),
    hayDropDisplay: farmVehicleSite.hayDropDisplay.map(transformTuple),
    deliveryRoute: {
      load: transformZone(farmVehicleSite.deliveryRoute.load),
      drop: transformZone(farmVehicleSite.deliveryRoute.drop),
    },
    raceRoute: {
      ...farmVehicleSite.raceRoute,
      start: transformZone(farmVehicleSite.raceRoute.start),
      checkpoints: farmVehicleSite.raceRoute.checkpoints.map(transformZone),
    },
  };
  const farmVehicle: GeneratedFarmVehicleLayout = {
    site,
    reservation: relocateAuthoredBounds(sol, farmVehicleReservation),
    walkway: tractorPathLocal.map((p, i) => ({
      id: p.id,
      anchorId: p.anchorId,
      position: tuplePosition(localToSite(sol.record, p.position)),
      anchorPosition: i === 0 ? sol.gate : undefined,
    })),
  };
  const m = miningFacilityContent;
  const ground = hubPoint(m.drill.ground),
    yaw = m.drill.yaw + hub.record.yaw;
  const mining: GeneratedMiningLayout = {
    drill: {
      id: m.drill.id,
      interactionId: m.drill.interactionId,
      nodeId: m.drill.nodeId,
      ground,
      standoff: hubPoint(m.drill.standoff),
      center: [ground.x, ground.y + m.drill.bodyCenterY, ground.z],
      heading: [Math.sin(yaw), 0, Math.cos(yaw)],
      yaw,
      bounds: hubBounds(m.drill.bounds),
    },
    construction: {
      ...m.construction,
      position: hubPoint(m.construction.position),
      standoff: hubPoint(m.construction.standoff),
      bounds: hubBounds(m.construction.bounds),
    },
    walkway: m.walkingNodes.map((n) => ({
      ...n,
      position: hubPoint(n.position),
      anchorId: n.anchorId === "hub.exit" ? siteExitTerminal(hub).id : n.anchorId,
    })),
  };
  return {
    mining,
    activities,
    farmVehicle,
    rocketDock: {
      dock: {
        ...rocketDock,
        position: hubPoint(rocketDock.position),
        exitPosition: hubPoint(rocketDock.exitPosition),
      },
      yaw: rocketDockYaw + hub.record.yaw,
      interactionId: rocketInteractionId,
    },
    habitats: mountainAnimalHabitats.map((h) => {
      const owner = plannedSite(plan, habitatSiteRole(h));
      return {
        ...h,
        bounds: relocateAuthoredBounds(owner, h.bounds),
        groundY: h.groundY + owner.record.position[1],
      };
    }),
  };
}
