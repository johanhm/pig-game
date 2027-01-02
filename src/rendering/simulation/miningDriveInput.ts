import type { DrillInput, MiningPosition } from "../../domain/mining";

/** Drive relative to the machine, not the world axes. The chase camera looks
 * forward along local +Z, so clockwise screen-right is negative yaw. */
export function miningDriveInput(
  keys: Readonly<{ up: boolean; down: boolean; left: boolean; right: boolean }>,
  heading: MiningPosition,
  lastPlanarYaw: number,
): { input: DrillInput; planarYaw: number } {
  const planarYaw =
    Math.hypot(heading[0], heading[2]) > 0.01 ? Math.atan2(heading[0], heading[2]) : lastPlanarYaw;
  const forward = Number(keys.up) - Number(keys.down);
  const turn = Number(keys.left) - Number(keys.right);
  // Reverse turns the chassis in the opposite direction, just like the Volvo.
  // Retain a slow pivot when stopped so the mole can line up in a tight tunnel.
  const yaw = planarYaw + turn * 0.2 * (forward < 0 ? -1 : 1);
  return {
    planarYaw,
    input: {
      direction: [Math.sin(yaw), 0, Math.cos(yaw)],
      throttle: forward > 0 ? 1 : forward < 0 ? -1 : 0,
      dig: false,
    },
  };
}
