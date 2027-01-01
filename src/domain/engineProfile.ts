/** Stylized car engine presets; IDs match the pinned Firing Order WASM adapter. */
export type CarEngineProfile =
  "inline-four" | "diesel-six" | "v8" | "inline-five" | "classic-four" | "diesel-v8";
export const carEngineProfiles = {
  "inline-four": { index: 0, cylinders: 4, idle: 900, maxRpm: 5200 },
  "diesel-six": { index: 1, cylinders: 6, idle: 750, maxRpm: 4200 },
  v8: { index: 2, cylinders: 8, idle: 800, maxRpm: 5200 },
  "inline-five": { index: 3, cylinders: 5, idle: 1000, maxRpm: 5400 },
  "classic-four": { index: 4, cylinders: 4, idle: 850, maxRpm: 4800 },
  "diesel-v8": { index: 5, cylinders: 8, idle: 600, maxRpm: 2150 },
} as const satisfies Record<
  CarEngineProfile,
  { index: number; cylinders: number; idle: number; maxRpm: number }
>;
export function carEngineProfile(id?: CarEngineProfile) {
  return carEngineProfiles[id ?? "inline-four"] ?? carEngineProfiles["inline-four"];
}
