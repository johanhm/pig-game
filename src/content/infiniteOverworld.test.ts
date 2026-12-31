// @vitest-environment node
import { buildInfiniteOverworldScene, infiniteOverworldBounds } from "./infiniteOverworld";
import { getWorldLevelById } from "../application/selectors";

describe("buildInfiniteOverworldScene", () => {
  const baseOverworld = getWorldLevelById("overworld");

  it("adds a drivable overworld Volvo and endless teaser farms", () => {
    expect(baseOverworld).not.toBeNull();
    if (!baseOverworld) {
      return;
    }

    const scene = buildInfiniteOverworldScene(baseOverworld, baseOverworld.spawnPosition, [
      "solglantan",
      "kvallsviken",
      "granbacka",
    ]);

    expect(scene.bounds).toEqual(infiniteOverworldBounds);
    expect(scene.vehicleActors?.map((vehicle) => vehicle.id)).toEqual(["ow-volvo"]);
    expect(
      scene.interactables.some(
        (interactable) =>
          interactable.id === "ow-vehicle-volvo" && interactable.interactionType === "vehicle",
      ),
    ).toBe(true);
    expect(
      scene.interactables.some((interactable) => interactable.interactionType === "teaser"),
    ).toBe(true);
  });

  it("preserves the handcrafted travel farms and applies lock state", () => {
    expect(baseOverworld).not.toBeNull();
    if (!baseOverworld) {
      return;
    }

    const scene = buildInfiniteOverworldScene(baseOverworld, baseOverworld.spawnPosition, [
      "solglantan",
    ]);

    expect(
      scene.interactables.find((interactable) => interactable.id === "ow-travel-sol")?.locked,
    ).toBe(false);
    expect(
      scene.interactables.find((interactable) => interactable.id === "ow-travel-kva")?.locked,
    ).toBe(true);
    expect(
      scene.interactables.find((interactable) => interactable.id === "ow-travel-gra")?.locked,
    ).toBe(true);
    expect(
      scene.interactables.find((interactable) => interactable.id === "ow-travel-tulpanfarmen"),
    ).toBeTruthy();
  });

  it("rebuilds the teaser-farm window around the player position", () => {
    expect(baseOverworld).not.toBeNull();
    if (!baseOverworld) {
      return;
    }

    const nearScene = buildInfiniteOverworldScene(baseOverworld, { x: 0, y: 0, z: 0 }, []);
    const farScene = buildInfiniteOverworldScene(baseOverworld, { x: 260, y: 0, z: -208 }, []);
    const nearTeaserIds = nearScene.interactables
      .filter((interactable) => interactable.interactionType === "teaser")
      .map((interactable) => interactable.id);
    const farTeaserIds = farScene.interactables
      .filter((interactable) => interactable.interactionType === "teaser")
      .map((interactable) => interactable.id);

    expect(nearTeaserIds).not.toEqual(farTeaserIds);
    expect(farTeaserIds.some((id) => !nearTeaserIds.includes(id))).toBe(true);
  });
});
