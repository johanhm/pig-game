import {
  bootstrapFailure,
  type BootstrapResult,
  type PendingLegacyMigration,
  type WorldLink,
} from "../../domain/world/bootstrap";
export interface MigrationCheckpointOptions {
  readonly storage: Pick<Storage, "getItem" | "setItem">;
  readonly legacyKey: string;
  readonly pendingKey: string;
  readonly linkKey: string;
}
function safe<T>(work: () => T): BootstrapResult<T> {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    const name =
      typeof error === "object" && error !== null && "name" in error ? error.name : undefined;
    return bootstrapFailure(
      name === "QuotaExceededError" ? "quota" : name === "SyntaxError" ? "corrupt" : "unavailable",
      "Sparpunkten för överföringen kunde inte läsas. Den äldre sparningen har inte ersatts.",
    );
  }
}
/** Explicit caller-selected keys only; never reads or writes production saves
 * merely on import. Pending/link records live alongside untouched source bytes. */
export function createMigrationCheckpoints({
  storage,
  legacyKey,
  pendingKey,
  linkKey,
}: MigrationCheckpointOptions) {
  if (
    new Set([legacyKey, pendingKey, linkKey]).size !== 3 ||
    [legacyKey, pendingKey, linkKey].some((key) => !key)
  )
    throw new RangeError("Migration checkpoint keys must be distinct");
  const readJson = (key: string): BootstrapResult<unknown | null> =>
    safe(() => {
      const raw = storage.getItem(key);
      return raw === null ? null : (JSON.parse(raw) as unknown);
    });
  return {
    readSource: () => safe(() => storage.getItem(legacyKey)),
    readPending: () => readJson(pendingKey),
    readLink: () => readJson(linkKey),
    async digest(raw: string): Promise<BootstrapResult<string>> {
      try {
        const digest = await globalThis.crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(raw),
        );
        return {
          ok: true,
          value: Array.from(new Uint8Array(digest), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join(""),
        };
      } catch {
        return bootstrapFailure(
          "unavailable",
          "Kontrollsumman för den äldre sparningen kunde inte verifieras.",
        );
      }
    },
    storePending(record: PendingLegacyMigration, expectedRaw: string): BootstrapResult<void> {
      const result = safe(() => {
        if (storage.getItem(legacyKey) !== expectedRaw || storage.getItem(linkKey) !== null)
          return false;
        const encoded = JSON.stringify(record),
          old = storage.getItem(pendingKey);
        if (old !== null && old !== encoded) return false;
        if (old === null) storage.setItem(pendingKey, encoded);
        return true;
      });
      return !result.ok
        ? result
        : result.value
          ? { ok: true, value: undefined }
          : bootstrapFailure(
              "conflict",
              "Den äldre sparningen eller dess sökväg har ändrats. Ingenting har ersatts.",
            );
    },
    publishLink(
      link: WorldLink,
      record: PendingLegacyMigration,
      expectedRaw: string,
    ): BootstrapResult<void> {
      const result = safe(() => {
        if (
          storage.getItem(legacyKey) !== expectedRaw ||
          storage.getItem(pendingKey) !== JSON.stringify(record)
        )
          return false;
        const encoded = JSON.stringify(link),
          old = storage.getItem(linkKey);
        if (old !== null && old !== encoded) return false;
        if (old === null) storage.setItem(linkKey, encoded);
        return true;
      });
      return !result.ok
        ? result
        : result.value
          ? { ok: true, value: undefined }
          : bootstrapFailure(
              "conflict",
              "Den äldre sparningen eller överföringens sparpunkt har ändrats. Ingenting har ersatts.",
            );
    },
  };
}
