import { useEffect, useState } from "react";
import { validateAssets } from "../domain/world/assets";
import type { AssetManifest, AssetManifestEntry } from "../domain/world/types";

/** Only original, same-origin build artifacts are loaded; invalid catalogs fail closed. */
export function usePropManifest(enabled: boolean) {
  const [assets, setAssets] = useState<readonly AssetManifestEntry[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          `${import.meta.env.BASE_URL}assets/models/props/manifest.json`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Unable to load model catalog");
        const manifest = (await response.json()) as AssetManifest;
        if (
          manifest.schemaVersion !== 1 ||
          manifest.assetUnits !== "nominal-m" ||
          !Array.isArray(manifest.entries) ||
          validateAssets(manifest.entries).length
        )
          throw new Error("Invalid model catalog");
        if (!controller.signal.aborted) {
          setAssets(manifest.entries);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [enabled]);
  return { assets, error };
}
