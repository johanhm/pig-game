import { test, expect } from "@playwright/test";
import { createNewComposedTerrain } from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { TerrainMaterial } from "../../src/domain/terrain";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import {
  initialWalkingCameraOrbit,
  rotateWalkingCamera,
  walkingCameraOffset,
} from "../../src/rendering/simulation/walkingCamera";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";

test("third-person orbit retracts from a real seeded uphill bank and recovers when raised", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill("12345");
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  const canvas = page.locator("canvas");
  const ready = async () => {
    await expect(canvas).toBeVisible({ timeout: 120_000 });
    await expect(page.locator(".terrain-tool-hud")).not.toContainText("Laddar terräng", {
      timeout: 120_000,
    });
  };
  const checkpoint = async (): Promise<ReadyProceduralGame> =>
    page.evaluate(() =>
      JSON.parse(
        localStorage.getItem(
          `find-the-onki-v4-checkpoint:${localStorage.getItem("find-the-onki-v4-active-world")}`,
        )!,
      ),
    );
  await ready();
  const initial = await checkpoint();
  // Starting-pose fixture only. This is a positively supported natural hillside
  // in seed 12345, not a manufactured collision or a save/journal mutation.
  const spot = { x: -58.5, y: 33.001, z: 187.5 };
  const authority = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates).authority;
  const offset = walkingCameraOffset(
    6.8,
    12.5,
    rotateWalkingCamera(initialWalkingCameraOrbit, 0, -0.45),
  );
  expect(avatarStandStatus(authority.sampleBase, [spot.x, spot.y, spot.z])).toBe("safe");
  expect(
    authority.sampleBase([
      Math.floor(spot.x + offset.x),
      Math.floor(spot.y + offset.y),
      Math.floor(spot.z + offset.z),
    ]),
  ).not.toBe(TerrainMaterial.Air);
  await page.evaluate(
    ({ record, position }) =>
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({ ...record, story: { ...record.story, worldPosition: position } }),
      ),
    { record: initial, position: spot },
  );
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready();
  await expect
    .poll(async () => {
      const p = (await checkpoint()).story.worldPosition!;
      return Math.hypot(p.x - spot.x, p.y - spot.y, p.z - spot.z);
    })
    .toBeLessThan(0.1);
  await expect(canvas).toHaveAttribute("data-camera-perspective", "third");
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.45;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 95, { steps: 6 });
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-camera-terrain-occluded", "true", { timeout: 60_000 });
  await page.screenshot({ path: "test-results/camera-clipping-retracted.png" });
  await page.mouse.move(x, y - 95);
  await page.mouse.down();
  await page.mouse.move(x, y + 110, { steps: 6 });
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-camera-terrain-occluded", "false", {
    timeout: 60_000,
  });
  await page.screenshot({ path: "test-results/camera-clipping-raised.png" });
  const p = (await checkpoint()).story.worldPosition!;
  expect(Math.hypot(p.x - spot.x, p.z - spot.z)).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});
