import * as T from "three";
import { expect, it } from "vitest";
import { minerDisplayRotation, MINER_BODY_CENTER, MINER_PLAY_SCALE } from "./MiningVehicleActor";
import { DRILL_SUPPORT_HEIGHT, drillHalfHeight } from "../../../domain/mining";
import { minerAsset } from "../../../content/world/minerAsset";
it("visual pose aligns with every movement heading and scaled model fits game-body radius", () => {
  for (const direction of [
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
    [0, -1, 0],
    [1, 0.2, -0.4],
    [-1, 0.3, 1],
  ] as const) {
    const actual = new T.Vector3(0, 0, 1).applyQuaternion(minerDisplayRotation(direction));
    expect(actual.distanceTo(new T.Vector3(...direction).normalize())).toBeLessThan(1e-8);
  }
  for (const direction of [
    [0, 0, 0],
    [Infinity, 0, 0],
  ] as const)
    expect(minerDisplayRotation(direction).equals(new T.Quaternion())).toBe(true);
  const bounds = minerAsset.localBounds;
  const radius = Math.max(
    ...[bounds.min[0], bounds.max[0]].flatMap((x) =>
      [bounds.min[1], bounds.max[1]].flatMap((y) =>
        [bounds.min[2], bounds.max[2]].map(
          (z) =>
            new T.Vector3(x, y, z).sub(new T.Vector3(...MINER_BODY_CENTER)).length() *
            MINER_PLAY_SCALE,
        ),
      ),
    ),
  );
  expect(radius + 0.025 * MINER_PLAY_SCALE).toBeLessThan(3);
});

it("declared art bounds including animation are enclosed by projected hull and ground tracks remain near contact", () => {
  const { min, max } = minerAsset.localBounds;
  for (let pitch = -90; pitch <= 90; pitch += 5)
    for (let yaw = 0; yaw < 360; yaw += 30) {
      const t = (pitch * Math.PI) / 180,
        u = (yaw * Math.PI) / 180;
      const heading = [Math.sin(u) * Math.cos(t), Math.sin(t), Math.cos(u) * Math.cos(t)] as const;
      const rotation = minerDisplayRotation(heading);
      const extent = drillHalfHeight(heading);
      for (const x of [min[0], max[0]])
        for (const y of [min[1] - 0.025, max[1] + 0.025])
          for (const z of [min[2], max[2]]) {
            const point = new T.Vector3(x, y, z)
              .sub(new T.Vector3(...MINER_BODY_CENTER))
              .multiplyScalar(MINER_PLAY_SCALE)
              .applyQuaternion(rotation);
            expect(point.length()).toBeLessThan(3);
            expect(Math.abs(point.y)).toBeLessThanOrEqual(extent + 1e-8);
          }
    }
  const groundClearance = DRILL_SUPPORT_HEIGHT + (0.02 - MINER_BODY_CENTER[1]) * MINER_PLAY_SCALE;
  expect(groundClearance).toBeGreaterThanOrEqual(0);
  expect(groundClearance).toBeLessThan(0.04);
});
