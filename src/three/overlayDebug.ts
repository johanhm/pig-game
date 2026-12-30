export const overlayDebugSources = [
  "generic",
  "static",
  "npc",
  "hud",
  "magnifier",
  "vehicle",
  "cutscene",
] as const;

export type OverlayDebugSource = (typeof overlayDebugSources)[number];

export interface OverlayDebugConfig {
  enabled: boolean;
  hiddenSources: OverlayDebugSource[];
}

const overlayDebugSourceSet = new Set<OverlayDebugSource>(overlayDebugSources);

export function parseOverlayDebugParams(
  search: string,
  isDev: boolean,
): OverlayDebugConfig {
  if (!isDev) {
    return {
      enabled: false,
      hiddenSources: [],
    };
  }

  const query = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  const enabledValue = params.get("debugOverlays");
  const enabled = enabledValue === "1" || enabledValue === "true";
  const hiddenSources = (params.get("hideOverlaySources") ?? "")
    .split(",")
    .map((source) => source.trim().toLowerCase())
    .filter(
      (source, index, values): source is OverlayDebugSource =>
        overlayDebugSourceSet.has(source as OverlayDebugSource) &&
        values.indexOf(source) === index,
    );

  return {
    enabled,
    hiddenSources,
  };
}

export function isOverlayDebugSourceHidden(
  config: OverlayDebugConfig,
  source: OverlayDebugSource,
) {
  return config.hiddenSources.includes(source);
}
