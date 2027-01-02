import { expect, test, type Page, type Route, type ElementHandle } from "@playwright/test";
import { createNewComposedTerrain } from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../src/application/plannedWorldFacilities";
import { selectPlannedOpenWorldView } from "../../src/application/plannedOpenWorldView";
import { defaultGameState } from "../../src/application/progression";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import type { Vector3Like } from "../../src/domain/model";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";
import { GamePerformanceDiagnostics } from "./helpers/performanceDiagnostics";

const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const horizontal = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
async function snapshot(page: Page): Promise<ReadyProceduralGame> {
  return page.evaluate(() => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    return JSON.parse(localStorage.getItem(`find-the-onki-v4-checkpoint:${id}`)!);
  });
}

async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-terrain-ready]")).toHaveAttribute("data-terrain-ready", "true", {
    timeout: 60_000,
  });
}
async function continueGame(page: Page) {
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
}

/** No previous mode or modal should retain control after an ordinary transition. */
async function expectOnlyMode(page: Page, active: "walk" | "car" | "plane" | "rocket" | "drill") {
  const modes = {
    car: page.getByLabel("Växel och varvtal"),
    plane: page.getByRole("region", { name: "Flygplansreglage" }),
    rocket: page.getByRole("region", { name: "Rymdraketens reglage" }),
    drill: page.getByRole("region", { name: "Grottmullvadens reglage" }),
  };
  for (const [mode, controls] of Object.entries(modes)) {
    if (mode === active) await expect(controls).toBeVisible();
    else await expect(controls).toHaveCount(0);
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await snapshot(page)).story.worldVehicle?.occupied ?? false).toBe(active === "car");
}

async function nativeWorld(page: Page) {
  return page.evaluate(async () => {
    const id = localStorage.getItem("find-the-onki-v4-active-world")!;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("pig-game-worlds-v4", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(["worlds", "chunks", "objects", "resource-claims"], "readonly");
      const get = <T>(r: IDBRequest<T>) =>
        new Promise<T>((res, rej) => {
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      const [header, chunks, objects, claims] = await Promise.all([
        get(tx.objectStore("worlds").get(id)),
        get(tx.objectStore("chunks").index("worldId").getAll(id)),
        get(tx.objectStore("objects").index("worldId").getAll(id)),
        get(tx.objectStore("resource-claims").index("worldId").getAll(id)),
      ]);
      return { header, chunks, objects, claims };
    } finally {
      db.close();
    }
  });
}

/** Deliberately labelled distant facility precondition, not physical traversal.
 * Stop the active app writer before changing only the saved standing position.
 * No progression, occupancy, generated chunks, claims or resources are seeded. */
async function approach(
  page: Page,
  point: Vector3Like,
  bound: ReturnType<typeof createNewComposedTerrain>,
  label: string,
) {
  expect(avatarStandStatus(bound.authority.sampleBase, [point.x, point.y + 0.001, point.z])).toBe(
    "safe",
  );
  const active = await snapshot(page),
    beforeNative = await nativeWorld(page);
  expect(active.story.worldVehicle?.occupied).not.toBe(true);
  const gameUrl = page.url(),
    fixture = new URL("__exploratory_pose_fixture.html", gameUrl).href;
  const serve = (route: Route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>QA pose fixture</title>",
    });
  await page.route(fixture, serve);
  try {
    await page.goto(fixture);
    const before = await snapshot(page);
    expect(before.worldId).toBe(active.worldId);
    expect(before.link).toEqual(active.link);
    expect(before.story.detective).toEqual(active.story.detective);
    await page.evaluate(
      ({ before, point }) =>
        localStorage.setItem(
          `find-the-onki-v4-checkpoint:${before.worldId}`,
          JSON.stringify({ ...before, story: { ...before.story, worldPosition: point } }),
        ),
      { before, point },
    );
    expect(await snapshot(page)).toEqual({
      ...before,
      story: { ...before.story, worldPosition: point },
    });
    await page.goto(gameUrl);
    await continueGame(page);
    const restored = await snapshot(page);
    expect(restored.worldId).toBe(before.worldId);
    expect(restored.link).toEqual(before.link);
    expect(restored.story.detective).toEqual(before.story.detective);
    expect(restored.story.worldVehicle).toEqual(before.story.worldVehicle);
    expect(restored.story.worldAirplane).toEqual(before.story.worldAirplane);
    expect(horizontal(restored.story.worldPosition!, point)).toBeLessThan(0.25);
    expect(await nativeWorld(page)).toEqual(beforeNative);
    console.log(
      "PIG_GAME_QA_POSE_FIXTURE",
      JSON.stringify({ label, seed: restored.seed, from: before.story.worldPosition, to: point }),
    );
  } finally {
    await page.unroute(fixture, serve);
  }
}

async function heldKey(page: Page, key: string, action: () => Promise<void>) {
  await page.keyboard.down(key);
  try {
    await action();
  } finally {
    await page.keyboard.up(key);
  }
}
async function verifySameCanvas(
  page: Page,
  original: ElementHandle<SVGElement | HTMLElement> | null,
) {
  expect(original).not.toBeNull();
  expect(
    await original!.evaluate((el) => el === document.querySelector("canvas") && el.isConnected),
  ).toBe(true);
}

test("exploratory same-world mixed vehicle sessions, touch cancellation, map and persisted reload", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await btn(page, "Nytt äventyr").click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await btn(page, "Nästa").click();
  // Existing real home-to-Volvo route uses this rotated world seed. Other
  // facilities will deliberately exercise this different generated layout.
  await page.getByLabel("Världsfrö").fill("20894");
  await btn(page, "Börja").click();
  await ready(page);
  const initial = await snapshot(page),
    bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates),
    facilities = materializePlannedFacilities(bound.plan!);
  const telemetry = await GamePerformanceDiagnostics.create(page, testInfo);
  const screenshot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
  const sameWorld = async () => {
    const record = await snapshot(page);
    expect(record.worldId).toBe(initial.worldId);
    expect(record.link).toEqual(initial.link);
    expect(record.story.detective).toEqual(initial.story.detective);
    return record;
  };
  try {
    const initialCanvas = await page.locator("canvas").elementHandle();
    const car = initial.story.worldVehicle!,
      feet = initial.story.worldPosition!;
    const dx = car.position.x - feet.x,
      dz = car.position.z - feet.z;
    const key = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "d" : "a") : dz > 0 ? "s" : "w";
    const touchName = { a: "Gå vänster", d: "Gå höger", s: "Gå ned", w: "Gå upp" }[key];
    await page.setViewportSize({ width: 390, height: 844 });
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    try {
      await telemetry.measure("walk-touch-cancel", async () => {
        const pad = btn(page, touchName),
          box = await pad.boundingBox();
        expect(box).not.toBeNull();
        const point = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
        await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        try {
          await expect
            .poll(async () => horizontal((await snapshot(page)).story.worldPosition!, feet), {
              timeout: 30_000,
            })
            .toBeGreaterThan(0.8);
          // Open a real overlay while pointer input remains held, as on a
          // touchscreen device with keyboard. Release the touch in the modal.
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog", { name: "Paus" })).toBeVisible();
        } finally {
          await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        }
        await btn(page, "Fortsätt").click();
        await page.waitForTimeout(500); // allow a persisted frame, then measure actual idle drift
        const resumed = (await snapshot(page)).story.worldPosition!;
        await page.waitForTimeout(750);
        const idle = (await snapshot(page)).story.worldPosition!;
        console.log(
          "PIG_GAME_QA_MOTION_CANCEL",
          JSON.stringify({ seed: initial.seed, resumed, idle, drift: horizontal(resumed, idle) }),
        );
        expect(horizontal(resumed, idle)).toBeLessThan(0.25);
        await verifySameCanvas(page, initialCanvas);
      });
      await page.setViewportSize({ width: 844, height: 390 });
      const landscape = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        targets: [...document.querySelectorAll(".pig-hud-top-right button, .pig-touch-pad button")]
          .filter((el) => el.getClientRects().length)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              label: el.getAttribute("aria-label"),
              width: r.width,
              height: r.height,
              hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
            };
          }),
      }));
      console.log("PIG_GAME_QA_LANDSCAPE_HUD", JSON.stringify(landscape));
      await screenshot("landscape-hud");
      await btn(page, "Öppna karta").click();
      await expect(page.getByRole("dialog", { name: "Karta" })).toBeVisible();
      await screenshot("landscape-map");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Karta" })).toHaveCount(0);
      await verifySameCanvas(page, initialCanvas);
    } finally {
      await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await client.detach();
    }
    await page.setViewportSize({ width: 1200, height: 900 });
    const boardCar = btn(page, "Hoppa in i Volvon");
    if (!(await boardCar.isVisible()))
      await heldKey(page, key, () => expect(boardCar).toBeVisible({ timeout: 45_000 }));
    await telemetry.measure("volvo-drive-exit", async () => {
      await boardCar.click();
      await expect.poll(async () => (await snapshot(page)).story.worldVehicle?.occupied).toBe(true);
      await expectOnlyMode(page, "car");
      const start = (await snapshot(page)).story.worldVehicle!.position;
      await heldKey(page, "w", () =>
        expect
          .poll(
            async () => horizontal((await snapshot(page)).story.worldVehicle!.position, start),
            { timeout: 30_000 },
          )
          .toBeGreaterThan(2),
      );
      await screenshot("volvo-driving");
      await page.keyboard.press("e");
      await expect
        .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied)
        .toBe(false);
      await expectOnlyMode(page, "walk");
      await verifySameCanvas(page, initialCanvas);
    });
    const parked = (await sameWorld()).story.worldVehicle!;
    expect(
      avatarStandStatus(bound.authority.sampleBase, [
        (await snapshot(page)).story.worldPosition!.x,
        (await snapshot(page)).story.worldPosition!.y,
        (await snapshot(page)).story.worldPosition!.z,
      ]),
    ).toBe("safe");
    console.log("PIG_GAME_QA_CAR_PARKED", JSON.stringify({ seed: initial.seed, parked }));

    const airplane = selectPlannedOpenWorldView(
      defaultGameState,
      bound,
      initial.story.worldPosition!,
    ).view.airplane!.parking;
    await approach(page, airplane.exitPosition, bound, "airplane walk-up");
    const planeCanvas = await page.locator("canvas").elementHandle();
    await telemetry.measure("airplane-board-pause-exit", async () => {
      await btn(page, "Stig ombord på Gräshoppsplanet").click({ timeout: 30_000 });
      const controls = page.getByRole("region", { name: "Flygplansreglage" });
      await expect(controls).toHaveAttribute("data-airplane-phase", "taxi");
      await expectOnlyMode(page, "plane");
      await btn(page, "Paus").click();
      await btn(page, "Kontroller").click();
      const guide = page.getByRole("dialog", { name: "Kontroller" });
      await expect(guide).toBeVisible();
      console.log("PIG_GAME_QA_AIRPLANE_GUIDE", JSON.stringify(await guide.innerText()));
      await screenshot("airplane-controls-help");
      await page.keyboard.press("Escape");
      await btn(page, "Fortsätt").click();
      await expect(controls).toHaveAttribute("data-airplane-phase", "taxi");
      await btn(page, "Stig ur flygplanet").click({ timeout: 30_000 });
      await expect(controls).toHaveCount(0);
      await expectOnlyMode(page, "walk");
      await verifySameCanvas(page, planeCanvas);
    });
    expect((await sameWorld()).story.worldVehicle).toEqual(parked);
    await expect.poll(async () => !!(await snapshot(page)).story.worldAirplane).toBe(true);
    const parkedPlane = (await snapshot(page)).story.worldAirplane;

    await approach(page, facilities.rocketDock.dock.exitPosition, bound, "rocket walk-up");
    const rocketCanvas = await page.locator("canvas").elementHandle();
    await telemetry.measure("rocket-ground-orbit-ground", async () => {
      await expect(page.getByText(/^Enter\/E: Stig ombord på Stjärnbärsraketen$/i)).toBeVisible({
        timeout: 30_000,
      });
      await page.keyboard.press("e");
      await expectOnlyMode(page, "rocket");
      await btn(page, "Starta!").click();
      await expect(page.getByRole("heading", { name: "Ovanför gården" })).toBeVisible({
        timeout: 45_000,
      });
      await btn(page, "Till rymden").click();
      await expect(page.locator("canvas")).toHaveAttribute("data-rocket-orbital-rendered", "true", {
        timeout: 40_000,
      });
      await screenshot("orbit");
      await btn(page, "Åk hem").click();
      await expect(page.getByRole("heading", { name: "Tryggt tillbaka" })).toBeVisible({
        timeout: 45_000,
      });
      await btn(page, "Stig ur").click();
      await expect(page.getByRole("region", { name: "Rymdraketens reglage" })).toHaveCount(0);
      await expectOnlyMode(page, "walk");
      await verifySameCanvas(page, rocketCanvas);
    });
    expect((await sameWorld()).story.worldVehicle).toEqual(parked);
    expect((await snapshot(page)).story.worldAirplane).toEqual(parkedPlane);

    await approach(page, facilities.mining.drill.standoff, bound, "drill walk-up");
    const drillCanvas = await page.locator("canvas").elementHandle(),
      beforeDig = await nativeWorld(page);
    await telemetry.measure("drill-edit-recall", async () => {
      await btn(page, "Kör gruvborren").click({ timeout: 30_000 });
      await expect(btn(page, "Kliva ur borren")).toBeVisible();
      await expectOnlyMode(page, "drill");
      await btn(page, "Gräv på").click();
      await heldKey(page, "w", () =>
        expect
          .poll(
            async () =>
              Number(
                await page.locator("[data-terrain-revision]").getAttribute("data-terrain-revision"),
              ),
            { timeout: 60_000 },
          )
          .toBeGreaterThan(beforeDig.header.terrainRevision),
      );
      await btn(page, "Gräv av").click();
      // The HUD is a quick responsiveness observation; the committed native
      // terrain revision must independently prove the durable edit.
      await expect
        .poll(async () => (await nativeWorld(page)).header.terrainRevision)
        .toBeGreaterThan(beforeDig.header.terrainRevision);
      await btn(page, "Skanner").click();
      await expect(page.getByRole("img", { name: /Grovt rutnät/ })).toBeVisible();
      await screenshot("drill-scanner");
      await page.keyboard.press("Escape");
      await btn(page, "Hämta tillbaka borren").click();
      await expect
        .poll(
          async () => {
            const last = (await snapshot(page)).map.discovery.last?.position;
            return last ? horizontal(last, facilities.mining.drill.ground) : Infinity;
          },
          { timeout: 45_000 },
        )
        .toBeLessThan(3);
      await btn(page, "Kliva ur borren").click();
      await expect(btn(page, "Kliva ur borren")).toHaveCount(0);
      await expectOnlyMode(page, "walk");
      await verifySameCanvas(page, drillCanvas);
    });
    const edited = await nativeWorld(page);
    expect(edited.header.terrainRevision).toBeGreaterThan(beforeDig.header.terrainRevision);
    await page.reload();
    await continueGame(page);
    const restored = await sameWorld();
    expect(restored.story.worldVehicle).toEqual(parked);
    expect(restored.story.worldAirplane).toEqual(parkedPlane);
    expect(await nativeWorld(page)).toEqual(edited);
    await screenshot("restored-world");
    expect(errors).toEqual([]);
    console.log(
      "PIG_GAME_QA_COMPLETE",
      JSON.stringify({
        seed: restored.seed,
        worldId: restored.worldId,
        terrainRevision: edited.header.terrainRevision,
        claims: edited.claims.length,
        parked,
        parkedPlane,
      }),
    );
  } finally {
    console.log("PIG_GAME_QA_PAGE_ERRORS", JSON.stringify(errors));
    await telemetry.close();
  }
});
