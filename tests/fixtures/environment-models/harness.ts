import * as THREE from "three";
import {
  createBarnGeometry,
  createGardenHouseGeometry,
  createTreeGeometry,
  createAppleTreeGeometry,
  createGreenhouseGeometry,
} from "../../../src/rendering/scenery/environmentGeometry";
const tile = 450,
  grid = 3;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(tile * grid, tile * grid, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const opaque = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
const glass = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.22,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
  side: THREE.DoubleSide,
});
function mesh(g: THREE.BufferGeometry, m = opaque) {
  const model = new THREE.Mesh(g, m);
  model.castShadow = m === opaque;
  model.receiveShadow = true;
  return model;
}
const greenhouse = createGreenhouseGeometry("high");
const models = [
  { name: "Faluröd barn", objects: [mesh(createBarnGeometry("#ab5f41", "#6d3d30"))] },
  { name: "Garden lodge", objects: [mesh(createGardenHouseGeometry())] },
  { name: "Orchard greenhouse", objects: [mesh(greenhouse.frame), mesh(greenhouse.glass, glass)] },
  { name: "Spruce (seed 4)", objects: [mesh(createTreeGeometry("spruce", 4))] },
  { name: "Spruce (seed 125)", objects: [mesh(createTreeGeometry("spruce", 125))] },
  { name: "Birch", objects: [mesh(createTreeGeometry("birch", 3))] },
  { name: "Apple: high LOD", objects: [mesh(createAppleTreeGeometry("high", 4))] },
  { name: "Apple: medium LOD", objects: [mesh(createAppleTreeGeometry("medium", 4))] },
  { name: "Apple: low LOD", objects: [mesh(createAppleTreeGeometry("low", 4))] },
];
const labels = document.createElement("div");
labels.style.position = "absolute";
labels.style.inset = "0";
document.body.append(labels);
function render(back: boolean) {
  const metrics = [];
  labels.replaceChildren();
  for (const [i, item] of models.entries()) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dce5d8");
    const group = new THREE.Group();
    group.add(...item.objects);
    scene.add(group);
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group),
      center = bounds.getCenter(new THREE.Vector3()),
      size = bounds.getSize(new THREE.Vector3()),
      half = Math.max(size.x, size.y, size.z) * 0.65;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
    camera.position
      .copy(center)
      .addScaledVector(new THREE.Vector3(back ? -4 : 4, 2.4, back ? -5 : 5.7).normalize(), 16);
    camera.lookAt(center);
    const sun = new THREE.DirectionalLight("#fff0d6", 3);
    sun.position.set(3.2, 6, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.bias = -0.00015;
    scene.add(sun);
    const fill = new THREE.DirectionalLight("#c5ddff", 1.1);
    fill.position.set(-4, 3, 2);
    scene.add(fill);
    scene.add(new THREE.HemisphereLight("#e4f3ff", "#9d876f", 1));
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: "#a7b9a2", roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = bounds.min.y - 0.015;
    floor.receiveShadow = true;
    scene.add(floor);
    const col = i % grid,
      row = Math.floor(i / grid);
    renderer.setViewport(col * tile, (grid - 1 - row) * tile, tile, tile);
    renderer.setScissor(col * tile, (grid - 1 - row) * tile, tile, tile);
    renderer.render(scene, camera);
    const label = document.createElement("span");
    label.textContent = item.name;
    label.style.cssText = `position:absolute;left:${col * tile + 12}px;top:${row * tile + 10}px;padding:5px 10px;background:#ffffffdf;color:#16372c;font: bold 16px Arial;border-radius:4px`;
    labels.append(label);
    metrics.push({
      name: item.name,
      meshes: item.objects.length,
      triangles: item.objects.reduce(
        (sum, o) =>
          sum + (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3,
        0,
      ),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    });
    floor.geometry.dispose();
    floor.material.dispose();
    sun.shadow.map?.dispose();
  }
  return metrics;
}
function dispose() {
  for (const item of models) for (const obj of item.objects) obj.geometry.dispose();
  opaque.dispose();
  glass.dispose();
  renderer.dispose();
}
export { render, dispose };
