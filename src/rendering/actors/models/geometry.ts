import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Vec3 = [number, number, number];
export type ShapePoint = [number, number];
export type ModelMaterial = THREE.MeshStandardMaterial;

// These immutable primitive geometries are shared by instances. Derived geometries are owned by each model.
const shapes = new Map<string, THREE.BufferGeometry>();
const sharedShapes = new WeakSet<THREE.BufferGeometry>();
function cached(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = shapes.get(key);
  if (existing) return existing;
  const geometry = create();
  shapes.set(key, geometry);
  sharedShapes.add(geometry);
  return geometry;
}
export const sphere = (width = 16, height = 12) =>
  cached(`sphere:${width}:${height}`, () => new THREE.SphereGeometry(1, width, height));
export const box = (x: number, y: number, z: number, radius = 0.02) =>
  cached(
    `box:${x}:${y}:${z}:${radius}`,
    () => new RoundedBoxGeometry(x, y, z, radius >= 0.06 ? 2 : 1, radius),
  );
export const capsule = (radius: number, length: number) =>
  cached(`capsule:${radius}:${length}`, () => new THREE.CapsuleGeometry(radius, length, 4, 12));
export const cone = (radius: number, height: number) =>
  cached(`cone:${radius}:${height}`, () => new THREE.ConeGeometry(radius, height, 12));
export const cylinder = (top: number, bottom: number, height: number) =>
  cached(
    `cyl:${top}:${bottom}:${height}`,
    () => new THREE.CylinderGeometry(top, bottom, height, 12),
  );
export function material(
  name: string,
  color: THREE.ColorRepresentation,
  roughness = 0.85,
  metalness = 0,
): ModelMaterial {
  return new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
}
export function part(
  parent: THREE.Object3D,
  name: string,
  geometry: THREE.BufferGeometry,
  mat: ModelMaterial,
  position: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
  rotation: Vec3 = [0, 0, 0],
) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function joint(parent: THREE.Object3D, name: string, position: Vec3 = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...position);
  parent.add(group);
  return group;
}
export function curve(points: Vec3[], radius = 0.012, segments = 12) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))),
    segments,
    radius,
    6,
    false,
  );
}
export function shape(points: ShapePoint[], depth: number, bevel = 0.02) {
  const outline = new THREE.Shape();
  points.forEach(([x, y], index) => (index ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}
function isModelMesh(
  object: THREE.Object3D,
): object is THREE.Mesh<THREE.BufferGeometry, ModelMaterial> {
  return (
    object instanceof THREE.Mesh &&
    object.geometry instanceof THREE.BufferGeometry &&
    object.material instanceof THREE.MeshStandardMaterial
  );
}
/** Merge only material-identical opaque geometry in the same rigid animation group. */
export function batchModel(root: THREE.Group): THREE.Group {
  const walk = (group: THREE.Object3D) => {
    for (const child of [...group.children]) if (!isModelMesh(child)) walk(child);
    const buckets = new Map<ModelMaterial, THREE.Mesh<THREE.BufferGeometry, ModelMaterial>[]>();
    for (const child of [...group.children]) {
      if (!isModelMesh(child) || child.material.transparent || /[Ll]amp_/.test(child.name))
        continue;
      const meshes = buckets.get(child.material) ?? [];
      meshes.push(child);
      buckets.set(child.material, meshes);
    }
    for (const [mat, meshes] of buckets) {
      if (meshes.length < 2) continue;
      const copies = meshes.map((mesh) => {
        mesh.updateMatrix();
        const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        if (!geometry.getAttribute("uv"))
          geometry.setAttribute(
            "uv",
            new THREE.Float32BufferAttribute(
              new Float32Array(geometry.getAttribute("position").count * 2),
              2,
            ),
          );
        geometry.applyMatrix4(mesh.matrix);
        return geometry;
      });
      const merged = mergeGeometries(copies);
      copies.forEach((geometry) => geometry.dispose());
      if (!merged) throw new Error("Failed to batch model geometry");
      const indexed = mergeVertices(merged, 1e-5);
      merged.dispose();
      part(group, `${mat.name}_batch`, indexed, mat);
      for (const mesh of meshes) {
        group.remove(mesh);
        if (!sharedShapes.has(mesh.geometry)) mesh.geometry.dispose();
      }
    }
  };
  walk(root);
  return root;
}
/** R3F primitive objects are externally owned; explicitly release per-instance GPU resources. */
export function disposeModel(root: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<ModelMaterial>();
  root.traverse((object) => {
    if (!isModelMesh(object)) return;
    if (!sharedShapes.has(object.geometry)) geometries.add(object.geometry);
    materials.add(object.material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((mat) => mat.dispose());
}
export function requireJoint(root: THREE.Group, name: string): THREE.Group {
  const object = root.getObjectByName(name);
  if (!(object instanceof THREE.Group)) throw new Error(`Missing model joint ${name}`);
  return object;
}
export function getModelMaterials(root: THREE.Group): ModelMaterial[] {
  const materials = new Set<ModelMaterial>();
  root.traverse((object) => {
    if (isModelMesh(object)) materials.add(object.material);
  });
  return [...materials];
}
