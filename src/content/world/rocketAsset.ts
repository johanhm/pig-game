import type { RocketDock } from "../../domain/rocket/flight";
import type { AssetManifestEntry } from "../../domain/world/types";
/** Standalone catalog entry. World-composition integration selects a validated authored dock. */
export const rocketAsset: AssetManifestEntry = {
  assetId: "vehicle.starberry-rocket",
  version: "1.0.0",
  label: "Stjärnbärsraketen",
  category: "fantasy-vehicle",
  repeatable: false,
  provenance: {
    kind: "original-procedural",
    source: "src/rendering/actors/rocket/rocketModel.ts",
    license: "LicenseRef-ProjectOriginal",
    authorship: "Pig Game original procedural artwork",
  },
  origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
  localBounds: { min: [-1.851, 0, -1.831], max: [1.851, 5.811, 1.441] },
  colliderOwner: "simulation",
  colliders: [],
  lods: [
    {
      level: "high",
      sourceKind: "generator",
      source: "src/rendering/actors/rocket/rocketModel.ts",
      maxDistance: 80,
      triangleBudget: 12500,
      maxDrawCalls: 11,
    },
  ],
  materials: ["ivory", "berry", "teal", "gold", "window", "window-glint"],
  rig: { nodes: ["shell", "stardust"] },
  placementNotes:
    "One original toy-spacecraft. Bounds exclude animated stardust. Authored boarding and exit positions remain independent of model geometry.",
};

/** A single whimsical launch station at the central village, outside roads and farm clues. */
export const rocketDock: RocketDock = {
  entityId: "rocket.starberry",
  position: { x: -10, y: 0, z: 13 },
  exitPosition: { x: -6.5, y: 0, z: 13 },
};
export const rocketInteractionId = "ow-starberry-rocket";
export const rocketBoardNodeId = "ow-rocket-board";
export const rocketDockYaw = 0;
