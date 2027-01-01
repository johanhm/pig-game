import { dayPhaseAt, seasonAt, SEASON_SECONDS } from "../../domain/season";
import {
  advanceWorldClock,
  GAME_DAY_SECONDS,
  sampleWorldAtmosphere,
  WEATHER_PHASE_SECONDS,
} from "./worldAtmosphere";

describe("day/night and weather", () => {
  it("uses a repeating 180-second sky cycle, directional sunrise/sunset and legible nights", () => {
    const midnight = sampleWorldAtmosphere(0.7 * GAME_DAY_SECONDS);
    const noon = sampleWorldAtmosphere(0.2 * GAME_DAY_SECONDS);
    const dawn = sampleWorldAtmosphere(0.95 * GAME_DAY_SECONDS);
    const sunset = sampleWorldAtmosphere(0.45 * GAME_DAY_SECONDS);
    expect(midnight.phase).toBeCloseTo(0);
    expect(noon.phase).toBeCloseTo(0.5);
    expect(midnight.sunIntensity).toBeLessThan(noon.sunIntensity);
    expect(midnight.hemisphere).toBeGreaterThan(0.45);
    expect(dawn.sunDirection[0]).toBeLessThan(sunset.sunDirection[0]);
    expect(midnight.farmLights).toBeGreaterThan(0.9);
    expect(noon.farmLights).toBe(0);
    expect(sampleWorldAtmosphere(2 * GAME_DAY_SECONDS + 25).phase).toBeCloseTo(
      sampleWorldAtmosphere(25).phase,
    );
  });
  it("classifies the sky phase consistently for nighttime activities", () => {
    expect([0, 0.3, 0.5, 0.72, 0.9].map(dayPhaseAt)).toEqual([
      "night",
      "morning",
      "day",
      "evening",
      "night",
    ]);
    expect(dayPhaseAt(sampleWorldAtmosphere(0).phase)).toBe("morning");
  });
  it("cycles through all weather and crossfades at a slot boundary", () => {
    const all = Array.from(
      { length: 16 },
      (_, i) => sampleWorldAtmosphere(i * WEATHER_PHASE_SECONDS + 5).weather,
    );
    expect(new Set(all)).toEqual(new Set(["clear", "cloudy", "overcast", "rain", "snow"]));
    const rainStart = 2 * WEATHER_PHASE_SECONDS;
    const before = sampleWorldAtmosphere(rainStart - 0.01),
      after = sampleWorldAtmosphere(rainStart + 0.01);
    expect(before.rain).toBeCloseTo(after.rain, 4);
    expect(before.fogScale).toBeCloseTo(after.fogScale, 4);
    expect(sampleWorldAtmosphere(rainStart + 5).rain).toBe(1);
    expect(sampleWorldAtmosphere(12 * WEATHER_PHASE_SECONDS + 5).snow).toBe(1);
  });
  it("occasional aurora requires clear night and does not appear at noon", () => {
    const visible = Array.from({ length: 1000 }, (_, i) => sampleWorldAtmosphere(i)).filter(
      (s) => s.aurora > 0.5,
    );
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.every((s) => s.stars > 0.5 && s.clouds < 0.2)).toBe(true);
    expect(sampleWorldAtmosphere(0.2 * GAME_DAY_SECONDS).aurora).toBe(0);
  });
  it("hides moon, stars and aurora under all settled clouds and precipitation, but lights paths", () => {
    const samples = Array.from({ length: 1800 }, (_, i) => sampleWorldAtmosphere(i));
    const clearNight = samples.find(
      (s) => s.weather === "clear" && s.clouds === 0 && s.farmLights === 1 && s.phase < 0.1,
    );
    expect(clearNight?.moonVisible).toBeGreaterThan(0.9);
    expect(clearNight?.stars).toBeGreaterThan(0.9);
    for (const kind of ["cloudy", "overcast", "rain", "snow"] as const) {
      const nights = samples.filter(
        (s) => s.weather === kind && s.clouds >= 0.18 && s.farmLights === 1,
      );
      expect(nights.length).toBeGreaterThan(0);
      expect(nights.every((s) => s.moonVisible === 0 && s.stars === 0 && s.aurora === 0)).toBe(
        true,
      );
    }
    expect(
      samples
        .filter((s) => s.farmLights === 0)
        .every((s) => s.aurora === 0 && s.moonVisible === 0 && s.stars === 0),
    ).toBe(true);
  });
  it("shares four seasons and gradually applies winter cover without topology changes", () => {
    expect([0, 1, 2, 3, 4].map((i) => seasonAt(i * SEASON_SECONDS))).toEqual([
      "spring",
      "summer",
      "autumn",
      "winter",
      "spring",
    ]);
    const spring = sampleWorldAtmosphere(0),
      autumn = sampleWorldAtmosphere(2 * SEASON_SECONDS),
      winter = sampleWorldAtmosphere(3 * SEASON_SECONDS);
    expect(spring.garden.plantHeight).toBeGreaterThan(winter.garden.plantHeight);
    expect(autumn.terrainSeason.autumn).toBe(1);
    expect(winter.terrainSeason.cover).toBe(1);
    expect(sampleWorldAtmosphere(3 * SEASON_SECONDS - 0.01).terrainSeason.cover).toBeCloseTo(
      winter.terrainSeason.cover,
      4,
    );
  });
  it("pauses without accumulating wall time on menus, hidden tabs, large or invalid deltas", () => {
    expect(advanceWorldClock(11, 0.1, false, false)).toBeCloseTo(11.1);
    expect(advanceWorldClock(11, 0.1, true, false)).toBe(11);
    expect(advanceWorldClock(11, 0.1, false, true)).toBe(11);
    expect(advanceWorldClock(11, 30, false, false)).toBe(11);
    expect(advanceWorldClock(11, NaN, false, false)).toBe(11);
    expect(advanceWorldClock(NaN, 0, false, false)).toBe(0);
  });
});
