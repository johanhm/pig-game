import * as THREE from "three";
import { START_RADIUS } from "../../../domain/playground/physics";
import type {
  CollectibleToy,
  PlaygroundDefinition,
  PlaygroundState,
  ToyId,
} from "../../../domain/playground/types";
import { createToyGeometry } from "./toyGeometry";
import {
  bouncePad,
  bucketStack,
  friendlySheepBody,
  friendlySheepHead,
  hayStack,
  playgroundField,
} from "./playgroundScenery";
function ballGeometry() {
  const g = new THREE.SphereGeometry(1, 32, 20);
  const p = g.getAttribute("position"),
    colors = new Float32Array(p.count * 3);
  const palette = ["#d89a4c", "#e5c565", "#78a49f", "#cea079", "#9b93b8"].map(
    (c) => new THREE.Color(c),
  );
  for (let i = 0; i < p.count; i++) {
    const a = (Math.atan2(p.getZ(i), p.getX(i)) + Math.PI) / (2 * Math.PI),
      y = p.getY(i);
    const tone =
      palette[(Math.floor(a * 10) + (y > 0.45 ? 2 : y < -0.45 ? 3 : 0)) % palette.length];
    tone.toArray(colors, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}
interface ToyVisual {
  readonly definition: CollectibleToy;
  readonly mesh: THREE.Mesh;
  readonly groundY: number;
}
/** An explicitly owned visual adapter for the local arcade activity. No input, game rules or saves. */
export class PlaygroundGraphics {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.79,
  });
  private readonly ballGroup = new THREE.Group();
  private readonly ball: THREE.Mesh;
  private readonly toys = new Map<ToyId, ToyVisual>();
  private readonly hay: THREE.Group;
  private readonly buckets: THREE.Group;
  private readonly trampoline: THREE.Mesh;
  private readonly animalHead: THREE.Group;
  private disposed = false;
  constructor(private readonly definition: PlaygroundDefinition) {
    this.group.name = "playground:giant-collection-ball";
    this.group.add(this.mesh(playgroundField(definition.arenaHalfSize)));
    this.ballGroup.name = "playground:ball";
    this.ball = this.mesh(ballGeometry());
    this.ballGroup.add(this.ball);
    this.group.add(this.ballGroup);
    for (const toy of definition.toys) {
      const geometry = createToyGeometry(toy),
        mesh = this.mesh(geometry);
      mesh.name = toy.id;
      mesh.scale.setScalar(toy.size);
      const groundY = -geometry.boundingBox!.min.y * toy.size;
      this.toys.set(toy.id, { definition: toy, mesh, groundY });
      this.group.add(mesh);
    }
    this.hay = new THREE.Group();
    this.hay.name = "playground:hay";
    this.hay.position.set(definition.hay.position[0], 0, definition.hay.position[1]);
    this.hay.add(this.mesh(hayStack()));
    this.group.add(this.hay);
    this.buckets = new THREE.Group();
    this.buckets.name = "playground:buckets";
    this.buckets.position.set(definition.buckets.position[0], 0, definition.buckets.position[1]);
    this.buckets.add(this.mesh(bucketStack()));
    this.group.add(this.buckets);
    this.trampoline = this.mesh(bouncePad(definition.trampoline.radius));
    this.trampoline.name = "playground:trampoline";
    this.trampoline.position.set(
      definition.trampoline.position[0],
      0,
      definition.trampoline.position[1],
    );
    this.group.add(this.trampoline);
    const animal = new THREE.Group();
    animal.name = "playground:friendly-sheep";
    animal.position.set(
      definition.friendlyAnimal.position[0],
      0,
      definition.friendlyAnimal.position[1],
    );
    animal.rotation.y = -Math.PI * 0.75;
    animal.add(this.mesh(friendlySheepBody()));
    this.animalHead = new THREE.Group();
    this.animalHead.position.set(0, 0.82, 0.39);
    this.animalHead.add(this.mesh(friendlySheepHead()));
    animal.add(this.animalHead);
    this.group.add(animal);
  }
  private mesh(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  update(state: PlaygroundState): void {
    if (this.disposed) return;
    const { ball } = state;
    this.ballGroup.position.set(ball.x, ball.y, ball.z);
    this.ballGroup.rotation.set(ball.rollX, 0, ball.rollZ);
    const coreRadius = START_RADIUS + (ball.radius - START_RADIUS) * 0.3;
    this.ball.scale.setScalar(coreRadius);
    const picked = new Map(state.collected.map((id, i) => [id, i]));
    for (const [id, visual] of this.toys) {
      const { mesh, definition: toy, groundY } = visual,
        index = picked.get(id);
      if (index === undefined) {
        if (mesh.parent !== this.group) this.group.add(mesh);
        mesh.position.set(toy.position[0], groundY, toy.position[1]);
        mesh.rotation.set(0, 0, 0);
      } else {
        if (mesh.parent !== this.ballGroup) this.ballGroup.add(mesh);
        // Stable golden-angle directions; the visual shell lies within the physical radius, never expands collision.
        const y = 1 - 2 * ((index * 0.61803398875 + 0.25) % 1),
          angle = index * 2.399963,
          r = Math.sqrt(1 - y * y),
          outward = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
        mesh.position
          .copy(outward)
          .multiplyScalar(
            Math.max(0, Math.min(ball.radius - toy.size, coreRadius + toy.size * 0.5)),
          );
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outward);
      }
    }
    this.hay.rotation.z = state.hay.angle;
    this.buckets.rotation.z = -state.buckets.angle;
    this.trampoline.scale.y = state.bounceArmed ? 1 : 0.87;
    this.animalHead.rotation.x = Math.sin(state.tick * 0.29) * state.animal.wave * 0.24;
    this.animalHead.rotation.z = Math.sin(state.tick * 0.17) * state.animal.wave * 0.12;
  }
  get stats() {
    return {
      toys: this.toys.size,
      attached: [...this.toys.values()].filter((t) => t.mesh.parent === this.ballGroup).length,
    };
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const geometries = new Set<THREE.BufferGeometry>();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
    });
    geometries.forEach((g) => g.dispose());
    this.material.dispose();
    this.toys.clear();
    this.group.clear();
  }
}
