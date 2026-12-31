import * as T from "three";
import {
  material,
  sphere,
  box,
  capsule,
  cylinder,
  part,
  joint,
  curve,
  batchModel,
} from "./geometry";
import { type AvatarPalette, type AvatarStyle, type HatStyle, palette } from "./avatarStyle";
function face(head: T.Group, m: AvatarPalette, style: AvatarStyle = {}) {
  part(head, "face", sphere(20, 16), m.skin, [0, -0.015, 0.01], [0.326, 0.34, 0.29]);
  part(head, "nose", sphere(), m.blush, [0, -0.015, 0.275], [0.055, 0.066, 0.059]);
  for (const s of [-1, 1]) {
    part(head, "ear", sphere(), m.skin, [s * 0.307, -0.008, 0.015], [0.072, 0.09, 0.047]);
    part(
      head,
      "ear_inner",
      sphere(10, 8),
      m.blush,
      [s * 0.321, -0.008, 0.052],
      [0.036, 0.05, 0.012],
    );
    part(head, "eye_white", sphere(), m.white, [s * 0.109, 0.062, 0.259], [0.056, 0.061, 0.025]);
    part(
      head,
      "iris",
      sphere(12, 10),
      style.rainbow ? m.lightblue : m.black,
      [s * 0.109, 0.062, 0.28],
      [0.033, 0.038, 0.019],
    );
    part(
      head,
      "pupil_glint",
      sphere(8, 6),
      m.white,
      [s * 0.1, 0.079, 0.297],
      [0.012, 0.013, 0.008],
    );
    part(
      head,
      "eyebrow",
      capsule(0.018, 0.075),
      m.dark,
      [s * 0.107, 0.145, 0.257],
      [1, 1, 1],
      [0, 0, Math.PI / 2 + s * 0.12],
    );
    if (style.rainbow) {
      part(
        head,
        "rainbow_patch",
        sphere(8, 6),
        m.pink,
        [s * 0.126, 0.07, 0.294],
        [0.01, 0.012, 0.008],
      );
      part(
        head,
        "rainbow_patch",
        sphere(8, 6),
        m.green,
        [s * 0.095, 0.048, 0.294],
        [0.01, 0.01, 0.008],
      );
    }
    part(head, "cheek", sphere(12, 10), m.blush, [s * 0.19, -0.08, 0.228], [0.067, 0.035, 0.01]);
  }
  part(
    head,
    "smile",
    curve(
      [
        [-0.1, -0.125, 0.252],
        [-0.045, -0.154, 0.285],
        [0.045, -0.154, 0.285],
        [0.1, -0.125, 0.252],
      ],
      0.013,
    ),
    m.dark,
  );
  if (style.star) {
    const star = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        rad = i % 2 ? 0.028 : 0.065;
      if (i) star.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else star.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    star.closePath();
    part(
      head,
      "forehead_star",
      new T.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: false }),
      m.metal,
      [0, 0.2, 0.245],
    );
  }
}
function cap(head: T.Group, m: AvatarPalette, type: HatStyle, style: AvatarStyle) {
  if (type === "none") return;
  const crown = style.hatColor
    ? material("hatColor", style.hatColor)
    : type === "pom"
      ? m.accent
      : m.dark;
  if (type === "hood") {
    part(head, "hood_shell", sphere(20, 16), m.accent, [0, 0.115, -0.09], [0.39, 0.4, 0.35]);
    part(
      head,
      "hood_rim",
      new T.TorusGeometry(0.31, 0.041, 10, 26),
      m.accent,
      [0, 0.025, 0.21],
      [1, 1.1, 1],
    );
    return;
  }
  if (type === "beret" || type === "pom") {
    part(head, "cap_crown", sphere(20, 12), crown, [0, 0.235, -0.015], [0.38, 0.16, 0.34]);
    part(head, "cap_band", cylinder(0.32, 0.33, 0.09), crown, [0, 0.17, 0]);
    if (type === "pom")
      part(head, "pom", sphere(12, 8), m.dark, [0, 0.418, -0.015], [0.075, 0.07, 0.075]);
    else
      part(
        head,
        "cap_pin",
        sphere(10, 8),
        style.pinColor ? material("pin", style.pinColor) : m.metal,
        [0.21, 0.26, 0.25],
        [0.045, 0.045, 0.02],
      );
    return;
  }
  part(head, "flat_cap", sphere(20, 12), crown, [0, 0.225, -0.035], [0.38, 0.14, 0.34]);
  part(head, "cap_band", cylinder(0.34, 0.34, 0.065), m.accent, [0, 0.175, -0.02]);
  part(head, "visor", box(0.54, 0.045, 0.25, 0.02), m.dark, [0, 0.158, 0.253]);
}
export function humanAvatar(primary: string, secondary: string, style: AvatarStyle = {}) {
  const root = new T.Group();
  root.name = "AvatarRig";
  const m = palette(primary, secondary);
  for (const s of [-1, 1]) {
    const leg = joint(root, s < 0 ? "leftLeg" : "rightLeg", [s * 0.172, 1.0, 0]);
    part(leg, "trouser", capsule(0.13, 0.54), m.dark, [0, -0.33, 0], [1, 0.98, 1.09]);
    part(leg, "knee_seam", box(0.208, 0.04, 0.025, 0.01), m.sole, [0, -0.39, 0.129]);
    part(leg, "boot", box(0.27, 0.29, 0.43, 0.045), m.sole, [0, -0.79, 0.084]);
    part(leg, "boot_welt", box(0.28, 0.058, 0.445, 0.024), m.dark, [0, -0.94, 0.085]);
    part(leg, "boot_cuff", box(0.25, 0.07, 0.27, 0.02), m.dark, [0, -0.64, 0]);
  }
  part(root, "hips", box(0.6, 0.28, 0.4, 0.075), m.dark, [0, 1.04, 0]);
  part(root, "rounded_jacket", capsule(0.337, 0.65), m.primary, [0, 1.55, 0], [1, 1, 0.75]);
  part(root, "shoulders", box(0.75, 0.27, 0.39, 0.07), m.primary, [0, 1.91, 0]);
  part(root, "shirt_front", box(0.37, 0.63, 0.055, 0.04), m.cream, [0, 1.55, 0.262]);
  if (style.apron) {
    part(root, "apron_front", box(0.48, 0.69, 0.08, 0.04), m.accent, [0, 1.44, 0.285]);
    part(root, "apron_pocket", box(0.29, 0.18, 0.035, 0.015), m.cream, [0, 1.25, 0.331]);
  } else if (style.suspenders) {
    for (const s of [-1, 1]) {
      part(root, "suspender_strap", box(0.075, 0.86, 0.06, 0.02), m.accent, [
        s * 0.19,
        1.48,
        0.285,
      ]);
      part(root, "suspender_buckle", box(0.1, 0.1, 0.045, 0.02), m.metal, [s * 0.19, 1.27, 0.326]);
    }
  } else if (style.bowtie) {
    for (const s of [-1, 1])
      part(
        root,
        "bowtie",
        box(0.18, 0.13, 0.06, 0.022),
        m.accent,
        [s * 0.09, 1.97, 0.31],
        [1, 1, 1],
        [0, 0, s * 0.22],
      );
    part(root, "tie_center", sphere(10, 8), m.metal, [0, 1.97, 0.345], [0.05, 0.05, 0.024]);
    for (const y of [1.32, 1.53, 1.74])
      part(root, "button", sphere(8, 6), m.metal, [0, y, 0.303], [0.028, 0.028, 0.013]);
  } else {
    for (const s of [-1, 1]) {
      part(
        root,
        "lapel",
        box(0.12, 0.32, 0.053, 0.025),
        m.accent,
        [s * 0.17, 1.82, 0.264],
        [1, 1, 1],
        [0, 0, s * 0.27],
      );
      part(root, "pocket", box(0.16, 0.12, 0.034, 0.018), m.accent, [s * 0.21, 1.39, 0.272]);
    }
    for (const y of [1.32, 1.51, 1.7])
      part(root, "button", sphere(8, 6), m.metal, [0, y, 0.303], [0.028, 0.028, 0.013]);
  }
  if (style.scarf) {
    part(
      root,
      "scarf_collar",
      new T.TorusGeometry(0.19, 0.064, 8, 20),
      m.accent,
      [0, 2.127, 0],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
    part(
      root,
      "scarf_tail",
      box(0.17, 0.43, 0.07, 0.02),
      m.accent,
      [0.09, 1.93, 0.31],
      [1, 1, 1],
      [0, 0, 0.11],
    );
  }
  for (const s of [-1, 1]) {
    const arm = joint(root, s < 0 ? "leftArm" : "rightArm", [s * 0.42, 1.82, 0]);
    part(
      arm,
      "sleeve",
      capsule(0.115, 0.47),
      m.primary,
      [s * 0.034, -0.25, 0],
      [1, 1, 0.95],
      [0, 0, s * 0.09],
    );
    part(arm, "sleeve_cuff", cylinder(0.115, 0.11, 0.08), m.accent, [s * 0.055, -0.54, 0.015]);
    part(arm, "hand", sphere(), m.skin, [s * 0.062, -0.66, 0.018], [0.094, 0.13, 0.09]);
    part(arm, "thumb", sphere(10, 8), m.skin, [-s * 0.016, -0.646, 0.055], [0.045, 0.066, 0.046]);
  }
  part(root, "neck", cylinder(0.105, 0.115, 0.16), m.skin, [0, 2.21, 0]);
  const head = joint(root, "head", [0, 2.54, 0.02]);
  if (style.hair === "long" || style.hair === "swept") {
    part(head, "hair_back", sphere(20, 14), m.accent, [0.02, 0.08, -0.095], [0.34, 0.4, 0.28]);
    for (const s of [-1, 1]) {
      part(
        head,
        "hair_lock",
        capsule(0.09, style.hair === "long" ? 0.68 : 0.43),
        m.accent,
        [s * 0.275, -0.13, -0.057],
        [1, 1, 1],
        [0, 0, s * 0.1],
      );
      part(
        head,
        "hair_lock",
        capsule(0.09, 0.31),
        m.accent,
        [s * 0.11, 0.245, 0.155],
        [1, 1, 0.65],
        [0, 0, -0.8 + s * 0.18],
      );
    }
  } else if (style.hat === "none" || !style.hat) {
    part(head, "short_hair", sphere(20, 12), m.accent, [0, 0.165, -0.07], [0.33, 0.24, 0.31]);
  }
  face(head, m, style);
  if (style.moustache) {
    for (const s of [-1, 1])
      part(
        head,
        "moustache",
        capsule(0.025, 0.075),
        m.dark,
        [s * 0.049, -0.084, 0.291],
        [1, 1, 0.65],
        [0, 0, s * 0.9],
      );
  }
  cap(head, m, style.hat ?? "none", style);
  root.scale.x = style.width ?? 1;
  return batchModel(root);
}
