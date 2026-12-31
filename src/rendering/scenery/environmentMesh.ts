import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export type Vec3 = [number, number, number];
export type Part = { geometry: THREE.BufferGeometry; color: string; variation?: number };

export function painted(
  geometry: THREE.BufferGeometry,
  color: string,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
): Part {
  const transform = new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(...scale),
  );
  geometry.applyMatrix4(transform);
  return { geometry, color };
}

export function combine(parts: Part[]): THREE.BufferGeometry {
  const geometries = parts.map(({ geometry, color, variation = 0 }) => {
    const expanded = geometry.index ? geometry.toNonIndexed() : geometry;
    if (expanded !== geometry) geometry.dispose();
    // Every part uses the same three attributes, independent of primitive UV layout.
    for (const name of Object.keys(expanded.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "color")
        expanded.deleteAttribute(name);
    }
    if (!expanded.hasAttribute("normal")) expanded.computeVertexNormals();
    const rgb = new THREE.Color(color);
    const positions = expanded.getAttribute("position");
    const colors = new Float32Array(positions.count * 3);
    const shade = new THREE.Color();
    for (let index = 0; index < positions.count; index++) {
      if (variation === 0) {
        rgb.toArray(colors, index * 3);
        continue;
      }
      const x = positions.getX(index),
        y = positions.getY(index),
        z = positions.getZ(index);
      const mottling =
        variation *
        (Math.sin(x * 13.7 + z * 7.3) * Math.cos(y * 10.1 - z * 3.8) * 0.6 +
          Math.sin(y * 6.7 + x * 4.1 + z * 2.9) * 0.4);
      shade
        .copy(rgb)
        .offsetHSL(0, mottling * 0.25, mottling)
        .toArray(colors, index * 3);
    }
    expanded.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return expanded;
  });
  const result = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  if (!result) throw new Error("Could not merge environment model geometry");
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

export function board(size: Vec3, color: string, position: Vec3, rotation: Vec3 = [0, 0, 0]): Part {
  return painted(new THREE.BoxGeometry(...size), color, position, rotation);
}

export function tone(color: string, lightness: number): string {
  return `#${new THREE.Color(color).offsetHSL(0, 0, lightness).getHexString()}`;
}
