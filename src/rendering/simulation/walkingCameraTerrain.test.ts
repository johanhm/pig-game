import { describe, expect, it, vi } from "vitest";
import { TerrainMaterial } from "../../domain/terrain";
import { createNewComposedTerrain } from "../../domain/world/terrainAuthority";
import { avatarStandStatus, type TerrainReader } from "../../domain/world/terrainCollision";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import {
  constrainTerrainCamera,
  initialWalkingCameraOrbit,
  rotateWalkingCamera,
  walkingCameraOffset,
} from "./walkingCamera";

describe("chase camera terrain clearance", () => {
  const feet = { x: 0.5, y: 0.001, z: 0.5 };
  const camera = { x: 0.5, y: 2, z: 12.5 };
  it("keeps unobstructed framing and never treats unloaded terrain as a wall", () => {
    const read = vi.fn<TerrainReader>(([, y, z]) =>
      y < 0 ? TerrainMaterial.Grass : z > 3 ? "unready" : TerrainMaterial.Air,
    );
    expect(constrainTerrainCamera(read, feet, camera)).toBe(camera);
    const keys = read.mock.calls.map(([cell]) => cell.join(","));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBeLessThan(80);
  });
  it("retracts in front of a wall with near-plane clearance and expands again when excavated", () => {
    const read: TerrainReader = ([, y, z]) =>
      y < 0 || (z >= 4 && y <= 8) ? TerrainMaterial.Stone : TerrainMaterial.Air;
    const safe = constrainTerrainCamera(read, feet, camera);
    expect(safe.z).toBeGreaterThan(3);
    expect(safe.z).toBeLessThanOrEqual(3.75);
    expect(safe.y).toBeGreaterThan(feet.y + 1);
    expect(constrainTerrainCamera(() => TerrainMaterial.Air, feet, camera)).toBe(camera);
  });
  it("protects near-plane clearance on a grazing negative-coordinate corner", () => {
    const origin = { x: -0.85, y: 0, z: 0 };
    const desired = { x: -0.85, y: 1.5, z: 10 };
    const safe = constrainTerrainCamera(
      ([x, y, z]) => (x === -2 && y === 1 && z === 2 ? TerrainMaterial.Stone : TerrainMaterial.Air),
      origin,
      desired,
    );
    expect(safe.z).toBeGreaterThan(1.3);
    expect(safe.z).toBeLessThanOrEqual(1.75);
  });
  it("reproduces a real natural uphill camera intrusion in seeded generated terrain", () => {
    const authority = createNewComposedTerrain(12345, mountainStarterSiteTemplates).authority;
    const offset = walkingCameraOffset(
      6.8,
      12.5,
      rotateWalkingCamera(initialWalkingCameraOrbit, 0, -0.45),
    );
    const spot = { x: -58.5, y: 33.001, z: 187.5 };
    expect(authority.surfaceHeight(Math.floor(spot.x), Math.floor(spot.z))).toBe(33);
    expect(avatarStandStatus(authority.sampleBase, [spot.x, spot.y, spot.z])).toBe("safe");
    const wanted = { x: spot.x + offset.x, y: spot.y + offset.y, z: spot.z + offset.z };
    expect(
      authority.sampleBase([Math.floor(wanted.x), Math.floor(wanted.y), Math.floor(wanted.z)]),
    ).not.toBe(TerrainMaterial.Air);
    const corrected = constrainTerrainCamera(authority.sampleBase, spot, wanted);
    expect(corrected).not.toBe(wanted);
    expect(
      authority.sampleBase([
        Math.floor(corrected.x),
        Math.floor(corrected.y),
        Math.floor(corrected.z),
      ]),
    ).toBe(TerrainMaterial.Air);
    const high = walkingCameraOffset(
      6.8,
      12.5,
      rotateWalkingCamera(initialWalkingCameraOrbit, 0, 0.7),
    );
    const highCamera = { x: spot.x + high.x, y: spot.y + high.y, z: spot.z + high.z };
    expect(constrainTerrainCamera(authority.sampleBase, spot, highCamera)).toBe(highCamera);
  });
});
