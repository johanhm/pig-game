import { Box3, Group, Vector3 } from "three";
import { palette, variants } from "./avatarStyle";
import { disposeModel, requireJoint } from "./geometry";
import { humanHand } from "./humanHand";
import { humanAvatar } from "./humanModel";

const center = (object: Group | ReturnType<Group["getObjectByName"]>) =>
  new Box3().setFromObject(object!).getCenter(new Vector3());

describe("anatomically mirrored relaxed hands", () => {
  it("puts both thumbs forward, pinkies backward, and curls both palms toward the body", () => {
    const root = new Group();
    const materials = palette("#adc2a4", "#e4d6bc");
    const leftArm = new Group(),
      rightArm = new Group();
    leftArm.position.x = -0.42;
    rightArm.position.x = 0.42;
    root.add(leftArm, rightArm);
    const left = humanHand(leftArm, materials, -1, 0.052),
      right = humanHand(rightArm, materials, 1, 0.052);
    root.updateMatrixWorld(true);
    for (const [side, hand] of [
      [-1, left],
      [1, right],
    ] as const) {
      const palm = center(hand.getObjectByName("palm"));
      const thumb = center(hand.getObjectByName("opposed_thumb"));
      const index = center(hand.getObjectByName("index_finger"));
      const pinky = center(hand.getObjectByName("little_finger"));
      const middle = center(hand.getObjectByName("middle_finger"));
      expect(thumb.z).toBeGreaterThan(palm.z + 0.065);
      expect(index.z).toBeGreaterThan(pinky.z + 0.1);
      expect(middle.y).toBeLessThan(pinky.y);
      expect(side * (thumb.x - palm.x)).toBeLessThan(-0.02);
    }
    for (const name of [
      "palm",
      "opposed_thumb",
      "index_finger",
      "middle_finger",
      "ring_finger",
      "little_finger",
    ]) {
      const a = center(left.getObjectByName(name)),
        b = center(right.getObjectByName(name));
      expect(a.x).toBeCloseTo(-b.x, 3);
      expect(a.y).toBeCloseTo(b.y, 3);
      expect(a.z).toBeCloseTo(b.z, 3);
    }
    disposeModel(root);
  });

  it("keeps the wrist joints attached to their own arms through a full walking swing", () => {
    for (const [, primary, secondary, style] of variants) {
      const avatar = humanAvatar(primary, secondary, style);
      const left = requireJoint(avatar, "leftHand"),
        right = requireJoint(avatar, "rightHand");
      const leftArm = requireJoint(avatar, "leftArm"),
        rightArm = requireJoint(avatar, "rightArm");
      expect(left.parent).toBe(leftArm);
      expect(right.parent).toBe(rightArm);
      expect(left.rotation.y).toBeCloseTo(Math.PI / 2);
      expect(right.rotation.y).toBeCloseTo(-Math.PI / 2);
      for (const swing of [-0.42, 0, 0.42]) {
        leftArm.rotation.x = swing;
        rightArm.rotation.x = -swing;
        avatar.updateMatrixWorld(true);
        const l = new Box3().setFromObject(left),
          r = new Box3().setFromObject(right);
        expect(l.max.x).toBeLessThan(-0.29);
        expect(r.min.x).toBeGreaterThan(0.29);
        expect(l.max.x).toBeLessThan(r.min.x);
      }
      disposeModel(avatar);
    }
  });
});
