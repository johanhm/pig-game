import type { Vector3Like, WorldBounds } from "../../domain/model";
import { DRILL_SUPPORT_HEIGHT } from "../../domain/mining";

/** Hub-local starter tutorial facilities. All coordinates are transformed by
 * the actual generated hub record, never copied as global world coordinates.
 * The drill's visual/model origin is ground-contact, its physics body center
 * uses its measured horizontal support height; the construction plot remains editable. */
const at = (x: number, z: number): Vector3Like => ({ x, y: 0, z });
export const miningFacilityContent = {
  drill: {
    id: "hub.mining-drill-dock",
    interactionId: "activity.mining.board",
    nodeId: "hub.mining-board",
    ground: at(-12, 22),
    standoff: at(-8, 22),
    yaw: 0,
    bounds: { minX: -17, maxX: -7, minZ: 17, maxZ: 27 } satisfies WorldBounds,
    bodyCenterY: DRILL_SUPPORT_HEIGHT,
  },
  construction: {
    id: "hub.construction-yard",
    interactionId: "activity.construction.open",
    nodeId: "hub.construction-board",
    position: at(-23, 20),
    standoff: at(-18.5, 22),
    bounds: { minX: -27, maxX: -19, minZ: 16, maxZ: 24 } satisfies WorldBounds,
  },
  walkingNodes: [
    { id: "hub.mining-path", position: at(-3, 22), anchorId: "hub.exit" },
    { id: "hub.mining-board", position: at(-8, 22), anchorId: "hub.mining-path" },
    { id: "hub.mining-south-east", position: at(-8, 26), anchorId: "hub.mining-board" },
    { id: "hub.mining-south-west", position: at(-16, 26), anchorId: "hub.mining-south-east" },
    { id: "hub.construction-path", position: at(-18.5, 26), anchorId: "hub.mining-south-west" },
    { id: "hub.construction-board", position: at(-18.5, 22), anchorId: "hub.construction-path" },
  ],
  connectorPads: [
    { minX: -8, maxX: -2.5, minZ: 20.5, maxZ: 23.5 },
    { minX: -20, maxX: -15, minZ: 20.5, maxZ: 27 },
  ] as readonly WorldBounds[],
} as const;
