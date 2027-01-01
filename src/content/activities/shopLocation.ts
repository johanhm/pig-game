import { farmShopId } from "../../domain/activities/farmShop";
import type { WorldActivityTarget } from "../../domain/activities/world";
import { activityText } from "./index";
/** The shop counter sign uses the already graded east-village gap between
 * fika and ball stations. No frozen footprint or story/terrain identity change. */
export function farmShopTarget(
  targets: readonly WorldActivityTarget[],
): WorldActivityTarget | null {
  const fika = targets.find((t) => t.id === "fika"),
    ball = targets.find((t) => t.id === "toy-ball-target");
  if (!fika || !ball) return null;
  const midpoint = (a: WorldActivityTarget["position"], b: WorldActivityTarget["position"]) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  });
  const position = midpoint(fika.position, ball.position),
    approach = midpoint(fika.approach, ball.approach);
  return {
    id: farmShopId,
    label: activityText[farmShopId].title,
    position,
    approach,
    yaw: fika.yaw,
    nodeId: "activity-nav.farm-shop",
    anchorId: "activity-path.north",
    radius: 0.9,
    reserved: null,
    existingProp: true,
  };
}
