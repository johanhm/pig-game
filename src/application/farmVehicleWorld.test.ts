import { expect, it } from "vitest";
import { defaultGameState } from "./progression";
import { selectOpenWorldView } from "./openWorldView";
import {
  composeFarmVehicleWorld,
  availableFarmVehicleSite as site,
  farmVehicleReservation,
  buildFarmVehicleWorldData,
} from "./farmVehicleWorld";
import {
  initialFarmVehicleSession,
  boardFarmVehicle,
  farmBoardStandoff,
} from "../domain/farmActivity/worldSession";
import {
  boundsContains,
  boundsOverlap,
  placementFootprint,
  roadBounds,
} from "../domain/world/spatial";
import { reachableNavigationIds, validateWorldNavigation } from "../domain/world/navigation";
import { farmVehicleAssets } from "../content/world/farmVehicleAssets";
import { campaign } from "../content/story/campaign";
it("discovers a clear adjacent field via existing canonical global navigation without modifying any car, clue, region or road", () => {
  const session = initialFarmVehicleSession(site);
  for (const stage of campaign.stages) {
    const base = selectOpenWorldView(defaultGameState, { x: 26, y: 0, z: -78 }, null, stage.id),
      snapshot = JSON.stringify(base);
    const ownsReservation = (bounds: typeof farmVehicleReservation) =>
      bounds.minX === farmVehicleReservation.minX &&
      bounds.maxX === farmVehicleReservation.maxX &&
      bounds.minZ === farmVehicleReservation.minZ &&
      bounds.maxZ === farmVehicleReservation.maxZ;
    // The real selector reserves the field BEFORE teaser selection. Exactly
    // one own reserve is required; any other overlap remains a failure.
    expect(base.placementReservedBounds.filter(ownsReservation)).toHaveLength(1);
    expect(
      [
        ...base.reservedBounds,
        ...base.placementReservedBounds.filter((bounds) => !ownsReservation(bounds)),
      ].some((bounds) => boundsOverlap(bounds, farmVehicleReservation)),
    ).toBe(false);
    expect(
      base.worldScene.interactables
        .filter((i) => i.interactionType === "teaser")
        .some((i) => boundsOverlap(roadBounds(i.position, i.position, 8), farmVehicleReservation)),
    ).toBe(false);
    expect(
      base.evidenceTargets.some(
        (t) =>
          boundsContains(farmVehicleReservation, {
            x: t.position[0],
            y: t.position[1],
            z: t.position[2],
          }) ||
          boundsContains(farmVehicleReservation, {
            x: t.standoff[0],
            y: t.standoff[1],
            z: t.standoff[2],
          }),
      ),
    ).toBe(false);
    const roadNodes = new Map(base.roadNavigationNodes.map((n) => [n.id, n]));
    for (const node of base.roadNavigationNodes)
      for (const link of node.links) {
        const next = roadNodes.get(link);
        if (next)
          expect(
            boundsOverlap(farmVehicleReservation, roadBounds(node.position, next.position)),
          ).toBe(false);
      }
    const next = composeFarmVehicleWorld(base, session);
    expect(validateWorldNavigation(next.worldScene.navigationNodes)).toEqual([]);
    expect(
      reachableNavigationIds(next.worldScene.navigationNodes, "ow-start").has("sol-field.board"),
    ).toBe(true);
    expect(next.worldScene.vehicleActors).toEqual(base.worldScene.vehicleActors);
    expect(next.worldScene.interactables.slice(0, base.worldScene.interactables.length)).toEqual(
      base.worldScene.interactables,
    );
    expect(next.interactionBindings.slice(0, base.interactionBindings.length)).toEqual(
      base.interactionBindings,
    );
    expect(next.evidenceTargets).toBe(base.evidenceTargets);
    expect(next.regions).toBe(base.regions);
    expect(next.roadNavigationNodes).toBe(base.roadNavigationNodes);
    expect(next.worldScene.interactables[next.worldScene.interactables.length - 1]?.id).toBe(
      site.boardId,
    );
    expect(next.placementReservedBounds[next.placementReservedBounds.length - 1]).toEqual(
      farmVehicleReservation,
    );
    expect(next.placementReservedBounds).toBe(base.placementReservedBounds);
    expect(next.placementReservedBounds.filter(ownsReservation)).toHaveLength(1);
    expect(JSON.stringify(base)).toBe(snapshot);
  }
  const boarded = boardFarmVehicle(site, session, farmBoardStandoff(site, session)!, true);
  expect(buildFarmVehicleWorldData(boarded).interactions).toEqual([]);
  expect(buildFarmVehicleWorldData({ ...boarded, speed: 2 })).toBe(
    buildFarmVehicleWorldData(boarded),
  );
});

it("authored decorative hay stacks remain outside every legal driven footprint, inside clear scatter reservation", () => {
  const asset = farmVehicleAssets.find((a) => a.assetId === "prop.golden-hay-roll")!;
  [...site.hayPickupDisplay, ...site.hayDropDisplay].forEach((position, index) => {
    const box = placementFootprint(asset, {
      entityId: `hay-${index}`,
      assetId: asset.assetId,
      pose: { position, yaw: 0, scale: [1, 1, 1] },
    });
    expect(boundsOverlap(box, site.field)).toBe(false);
    expect(box.minX).toBeGreaterThanOrEqual(farmVehicleReservation.minX);
    expect(box.maxX).toBeLessThanOrEqual(farmVehicleReservation.maxX);
    expect(box.minZ).toBeGreaterThanOrEqual(farmVehicleReservation.minZ);
    expect(box.maxZ).toBeLessThanOrEqual(farmVehicleReservation.maxZ);
  });
});
