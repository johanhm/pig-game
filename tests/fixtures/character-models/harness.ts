import * as THREE from "three";
import { playerCharacters } from "../../../src/content/gameContent";
import { playerAvatarConfigs } from "../../../src/content/worldContent";
import {
  createAvatarModel,
  getAvatarVisualStyle,
  variants,
} from "../../../src/rendering/actors/models/avatarModels";
import { createOnkiModel } from "../../../src/rendering/actors/models/onkiModel";
import { disposeModel } from "../../../src/rendering/actors/models/geometry";

const grid = 4,
  tile = 344,
  height = 344;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(grid * tile, grid * height, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const models = [
  ...playerCharacters.map((p) => {
    const c = playerAvatarConfigs.find((c) => c.characterId === p.id)!;
    return {
      id: p.id,
      name: p.name,
      model: createAvatarModel(
        p.avatarStyle,
        c.primaryColor,
        c.secondaryColor,
        getAvatarVisualStyle(p.id),
      ),
      scale: c.scale,
      side: p.avatarStyle === "hen",
    };
  }),
  ...variants.slice(3).map(([name, primary, secondary, style]) => ({
    id: name.toLowerCase(),
    name,
    model: createAvatarModel("human", primary, secondary, style),
    scale: 1,
    side: false,
  })),
  { id: "onki", name: "Önki", model: createOnkiModel(), scale: 1, side: true },
];
const labelRoot = document.createElement("div");
labelRoot.style.position = "absolute";
labelRoot.style.inset = "0";
labelRoot.style.pointerEvents = "none";
document.body.append(labelRoot);
function renderGallery(back: boolean) {
  const metrics = [];
  labelRoot.replaceChildren();
  for (const [i, item] of models.entries()) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(i < 6 ? "#e2e8de" : i === 15 ? "#ecdeda" : "#e5e3dd");
    const parent = new THREE.Group();
    parent.add(item.model);
    parent.scale.setScalar(item.scale);
    if (item.side) parent.rotation.y = -Math.PI / 2;
    scene.add(parent);
    parent.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(parent),
      size = bounds.getSize(new THREE.Vector3()),
      center = bounds.getCenter(new THREE.Vector3());
    const half = Math.max(size.y, size.x, size.z) * 0.65;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
    const direction = new THREE.Vector3(back ? -4.1 : 3.4, 1.7, back ? -5 : 5.7).normalize();
    camera.position.copy(center).addScaledVector(direction, 10);
    camera.lookAt(center.x, center.y + 0.07, center.z);
    const key = new THREE.DirectionalLight("#fff0d6", 3.0);
    key.position.set(3.2, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.00015;
    scene.add(key);
    const fill = new THREE.DirectionalLight("#c5ddff", 1.1);
    fill.position.set(-4, 3, 2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight("#fff4d8", 2.2);
    rim.position.set(2, 4, -5);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight("#e4f3ff", "#9d876f", 1.0));
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.MeshStandardMaterial({ color: i < 6 ? "#b5c5b3" : "#c3b9a9", roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = bounds.min.y - 0.015;
    ground.receiveShadow = true;
    scene.add(ground);
    renderer.setViewport(
      (i % grid) * tile,
      (grid - 1 - Math.floor(i / grid)) * height,
      tile,
      height,
    );
    renderer.setScissor(
      (i % grid) * tile,
      (grid - 1 - Math.floor(i / grid)) * height,
      tile,
      height,
    );
    renderer.render(scene, camera);
    let meshes = 0,
      triangles = 0;
    item.model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshes++;
        const g = o.geometry as THREE.BufferGeometry;
        triangles += (g.index?.count ?? g.getAttribute("position").count) / 3;
      }
    });
    metrics.push({
      id: item.id,
      meshes,
      triangles,
      height: size.y,
      bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    });
    const label = document.createElement("div");
    label.textContent = item.name;
    Object.assign(label.style, {
      position: "absolute",
      left: `${(i % grid) * tile + 13}px`,
      top: `${Math.floor(i / grid) * height + 11}px`,
      font: "600 17px Arial, sans-serif",
      color: "#263b3b",
      padding: "5px 9px",
      background: "rgba(255,255,255,.82)",
      borderRadius: "5px",
    });
    labelRoot.append(label);
    ground.geometry.dispose();
    ground.material.dispose();
    key.shadow.dispose();
    scene.remove(parent);
  }
  return metrics;
}
export function render(back = false) {
  return renderGallery(back);
}
export function dispose() {
  for (const item of models) disposeModel(item.model);
  renderer.dispose();
}
