# Terrain authority and linked-world bootstrap

This foundation is not activated in the existing game entrypoint. The raw V1 generator remains compatible, while the composed V2 identity pins the exact starter plan, raw generator version and site-base fingerprint (including the independently proven seed-zero entrance policy).

## One base, one journal

`src/domain/world/terrainAuthority.ts` binds an immutable identity to scalar base reads, chunk generation, journal mutation, codec and one-time resource classification. Both V1 and V2 share the sparse journal validation/normalization and dirty neighbor algorithm. Composed V2 chunk generation computes raw materials once and applies the same grade override used by scalar reads, once per XZ column. An Air delta removing composed fill is not a no-op merely because the raw cell was Air.

V1 stable resource IDs remain `voxel.v1.<seed>.<x,y,z>`. V2 uses `voxel.v2.<seed>.<sitePlanFingerprint>.<x,y,z>`; each world has its own persistent ledger. Tree claims remain `tree.<canonicalEntityId>`. Never delete a receipt when spending/refunding construction or restoring a cell.

`planTerrainMutation` proposes explicit changed chunk rows, including a null row for full restoration, and new grants. It requires the caller's exact loaded header, journal, queried keys (including absent rows) and existing ledger. It cannot grant terrain access: application/interaction must first validate player reach, protection, actual collision readiness and tool. The actual storage CAS, not the proposal, authorizes acknowledgment. An edit that leaves terrain unchanged makes no commit. Do not apply a global snapshot deletion diff to a bounded sparse subset.

The renderer, collision, mining, drill, scanner and construction must consume this same authority. A worker reconstructs it once from the verified immutable descriptor rather than running a second grade implementation. Dirty neighbor chunks and readiness remain separate from visual display. The present App/renderer/mining wiring is intentionally unchanged until the first real excavatable-world slice is integrated and verified.

## Bootstrap

`readWorldMetadata` reads only a syntactically valid header, without opening a mutable storage instance; absence aborts creation. The application reconstructs exact saved sites, verifies the fingerprint, binds the codec, then uses an existing-only read port that refuses silently recreated databases. Raw V1 linked worlds stay raw V1. Unknown or conflicting identity is an error, not a new random seed.

The explicit legacy migration protocol takes a caller-selected existing v2/v3 source key. It computes a SHA-256 digest of exact source bytes, persists a pending record before creating seed-zero V2, verifies the pristine authoritative world in IndexedDB and writes the new link only afterward. It never writes the old save key. The deterministic world ID and pending record allow a failed link write or pre-create interruption to retry without generating another world. A changed source, malformed pending/link, nonpristine pending world or mismatched identity fails closed.

Actual storage and LocalStorage are separate resources, not a shared transaction. The platform adapter compares exact pending/source bytes when publishing the link; simultaneous tabs converge on the deterministic world ID and IDB uniqueness. The existing App must later explicitly derive and publish a world-linked story/pose checkpoint using its own current migration reducer; the old source remains available. No story evidence is granted by this foundation. World revision is the CAS token; terrain revision advances only terrain edits.

## Verification scope

- Raw/composed golden identity, full chunk versus scalar material parity (grade fill/cut, seams, negative chunks and legacy cave), immutable materials, sparse removal/restore and one-time grants.
- Real Chromium/IndexedDB synthetic fixtures: missing metadata does not create DB, competing CAS writes yield one successful removal, actual reloaded composed-fill deletion and restore/re-mine without new claim, raw V1 reload does not upgrade.
- Real Chromium migration fixtures: injected pre-create interruption and link-publication fault, exact v2/v3 source bytes retained, same prior world rebound after reload, changed source/corrupt link refusal. The injected link failure is not actual browser disk exhaustion.
- These tests prove domain/storage/boot protocol, not yet user-facing movement, visible holes, excavation via controls or complete migrated App story checkpoint.
