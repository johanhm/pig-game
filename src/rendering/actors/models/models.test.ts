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

describe("Playable character orientation and rear silhouette", () => {
  it("faces every playable animal along the world's positive Z direction", () => {
    for (const kind of ["hen", "unicorn", "trex"] as const) {
      const model = createAvatarModel(kind, "#f2dfda", "#f7a9bc");
      model.updateMatrixWorld(true);
      const head = requireJoint(model, "head").getWorldPosition(new THREE.Vector3());
      const tail = requireJoint(model, "tail").getWorldPosition(new THREE.Vector3());
      expect(head.z).toBeGreaterThan(tail.z);
      disposeModel(model);
    }
  });
  it("keeps the two named explorers' lively appearance and distinct sculpted hair", () => {
    const [johan, jennie] = variants;
    for (const [name, primary, secondary, style] of [johan, jennie]) {
      const model = createAvatarModel("human", primary, secondary, style);
      const mats = getModelMaterials(model);
      expect(style.lively).toBe(true);
      expect(style.hat).toBe("none");

      expect(mats.find((mat) => mat.name === "iris")?.color.getHexString()).toBe(
        name === "Johan" ? "79b6dc" : "639dcc",
      );
      expect(mats.find((mat) => mat.name === "hair")?.color.getHexString()).toBe(
        name === "Johan" ? "aa784f" : "76503a",
      );
      if (name === "Johan") {
        expect(style.shortBeard).toBe(true);
        expect(style.hair).toBe("quiff");
      } else {
        expect(style.wavyHair).toBe(true);
        expect(mats.some((mat) => mat.name === "hairHighlight")).toBe(true);
      }
      disposeModel(model);
    }
  });
  it("provides work, indoor and ruffled kitchen outfits with the same animation joints", () => {
    for (const [, primary, secondary, style] of variants.slice(0, 2)) {
      const work = createAvatarModel("human", primary, secondary, { ...style, outfit: "work" });
      for (const outfit of ["indoor", "kitchen", "pajamas"] as const) {
        const model = createAvatarModel("human", primary, secondary, { ...style, outfit });
        checkGeometry(model, 28, 14000);
        for (const j of ["head", "leftArm", "rightArm", "leftLeg", "rightLeg"])
          expect(requireJoint(model, j).position.toArray()).toEqual(
            requireJoint(work, j).position.toArray(),
          );
        if (outfit === "kitchen")
          expect(getModelMaterials(model).some((m) => m.color.getHexString() === "c94d48")).toBe(
            true,
          );
        const height = new THREE.Box3().setFromObject(model).max.y;
        const workHeight = new THREE.Box3().setFromObject(work).max.y;
        if (style.workCap) {
          expect(height).toBeLessThan(workHeight);
          expect(workHeight - height).toBeLessThan(0.1);
        } else {
          expect(height).toBeCloseTo(workHeight);
        }
        disposeModel(model);
      }
      disposeModel(work);
    }
  });
  it("adds readable rear gear to all three human explorers without changing head or feet pivots", () => {
    for (const [name, primary, secondary, style] of variants.slice(0, 3)) {
      const base = createAvatarModel("human", primary, secondary, {
        ...style,
        wardrobe: undefined,
      });
      const equipped = createAvatarModel("human", primary, secondary, style);
      const find = (model: THREE.Group) => new THREE.Box3().setFromObject(model);
      expect(find(equipped).min.z, name).toBeLessThan(-0.4);
      expect(find(equipped).min.y).toBeCloseTo(find(base).min.y);
      for (const joint of ["head", "leftArm", "rightArm", "leftLeg", "rightLeg"])
        expect(requireJoint(equipped, joint).position.toArray()).toEqual(
          requireJoint(base, joint).position.toArray(),
        );
      disposeModel(base);
      disposeModel(equipped);
    }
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

it("keeps Jennie's clean chin softly lit and adds a distinct bounded spa outfit", () => {
  const [, primary, secondary, style] = variants[1]!;
  const normal = createAvatarModel("human", primary, secondary, style);
  const spa = createAvatarModel("human", primary, secondary, { ...style, outfit: "spa" });
  const johan = createAvatarModel("human", variants[0]![1], variants[0]![2], variants[0]![3]);
  const getFace = (model: THREE.Group) =>
    model.getObjectByName("cozy_head") as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
  const face = getFace(normal),
    spaFace = getFace(spa),
    beard = getFace(johan);
  expect(face.receiveShadow).toBe(false);
  expect(face.material.userData.portraitLightMix).toBe(0.02);
  expect(face.material.customProgramCacheKey()).toBe("jennie-even-complexion-v2");
  expect(spaFace.material.customProgramCacheKey()).toBe("jennie-even-complexion-v2");
  expect(beard.material.customProgramCacheKey()).not.toBe("jennie-even-complexion-v2");
  const shader = { fragmentShader: "#include <opaque_fragment>" };
  face.material.onBeforeCompile(
    shader as Parameters<THREE.MeshStandardMaterial["onBeforeCompile"]>[0],
    {} as THREE.WebGLRenderer,
  );
  expect(shader.fragmentShader).toContain("mix(diffuseColor.rgb * 1.25, outgoingLight, 0.02)");
  expect(beard.receiveShadow).toBe(true);
  expect(beard.material.emissive.getHex()).toBe(0);
  const pos = face.geometry.getAttribute("position"),
    tint = face.geometry.getAttribute("color");
  const skin = new THREE.Color(style.skinColor);
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < -0.18 && pos.getZ(i) > 0.06) {
      expect(tint.getX(i)).toBeGreaterThanOrEqual(skin.r * 0.99);
      expect(tint.getY(i)).toBeGreaterThanOrEqual(skin.g * 0.99);
      expect(tint.getZ(i)).toBeGreaterThanOrEqual(skin.b * 0.99);
      expect(tint.getX(i)).toBeLessThanOrEqual(skin.r * 1.01);
      expect(tint.getY(i)).toBeLessThanOrEqual(skin.g * 1.01);
      expect(tint.getZ(i)).toBeLessThanOrEqual(skin.b * 1.01);
    }
  }
  const spaMats = getModelMaterials(spa);
  for (const name of ["spaCucumberRind", "spaCucumberFlesh", "spaCucumberSeed"]) {
    expect(spaMats.some((m) => m.name === name)).toBe(true);
    expect(getModelMaterials(normal).some((m) => m.name === name)).toBe(false);
  }
  expect(Array.from(spaFace.geometry.getAttribute("color").array)).not.toEqual(
    Array.from(tint.array),
  );
  checkGeometry(spa, 32, 14000);
  expect(requireJoint(spa, "head").position).toEqual(requireJoint(normal, "head").position);
  for (const model of [normal, spa, johan]) disposeModel(model);
});

it("gathers Jennie's work hair into two braids and leaves every home outfit completely loose", () => {
  const [, primary, secondary, style] = variants[1]!;
  const work = createAvatarModel("human", primary, secondary, { ...style, outfit: "work" });
  const head = requireJoint(work, "head");
  const braided = head.getObjectByName("plaitHair_batch") as THREE.Mesh;
  const positions = braided.geometry.getAttribute("position");
  const tips = [false, false];
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < -0.9 && positions.getZ(i) > 0.18) {
      if (positions.getX(i) < -0.12) tips[0] = true;
      if (positions.getX(i) > 0.12) tips[1] = true;
    }
  }
  expect(tips).toEqual([true, true]);
  expect(head.getObjectByName("plaitPaleTie_batch")).toBeDefined();
  braided.geometry.computeBoundingBox();
  expect(braided.geometry.boundingBox!.min.y).toBeLessThan(-0.9);
  // The actual tassel ends at the second-lowest work shirt button, 1.48m.
  const hair = head.getObjectByName("hair_batch") as THREE.Mesh;
  hair.geometry.computeBoundingBox();
  expect(head.position.y + hair.geometry.boundingBox!.min.y).toBeCloseTo(1.48, 1);
  const workHair = head.getObjectByName("coherent_hair_sculpt") as THREE.Mesh;
  workHair.geometry.computeBoundingBox();
  checkGeometry(work, 28, 14000);
  for (const outfit of ["indoor", "kitchen", "pajamas", "spa"] as const) {
    const model = createAvatarModel("human", primary, secondary, { ...style, outfit });
    const indoor = requireJoint(model, "head");
    expect(indoor.getObjectByName("plaitPaleTie_batch")).toBeUndefined();
    expect(indoor.getObjectByName("plaitHair_batch")).toBeUndefined();
    const browOnly = indoor.getObjectByName("hair_batch") as THREE.Mesh;
    browOnly.geometry.computeBoundingBox();
    expect(browOnly.geometry.boundingBox!.min.y).toBeGreaterThan(0.08);
    const loose = indoor.getObjectByName("coherent_hair_sculpt") as THREE.Mesh;
    loose.geometry.computeBoundingBox();
    expect(loose.geometry.boundingBox!.min.y).toBeLessThan(
      workHair.geometry.boundingBox!.min.y - 0.2,
    );
    expect(indoor.getObjectByName("cozy_head")).toBeDefined();
    checkGeometry(model, 32, 14000);
    disposeModel(model);
  }
  disposeModel(work);
});

it("gives only Johan a work baseball cap, and removes it in every indoor outfit", () => {
  const [, primary, secondary, style] = variants[0]!;
  for (const outfit of ["work", "indoor", "kitchen", "pajamas", "spa"] as const) {
    const model = createAvatarModel("human", primary, secondary, { ...style, outfit });
    expect(getModelMaterials(model).some((m) => m.name === "workCapCanvas")).toBe(
      outfit === "work",
    );
    expect(getModelMaterials(model).some((m) => m.name === "workCapVisor")).toBe(outfit === "work");
    expect(getModelMaterials(model).some((m) => m.name === "workSuspenders")).toBe(
      outfit === "work",
    );
    expect(getModelMaterials(model).some((m) => m.name === "shortHairSweptLocks")).toBe(
      outfit !== "work",
    );
    expect(requireJoint(model, "head").getObjectByName("close_cropped_hair") !== undefined).toBe(
      outfit !== "work",
    );
    if (outfit !== "work") {
      const locks = requireJoint(model, "head").getObjectByName(
        "shortHairSweptLocks_batch",
      ) as THREE.Mesh;
      expect(locks).toBeDefined();
      locks.geometry.computeBoundingBox();
      const bounds = locks.geometry.boundingBox!;
      expect(bounds.max.x).toBeGreaterThan(0.29);
      // A low swept fringe reaches across the forehead but not the eyes.
      expect(bounds.max.y).toBeLessThan(0.38);
      expect(bounds.max.z).toBeGreaterThan(0.2);
    }
    if (outfit === "work") {
      const cap = requireJoint(model, "head").getObjectByName("workCapVisor_batch") as THREE.Mesh;
      cap.geometry.computeBoundingBox();
      expect(cap.geometry.boundingBox!.max.z).toBeGreaterThan(0.58);
      const billColor = cap.geometry.getAttribute("color");
      const colorSet = new Set<string>();
      for (let i = 0; i < billColor.count; i++)
        colorSet.add(
          [billColor.getX(i), billColor.getY(i), billColor.getZ(i)]
            .map((v) => v.toFixed(5))
            .join(","),
        );
      expect(colorSet.size).toBe(2); // dark underside and matching upper bill
      const crown = requireJoint(model, "head").getObjectByName(
        "workCapCanvas_batch",
      ) as THREE.Mesh;
      expect(crown.geometry.getAttribute("color")).toBeDefined();
      const straps = model.getObjectByName("workSuspenders_batch") as THREE.Mesh;
      straps.geometry.computeBoundingBox();
      expect(straps.geometry.boundingBox!.min.z).toBeLessThan(-0.19);
      expect(straps.geometry.boundingBox!.max.z).toBeGreaterThan(0.24);
      expect(straps.geometry.boundingBox!.min.x).toBeLessThan(-0.2);
      expect(straps.geometry.boundingBox!.max.x).toBeGreaterThan(0.2);
    }
    checkGeometry(model, 28, 14000);
    disposeModel(model);
  }
  const [, p, s, jennie] = variants[1]!;
  const work = createAvatarModel("human", p, s, { ...jennie, outfit: "work" });
  expect(getModelMaterials(work).some((m) => m.name === "workCapCanvas")).toBe(false);
  disposeModel(work);
});

it("mirrors each eye and pupil geometry precisely for both named explorers", () => {
  for (const [, primary, secondary, style] of variants.slice(0, 2)) {
    const model = createAvatarModel("human", primary, secondary, { ...style, outfit: "indoor" });
    const head = requireJoint(model, "head");
    for (const name of ["glint_batch", "iris_batch", "eye_batch", "softEyeOutline_batch"]) {
      const mesh = head.getObjectByName(name) as THREE.Mesh;
      expect(mesh, name).toBeDefined();
      const pos = mesh.geometry.getAttribute("position");
      const halves = [new Set<string>(), new Set<string>()];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const key = [Math.abs(x), y, z].map((v) => v.toFixed(5)).join(",");
        halves[x < 0 ? 0 : 1].add(key);
      }
      expect(halves[0].size, name).toBeGreaterThan(15);
      expect(halves[0], name).toEqual(halves[1]);
    }
    disposeModel(model);
  }
});
