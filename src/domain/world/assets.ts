import { boundsContains, finiteTuple, regionBounds } from "./spatial";
import type { AssetManifestEntry, AuthoredWorldRegion, WorldPlacement } from "./types";

function projectPath(value: string): boolean {
  return (
    value.length > 0 &&
    !value.startsWith("/") &&
    !value.includes("\\") &&
    !value.includes("..") &&
    !/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value)
  );
}

/** Deterministic validation of decoded typed source records; actual media hashes/geometry
 * are checked by the asset build/verify script, not by the game domain. */
export function validateAssets(assets: readonly AssetManifestEntry[]): string[] {
  const issues: string[] = [],
    ids = new Set<string>();
  for (const a of assets) {
    if (
      !/^(prop|building|nature|actor|vehicle|terrain)\.[a-z0-9][a-z0-9-]*$/.test(a.assetId) ||
      ids.has(a.assetId)
    )
      issues.push(`invalid/duplicate asset ${a.assetId}`);
    ids.add(a.assetId);
    if (
      !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(a.version) ||
      !a.label.trim() ||
      !projectPath(a.provenance.source) ||
      !a.provenance.license.trim()
    )
      issues.push(`missing/invalid provenance/version ${a.assetId}`);
    if (
      !finiteTuple(a.localBounds.min) ||
      !finiteTuple(a.localBounds.max) ||
      a.localBounds.min.some((n, i) => n > a.localBounds.max[i])
    )
      issues.push(`invalid bounds ${a.assetId}`);
    if ((a.colliderOwner === "world") !== a.colliders.length > 0)
      issues.push(`collider ownership conflict ${a.assetId}`);
    for (const c of a.colliders) {
      if (
        !finiteTuple(c.center) ||
        (c.kind === "box"
          ? !finiteTuple(c.halfExtents) || c.halfExtents.some((n) => n <= 0)
          : !Number.isFinite(c.radius) ||
            !Number.isFinite(c.height) ||
            c.radius <= 0 ||
            c.height <= 0)
      )
        issues.push(`invalid collider ${a.assetId}`);
    }
    let last = 0,
      lastCost = Infinity,
      lastLevel = -1;
    if (a.lods.length === 0 || a.lods[0]?.level !== "high")
      issues.push(`missing high LOD ${a.assetId}`);
    for (const l of a.lods) {
      const level = ["high", "medium", "low"].indexOf(l.level);
      if (
        level <= lastLevel ||
        !projectPath(l.source) ||
        !Number.isFinite(l.maxDistance) ||
        l.maxDistance <= last ||
        !Number.isInteger(l.triangleBudget) ||
        l.triangleBudget < 1 ||
        l.triangleBudget > lastCost ||
        !Number.isInteger(l.maxDrawCalls) ||
        l.maxDrawCalls < 1
      )
        issues.push(`invalid LOD ${a.assetId}:${l.level}`);
      if (
        (l.bytes !== undefined && (!Number.isInteger(l.bytes) || l.bytes < 1)) ||
        (l.sha256 !== undefined && !/^[0-9a-f]{64}$/.test(l.sha256)) ||
        (l.bounds !== undefined &&
          (!finiteTuple(l.bounds.min) ||
            !finiteTuple(l.bounds.max) ||
            l.bounds.min.some((n, i) => n > l.bounds!.max[i])))
      )
        issues.push(`invalid compiled LOD metadata ${a.assetId}:${l.level}`);
      lastLevel = level;
      last = l.maxDistance;
      lastCost = l.triangleBudget;
    }
    if (new Set(a.materials).size !== a.materials.length || a.materials.some((s) => !s.trim()))
      issues.push(`invalid material slots ${a.assetId}`);
    if (
      a.rig &&
      (new Set(a.rig.nodes).size !== a.rig.nodes.length ||
        Object.values(a.rig.sockets ?? {}).some((p) => !finiteTuple(p)))
    )
      issues.push(`invalid rig ${a.assetId}`);
  }
  return issues;
}

export function validatePlacements(
  placements: readonly WorldPlacement[],
  assets: readonly AssetManifestEntry[],
  regions: readonly AuthoredWorldRegion[],
  navigationIds: ReadonlySet<string>,
  interactionIds: ReadonlySet<string>,
): string[] {
  const issues: string[] = [],
    ids = new Set<string>(),
    assetMap = new Map(assets.map((a) => [a.assetId, a]));
  for (const p of placements) {
    if (!p.entityId.trim() || ids.has(p.entityId))
      issues.push(`duplicate/invalid entity ${p.entityId}`);
    ids.add(p.entityId);
    const a = assetMap.get(p.assetId);
    if (!a) issues.push(`missing asset ${p.assetId}`);
    if (
      !finiteTuple(p.pose.position) ||
      !Number.isFinite(p.pose.yaw) ||
      !finiteTuple(p.pose.scale) ||
      p.pose.scale.some((n) => n <= 0)
    )
      issues.push(`invalid pose ${p.entityId}`);
    if (p.navNodeId && !navigationIds.has(p.navNodeId)) issues.push(`missing nav ${p.navNodeId}`);
    if (p.interactionId && !interactionIds.has(p.interactionId))
      issues.push(`missing interaction ${p.interactionId}`);
    if (
      p.regionId &&
      !regions.some(
        (r) =>
          r.id === p.regionId &&
          boundsContains(regionBounds(r), {
            x: p.pose.position[0],
            y: p.pose.position[1],
            z: p.pose.position[2],
          }),
      )
    )
      issues.push(`placement outside region ${p.entityId}`);
    if (a && p.materialOverrides)
      for (const slot of Object.keys(p.materialOverrides))
        if (!a.materials.includes(slot)) issues.push(`unknown material ${p.entityId}:${slot}`);
  }
  return issues;
}
