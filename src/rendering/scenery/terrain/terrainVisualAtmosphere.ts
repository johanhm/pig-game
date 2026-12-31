/** Visual profile only. No extra light objects are created here: scene owners
 * replace their placeholder lights/fog, and center a directional target on the
 * actual player/loaded terrain so shadows stay anchored while exploring. */
export interface TerrainAtmosphereProfile {
  readonly sky: string;
  readonly fog: { readonly color: string; readonly near: number; readonly far: number };
  readonly hemisphere: {
    readonly sky: string;
    readonly ground: string;
    readonly intensity: number;
  };
  readonly sun: {
    readonly color: string;
    readonly intensity: number;
    readonly offset: readonly [number, number, number];
    readonly shadowHalfSpan: number;
    readonly shadowMapSize: number;
  };
  readonly cameraHint: readonly [number, number, number];
}
/** `visibleRadius` estimates actual resident-horizon radius, never fabricated
 * mountains. Fog conceals missing far tiles but does not expand traversability. */
export function terrainVisualAtmosphere({
  underground = false,
  visibleRadius = 40,
  mobile = false,
}: {
  underground?: boolean;
  visibleRadius?: number;
  mobile?: boolean;
} = {}): TerrainAtmosphereProfile {
  const radius = Number.isFinite(visibleRadius) ? Math.max(20, Math.min(240, visibleRadius)) : 40;
  if (underground)
    return {
      sky: "#17252c",
      fog: {
        color: "#17252c",
        near: Math.min(10, radius * 0.35),
        far: Math.min(38, radius * 0.95),
      },
      hemisphere: { sky: "#aac1cf", ground: "#524c43", intensity: 0.36 },
      sun: {
        color: "#e0dbcc",
        intensity: 0.75,
        offset: [-12, 20, 8],
        shadowHalfSpan: 16,
        shadowMapSize: mobile ? 512 : 1024,
      },
      cameraHint: [8, 5.6, 10],
    };
  const sky = "#bbd4df";
  return {
    sky,
    fog: { color: sky, near: radius * 0.43, far: radius * 1.04 },
    hemisphere: { sky: "#dcecff", ground: "#747e60", intensity: 1.04 },
    sun: {
      color: "#ffe6b7",
      intensity: 2.55,
      offset: [-34, 30, -21],
      shadowHalfSpan: Math.min(42, Math.max(20, radius * 0.65)),
      shadowMapSize: mobile ? 1024 : 1536,
    },
    cameraHint: [8, 5.5, 11],
  };
}
