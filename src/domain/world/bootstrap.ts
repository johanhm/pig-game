import { decodeWorldMetadata, isWorldId, type SavedSite } from "./persistence";
import { decodeTerrainIdentity, type TerrainIdentity } from "./terrainAuthority";
export type BootstrapErrorKind =
  | "invalid"
  | "unsupported-version"
  | "not-found"
  | "conflict"
  | "quota"
  | "unavailable"
  | "blocked"
  | "corrupt"
  | "aborted";
export type BootstrapResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: BootstrapErrorKind; readonly message: string };
export function bootstrapFailure(
  kind: BootstrapErrorKind,
  message: string,
): BootstrapResult<never> {
  return { ok: false, kind, message };
}
export interface WorldLink {
  readonly schemaVersion: 1;
  readonly worldId: string;
  readonly identity: TerrainIdentity;
}
export interface PendingLegacyMigration extends WorldLink {
  readonly sourceVersion: 2 | 3;
  readonly sourceDigest: string;
  readonly sites: readonly SavedSite[];
}
export function legacyVersion(raw: string): 2 | 3 | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      !("version" in value) ||
      !("checkpoint" in value) ||
      !value.checkpoint ||
      typeof value.checkpoint !== "object" ||
      Array.isArray(value.checkpoint) ||
      !("audioEnabled" in value) ||
      typeof value.audioEnabled !== "boolean"
    )
      return null;
    return value.version === 2 || value.version === 3 ? value.version : null;
  } catch {
    return null;
  }
}
export function decodeWorldLink(value: unknown): WorldLink | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 1 ||
    !("worldId" in value) ||
    !isWorldId(value.worldId) ||
    !("identity" in value)
  )
    return null;
  const identity = decodeTerrainIdentity(value.identity);
  return identity ? { schemaVersion: 1, worldId: value.worldId, identity } : null;
}
export function decodePendingMigration(value: unknown): PendingLegacyMigration | null {
  const link = decodeWorldLink(value);
  if (
    !link ||
    !value ||
    typeof value !== "object" ||
    !("sourceVersion" in value) ||
    (value.sourceVersion !== 2 && value.sourceVersion !== 3) ||
    !("sourceDigest" in value) ||
    typeof value.sourceDigest !== "string" ||
    !/^([a-f0-9]{64})$/.test(value.sourceDigest) ||
    !("sites" in value)
  )
    return null;
  if (
    link.identity.generatorVersion !== 2 ||
    link.identity.seed !== 0 ||
    link.worldId !== legacyMigrationWorldId(value.sourceVersion, value.sourceDigest)
  )
    return null;
  const header = decodeWorldMetadata(decodeTerrainIdentity, {
    schemaVersion: 1,
    worldId: link.worldId,
    spec: link.identity,
    revision: 0,
    terrainRevision: 0,
    sites: value.sites,
  });
  return header.ok
    ? {
        ...link,
        sourceVersion: value.sourceVersion,
        sourceDigest: value.sourceDigest,
        sites: header.value.sites,
      }
    : null;
}
export function legacyMigrationWorldId(version: 2 | 3, digest: string): string {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw new RangeError("Invalid source save digest");
  return `legacy-v${version}.${digest}`;
}
