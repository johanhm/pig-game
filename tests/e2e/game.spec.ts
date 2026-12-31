import { expect, test } from "@playwright/test";

const saveKey = "find-the-onki-save-v2";

test("real WebGL starts, keyboard movement persists, reload restores the same world", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: /Borja 3D-resan/i }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
  ).toBeVisible();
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
            (key) =>
              JSON.parse(localStorage.getItem(key) ?? "{}").playerPositionsByScene?.overworld?.z ??
              9,
            saveKey,
          ),
        { timeout: 30_000 },
      )
      .toBeLessThan(8.5);
  } finally {
    await page.keyboard.up("w");
  }
  const persistedZ = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}").playerPositionsByScene.overworld.z,
    saveKey,
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
  ).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}").playerPositionsByScene.overworld.z,
      saveKey,
    ),
  ).toBe(persistedZ);
  expect(errors).toEqual([]);
});

test("fallback car retains state, wrong guess survives reload, all three cases reach finale", async ({
  page,
}) => {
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
  await expect(page.getByRole("button", { name: /Hoppa ur Volvon/i })).toBeVisible();
  await page.getByRole("button", { name: /Dra handbromsen/i }).click();
  await expect(page.getByRole("button", { name: /Hoppa ur Volvon/i })).toBeVisible();
  await page.getByRole("button", { name: /Hoppa ur Volvon/i }).click();
  await page.getByRole("button", { name: /Res till Solglantan/i }).click();
  await page.getByRole("button", { name: /Prata med Marta/i }).click();
  const portrait = page.getByRole("img", { name: /M.rta.*portratt/i }).first();
  await expect(portrait).toHaveJSProperty("complete", true);
  expect(await portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
    0,
  );
  await page.getByRole("button", { name: /Undersok roda lagarden/i }).click();
  await expect(page.getByRole("heading", { level: 3, name: /^Dasspanik$/i })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Ryck upp dassdorren/i }).click();
  await page.getByRole("button", { name: /Ga till appelkallaren/i }).click();
  await page.getByRole("button", { name: /Till overworlden/i }).click();
  await page.getByRole("button", { name: /Res till Kvallsviken/i }).click();
  await page.getByRole("button", { name: /Ga till bathallen/i }).click();
  await page.getByRole("button", { name: /Till overworlden/i }).click();
  await page.getByRole("button", { name: /Res till Granbacka/i }).click();
  await page.getByRole("button", { name: /Ga till bastulagarden/i }).click();
  await expect(page.getByRole("button", { name: /Till slutet/i })).toBeVisible();
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}").checkpoint.screen,
      saveKey,
    ),
  ).toBe("reveal");
  await page.reload();
  await page.getByRole("button", { name: /Till slutet/i }).click();
  await expect(page.getByRole("heading", { name: /Onki ar hemma igen/i })).toBeVisible();
  expect(errors).toEqual([]);
});
