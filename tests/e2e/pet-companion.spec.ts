import { expect, test } from "@playwright/test";

test("chooses a named pet, follows on foot, restores it after reload and can stay home", async ({
  page,
}) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(20000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: /Jennie/i }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill("12345");
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  const pause = page.getByRole("button", { name: "Paus", exact: true });
  await expect(pause).toBeVisible({ timeout: 60000 });
  await expect(page.locator("canvas")).toBeVisible({ timeout: 60000 });
  await expect(page.locator(".terrain-tool-hud")).not.toContainText("Laddar terräng", {
    timeout: 60000,
  });
  const settings = async () => {
    await pause.click();
    await page.getByRole("button", { name: "Inställningar", exact: true }).click();
    await page.getByRole("button", { name: "Min följeslagare", exact: true }).click();
  };
  const resume = async () => {
    await page.getByRole("button", { name: "Stäng", exact: true }).click();
    await page.getByRole("button", { name: "Fortsätt", exact: true }).click();
  };
  await settings();
  await page.getByRole("radio", { name: "Hund" }).click();
  await page.getByLabel("Namn", { exact: true }).fill("Timmy");
  await page.getByRole("button", { name: "Ta med min följeslagare" }).click();
  await resume();
  const shell = page.locator(".world-canvas-shell");
  await expect(shell).toHaveAttribute("data-pet-companion", "dog");
  await expect(page.getByText("Timmy", { exact: true })).toBeVisible({ timeout: 45000 });
  await page.keyboard.down("w");
  await page.waitForTimeout(1400);
  await page.keyboard.up("w");
  await expect(page.getByText("Timmy", { exact: true })).toBeVisible({ timeout: 15000 });
  if (process.env.PET_PREVIEW_PATH) await page.screenshot({ path: process.env.PET_PREVIEW_PATH });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await expect(pause).toBeVisible({ timeout: 45000 });
  await expect(shell).toHaveAttribute("data-pet-name", "Timmy");
  await expect(page.getByText("Timmy", { exact: true })).toBeVisible({ timeout: 45000 });
  await settings();
  await page.getByRole("radio", { name: "Katt" }).click();
  await page.getByLabel("Namn", { exact: true }).fill("Maja");
  await page.getByRole("button", { name: "Spara följeslagare" }).click();
  await resume();
  await expect(shell).toHaveAttribute("data-pet-companion", "cat");
  await expect(page.getByText("Maja", { exact: true })).toBeVisible({ timeout: 15000 });
  if (process.env.PET_CAT_PREVIEW_PATH)
    await page.screenshot({ path: process.env.PET_CAT_PREVIEW_PATH });
  await settings();
  await page.getByRole("button", { name: "Låt följeslagaren stanna hemma" }).click();
  await resume();
  await expect(shell).not.toHaveAttribute("data-pet-companion", /.+/);
  expect(errors).toEqual([]);
});
