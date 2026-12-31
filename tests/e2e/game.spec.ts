import { expect, test, type Page } from "@playwright/test";
import { rocketDock } from "../../src/content/world/rocketAsset";
import { campaign } from "../../src/content/story/campaign";
import {
  getAvailableEvidence,
  getAvailableInterviews,
  type DetectiveProgress,
} from "../../src/domain/detective";
import { selectOpenWorldView } from "../../src/application/openWorldView";
import { defaultGameState } from "../../src/application/progression";
import type { SceneId } from "../../src/domain/model";

const saveKey = "find-the-onki-save-v3";

test("real WebGL starts, keyboard movement persists, reload restores the same world", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: /^Önkis landsväg$/i })).toBeVisible();
  // The actual WebGL frame loop must render, not merely mount a canvas.
  await page.waitForFunction(() => {
    const canvas = document.querySelector("canvas");
    return !!canvas && canvas.width > 0 && canvas.height > 0 && !!canvas.getContext("webgl2");
  });
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () =>
          page.evaluate(
            (key) => JSON.parse(localStorage.getItem(key) ?? "{}").worldPosition?.z ?? 9,
            saveKey,
          ),
        { timeout: 30_000 },
      )
      .toBeLessThan(8.5);
  } finally {
    await page.keyboard.up("w");
  }
  const persistedZ = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}").worldPosition.z,
    saveKey,
  );
  await page.reload();
  await expect(page.getByRole("heading", { level: 3, name: /^Önkis landsväg$/i })).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}").worldPosition.z,
      saveKey,
    ),
  ).toBe(persistedZ);
  expect(errors).toEqual([]);
});

test("walking across the first farm border keeps the same live WebGL canvas and global pose", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  // Valid road checkpoint just before the farm boundary; actual input traverses the boundary.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    save.worldPosition = { x: 0, y: 0, z: -62 };
    localStorage.setItem(key, JSON.stringify(save));
  }, saveKey);
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();
  const contextInitially = await canvas!.evaluate(
    (el) => !!(el as HTMLCanvasElement).getContext("webgl2"),
  );
  expect(contextInitially).toBeTruthy();
  await page.keyboard.down("w");
  try {
    await expect(page.getByRole("heading", { level: 3, name: /Solglantan i 3D/i })).toBeVisible({
      timeout: 30000,
    });
  } finally {
    await page.keyboard.up("w");
  }
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector("canvas") && !!(el as HTMLCanvasElement).getContext("webgl2"),
    ),
  ).toBeTruthy();
  const pose = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).worldPosition,
    saveKey,
  );
  expect(pose.z).toBeLessThan(-64);
  expect(pose.z).toBeGreaterThan(-70);
  await page.reload();
  await expect(page.getByRole("heading", { level: 3, name: /Solglantan i 3D/i })).toBeVisible();
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).worldPosition, saveKey),
  ).toEqual(pose);
  expect(errors).toEqual([]);
});

test("drives into a farm, parks, reloads and re-enters the same Volvo", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    save.worldPosition = { x: 0, y: 0, z: -62 };
    save.worldVehicle = { position: save.worldPosition, rotationY: Math.PI, occupied: true };
    localStorage.setItem(key, JSON.stringify(save));
  }, saveKey);
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();
  await expect
    .poll(() =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).worldVehicle.occupied, saveKey),
    )
    .toBe(true);
  await expect(page.getByRole("button", { name: /Hoppa ur/i })).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector("canvas")?.getContext("webgl2"));
  await page.keyboard.down("w");
  try {
    await expect(page.getByRole("heading", { level: 3, name: /Solglantan i 3D/i })).toBeVisible({
      timeout: 30000,
    });
  } finally {
    await page.keyboard.up("w");
  }
  expect(await canvas!.evaluate((el) => el === document.querySelector("canvas"))).toBeTruthy();
  await page.keyboard.press("e");
  await expect
    .poll(() =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).worldVehicle.occupied, saveKey),
    )
    .toBe(false);
  const parked = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).worldVehicle,
    saveKey,
  );
  expect(parked.position.z).toBeLessThan(-64);
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).worldVehicle, saveKey),
  ).toEqual(parked);
  await page.keyboard.press("e");
  await expect
    .poll(() =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).worldVehicle.occupied, saveKey),
    )
    .toBe(true);
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).worldVehicle.position,
      saveKey,
    ),
  ).toEqual(parked.position);
  expect(errors).toEqual([]);
});

const readProgress = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).detective as DetectiveProgress,
    saveKey,
  );
async function travelFallback(page: Page, sceneId: SceneId) {
  const current = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).checkpoint.activeSceneId,
    saveKey,
  );
  if (current === sceneId) return;
  if (sceneId === "overworld")
    await page.getByRole("button", { name: /Ga genom grinden/i }).click();
  else await page.locator(`[data-region-id="${sceneId.replace("-farm", "")}"]`).click();
}

test("all three detective cases are playable through actual evidence, interviews, deductions and reload", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    Object.defineProperty(window, "WebGL2RenderingContext", {
      value: undefined,
      configurable: true,
    }),
  );
  await page.goto("./");
  await expect(page.getByRole("img", { name: /^Jennie$/i }).first()).toHaveJSProperty(
    "complete",
    true,
  );
  expect(
    await page
      .getByRole("img", { name: /^Jennie$/i })
      .first()
      .evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(0);
  await page.getByRole("button", { name: /Jennie/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await page.getByRole("button", { name: /Hoppa in i Volvon/i }).click();
  await page.getByRole("button", { name: /Dra handbromsen/i }).click();
  await page.getByRole("button", { name: /Hoppa ur Volvon/i }).click();
  for (const stage of campaign.stages) {
    const view = selectOpenWorldView(defaultGameState, { x: 0, y: 0, z: 0 }, null, stage.id);
    for (let pass = 0; pass < 2; pass++)
      for (const sceneId of stage.sceneIds) {
        const progress = await readProgress(page);
        const cards = getAvailableEvidence(campaign, progress, sceneId).filter(
          (card) => !progress.evidenceIds.includes(card.id),
        );
        if (!cards.length) continue;
        await travelFallback(page, sceneId);
        const bindingIds = new Set(
          view.interactionBindings
            .filter((b) => b.legacySceneId === sceneId)
            .map((b) => b.interactableId),
        );
        for (const card of cards) {
          if (card.discovery.kind === "inspect") {
            const targetId = card.discovery.targetId;
            const item = view.worldScene.interactables.find(
              (item) => bindingIds.has(item.id) && item.clueId === targetId,
            );
            if (!item) throw new Error(`Missing physical ${targetId}`);
            if (
              item.requiresMagnifier &&
              (await page.getByRole("button", { name: /Forstoringsglas: av/i }).count())
            )
              await page
                .getByRole("button", { name: /Forstoringsglas: av/i })
                .first()
                .click();
            await page.locator(`[data-interactable-id="${item.id}"]`).click();
          } else if (card.discovery.kind === "interview") {
            const npcId = card.discovery.npcId;
            const item = view.worldScene.interactables.find(
              (item) => bindingIds.has(item.id) && item.npcId === npcId,
            );
            if (!item) throw new Error(`Missing witness ${npcId}`);
            await page.locator(`[data-interactable-id="${item.id}"]`).click();
            for (const entry of getAvailableInterviews(
              campaign,
              await readProgress(page),
              sceneId,
              npcId,
            ))
              await page.locator(`[data-interview-id="${entry.id}"]`).click();
          }
        }
      }
    const found = await readProgress(page);
    for (const question of stage.questions)
      for (const id of question.proofSets[0])
        expect(found.evidenceIds, `${stage.id}: ${id}`).toContain(id);
    await page.getByRole("button", { name: "Anteckningsboken" }).click();
    await page.getByRole("button", { name: "Hypotes" }).click();
    // Wrong hypothesis must not remove evidence, move the player or advance the stage.
    if (stage.id === "solglantan") {
      await page.locator(`[data-option-id="${stage.questions[0].answerId}"]`).check();
      await page.getByRole("button", { name: "Pröva hela hypotesen" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect((await readProgress(page)).evidenceIds).toEqual(found.evidenceIds);
    }
    for (const question of stage.questions) {
      await page.locator(`[data-question-id="${question.id}"]`).click();
      await page.locator(`[data-option-id="${question.answerId}"]`).check();
      for (const id of question.proofSets[0])
        await page.locator(`[data-evidence-id="${id}"]`).check();
    }
    await page.getByRole("button", { name: "Pröva hela hypotesen" }).click();
    await expect.poll(async () => (await readProgress(page)).completedStageIds).toContain(stage.id);
    await expect(page.getByRole("button", { name: /Fortsätt utforska/i })).toBeVisible();
    if (stage.id === "granbacka" || stage.id === "gold") {
      await page.reload();
      await expect(page.getByRole("button", { name: /Fortsätt utforska/i })).toBeVisible();
    }
    await page.getByRole("button", { name: /Fortsätt utforska/i }).click();
  }
  expect((await readProgress(page)).completedStageIds).toHaveLength(6);
  await expect(page.getByRole("button", { name: "Anteckningsboken" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("real WebGL player gathers a physical track only with magnifier", async ({ page }) => {
  const view = selectOpenWorldView(
    defaultGameState,
    { x: 0, y: 0, z: -70 },
    "solglantan",
    "solglantan",
  );
  const track = view.worldScene.interactables.find((item) => item.clueId === "sol-hoofprints")!;
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await page.evaluate(
    ({ key, position }) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      save.worldPosition = position;
      save.magnifierEnabled = false;
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: saveKey, position: track.position },
  );
  await page.reload();
  await expect(page.getByRole("heading", { level: 3, name: /Solglantan/i })).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector("canvas")?.getContext("webgl2"));
  // The actual nearby HUD is emitted by the mounted scene after proximity has
  // been evaluated and input handlers installed, not merely a WebGL probe.
  await expect(page.getByText(/sla pa forstoringsglaset vid det markerade sparet/i)).toBeVisible();
  await page.keyboard.press("e");
  await expect(page.getByText(/utan forstoringsglaset/i)).toBeVisible();
  expect((await readProgress(page)).evidenceIds).not.toContain("sol-hoofprints");
  await page.keyboard.press("f");
  await expect(page.getByRole("button", { name: /Forstoringsglas: pa/i }).first()).toBeVisible();
  await expect(page.getByText(/Klovspar i fokus/i)).toBeVisible();
  await page.keyboard.press("e");
  await expect.poll(async () => (await readProgress(page)).evidenceIds).toContain("sol-hoofprints");
});

test("the continuous countryside contains bounded moving Nordic wildlife", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    save.worldPosition = { x: -12, y: 0, z: -5 };
    localStorage.setItem(key, JSON.stringify(save));
  }, saveKey);
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();
  const count = () =>
    page.locator("[data-animal-count]").getAttribute("data-animal-count").then(Number);
  await expect.poll(count, { timeout: 30000 }).toBeGreaterThan(0);
  expect(await count()).toBeLessThanOrEqual(32);
  await expect
    .poll(
      () =>
        page
          .locator("[data-walking-animal-count]")
          .getAttribute("data-walking-animal-count")
          .then(Number),
      { timeout: 30000 },
    )
    .toBeGreaterThan(0);
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector("canvas") && !!(el as HTMLCanvasElement).getContext("webgl2"),
    ),
  ).toBeTruthy();
  await page.screenshot({ path: "test-results/nordic-wildlife.png" });
  expect(errors).toEqual([]);
});

test("boards a real toy rocket in the world, steers in space and returns to the same dock", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await page.evaluate(
    ({ key, position }) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      save.worldPosition = position;
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: saveKey, position: rocketDock.exitPosition },
  );
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), saveKey);
  await expect(page.getByText(/^Enter\/E: Stig ombord på Stjärnbärsraketen$/i)).toBeVisible();
  await page.keyboard.press("e");
  await expect(page.getByRole("heading", { name: "Redo för rymdäventyr!" })).toBeVisible();
  expect(await canvas!.evaluate((el) => el === document.querySelector("canvas"))).toBeTruthy();
  await page.getByRole("button", { name: "Starta!" }).click();
  await expect(page.getByRole("heading", { name: "Runt vår lilla planet" })).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByRole("button", { name: "Stig ur" })).toHaveCount(0);
  await page.keyboard.down("ArrowRight");
  try {
    await expect(page.getByText(/^Riktning: [1-9]/)).toBeVisible();
  } finally {
    await page.keyboard.up("ArrowRight");
  }
  await page.keyboard.down("ArrowUp");
  try {
    await expect(page.getByText(/^Rymdhöjd: [1-9]/)).toBeVisible();
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  await page.screenshot({ path: "test-results/starberry-orbit.png" });
  await page.getByRole("button", { name: "Åk hem" }).click();
  await expect(page.getByRole("heading", { name: "Tryggt tillbaka" })).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Stig ur" }).click();
  await expect(page.getByRole("heading", { name: "Redo för rymdäventyr!" })).toHaveCount(0);
  await expect(page.getByText(/^Enter\/E: Stig ombord på Stjärnbärsraketen$/i)).toBeVisible();
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector("canvas") && !!(el as HTMLCanvasElement).getContext("webgl2"),
    ),
  ).toBeTruthy();
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(after.worldPosition).toEqual(rocketDock.exitPosition);
  expect(after.worldVehicle).toEqual(before.worldVehicle);
  expect(after.detective).toEqual(before.detective);
  expect(after.checkpoint.activeSceneId).toBe("overworld");
  expect(errors).toEqual([]);
});
