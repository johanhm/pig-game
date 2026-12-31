import type { NavigationNode, NavigationPath, Vector3Like, WorldBounds } from "./model";

function distanceBetween(a: Vector3Like, b: Vector3Like) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

function clampAxis(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return (min + max) / 2;
  }

  return Math.min(max, Math.max(min, value));
}

export function clampPositionToBounds(position: Vector3Like, bounds: WorldBounds): Vector3Like {
  return {
    x: clampAxis(position.x, bounds.minX, bounds.maxX),
    y: Number.isFinite(position.y) ? position.y : 0,
    z: clampAxis(position.z, bounds.minZ, bounds.maxZ),
  };
}

export function findNearestNodeId(nodes: NavigationNode[], target: Vector3Like): string {
  return (
    nodes.reduce<{ id: string; distance: number } | null>((closest, node) => {
      const candidateDistance = distanceBetween(node.position, target);

      if (!closest || candidateDistance < closest.distance) {
        return { id: node.id, distance: candidateDistance };
      }

      return closest;
    }, null)?.id ??
    nodes[0]?.id ??
    ""
  );
}

export function findShortestPath(
  nodes: NavigationNode[],
  startNodeId: string,
  endNodeId: string,
): NavigationPath {
  if (startNodeId === endNodeId) {
    return { nodeIds: [startNodeId], distance: 0 };
  }

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const distances = new Map<string, number>([[startNodeId, 0]]);
  const previous = new Map<string, string | null>([[startNodeId, null]]);
  const remaining = new Set(nodeMap.keys());

  while (remaining.size > 0) {
    const currentId =
      [...remaining].reduce<string | null>((bestId, candidateId) => {
        if (bestId === null) {
          return candidateId;
        }

        return (distances.get(candidateId) ?? Number.POSITIVE_INFINITY) <
          (distances.get(bestId) ?? Number.POSITIVE_INFINITY)
          ? candidateId
          : bestId;
      }, null) ?? startNodeId;

    remaining.delete(currentId);

    if (currentId === endNodeId) {
      break;
    }

    const currentNode = nodeMap.get(currentId);
    if (!currentNode) {
      continue;
    }

    currentNode.links.forEach((neighborId) => {
      if (!remaining.has(neighborId)) {
        return;
      }

      const neighbor = nodeMap.get(neighborId);
      if (!neighbor) {
        return;
      }

      const candidateDistance =
        (distances.get(currentId) ?? Number.POSITIVE_INFINITY) +
        distanceBetween(currentNode.position, neighbor.position);

      if (candidateDistance < (distances.get(neighborId) ?? Number.POSITIVE_INFINITY)) {
        distances.set(neighborId, candidateDistance);
        previous.set(neighborId, currentId);
      }
    });
  }

  if (!previous.has(endNodeId)) {
    return { nodeIds: [startNodeId], distance: 0 };
  }

  const path: string[] = [];
  let cursor: string | null = endNodeId;

  while (cursor) {
    path.unshift(cursor);
    cursor = previous.get(cursor) ?? null;
  }

  return {
    nodeIds: path,
    distance: distances.get(endNodeId) ?? 0,
  };
}
