import { starterSiteTemplates } from "../content/world/siteTemplates";
import {
  bootstrapFailure,
  decodePendingMigration,
  decodeWorldLink,
  legacyMigrationWorldId,
  legacyVersion,
  type BootstrapResult,
  type PendingLegacyMigration,
  type WorldLink,
} from "../domain/world/bootstrap";
import {
  bindTerrainHeader,
  createNewComposedTerrain,
  sameTerrainIdentity,
  type BoundTerrain,
  type TerrainAuthority,
  type TerrainIdentity,
} from "../domain/world/terrainAuthority";
import { requireExactSavedSites } from "../domain/world/siteGradedTerrain";
import type { SavedSite, WorldSaveHeader, WorldSnapshot } from "../domain/world/persistence";
import type { TerrainMaterial } from "../domain/terrain";
import type { SiteTemplate } from "../domain/world/sitePlanGeometry";
export interface WorldBootstrapPort {
  readMetadata(worldId: string): Promise<BootstrapResult<WorldSaveHeader<TerrainIdentity>>>;
  loadWorld(
    authority: TerrainAuthority,
    worldId: string,
  ): Promise<BootstrapResult<WorldSnapshot<TerrainIdentity, TerrainMaterial>>>;
  createWorld(
    authority: TerrainAuthority,
    worldId: string,
    sites: readonly SavedSite[],
  ): Promise<BootstrapResult<WorldSnapshot<TerrainIdentity, TerrainMaterial>>>;
}
export interface LegacyMigrationPort {
  readSource(): BootstrapResult<string | null>;
  readPending(): BootstrapResult<unknown | null>;
  readLink(): BootstrapResult<unknown | null>;
  digest(raw: string): Promise<BootstrapResult<string>>;
  storePending(record: PendingLegacyMigration, expectedRaw: string): BootstrapResult<void>;
  publishLink(
    link: WorldLink,
    record: PendingLegacyMigration,
    expectedRaw: string,
  ): BootstrapResult<void>;
}
export interface BootstrappedWorld extends BoundTerrain {
  readonly snapshot: WorldSnapshot<TerrainIdentity, TerrainMaterial>;
}
function bindingFailure(): BootstrapResult<never> {
  return bootstrapFailure(
    "unsupported-version",
    "Den sparade terrängen och platsinformationen kunde inte verifieras. Behåll den befintliga världen.",
  );
}
function validateLoaded(
  bound: BoundTerrain,
  snapshot: BootstrappedWorld["snapshot"],
  worldId: string,
): BootstrapResult<BootstrappedWorld> {
  if (
    snapshot.header.worldId !== worldId ||
    !sameTerrainIdentity(snapshot.header.spec, bound.authority.identity)
  )
    return bindingFailure();
  if (bound.plan) {
    try {
      requireExactSavedSites(bound.plan, snapshot.header.sites);
    } catch {
      return bindingFailure();
    }
  }
  return { ok: true, value: { ...bound, snapshot } };
}
/** Bind exact metadata before opening a journal reader; no fallback to another
 * seed on error. Raw V1 stays V1 rather than automatically acquiring site fill. */
export async function bootstrapLinkedWorld(
  port: WorldBootstrapPort,
  link: WorldLink,
  templates: readonly SiteTemplate[] = starterSiteTemplates,
): Promise<BootstrapResult<BootstrappedWorld>> {
  const metadata = await port.readMetadata(link.worldId);
  if (!metadata.ok) return metadata;
  if (!sameTerrainIdentity(link.identity, metadata.value.spec)) return bindingFailure();
  let bound: BoundTerrain;
  try {
    bound = bindTerrainHeader(metadata.value, templates);
  } catch {
    return bindingFailure();
  }
  const loaded = await port.loadWorld(bound.authority, link.worldId);
  return loaded.ok ? validateLoaded(bound, loaded.value, link.worldId) : loaded;
}
/** Publish or resume one already verified terrain plan, including rechecking
 * a previously created record after an interrupted checkpoint write. */
export async function bootstrapPreparedWorld(
  port: WorldBootstrapPort,
  worldId: string,
  bound: BoundTerrain,
): Promise<BootstrapResult<BootstrappedWorld>> {
  if (!bound.plan) return bindingFailure();
  const metadata = await port.readMetadata(worldId);
  if (!metadata.ok) {
    if (metadata.kind !== "not-found") return metadata;
    const created = await port.createWorld(bound.authority, worldId, bound.plan.savedSites);
    if (!created.ok && created.kind !== "conflict") return created;
  } else {
    if (!sameTerrainIdentity(metadata.value.spec, bound.authority.identity))
      return bindingFailure();
    try {
      requireExactSavedSites(bound.plan, metadata.value.sites);
    } catch {
      return bindingFailure();
    }
  }
  const loaded = await port.loadWorld(bound.authority, worldId);
  return loaded.ok ? validateLoaded(bound, loaded.value, worldId) : loaded;
}

export async function bootstrapNewWorld(
  port: WorldBootstrapPort,
  worldId: string,
  seed: number,
  templates: readonly SiteTemplate[] = starterSiteTemplates,
): Promise<BootstrapResult<BootstrappedWorld>> {
  let bound: BoundTerrain;
  try {
    bound = createNewComposedTerrain(seed, templates);
  } catch {
    return bindingFailure();
  }
  if (!bound.plan) return bindingFailure();
  const created = await port.createWorld(bound.authority, worldId, bound.plan.savedSites);
  if (!created.ok) return created;
  const loaded = await port.loadWorld(bound.authority, worldId);
  return loaded.ok ? validateLoaded(bound, loaded.value, worldId) : loaded;
}
/** Explicit seed0 legacy migration. Durable pending record precedes IDB create;
 * link follows checked reload, and raw legacy bytes are never overwritten.
 * Caller still owns story reducer conversion and v4 checkpoint publication. */
export async function bootstrapLegacyMigration(
  world: WorldBootstrapPort,
  checkpoints: LegacyMigrationPort,
  templates: readonly SiteTemplate[] = starterSiteTemplates,
): Promise<BootstrapResult<BootstrappedWorld>> {
  const linked = checkpoints.readLink();
  if (!linked.ok) return linked;
  if (linked.value !== null) {
    const link = decodeWorldLink(linked.value);
    return link
      ? bootstrapLinkedWorld(world, link, templates)
      : bootstrapFailure(
          "corrupt",
          "Länken till den befintliga världen är ogiltig. Skapa ingen ersättningsvärld.",
        );
  }
  const source = checkpoints.readSource();
  if (!source.ok) return source;
  const raw = source.value,
    version = raw === null ? null : legacyVersion(raw);
  if (raw === null || version === null)
    return bootstrapFailure(
      "invalid",
      "Ingen äldre sparning som kan flyttas till det nya formatet hittades.",
    );
  const digest = await checkpoints.digest(raw);
  if (!digest.ok) return digest;
  if (!/^[a-f0-9]{64}$/.test(digest.value))
    return bootstrapFailure("invalid", "Kontrollsumman för den äldre sparningen är ogiltig.");
  const existing = checkpoints.readPending();
  if (!existing.ok) return existing;
  let record: PendingLegacyMigration;
  let bound: BoundTerrain;
  try {
    if (existing.value === null) {
      bound = createNewComposedTerrain(0, templates, true);
      if (!bound.plan) return bindingFailure();
      record = {
        schemaVersion: 1,
        worldId: legacyMigrationWorldId(version, digest.value),
        identity: bound.authority.identity,
        sourceVersion: version,
        sourceDigest: digest.value,
        sites: bound.plan.savedSites,
      };
      const saved = checkpoints.storePending(record, raw);
      if (!saved.ok) return saved;
    } else {
      const pending = decodePendingMigration(existing.value);
      if (!pending)
        return bootstrapFailure(
          "corrupt",
          "Informationen om den pågående överföringen är ogiltig. Behåll den äldre sparningen.",
        );
      if (pending.sourceVersion !== version || pending.sourceDigest !== digest.value)
        return bootstrapFailure(
          "conflict",
          "Den äldre sparningen ändrades under överföringen. Behåll båda versionerna och kontrollera dem.",
        );
      record = pending;
      bound = bindTerrainHeader(
        {
          schemaVersion: 1,
          worldId: record.worldId,
          spec: record.identity,
          revision: 0,
          terrainRevision: 0,
          sites: record.sites,
        },
        templates,
      );
    }
  } catch {
    return bindingFailure();
  }
  const link: WorldLink = { schemaVersion: 1, worldId: record.worldId, identity: record.identity };
  const prior = await world.readMetadata(record.worldId);
  if (!prior.ok) {
    if (prior.kind !== "not-found") return prior;
    const created = await world.createWorld(bound.authority, record.worldId, record.sites);
    if (!created.ok && created.kind !== "conflict") return created;
  } else if (!sameTerrainIdentity(prior.value.spec, record.identity)) return bindingFailure();
  // Read authoritative data even after a racing create, never trust create response alone.
  const reloaded = await world.loadWorld(bound.authority, record.worldId);
  if (!reloaded.ok) return reloaded;
  const verified = validateLoaded(bound, reloaded.value, record.worldId);
  if (!verified.ok) return verified;
  const { snapshot } = verified.value;
  if (
    snapshot.header.revision !== 0 ||
    snapshot.header.terrainRevision !== 0 ||
    snapshot.objects.length ||
    snapshot.resourceClaims.length ||
    Object.keys(snapshot.terrain.chunks).length
  )
    return bootstrapFailure(
      "conflict",
      "Världen som ska överföras har ändrats. Behåll den och kontrollera den innan den kopplas in.",
    );
  const published = checkpoints.publishLink(link, record, raw);
  return published.ok ? verified : published;
}
