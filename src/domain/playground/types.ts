export type Point2 = readonly [x: number, z: number];
export type ToyId = `toy.${string}`;
export type ToyShape =
  | "block"
  | "ball"
  | "duck"
  | "boat"
  | "drum"
  | "star"
  | "spade"
  | "bucket"
  | "train"
  | "wagon"
  | "kite"
  | "plane"
  | "spool"
  | "ring"
  | "flower"
  | "apple"
  | "mushroom"
  | "acorn"
  | "chalk"
  | "cone"
  | "wheel"
  | "top"
  | "foam"
  | "pinwheel"
  | "sock";
export interface CollectibleToy {
  readonly id: ToyId;
  readonly label: string;
  readonly shape: ToyShape;
  readonly position: Point2;
  readonly size: number;
  readonly color: string;
}
export interface BouncePad {
  readonly position: Point2;
  readonly radius: number;
}
export interface WobbleProp {
  readonly position: Point2;
  readonly radius: number;
}
export interface PlaygroundDefinition {
  readonly id: "giant-collection-ball";
  readonly arenaHalfSize: number;
  readonly entry: Point2;
  readonly start: Point2;
  readonly toys: readonly CollectibleToy[];
  readonly trampoline: BouncePad;
  readonly hay: WobbleProp;
  readonly buckets: WobbleProp;
  /** A protected, decorative fixed encounter. Never a collectible. */
  readonly friendlyAnimal: WobbleProp;
}
export interface PlayBall {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly radius: number;
  readonly rollX: number;
  readonly rollZ: number;
}
export interface WobbleState {
  readonly angle: number;
  readonly velocity: number;
  readonly contact: boolean;
  readonly bumps: number;
}
export interface PlaygroundState {
  readonly active: boolean;
  readonly ball: PlayBall;
  readonly collected: readonly ToyId[];
  readonly hay: WobbleState;
  readonly buckets: WobbleState;
  readonly bounceArmed: boolean;
  readonly bounces: number;
  readonly animal: { readonly near: boolean; readonly wave: number; readonly greetings: number };
  readonly tick: number;
}
export interface PlaygroundInput {
  readonly x: number;
  readonly z: number;
}
