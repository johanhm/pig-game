import type { Vector3Like, WorldBounds } from "../model";
import { boundsOverlap, roadBounds, WORLD_ROAD_SPACING } from "./spatial";
import { worldGridNodeId } from "./navigation";
import {
  compareId,
  MAX_ROAD_GRADE,
  ROAD_HALF_WIDTH,
  type PlannedSite,
  type PlannedRoadNode,
  type PlannedRoadEdge,
  type PlannedRoadGraph,
} from "./sitePlanGeometry";
import { SiteTerrainAnalysis, roadFits, withinTerrain } from "./siteTerrainAnalysis";

export function plannedGridNodeId(p: Vector3Like): string {
  return worldGridNodeId(p.x / WORLD_ROAD_SPACING, p.z / WORLD_ROAD_SPACING);
}
function gridKey(x: number, z: number): string {
  return `${x},${z}`;
}
function samePoint(a: Vector3Like, b: Vector3Like): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}
export function roadSlope(edge: PlannedRoadEdge): number {
  return (
    Math.abs(edge.end.y - edge.start.y) /
    Math.max(1e-10, Math.hypot(edge.end.x - edge.start.x, edge.end.z - edge.start.z))
  );
}
function makeEdge(a: PlannedRoadNode, b: PlannedRoadNode): PlannedRoadEdge {
  const [first, second] = compareId(a.id, b.id) < 0 ? [a, b] : [b, a];
  return {
    id: `edge.${first.id}.${second.id}`,
    from: first.id,
    to: second.id,
    start: first.position,
    end: second.position,
    kind: "road",
    halfWidth: ROAD_HALF_WIDTH,
  };
}

/** Bounded deterministic BFS through actual terrain-compatible lattice edges.
 * Only the union of paths to all required terminals is published, not every
 * discovered edge. Stable global grid IDs merge at future regional borders. */
export function connectRoadGrid(
  analysis: SiteTerrainAnalysis,
  bounds: WorldBounds,
  terminals: readonly PlannedRoadNode[],
  reservations: readonly WorldBounds[],
  cutFillLimit: number,
  allowLegacyHazards = false,
  portsOnlyBoundary = false,
): PlannedRoadGraph | undefined {
  if (
    !terminals.length ||
    !withinTerrain(bounds) ||
    bounds.maxX - bounds.minX > 728 ||
    bounds.maxZ - bounds.minZ > 728
  )
    return undefined;
  const terminalMap = new Map(terminals.map((t) => [gridKey(t.position.x, t.position.z), t]));
  if (terminalMap.size !== terminals.length) return undefined;
  const hazards = allowLegacyHazards ? [] : analysis.hazards(bounds).map((h) => h.bounds);
  const blockers = [...reservations, ...hazards];
  const nodes = new Map<string, PlannedRoadNode>();
  for (
    let x = Math.ceil(bounds.minX / WORLD_ROAD_SPACING) * WORLD_ROAD_SPACING;
    x <= bounds.maxX;
    x += WORLD_ROAD_SPACING
  )
    for (
      let z = Math.ceil(bounds.minZ / WORLD_ROAD_SPACING) * WORLD_ROAD_SPACING;
      z <= bounds.maxZ;
      z += WORLD_ROAD_SPACING
    ) {
      const key = gridKey(x, z);
      if (
        portsOnlyBoundary &&
        !terminalMap.has(key) &&
        (x === bounds.minX || x === bounds.maxX || z === bounds.minZ || z === bounds.maxZ)
      )
        continue;
      const position = terminalMap.get(key)?.position ?? { x, y: analysis.surface(x, z), z };
      if (blockers.some((b) => boundsOverlap(b, roadBounds(position, position, ROAD_HALF_WIDTH))))
        continue;
      nodes.set(key, { id: plannedGridNodeId(position), position });
    }
  const start = nodes.get(gridKey(terminals[0].position.x, terminals[0].position.z));
  if (!start || terminals.some((t) => !nodes.has(gridKey(t.position.x, t.position.z))))
    return undefined;
  const queue = [start],
    seen = new Set([start.id]),
    parents = new Map<string, { node: PlannedRoadNode; edge: PlannedRoadEdge }>();
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    for (const [dx, dz] of [
      [-1, 0],
      [0, -1],
      [0, 1],
      [1, 0],
    ]) {
      const neighbor = nodes.get(
        gridKey(
          current.position.x + dx * WORLD_ROAD_SPACING,
          current.position.z + dz * WORLD_ROAD_SPACING,
        ),
      );
      if (!neighbor || seen.has(neighbor.id)) continue;
      const edge = makeEdge(current, neighbor);
      if (
        roadSlope(edge) > MAX_ROAD_GRADE ||
        blockers.some((b) => boundsOverlap(b, roadBounds(edge.start, edge.end, edge.halfWidth))) ||
        !roadFits(analysis, edge.start, edge.end, edge.halfWidth, cutFillLimit)
      )
        continue;
      seen.add(neighbor.id);
      parents.set(neighbor.id, { node: current, edge });
      queue.push(neighbor);
    }
    if (terminals.every((t) => seen.has(t.id))) break;
  }
  if (terminals.some((t) => !seen.has(t.id))) return undefined;
  const usedNodes = new Map<string, PlannedRoadNode>([[start.id, start]]);
  const usedEdges = new Map<string, PlannedRoadEdge>();
  for (const terminal of terminals) {
    let current = nodes.get(gridKey(terminal.position.x, terminal.position.z))!;
    usedNodes.set(current.id, current);
    while (current.id !== start.id) {
      const parent = parents.get(current.id);
      if (!parent) return undefined;
      usedEdges.set(parent.edge.id, parent.edge);
      usedNodes.set(parent.node.id, parent.node);
      current = parent.node;
    }
  }
  return {
    rootId: start.id,
    nodes: [...usedNodes.values()].sort((a, b) => compareId(a.id, b.id)),
    edges: [...usedEdges.values()].sort((a, b) => compareId(a.id, b.id)),
    siteEntries: {},
  };
}

export function siteExitTerminal(site: PlannedSite): PlannedRoadNode {
  return { id: plannedGridNodeId(site.exit), position: site.exit };
}
/** Connect the exact authored gate/entry. The flat approach extends through the
 * site's own declared pad, never through an unrelated reservation. */
export function attachSiteApproaches(
  analysis: SiteTerrainAnalysis,
  graph: PlannedRoadGraph,
  sites: readonly PlannedSite[],
  cutFillLimit: number,
  allowLegacyHazards = false,
): PlannedRoadGraph | undefined {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const edges = [...graph.edges],
    entries: Record<string, string> = {};
  let rootId = graph.rootId;
  for (const site of sites) {
    const exit = nodes.get(siteExitTerminal(site).id);
    if (!exit || !samePoint(exit.position, site.exit)) return undefined;
    const entry = { id: site.entryNodeId, position: site.entry };
    const gate =
      site.record.roleId === "hub" ? entry : { id: site.gateNodeId, position: site.gate };
    const approach: PlannedRoadEdge = {
      id: `approach.${site.record.roleId}`,
      from: gate.id,
      to: exit.id,
      start: gate.position,
      end: exit.position,
      kind: "approach",
      halfWidth: ROAD_HALF_WIDTH,
    };
    const otherPads = sites
      .filter((s) => s.record.roleId !== site.record.roleId)
      .flatMap((s) => s.footprints);
    const corridor = roadBounds(approach.start, approach.end, approach.halfWidth);
    if (
      otherPads.some((b) => boundsOverlap(b, corridor)) ||
      (!allowLegacyHazards && analysis.hazards(corridor).length > 0) ||
      !roadFits(analysis, approach.start, approach.end, approach.halfWidth, cutFillLimit)
    )
      return undefined;
    nodes.set(gate.id, gate);
    nodes.set(entry.id, entry);
    edges.push(approach);
    if (gate.id !== entry.id)
      edges.push({
        id: `entry.${site.record.roleId}`,
        from: gate.id,
        to: entry.id,
        start: gate.position,
        end: entry.position,
        kind: "entry",
        halfWidth: 0.7,
      });
    entries[site.record.roleId] = entry.id;
    if (site.record.roleId === "hub") rootId = entry.id;
  }
  const result = {
    rootId,
    nodes: [...nodes.values()].sort((a, b) => compareId(a.id, b.id)),
    edges: edges.sort((a, b) => compareId(a.id, b.id)),
    siteEntries: entries,
  };
  return validatePlannedRoadGraph(result).length ? undefined : result;
}
export function reachableRoadNodes(
  graph: PlannedRoadGraph,
  blocked: ReadonlySet<string> = new Set(),
): Set<string> {
  const byId = new Map(graph.nodes.map((n) => [n.id, [] as string[]]));
  for (const edge of graph.edges) {
    if (blocked.has(edge.id)) continue;
    byId.get(edge.from)?.push(edge.to);
    byId.get(edge.to)?.push(edge.from);
  }
  if (!byId.has(graph.rootId)) return new Set();
  const queue = [graph.rootId],
    seen = new Set(queue);
  for (let i = 0; i < queue.length; i++)
    for (const id of byId.get(queue[i]) ?? [])
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(id);
      }
  return seen;
}
export function validatePlannedRoadGraph(graph: PlannedRoadGraph): string[] {
  const errors: string[] = [];
  const nodes = new Map(graph.nodes.map((n) => [n.id, n.position]));
  if (
    nodes.size !== graph.nodes.length ||
    new Set(graph.edges.map((e) => e.id)).size !== graph.edges.length
  )
    errors.push("Duplicate road ID");
  for (const edge of graph.edges) {
    const a = nodes.get(edge.from),
      b = nodes.get(edge.to);
    if (!a || !b || edge.from === edge.to || !samePoint(a, edge.start) || !samePoint(b, edge.end))
      errors.push(`Invalid endpoints: ${edge.id}`);
    if (roadSlope(edge) > MAX_ROAD_GRADE) errors.push(`Excess road grade: ${edge.id}`);
  }
  const reachable = reachableRoadNodes(graph);
  if (
    reachable.size !== nodes.size ||
    Object.values(graph.siteEntries).some((id) => !reachable.has(id))
  )
    errors.push("Disconnected site route");
  return errors;
}
