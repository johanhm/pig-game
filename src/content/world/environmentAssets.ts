import { animalHomeAssets } from "./animalHomes";
import { chickenYardAsset } from "./chickenYard";
import type { AssetManifestEntry } from "../../domain/world/types";

/** Verified procedural factories authored by the environment asset workstream.
 * These descriptors are data-only; renderer maps generator source/ID to factory.
 * Bounds are conservative across measured LODs; triangle budgets are geometric counts/limits. Greenhouse has two material batches but double-sided glass adds a third rendered draw (before shadows). */
export const environmentAssets: readonly AssetManifestEntry[] = [
  chickenYardAsset,
  ...animalHomeAssets,
  {
    assetId: "nature.apple-tree",
    version: "1.0.0",
    label: "Äppelträd i fruktträdgården",
    category: "vegetation",
    provenance: {
      kind: "original-procedural",
      source: "src/rendering/scenery/environmentGeometry.ts#createAppleTreeGeometry",
      license: "LicenseRef-ProjectOriginal",
    },
    origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
    localBounds: { min: [-1.19, 0, -1.19], max: [1.19, 3.05, 1.19] },
    colliderOwner: "world",
    colliders: [{ kind: "disc", center: [0, 0.825, 0], radius: 0.2, height: 1.65 }],
    lods: [
      {
        level: "high",
        source: "src/rendering/scenery/environmentGeometry.ts#createAppleTreeGeometry",
        sourceKind: "generator",
        maxDistance: 18,
        triangleBudget: 1800,
        maxDrawCalls: 1,
      },
      {
        level: "medium",
        source: "src/rendering/scenery/environmentGeometry.ts#createAppleTreeGeometry",
        sourceKind: "generator",
        maxDistance: 45,
        triangleBudget: 700,
        maxDrawCalls: 1,
      },
      {
        level: "low",
        source: "src/rendering/scenery/environmentGeometry.ts#createAppleTreeGeometry",
        sourceKind: "generator",
        maxDistance: 120,
        triangleBudget: 350,
        maxDrawCalls: 1,
      },
    ],
    materials: ["body"],
  },
  {
    assetId: "building.greenhouse",
    version: "1.0.0",
    label: "Glasväxthus",
    category: "building",
    provenance: {
      kind: "original-procedural",
      source: "src/rendering/scenery/environmentGeometry.ts#createGreenhouseGeometry",
      license: "LicenseRef-ProjectOriginal",
    },
    origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
    localBounds: { min: [-2.16, 0, -1.66], max: [2.16, 2.95, 1.66] },
    colliderOwner: "world",
    colliders: [
      { kind: "box", center: [-2.03, 1, 0], halfExtents: [0.1, 1, 1.6] },
      { kind: "box", center: [2.03, 1, 0], halfExtents: [0.1, 1, 1.6] },
      { kind: "box", center: [0, 1, -1.53], halfExtents: [2.06, 1, 0.1] },
      { kind: "box", center: [-1.3, 1, 1.53], halfExtents: [0.8, 1, 0.1] },
      { kind: "box", center: [1.3, 1, 1.53], halfExtents: [0.8, 1, 0.1] },
    ],
    lods: [
      {
        level: "high",
        source: "src/rendering/scenery/environmentGeometry.ts#createGreenhouseGeometry",
        sourceKind: "generator",
        maxDistance: 18,
        triangleBudget: 722,
        maxDrawCalls: 3,
      },
      {
        level: "medium",
        source: "src/rendering/scenery/environmentGeometry.ts#createGreenhouseGeometry",
        sourceKind: "generator",
        maxDistance: 45,
        triangleBudget: 554,
        maxDrawCalls: 3,
      },
      {
        level: "low",
        source: "src/rendering/scenery/environmentGeometry.ts#createGreenhouseGeometry",
        sourceKind: "generator",
        maxDistance: 120,
        triangleBudget: 422,
        maxDrawCalls: 3,
      },
    ],
    materials: ["frame", "glass"],
  },
];
