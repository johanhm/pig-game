import type { AuthoredWorldRegion } from "../../domain/world/types";

/** Full-size landmarks, not old miniature travel proxies. Coordinates match current
 * local WorldSceneGeometry while the placement registry is introduced incrementally. */
const farmBounds = { minX: -18, maxX: 18, minZ: -17, maxZ: 14 };

export const authoredRegions: readonly AuthoredWorldRegion[] = [
  {
    id: "solglantan",
    legacySceneId: "solglantan-farm",
    origin: { x: 0, y: 0, z: -78 },
    localBounds: farmBounds,
    entryNodeId: "sol-entry",
    gateInteractableId: "sol-return-gate",
    landmarks: [
      {
        id: "sol.red-barn",
        kind: "barn",
        position: [-8.9, 0, -8],
        scale: 1,
        color: "#cf5d46",
        roofColor: "#7b3326",
      },
      {
        id: "sol.tool-shed",
        kind: "barn",
        position: [7, 0, -6],
        scale: 0.8,
        color: "#c8a173",
        roofColor: "#4f3b2f",
      },
      {
        id: "sol.rain-shelter",
        kind: "barn",
        position: [10, 0, -8],
        scale: 0.75,
        color: "#9b7356",
        roofColor: "#6c6f7d",
      },
    ],
  },
  {
    id: "kvallsviken",
    legacySceneId: "kvallsviken-farm",
    origin: { x: -78, y: 0, z: 0 },
    localBounds: farmBounds,
    entryNodeId: "kva-entry",
    gateInteractableId: "kva-return-gate",
    landmarks: [
      {
        id: "kva.boat-hall",
        kind: "barn",
        position: [-8, 0, -8],
        scale: 0.86,
        color: "#6b8190",
        roofColor: "#465660",
      },
      {
        id: "kva.net-shed",
        kind: "barn",
        position: [8, 0, -6],
        scale: 0.74,
        color: "#8e755d",
        roofColor: "#554439",
      },
      {
        id: "kva.dance-barn",
        kind: "barn",
        position: [10, 0, -8],
        scale: 0.9,
        color: "#b97a52",
        roofColor: "#653d31",
      },
    ],
  },
  {
    id: "granbacka",
    legacySceneId: "granbacka-farm",
    origin: { x: 78, y: 0, z: 0 },
    localBounds: farmBounds,
    entryNodeId: "gra-entry",
    gateInteractableId: "gra-return-gate",
    landmarks: [
      {
        id: "gra.feed-barn",
        kind: "barn",
        position: [-8, 0, -8],
        scale: 0.82,
        color: "#9d7552",
        roofColor: "#5c4637",
      },
      {
        id: "gra.sauna-barn",
        kind: "barn",
        position: [2, 0, -9],
        scale: 0.84,
        color: "#8c6446",
        roofColor: "#4a362b",
      },
      {
        id: "gra.hay-loft",
        kind: "barn",
        position: [10, 0, -8],
        scale: 0.88,
        color: "#b8925a",
        roofColor: "#6b5137",
      },
      { id: "gra.spruce-nw", kind: "spruce", position: [-11, 0, -6.2], scale: 0.98 },
      { id: "gra.spruce-se", kind: "spruce", position: [9.6, 0, 7.2], scale: 1.08 },
    ],
  },
  {
    id: "tulpanfarmen",
    legacySceneId: "tulpanfarmen-farm",
    origin: { x: 78, y: 0, z: -78 },
    localBounds: { minX: -14, maxX: 14, minZ: -12, maxZ: 12 },
    // East orchard and greenhouse; the legacy fenced tulip garden is unchanged.
    localExtensionBounds: { minX: 14, maxX: 28, minZ: -10, maxZ: 16 },
    entryNodeId: "tulip-entry",
    gateInteractableId: "tulip-return-gate",
    landmarks: [
      { id: "tulip.garden-house", kind: "garden-house", position: [0, 0, -9.05], scale: 1.1 },
    ],
  },
];
