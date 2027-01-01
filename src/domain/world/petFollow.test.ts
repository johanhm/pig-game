import { expect, it } from "vitest";
import { TerrainMaterial, type CellCoord } from "../terrain";
import { petTerrainGround, stepPetFollow, type PetFollowPose } from "./petFollow";

it("spawns behind the player and follows a moving walker without entering their radius", () => {
  const query = { ground: () => 0 };
  let player = { x: 0, y: 0, z: 0 };
  let pet = stepPetFollow(null, player, 0, 0, query)!;
  expect(pet.position.z).toBeLessThan(0);
  expect(pet.walking).toBe(false);
  for (let i = 0; i < 180; i++) {
    player = { ...player, z: player.z + 4 / 60 };
    const next = stepPetFollow(pet, player, 0, 1 / 60, query)!;
    expect(Math.hypot(next.position.x - player.x, next.position.z - player.z)).toBeGreaterThan(1.0);
    expect(
      Math.hypot(next.position.x - pet.position.x, next.position.z - pet.position.z),
    ).toBeLessThan(0.1);
    pet = next;
  }
  expect(Math.hypot(pet.position.x - player.x, pet.position.z - player.z)).toBeLessThan(4);
  for (let i = 0; i < 120; i++) pet = stepPetFollow(pet, player, 0, 1 / 60, query)!;
  expect(pet.walking).toBe(false);
});

it("will not cross an impassable obstacle near the player, and reacquires a safe spot after a long warp", () => {
  const query = { ground: (x: number) => (x >= 2 && x <= 3 ? null : 0) };
  let pet: PetFollowPose | null = { position: { x: 0, y: 0, z: 0 }, yaw: 0, walking: false };
  for (let i = 0; i < 120; i++)
    pet = stepPetFollow(pet, { x: 6, y: 0, z: 0 }, Math.PI / 2, 1 / 60, query);
  expect(pet?.position.x).toBeLessThan(2);
  const recovered = stepPetFollow(pet, { x: 50, y: 0, z: 0 }, 0, 1 / 60, query)!;
  expect(Math.hypot(recovered.position.x - 50, recovered.position.z)).toBeLessThan(3);
  expect(recovered.walking).toBe(false);
  expect(stepPetFollow(null, { x: 50, y: 0, z: 0 }, 0, 0, { ground: () => null })).toBeNull();
});

it("requires ready, fully supported and clear occupied cells for dog and cat", () => {
  const flat = (cell: CellCoord) => (cell[1] < 0 ? TerrainMaterial.Stone : TerrainMaterial.Air);
  for (const species of ["dog", "cat"] as const) {
    expect(petTerrainGround(flat, () => false, species, 0.5, 0.5, 0)).toBe(0);
    expect(
      petTerrainGround(
        () => "unready",
        () => false,
        species,
        0.5,
        0.5,
        0,
      ),
    ).toBeNull();
    const pit = (cell: CellCoord) => (cell[0] === 0 ? TerrainMaterial.Air : flat(cell));
    expect(petTerrainGround(pit, () => false, species, 0.5, 0.5, 0)).toBeNull();
    expect(petTerrainGround(flat, () => true, species, 0.5, 0.5, 0)).toBeNull();
  }
});
