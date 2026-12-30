import { clampPositionToBounds, findNearestNodeId, findShortestPath } from "./navigation";
import type { NavigationNode } from "../game/types";

const nodes: NavigationNode[] = [
  {
    id: "a",
    position: { x: 0, y: 0, z: 0 },
    links: ["b"],
  },
  {
    id: "b",
    position: { x: 4, y: 0, z: 0 },
    links: ["a", "c", "d"],
  },
  {
    id: "c",
    position: { x: 8, y: 0, z: 0 },
    links: ["b"],
  },
  {
    id: "d",
    position: { x: 4, y: 0, z: 4 },
    links: ["b"],
  },
];

describe("navigation helpers", () => {
  it("clamps world positions to authored bounds", () => {
    expect(
      clampPositionToBounds(
        { x: 18, y: 0, z: -20 },
        { minX: -12, maxX: 12, minZ: -8, maxZ: 8 },
      ),
    ).toEqual({ x: 12, y: 0, z: -8 });
  });

  it("falls back to safe in-bounds coordinates for non-finite positions", () => {
    expect(
      clampPositionToBounds(
        { x: Number.NaN, y: Number.POSITIVE_INFINITY, z: Number.NEGATIVE_INFINITY },
        { minX: -12, maxX: 12, minZ: -8, maxZ: 8 },
      ),
    ).toEqual({ x: 0, y: 0, z: 0 });
  });

  it("finds the nearest navigation node in x/z space", () => {
    expect(findNearestNodeId(nodes, { x: 3.2, y: 0, z: 0.3 })).toBe("b");
  });

  it("finds the shortest authored path between nodes", () => {
    expect(findShortestPath(nodes, "a", "c")).toEqual({
      nodeIds: ["a", "b", "c"],
      distance: 8,
    });
  });

  it("falls back to the start node when no route exists", () => {
    const isolatedNodes: NavigationNode[] = [
      {
        id: "start",
        position: { x: 0, y: 0, z: 0 },
        links: [],
      },
      {
        id: "goal",
        position: { x: 2, y: 0, z: 0 },
        links: [],
      },
    ];

    expect(findShortestPath(isolatedNodes, "start", "goal")).toEqual({
      nodeIds: ["start"],
      distance: 0,
    });
  });
});
