import { describe, expect, it } from "vitest";
import { composeActivityWorld } from "../../application/activityWorldView";
import { selectOpenWorldView } from "../../application/openWorldView";
import { defaultGameState } from "../../application/progression";
import { canStartWorldActivity } from "../../domain/activities/world";
import { fallbackActivityStep } from "./FallbackWorldActivities";
describe("bounded fallback activity walking", () => {
  it("reaches every authored activity without oscillating or remote teleport", () => {
    const origin = { x: 0, y: 0, z: 9 },
      base = selectOpenWorldView(defaultGameState, origin),
      view = composeActivityWorld(base, base.worldScene, null);
    for (const target of view.activities.targets) {
      let p = origin;
      let route: readonly string[] | undefined;
      for (let i = 0; i < 80 && !canStartWorldActivity(view.activities, target.id, p); i++) {
        const next = fallbackActivityStep(view.scene.navigationNodes, p, target, route);
        expect(next, target.id).not.toBeNull();
        expect(Math.hypot(next!.position.x - p.x, next!.position.z - p.z)).toBeLessThanOrEqual(
          3 + 1e-8,
        );
        p = next!.position;
        route = next!.route;
      }
      expect(canStartWorldActivity(view.activities, target.id, p), target.id).toBe(true);
    }
  });
});
