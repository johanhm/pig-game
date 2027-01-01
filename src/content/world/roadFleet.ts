import type { VehicleActorConfig, Vector3Like, WorldRegionId } from "../../domain/model";

type FleetDefinition = Omit<
  VehicleActorConfig,
  "position" | "rotationY" | "navigationNodeId" | "interactableId" | "physics"
> & {
  readonly site: WorldRegionId;
  readonly parking: readonly Vector3Like[];
  readonly physics: Partial<VehicleActorConfig["physics"]>;
  readonly clearanceHeight?: number;
};

// Leave the full existing graded center lane and its conservative voxel hull
// clear. A 3.8m shoulder can still intersect the adjacent 2.65m actor volume
// used by exit and digging collision even when the visible models look clear.
const parking = [
  { x: 5.2, y: 0, z: 17 },
  { x: -5.2, y: 0, z: 17 },
] as const;
export const roadFleet: readonly FleetDefinition[] = [
  {
    id: "ow-volvo-amazon",
    label: "Volvo Amazon",
    model: "volvo-amazon",
    engineProfile: "classic-four",
    site: "solglantan",
    parking,
    bodyColor: "#3d7c82",
    trimColor: "#e5e3d8",
    seatOffset: { x: 0, y: 0.9, z: 0.05 },
    exitOffset: { x: -1.65, y: 0, z: 0.24 },
    physics: { maxForwardSpeed: 8.2, acceleration: 7.3, reverseAcceleration: 4.1, turnRate: 2.45 },
  },
  {
    id: "ow-cadillac-eldorado",
    label: "Cadillac Eldorado 1959",
    model: "cadillac-eldorado",
    engineProfile: "v8",
    site: "kvallsviken",
    parking,
    bodyColor: "#db9698",
    trimColor: "#e6e3d8",
    seatOffset: { x: 0, y: 0.9, z: 0.05 },
    exitOffset: { x: -1.65, y: 0, z: 0.24 },
    physics: {
      maxForwardSpeed: 10.1,
      acceleration: 8.5,
      maxReverseSpeed: 3,
      turnRate: 1.75,
      drag: 2.5,
    },
  },
  {
    id: "ow-scania-v8",
    label: "Scania V8",
    model: "scania-v8",
    engineProfile: "diesel-v8",
    clearanceHeight: 2.85,
    site: "granbacka",
    parking,
    bodyColor: "#465f92",
    trimColor: "#d8d6cf",
    seatOffset: { x: 0, y: 1.45, z: 0.9 },
    exitOffset: { x: -1.65, y: 0, z: 0.8 },
    physics: {
      maxForwardSpeed: 6.7,
      acceleration: 4.7,
      reverseAcceleration: 2.5,
      maxReverseSpeed: 2.4,
      brakePower: 9.2,
      turnRate: 1.6,
      handbrakeGrip: 3.4,
      driftTurnBoost: 0.65,
    },
  },
];
