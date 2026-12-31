import type { NavigationNode, Vector3Like, WorldBounds } from "../model";
import { boundsOverlap, finitePosition, roadBounds, WORLD_ROAD_SPACING } from "./spatial";

const radius = 5;
export const worldGridNodeId = (x: number, z: number) => `ow-grid-${x}-${z}`;

/** Clone-on-insert to avoid mutating authored or previously selected state. */
export function addNavigationNode(nodes: Map<string, NavigationNode>, node: NavigationNode): void {
  if (nodes.has(node.id)) throw new Error(`Duplicate navigation node: ${node.id}`);
  if (!finitePosition(node.position)) throw new Error(`Nonfinite navigation node: ${node.id}`);
  nodes.set(node.id, { ...node, position: { ...node.position }, links: [...node.links] });
}

export function linkNavigationNodes(
  nodes: Map<string, NavigationNode>,
  a: string,
  b: string,
): void {
  const left = nodes.get(a),
    right = nodes.get(b);
  if (!left || !right || a === b) throw new Error(`Invalid road link ${a} -> ${b}`);
  if (!left.links.includes(b)) left.links.push(b);
  if (!right.links.includes(a)) right.links.push(a);
}

/** Core is always navigable; a bounded moving window retains original infinite road
 * exploration. Remote disconnected window is deliberate, not a fictional long-distance path. */
export function buildWorldRoadGrid(
  position: Vector3Like,
  reserved: readonly WorldBounds[],
): Map<string, NavigationNode> {
  const cells = new Map<string, readonly [number, number]>();
  for (const center of [
    [0, 0],
    [Math.round(position.x / WORLD_ROAD_SPACING), Math.round(position.z / WORLD_ROAD_SPACING)],
  ]) {
    for (let x = center[0] - radius; x <= center[0] + radius; x++)
      for (let z = center[1] - radius; z <= center[1] + radius; z++)
        cells.set(worldGridNodeId(x, z), [x, z]);
  }
  const nodes = new Map<string, NavigationNode>();
  for (const [id, [x, z]] of cells) {
    const p = { x: x * WORLD_ROAD_SPACING, y: 0, z: z * WORLD_ROAD_SPACING };
    if (!reserved.some((r) => boundsOverlap(r, roadBounds(p, p))))
      addNavigationNode(nodes, { id, position: p, links: [] });
  }
  for (const [id, [x, z]] of cells) {
    const a = nodes.get(id);
    if (!a) continue;
    for (const neighbor of [worldGridNodeId(x + 1, z), worldGridNodeId(x, z + 1)]) {
      const b = nodes.get(neighbor);
      if (b && !reserved.some((r) => boundsOverlap(r, roadBounds(a.position, b.position))))
        linkNavigationNodes(nodes, a.id, b.id);
    }
  }
  return nodes;
}

/** Structural validation, not a claim that the loaded distant window is globally connected. */
export function validateWorldNavigation(nodes: readonly NavigationNode[]): string[] {
  const issues: string[] = [],
    map = new Map<string, NavigationNode>();
  for (const node of nodes) {
    if (map.has(node.id)) issues.push(`Duplicate node ${node.id}`);
    if (!finitePosition(node.position)) issues.push(`Invalid position ${node.id}`);
    if (new Set(node.links).size !== node.links.length) issues.push(`Duplicate link ${node.id}`);
    map.set(node.id, node);
  }
  for (const node of nodes)
    for (const target of node.links) {
      const other = map.get(target);
      if (!other || !other.links.includes(node.id) || target === node.id)
        issues.push(`Dangling or nonreciprocal link ${node.id} -> ${target}`);
    }
  return issues;
}

export function reachableNavigationIds(
  nodes: readonly NavigationNode[],
  start: string,
): Set<string> {
  const map = new Map(nodes.map((n) => [n.id, n]));
  if (!map.has(start)) return new Set();
  const queue = [start],
    seen = new Set(queue);
  for (let i = 0; i < queue.length; i++)
    for (const next of map.get(queue[i])?.links ?? [])
      if (map.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
  return seen;
}
