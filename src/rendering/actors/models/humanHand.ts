import type { Group } from "three";
import { joint, part } from "./geometry";
import type { AvatarPalette } from "./avatarStyle";
import { ellipticLoft, taperedCurve } from "./sculptGeometry";

/** A relaxed handed grip. The fingers curl toward the palm, which faces the
 * torso in the neutral walking pose; the opposing thumb points forward.
 * Mirror the digit layout before rotating each wrist, not the entire arm.
 */
export function humanHand(arm: Group, m: AvatarPalette, side: -1 | 1, cuffX: number) {
  const hand = joint(arm, side < 0 ? "leftHand" : "rightHand", [side * cuffX, -0.55, 0]);
  hand.rotation.y = (-side * Math.PI) / 2;
  part(
    hand,
    "palm",
    ellipticLoft(
      [
        [-0.19, 0.051, 0.037, 0.016],
        [-0.14, 0.084, 0.054, 0.015],
        [-0.059, 0.087, 0.06, 0.008],
        [0.006, 0.06, 0.048, 0.006],
      ],
      14,
    ),
    m.skin,
  );
  // Index to little finger, so unequal lengths and the curved pinky mirror
  // correctly on the left and right rather than using one shared digit order.
  const fingers = [
    { name: "index", x: 0.062, y: -0.153, length: 0.086 },
    { name: "middle", x: 0.019, y: -0.168, length: 0.099 },
    { name: "ring", x: -0.024, y: -0.163, length: 0.089 },
    { name: "little", x: -0.064, y: -0.145, length: 0.073 },
  ];
  for (const finger of fingers) {
    const x = side * finger.x;
    part(
      hand,
      `${finger.name}_finger`,
      taperedCurve(
        [
          [x, finger.y, 0.019],
          [x, finger.y - finger.length * 0.54, 0.028],
          [x - side * 0.003, finger.y - finger.length, 0.048],
        ],
        [
          { width: 0.026, depth: 0.022 },
          { width: 0.024, depth: 0.021 },
          { width: 0.013, depth: 0.012 },
        ],
        5,
        6,
      ),
      m.skin,
    );
  }
  part(
    hand,
    "opposed_thumb",
    taperedCurve(
      [
        [side * 0.056, -0.065, 0.035],
        [side * 0.105, -0.102, 0.052],
        [side * 0.08, -0.147, 0.074],
      ],
      [
        { width: 0.039, depth: 0.03 },
        { width: 0.031, depth: 0.025 },
        { width: 0.019, depth: 0.016 },
      ],
      7,
      8,
    ),
    m.skin,
  );
  return hand;
}
