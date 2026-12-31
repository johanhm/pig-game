export interface GameDisplayPreferences {
  readonly largeText: boolean;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
}
const key = "pig-game-display-v1";
const defaults: GameDisplayPreferences = {
  largeText: false,
  highContrast: false,
  reducedMotion: false,
};
export function loadDisplayPreferences(): GameDisplayPreferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value &&
      typeof value.largeText === "boolean" &&
      typeof value.highContrast === "boolean" &&
      typeof value.reducedMotion === "boolean"
      ? {
          largeText: value.largeText,
          highContrast: value.highContrast,
          reducedMotion: value.reducedMotion,
        }
      : defaults;
  } catch {
    return defaults;
  }
}
export function saveDisplayPreferences(value: GameDisplayPreferences): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
