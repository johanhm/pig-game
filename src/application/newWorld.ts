import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { bootstrapFailure, type BootstrapResult, type WorldLink } from "../domain/world/bootstrap";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
  type BoundTerrain,
} from "../domain/world/terrainAuthority";
import {
  bootstrapPreparedWorld,
  bootstrapLinkedWorld,
  type BootstrappedWorld,
  type WorldBootstrapPort,
} from "./proceduralBootstrap";

/** A new world may reject terrain-incompatible candidates before ANY world is
 * persisted. An existing pinned identity is never replaced with these seeds. */
export function prepareFreshMountainWorld(seeds: readonly number[]): BootstrapResult<BoundTerrain> {
  for (const seed of seeds.slice(0, 8)) {
    if (!Number.isInteger(seed) || seed <= 0 || seed > 0xffffffff) continue;
    try {
      const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates);
      if (bound.plan && bound.authority.identity.generatorVersion === 4)
        return { ok: true, value: bound };
    } catch {
      // Actual topology may not fit every mandatory authored compound and road.
    }
  }
  return bootstrapFailure(
    "invalid",
    "Ingen terräng passade den nya världens gårdar och vägar. Försök igen.",
  );
}

/** Resume a pending fresh record, exactly: the plan was pinned before first
 * storage creation; we never substitute a different world after that point. */
export async function resumePendingMountainWorld(
  port: WorldBootstrapPort,
  link: WorldLink,
  prepared?: BoundTerrain,
): Promise<BootstrapResult<BootstrappedWorld>> {
  const selected = prepared
    ? { ok: true as const, value: prepared }
    : prepareFreshMountainWorld([link.identity.seed]);
  if (!selected.ok || !sameTerrainIdentity(selected.value.authority.identity, link.identity))
    return bootstrapFailure(
      "unsupported-version",
      "Den sparade världen kan inte återskapas exakt. Inga data har ersatts.",
    );
  return bootstrapPreparedWorld(port, link.worldId, selected.value);
}

export function resumeReadyMountainWorld(port: WorldBootstrapPort, link: WorldLink) {
  return bootstrapLinkedWorld(port, link, mountainStarterSiteTemplates);
}
