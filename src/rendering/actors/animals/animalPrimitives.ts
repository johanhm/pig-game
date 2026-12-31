import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export type AnimalLod = "high" | "medium" | "low";
export type Vec = [number, number, number];
export type Piece = { geometry: THREE.BufferGeometry; color: string };
export type Node = { name: string; pivot: Vec; parts: Piece[]; stride: number };
export type AnimalParts = { body: Piece[]; nodes: Node[] };
export function ellipsoid(
  lod: AnimalLod,
  center: Vec,
  radii: Vec,
  color: string,
  rotation: Vec = [0, 0, 0],
): Piece {
  const resolution = lod === "high" ? [12, 8] : lod === "medium" ? [8, 6] : [6, 4];
  const g = new THREE.SphereGeometry(1, resolution[0], resolution[1]);
  g.scale(...radii);
  g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
  g.translate(...center);
  return { geometry: g, color };
}
export function taper(
  lod: AnimalLod,
  a: Vec,
  b: Vec,
  ra: number,
  rb: number,
  color: string,
): Piece {
  const v = new THREE.Vector3(...a),
    w = new THREE.Vector3(...b),
    d = w.clone().sub(v);
  const g = new THREE.CylinderGeometry(
    rb,
    ra,
    d.length(),
    lod === "high" ? 9 : lod === "medium" ? 6 : 4,
  );
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
  );
  g.translate(...v.add(w).multiplyScalar(0.5).toArray());
  return { geometry: g, color };
}
export function merge(pieces: Piece[], pivot: Vec = [0, 0, 0]): THREE.BufferGeometry {
  const geometries = pieces.map(({ geometry, color }) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.translate(-pivot[0], -pivot[1], -pivot[2]);
    for (const name of Object.keys(g.attributes))
      if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const rgb = new THREE.Color(color),
      arr = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < arr.length; i += 3) rgb.toArray(arr, i);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    return g;
  });
  const g = mergeGeometries(geometries);
  geometries.forEach((p) => p.dispose());
  if (!g) throw new Error("Animal geometry merge failed");
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
