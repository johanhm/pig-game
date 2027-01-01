// @vitest-environment node
import { farmCases, playerCharacters } from "./gameContent";
import { getCaseSceneIds, playerAvatarConfigs, worldLevels } from "./worldContent";
import { getFarmCaseById } from "../application/selectors";

it("has unique canonical scene and item identifiers and all route targets exist", () => {
  const sceneIds = worldLevels.map(({ sceneId }) => sceneId);
  expect(new Set(sceneIds).size).toBe(sceneIds.length);
  for (const scene of worldLevels) {
    expect(new Set(scene.interactables.map(({ id }) => id)).size, scene.sceneId).toBe(
      scene.interactables.length,
    );
    const nodeIds = new Set(scene.navigationNodes.map(({ id }) => id));
    expect(nodeIds.size, scene.sceneId).toBe(scene.navigationNodes.length);
    for (const node of scene.navigationNodes)
      for (const link of node.links)
        expect(nodeIds.has(link), `${scene.sceneId}:${node.id}→${link}`).toBe(true);
    for (const item of scene.interactables) {
      expect(item.sceneId, item.id).toBe(scene.sceneId);
      expect(nodeIds.has(item.navigationNodeId), item.id).toBe(true);
      if (item.destinationSceneId) expect(sceneIds).toContain(item.destinationSceneId);
    }
  }
});
it("configures every playable character and case, with valid canonical hideouts, clues and NPCs", () => {
  expect(playerAvatarConfigs.map(({ characterId }) => characterId).sort()).toEqual(
    playerCharacters.map(({ id }) => id).sort(),
  );
  for (const entry of farmCases) {
    const scenes = getCaseSceneIds(entry.id)!;
    const farm = worldLevels.find(({ sceneId }) => sceneId === scenes.farm)!;
    expect(
      farm.interactables.some(({ hideoutId }) => hideoutId === entry.correctHideoutId),
      entry.id,
    ).toBe(true);
    const definition = getFarmCaseById(entry.id)!;
    for (const item of farm.interactables) {
      if (item.hideoutId)
        expect(
          definition.hideouts.some(({ id }) => id === item.hideoutId),
          item.id,
        ).toBe(true);
      if (item.clueId)
        expect(
          definition.clues.some(({ id }) => id === item.clueId),
          item.id,
        ).toBe(true);
      if (item.npcId)
        expect(
          definition.npcs.some(({ id }) => id === item.npcId),
          item.id,
        ).toBe(true);
    }
  }
});
it("preserves Swedish player-facing character names and stable IDs", () => {
  expect(playerCharacters.find(({ id }) => id === "stella")).toMatchObject({
    name: "Stella Stjärnhorn",
    label: "Enhörning",
  });
  expect(playerCharacters.find(({ id }) => id === "ture")?.title).toContain("magkänsla");
});

it("uses Swedish display names, including diacritics, without changing canonical scene and clue keys", () => {
  const sol = worldLevels.find(({ sceneId }) => sceneId === "solglantan-farm")!;
  const kva = worldLevels.find(({ sceneId }) => sceneId === "kvallsviken-farm")!;
  expect(sol.title).toBe("Solgläntan i 3D");
  expect(kva.title).toBe("Kvällsviken i 3D");
  expect(sol.onkiActor?.label).toBe("Önki");
  expect(sol.interactables.find(({ clueId }) => clueId === "sol-hoofprints")?.label).toBe(
    "Leriga klövspår",
  );
  expect(sol.interactables.find(({ npcId }) => npcId === "marta")?.label).toBe("Märta Mjölk");
});
