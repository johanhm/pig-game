// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createAvatarModel, getAvatarVisualStyle, variants } from "./avatarModels";
import { createOnkiModel, createVolvoModel } from "./heroModels";
import { disposeModel, getModelMaterials, requireJoint } from "./geometry";

function checkGeometry(root: THREE.Group, maxMeshes: number, maxTriangles: number) {
  root.updateMatrixWorld(true);
  let meshCount = 0,
    triangles = 0;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    meshCount++;
    const geometry: THREE.BufferGeometry = object.geometry;
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    expect(position.count).toBeGreaterThan(0);
    expect(normal.count).toBe(position.count);
    expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
    expect(Array.from(normal.array).every(Number.isFinite)).toBe(true);
    triangles += (geometry.index?.count ?? position.count) / 3;
  });
  expect(meshCount).toBeLessThanOrEqual(maxMeshes);
  expect(triangles).toBeLessThanOrEqual(maxTriangles);
  const bounds = new THREE.Box3().setFromObject(root);
  expect(bounds.isEmpty()).toBe(false);
  expect(bounds.min.y).toBeGreaterThanOrEqual(-0.02);
  console.log(
    root.name,
    JSON.stringify({
      meshCount,
      triangles,
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    }),
  );
  return bounds;
}
function geometrySet(root: THREE.Group) {
  const set = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) set.add(o.geometry);
  });
  return set;
}

describe("Original procedural models", () => {
  it("keeps hero poses, visual size, palette and finite budget", () => {
    const root = createOnkiModel();
    const bounds = checkGeometry(root, 25, 16_000);
    expect(bounds.min.x).toBeCloseTo(-1.0112, 1);
    expect(bounds.max.x).toBeCloseTo(1.505, 1);
    expect(bounds.max.y).toBeCloseTo(1.704, 1);
    for (const name of ["body", "head", "tail", "leg_0", "leg_1", "leg_2", "leg_3"])
      expect(requireJoint(root, name)).toBeInstanceOf(THREE.Group);
    expect(requireJoint(root, "head").position.toArray()).toEqual([0.86, 1.05, 0.02]);
    expect(
      getModelMaterials(root)
        .map((m) => m.name)
        .sort(),
    ).toEqual(["accent", "detail", "eyeHighlight", "hoof", "skin", "skinBlush"]);
    const head = requireJoint(root, "head");
    const leg = requireJoint(root, "leg_0");
    const headBefore = new THREE.Box3().setFromObject(head);
    const legBefore = new THREE.Box3().setFromObject(leg);
    head.rotation.z = -0.42;
    leg.rotation.x = 0.64;
    root.updateMatrixWorld(true);
    expect(
      new THREE.Box3()
        .setFromObject(head)
        .getCenter(new THREE.Vector3())
        .distanceTo(headBefore.getCenter(new THREE.Vector3())),
    ).toBeGreaterThan(0.01);
    expect(
      new THREE.Box3()
        .setFromObject(leg)
        .getCenter(new THREE.Vector3())
        .distanceTo(legBefore.getCenter(new THREE.Vector3())),
    ).toBeGreaterThan(0.01);
    disposeModel(root);
  });
  it("keeps exact Volvo simulation pivots and solid bounding box", () => {
    const root = createVolvoModel("#d6d4cf", "#262626");
    const bounds = checkGeometry(root, 35, 18_000);
    expect(bounds.min.x).toBeCloseTo(-1.525, 2);
    expect(bounds.max.z).toBeCloseTo(2.691, 2);
    expect(bounds.max.y).toBeCloseTo(1.678, 2);
    const shell = requireJoint(root, "shell");
    const expected = [
      [-1.18, 0.34, 1.66],
      [1.18, 0.34, 1.66],
      [-1.18, 0.34, -1.68],
      [1.18, 0.34, -1.68],
    ];
    expected.forEach((pivot, i) => {
      const steer = requireJoint(root, `wheelSteer_${i}`);
      const spin = requireJoint(root, `wheelSpin_${i}`);
      expect(steer.position.toArray()).toEqual(pivot);
      expect(steer.parent).toBe(shell);
      expect(spin.parent).toBe(steer);
      steer.rotation.y = i < 2 ? 0.3 : 0;
      spin.rotation.x = 0.7;
    });
    const body = getModelMaterials(root).find((m) => m.name === "bodyColor");
    expect(body?.color.getHexString()).toBe("d6d4cf");
    expect(root.getObjectByName("frontLamp_-1")).toBeInstanceOf(THREE.Mesh);
    const reverseLamp = root.getObjectByName("reverseLamp_1");
    expect(reverseLamp).toBeInstanceOf(THREE.Mesh);
    if (
      !(reverseLamp instanceof THREE.Mesh) ||
      !(reverseLamp.material instanceof THREE.MeshStandardMaterial)
    )
      throw new Error("Missing reverse lamp material");
    expect(reverseLamp.material.name).toBe("reverseLight");
    expect(reverseLamp.material.emissive.getHexString()).toBe("fff6cf");
    expect(
      getModelMaterials(root)
        .find((m) => m.name === "plate")
        ?.emissive.getHexString(),
    ).toBe("000000");
    disposeModel(root);
  });
  it("supports all named human wardrobes and animal avatar joints", () => {
    expect(variants).toHaveLength(12);
    for (const [name, primary, secondary, style] of variants) {
      expect(getAvatarVisualStyle(name.toLowerCase())).toBe(style);
      const model = createAvatarModel("human", primary, secondary, style);
      const bounds = checkGeometry(model, 28, 14_000);
      expect(bounds.max.y).toBeLessThanOrEqual(3.1);
      for (const key of ["head", "leftArm", "rightArm", "leftLeg", "rightLeg"])
        requireJoint(model, key);
      disposeModel(model);
    }
    for (const kind of ["hen", "unicorn", "trex"] as const) {
      const model = createAvatarModel(kind, "#f2dfda", "#f7a9bc");
      checkGeometry(model, 28, 14_000);
      for (const key of ["head", "leftArm", "rightArm", "leftLeg", "rightLeg", "tail"])
        requireJoint(model, key);
      if (kind === "trex") requireJoint(model, "jaw");
      disposeModel(model);
    }
  });
  it("disposes unique geometry/materials without disposing geometry shared with another actor", () => {
    const first = createAvatarModel("human", "#abcd12", "#acde22");
    const second = createAvatarModel("human", "#abcd12", "#acde22");
    const one = geometrySet(first),
      two = geometrySet(second);
    const shared = [...one].filter((g) => two.has(g));
    const owned = [...one].filter((g) => !two.has(g));
    expect(shared.length).toBeGreaterThan(0);
    expect(owned.length).toBeGreaterThan(0);
    let sharedDisposals = 0;
    let ownedDisposals = 0;
    let materialDisposals = 0;
    shared.forEach((g) => g.addEventListener("dispose", () => sharedDisposals++));
    owned.forEach((g) => g.addEventListener("dispose", () => ownedDisposals++));
    const firstMaterials = getModelMaterials(first);
    firstMaterials.forEach((m) => m.addEventListener("dispose", () => materialDisposals++));
    expect(getModelMaterials(second).every((m) => !firstMaterials.includes(m))).toBe(true);
    disposeModel(first);
    expect(sharedDisposals).toBe(0);
    expect(ownedDisposals).toBe(owned.length);
    expect(materialDisposals).toBe(firstMaterials.length);
    disposeModel(second);
    expect(sharedDisposals).toBe(0);
  });
});

describe("Character surface detail", () => {
  it("uses deterministic shared, immutable micro-relief without external texture loading", () => {
    const first = createAvatarModel("human", "#ab6442", "#302941");
    const second = createAvatarModel("human", "#ab6442", "#302941");
    const textures = getModelMaterials(first).flatMap((material) =>
      material.bumpMap ? [material.bumpMap] : [],
    );
    expect(new Set(textures).size).toBeGreaterThanOrEqual(4);
    const otherTextures = getModelMaterials(second).map((material) => material.bumpMap);
    let textureDisposals = 0;
    for (const texture of new Set(textures)) {
      expect(texture).toBeInstanceOf(THREE.DataTexture);
      if (!(texture instanceof THREE.DataTexture)) throw new Error("Expected generated texture");
      expect(texture.name).toMatch(/^original-character-/);
      expect(texture.image.width).toBe(64);
      expect(texture.image.height).toBe(64);
      expect(texture.image.data).toBeInstanceOf(Uint8Array);
      expect(new Set(texture.image.data).size).toBeGreaterThan(8);
      expect(otherTextures).toContain(texture);
      texture.addEventListener("dispose", () => textureDisposals++);
    }
    disposeModel(first);
    disposeModel(second);
    expect(textureDisposals).toBe(0);
  });
  it("keeps UVs finite on every piece using surface textures and individual silhouettes", () => {
    const signatures = new Set<string>();
    const human = variants.map(([, p, s, style]) => createAvatarModel("human", p, s, style));
    const animals = (["hen", "unicorn", "trex"] as const).map((kind) =>
      createAvatarModel(kind, "#c2af9a", "#6e7464"),
    );
    for (const model of [...human, ...animals, createOnkiModel()]) {
      let vertices = 0;
      let textured = 0;
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const geometry: THREE.BufferGeometry = object.geometry;
        vertices += geometry.getAttribute("position").count;
        if (object.material instanceof THREE.MeshStandardMaterial && object.material.bumpMap) {
          textured++;
          const uv = geometry.getAttribute("uv");
          expect(uv.count).toBe(geometry.getAttribute("position").count);
          expect(Array.from(uv.array).every(Number.isFinite)).toBe(true);
        }
      });
      expect(textured).toBeGreaterThan(0);
      const head = requireJoint(model, "head");
      const size = new THREE.Box3().setFromObject(head).getSize(new THREE.Vector3());
      signatures.add(
        `${vertices}:${size
          .toArray()
          .map((n) => n.toFixed(5))
          .join(",")}`,
      );
      disposeModel(model);
    }
    expect(signatures.size).toBeGreaterThanOrEqual(14);
  });
});
