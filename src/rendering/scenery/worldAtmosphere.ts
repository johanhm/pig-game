import {
  seasonAt,
  SEASON_SECONDS,
  GAME_DAY_SECONDS,
  MAX_WORLD_CLOCK_SECONDS,
  validWorldClock,
  worldClockPhase,
  type Season,
} from "../../domain/season";
/** Pure arcade weather/clock model. Gameplay state and world saves are unaffected. */
export { GAME_DAY_SECONDS } from "../../domain/season";
export const WEATHER_PHASE_SECONDS = 55;
export type Weather = "clear" | "cloudy" | "overcast" | "rain" | "snow";
export type Rgb = readonly [number, number, number];
type Palette = {
  sky: Rgb;
  fog: Rgb;
  sun: Rgb;
  ambientSky: Rgb;
  ambientGround: Rgb;
  sunIntensity: number;
  hemisphere: number;
  ambient: number;
};
const rgb = (hex: number): Rgb => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const mix = (a: Rgb, b: Rgb, f: number): Rgb => [
  lerp(a[0], b[0], f),
  lerp(a[1], b[1], f),
  lerp(a[2], b[2], f),
];
const unit = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = unit(value);
  return t * t * (3 - 2 * t);
};

function palette(
  sky: number,
  fog: number,
  sun: number,
  ambientSky: number,
  ambientGround: number,
  sunIntensity: number,
  hemisphere: number,
  ambient: number,
): Palette {
  return {
    sky: rgb(sky),
    fog: rgb(fog),
    sun: rgb(sun),
    ambientSky: rgb(ambientSky),
    ambientGround: rgb(ambientGround),
    sunIntensity,
    hemisphere,
    ambient,
  };
}
/** Midnight, predawn, sunrise, day, sunset, dusk, midnight. Night retains navigable fill light. */
const night = palette(0x10213e, 0x182b48, 0x9ebeff, 0x9cbbe8, 0x5e667c, 0.28, 0.65, 0.2);
const dawn = palette(0x6a719e, 0x8c839e, 0xffb5a2, 0xc3b9df, 0x7d777a, 0.7, 0.82, 0.26);
const sunrise = palette(0xf4b27e, 0xe7bca8, 0xffb56b, 0xffdfca, 0x887763, 1.65, 0.94, 0.31);
const day = palette(0xbbd4df, 0xbbd4df, 0xffe6b7, 0xdcecff, 0x747e60, 2.55, 1.04, 0.4);
const sunset = palette(0xea927b, 0xe6a28e, 0xff9a5c, 0xf3b5a7, 0x81706c, 1.55, 0.9, 0.3);
const dusk = palette(0x414f85, 0x596185, 0xb9c2ff, 0xadbde2, 0x677184, 0.55, 0.74, 0.23);
const dayKeys: readonly [number, Palette][] = [
  [0, night],
  [0.18, night],
  [0.22, dawn],
  [0.27, sunrise],
  [0.36, day],
  [0.64, day],
  [0.73, sunset],
  [0.79, dusk],
  [0.87, night],
  [1, night],
];
const weatherBySeason: Record<Season, readonly Weather[]> = {
  spring: ["clear", "cloudy", "rain", "clear"],
  summer: ["clear", "clear", "cloudy", "rain"],
  autumn: ["cloudy", "overcast", "rain", "clear"],
  winter: ["snow", "cloudy", "snow", "clear"],
};
const seasonalProfiles = {
  spring: {
    spring: 1,
    autumn: 0,
    cover: 0,
    foliage: rgb(0xd5f5c2),
    bloom: rgb(0xffffff),
    plantHeight: 1,
    bed: rgb(0x7b553a),
  },
  summer: {
    spring: 0,
    autumn: 0,
    cover: 0,
    foliage: rgb(0xffffff),
    bloom: rgb(0xffffff),
    plantHeight: 1.04,
    bed: rgb(0x7b553a),
  },
  autumn: {
    spring: 0,
    autumn: 1,
    cover: 0,
    foliage: rgb(0xe4b76f),
    bloom: rgb(0xb98762),
    plantHeight: 0.72,
    bed: rgb(0x916d43),
  },
  winter: {
    spring: 0,
    autumn: 0.15,
    cover: 1,
    foliage: rgb(0xc8d7ce),
    bloom: rgb(0xa6b8bf),
    plantHeight: 0.18,
    bed: rgb(0xe5edf5),
  },
} as const;
const weatherProfiles: Record<
  Weather,
  { clouds: number; rain: number; snow: number; haze: number; tint: Rgb }
> = {
  clear: { clouds: 0, rain: 0, snow: 0, haze: 0, tint: rgb(0xbdd1e0) },
  cloudy: { clouds: 0.36, rain: 0, snow: 0, haze: 0.16, tint: rgb(0xb0bdc9) },
  overcast: { clouds: 0.82, rain: 0, snow: 0, haze: 0.4, tint: rgb(0x8e9ba8) },
  rain: { clouds: 0.98, rain: 1, snow: 0, haze: 0.57, tint: rgb(0x738399) },
  snow: { clouds: 0.75, rain: 0, snow: 1, haze: 0.43, tint: rgb(0xc8d7e5) },
};
/** Background throttling or a suspended tab never fast-forwards the time of day. */
export function advanceWorldClock(
  seconds: number,
  elapsed: number,
  paused: boolean,
  hidden: boolean,
): number {
  const valid = validWorldClock(seconds);
  if (paused || hidden || !Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 0.5) return valid;
  return Math.min(MAX_WORLD_CLOCK_SECONDS, valid + elapsed);
}
export function sampleWorldAtmosphere(seconds: number) {
  const elapsed = validWorldClock(seconds);
  const dayCount = Math.floor((elapsed + GAME_DAY_SECONDS * 0.3) / GAME_DAY_SECONDS);
  const phase = worldClockPhase(elapsed);
  const index = Math.max(0, dayKeys.findIndex(([at]) => at >= phase) - 1);
  const [aTime, a] = dayKeys[index],
    [bTime, b] = dayKeys[index + 1];
  const f = smooth((phase - aTime) / (bTime - aTime));
  const palette = {
    sky: mix(a.sky, b.sky, f),
    fog: mix(a.fog, b.fog, f),
    sun: mix(a.sun, b.sun, f),
    ambientSky: mix(a.ambientSky, b.ambientSky, f),
    ambientGround: mix(a.ambientGround, b.ambientGround, f),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, f),
    hemisphere: lerp(a.hemisphere, b.hemisphere, f),
    ambient: lerp(a.ambient, b.ambient, f),
  };
  const slot = Math.floor(elapsed / WEATHER_PHASE_SECONDS);
  const season = seasonAt(elapsed);
  const nextSeason = seasonAt(elapsed + SEASON_SECONDS);
  const currentSeasonProfile = seasonalProfiles[season],
    nextSeasonProfile = seasonalProfiles[nextSeason];
  const seasonBlend = smooth(((elapsed % SEASON_SECONDS) - (SEASON_SECONDS - 20)) / 20);
  const terrainSeason = {
    spring: lerp(currentSeasonProfile.spring, nextSeasonProfile.spring, seasonBlend),
    autumn: lerp(currentSeasonProfile.autumn, nextSeasonProfile.autumn, seasonBlend),
    cover: lerp(currentSeasonProfile.cover, nextSeasonProfile.cover, seasonBlend),
  };
  const garden = {
    foliage: mix(currentSeasonProfile.foliage, nextSeasonProfile.foliage, seasonBlend),
    bloom: mix(currentSeasonProfile.bloom, nextSeasonProfile.bloom, seasonBlend),
    plantHeight: lerp(currentSeasonProfile.plantHeight, nextSeasonProfile.plantHeight, seasonBlend),
    bed: mix(currentSeasonProfile.bed, nextSeasonProfile.bed, seasonBlend),
  };
  const weather = weatherBySeason[season][slot % 4];
  const next = weatherBySeason[seasonAt((slot + 1) * WEATHER_PHASE_SECONDS)][(slot + 1) % 4];
  const blend = smooth(((elapsed % WEATHER_PHASE_SECONDS) - (WEATHER_PHASE_SECONDS - 10)) / 10);
  const wa = weatherProfiles[weather],
    wb = weatherProfiles[next];
  const clouds = lerp(wa.clouds, wb.clouds, blend),
    rain = lerp(wa.rain, wb.rain, blend),
    snow = lerp(wa.snow, wb.snow, blend),
    haze = lerp(wa.haze, wb.haze, blend);
  const tint = mix(wa.tint, wb.tint, blend);
  const angle = (phase - 0.25) * 2 * Math.PI;
  const elevation = Math.sin(angle);
  const dark = smooth(-elevation * 2.7);
  const atmosphereTint = mix(tint, rgb(0x253550), dark * 0.83);
  const sunVisible = unit((elevation + 0.03) * 15) * (1 - clouds * 0.88);
  // Only unobscured skies reveal celestial bodies. Crossfade through thin
  // transitional haze; settled cloudy, overcast, rainy and snowy skies hide them.
  const celestialVisibility = 1 - smooth(clouds / 0.18);
  const moonVisible = dark * celestialVisibility;
  const farmLights = smooth((-elevation + 0.05) * 4.5);
  // The stylized night arc is lower than a real zenith so the moon stays
  // within the usual horizon-facing third-person camera when viewed from its side.
  const lunarY = Math.max(0.06, -elevation * 0.42);
  const lunarX = Math.cos(angle) * 0.89,
    lunarZ = 0.43;
  const lunarScale = Math.sqrt(1 - lunarY * lunarY) / Math.hypot(lunarX, lunarZ);
  return {
    phase,
    season,
    terrainSeason,
    garden,
    weather,
    clouds,
    rain,
    snow,
    sky: mix(palette.sky, atmosphereTint, haze + clouds * 0.12),
    fog: mix(palette.fog, atmosphereTint, haze),
    sun: palette.sun,
    ambientSky: mix(palette.ambientSky, atmosphereTint, haze * 0.5),
    ambientGround: palette.ambientGround,
    sunIntensity: palette.sunIntensity * (1 - clouds * 0.56),
    hemisphere: palette.hemisphere * (1 - clouds * 0.17),
    ambient: palette.ambient,
    fogScale: 1 - haze * 0.63,
    sunOffset: [-Math.cos(angle) * 42, Math.max(7, Math.abs(elevation) * 42), -20] as const,
    sunDirection: [-Math.cos(angle) * 0.89, elevation, -0.43] as const,
    sunVisible,
    moonVisible,
    moonDirection: [lunarX * lunarScale, lunarY, lunarZ * lunarScale] as const,
    stars: dark * celestialVisibility,
    farmLights,
    aurora:
      dayCount % 2 === 0 && (season === "winter" || season === "autumn")
        ? dark * celestialVisibility
        : 0,
  };
}
