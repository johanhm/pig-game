import { materializePlannedFacilities } from "../../src/application/plannedWorldFacilities";
import { farmhouseBlocksStep, farmhouseForTarget } from "../../src/domain/world/farmhouse";
import { orchardAppleId, orchardBlocksStep } from "../../src/domain/activities/orchard";
import { expectHudDisjoint, expectHudTargets } from "./fixtures/hudGeometry";
import { prepareVolvoBoundary } from "./fixtures/volvoBoundary";
import { resolvePlannedWorldLocation } from "../../src/application/plannedOpenWorldView";
import { positionTuple, siteToLocal } from "../../src/domain/world/sitePlanGeometry";
import { aimedCell } from "../../src/rendering/runtime/TerrainExcavationScene";
import { expect, test, type Page } from "@playwright/test";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { TerrainMaterial, type CellCoord } from "../../src/domain/terrain";
import {
  solveVolvoGround,
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
  VOLVO_CLEARANCE_HEIGHT,
} from "../../src/domain/world/volvoSurface";
import {
  avatarStandStatus,
  createTerrainAvatar,
  advanceTerrainAvatar,
} from "../../src/domain/world/terrainCollision";
import {
  MAP_CELL_METRES,
  mapCellAt,
  mapCellKey,
  worldMapKey,
} from "../../src/domain/world/mapDiscovery";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";

async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".terrain-tool-hud")).not.toContainText("Laddar terräng", {
    timeout: 120_000,
  });
}
async function snapshot(page: Page): Promise<ReadyProceduralGame> {
  return page.evaluate(() => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    return JSON.parse(localStorage.getItem(`find-the-onki-v4-checkpoint:${id}`)!);
  });
}
async function nativeWorld(page: Page) {
  return page.evaluate(async () => {
    const worldId = localStorage.getItem("find-the-onki-v4-active-world");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("pig-game-worlds-v4", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(["worlds", "chunks", "resource-claims"], "readonly");
      const get = <T>(r: IDBRequest<T>) =>
        new Promise<T>((res, rej) => {
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      const [header, chunks, claims] = await Promise.all([
        get(tx.objectStore("worlds").get(worldId!)),
        get(tx.objectStore("chunks").index("worldId").getAll(worldId!)),
        get(tx.objectStore("resource-claims").index("worldId").getAll(worldId!)),
      ]);
      return { header, chunks, claims };
    } finally {
      db.close();
    }
  });
}
async function newGame(page: Page, seed = 12345, fullscreen = false) {
  await page.goto("./");
  if (fullscreen) await page.screenshot({ path: "test-results/v4-title.png" });
  let requested = false;
  if (
    fullscreen &&
    (await page.getByRole("button", { name: "Helskärm", exact: true }).isVisible())
  ) {
    await page.getByRole("button", { name: "Helskärm", exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    requested = true;
  }
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  if (fullscreen) await page.screenshot({ path: "test-results/v4-character-selection.png" });
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill(String(seed));
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  await ready(page);
  if (requested) expect(await page.evaluate(() => document.fullscreenElement?.id)).toBe("root");
}
async function continueGame(page: Page) {
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
}

test("actual fresh seeded mountain game boots, walks and reloads one exact native world", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await newGame(page, 12345, true);
  const initial = await snapshot(page);
  expect(initial.status).toBe("ready");
  expect(initial.link.identity.generatorVersion).toBe(4);
  const world = await nativeWorld(page);
  expect(world.header.spec).toEqual(initial.link.identity);
  expect(world.header.sites).toHaveLength(5);
  const before = initial.story.worldPosition!;
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const p = (await snapshot(page)).story.worldPosition!;
          return Math.hypot(p.x - before.x, p.z - before.z);
        },
        { timeout: 60_000 },
      )
      .toBeGreaterThan(1.0);
  } finally {
    await page.keyboard.up("w");
  }
  await expect.poll(async () => (await snapshot(page)).story.worldPosition!.z).not.toBe(before.z);
  const compass = page.locator(".pig-compass");
  // A real canvas drag turns the avatar without sending it to the clicked terrain.
  const beforeBearing = Number(await compass.getAttribute("data-bearing"));
  const beforeOrbit = (await snapshot(page)).story.worldPosition!;
  const bounds = (await page.locator("canvas").boundingBox())!;
  const x = bounds.x + bounds.width * 0.5,
    y = bounds.y + bounds.height * 0.42;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const bearing = Number(await compass.getAttribute("data-bearing"));
      return Math.abs(((bearing - beforeBearing + 540) % 360) - 180);
    })
    .toBeGreaterThan(35);
  const moved = await snapshot(page);
  expect(
    Math.hypot(
      moved.story.worldPosition!.x - beforeOrbit.x,
      moved.story.worldPosition!.z - beforeOrbit.z,
    ),
  ).toBeLessThan(0.8);
  await page.screenshot({ path: "test-results/v4-world-desktop.png" });
  await page.reload();
  await continueGame(page);
  const restored = await snapshot(page);
  expect(restored.worldId).toBe(initial.worldId);
  expect(restored.link).toEqual(initial.link);
  expect(
    Math.hypot(
      restored.story.worldPosition!.x - moved.story.worldPosition!.x,
      restored.story.worldPosition!.z - moved.story.worldPosition!.z,
    ),
  ).toBeLessThan(0.8);
  expect(errors).toEqual([]);
});

test("real game shovel edits the actual native world once and retains the exact terrain and claim after reload", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await newGame(page);
  const initial = await snapshot(page);
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, initial.link.identity)).toBe(true);
  const authority = bound.authority,
    protectedColumns = new Set(bound.plan!.gradeColumns.map((c) => `${c.x},${c.z}`));
  const protectedIds = new Set(
    bound.plan!.gradeColumns.flatMap((c) =>
      [-2, -1, 0, 1, 2].map((dy) => authority.claimId([c.x, c.targetY + dy, c.z])),
    ),
  );
  let spot: null | { x: number; y: number; z: number } = null;
  // Starting-pose fixture only: use a verified natural exposed patch, not a
  // synthetic terrain edit or a privileged tool command. Actual E excavation
  // and native persistence exercise the normal game from this saved pose.
  for (let d = 0; d < 55 && !spot; d++)
    for (let x = -d; x <= d && !spot; x++)
      for (let z = 220 - d; z <= 220 + d && !spot; z++) {
        if (Math.max(Math.abs(x), Math.abs(z - 220)) !== d) continue;
        const y = authority.surfaceHeight(x, z),
          front = authority.surfaceHeight(x, z - 1),
          target: CellCoord = [x, front - 1, z - 1];
        if (
          y !== front ||
          y < 12 ||
          protectedColumns.has(`${x},${z - 1}`) ||
          protectedColumns.has(`${x},${z}`) ||
          authority.sampleBase(target) !== TerrainMaterial.Grass
        )
          continue;
        const pose = [x + 0.5, y + 0.001, z + 0.5] as const;
        if (
          avatarStandStatus(authority.sampleBase, pose) === "safe" &&
          aimedCell(authority.sampleBase, pose, [0, 0, -1], authority, protectedIds, "shovel")
        )
          spot = { x: pose[0], y: pose[1], z: pose[2] };
      }
  expect(spot).not.toBeNull();
  await page.evaluate(
    ({ record, position }) => {
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({ ...record, story: { ...record.story, worldPosition: position } }),
      );
    },
    { record: initial, position: spot! },
  );
  await page.reload();
  await continueGame(page);
  expect((await nativeWorld(page)).claims).toHaveLength(0);
  await page.getByRole("button", { name: "Spade", exact: true }).click();
  await expect(page.getByRole("button", { name: "Gräv", exact: true })).toBeEnabled({
    timeout: 60000,
  });
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await nativeWorld(page)).claims.length, { timeout: 60_000 })
    .toBe(1);
  const after = await nativeWorld(page);
  expect(after.header.terrainRevision).toBe(1);
  expect(after.chunks.length).toBe(1);
  expect(Object.values(after.chunks[0].value.cells)).toContain(TerrainMaterial.Air);
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(after);
  await page.getByRole("button", { name: "Väska", exact: true }).click();
  await expect(page.getByLabel("Jord, samlat antal")).toHaveText("1");
  await page.screenshot({ path: "test-results/v4-material-pouch.png" });
  expect(errors).toEqual([]);
});

test.describe("real mobile", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  test("fullscreen game has no document scroll, touch movement and same canvas pause", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await newGame(page, 20894);
    const geometry = await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!,
        r = canvas.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        innerW: innerWidth,
        innerH: innerHeight,
        scroll: document.documentElement.scrollHeight,
      };
    });
    expect(Math.abs(geometry.width - geometry.innerW)).toBeLessThan(2);
    expect(Math.abs(geometry.height - geometry.innerH)).toBeLessThan(2);
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.innerH + 1);
    await expectHudDisjoint(page, ".pig-location", ".pig-compass");
    await expectHudDisjoint(page, ".pig-objective", ".pig-compass");
    await expectHudDisjoint(page, ".pig-touch-actions", ".pig-hud-bottom-right");
    await expectHudDisjoint(page, ".pig-touch-pad", ".pig-hud-bottom-right");
    await expectHudDisjoint(page, ".pig-hotbar", ".pig-hud-bottom-right");
    await expectHudTargets(page, ".pig-touch-actions button, .pig-hud-bottom-right button");
    // All dynamic farm actions must remain individually usable, including on
    // narrower phones. No fixed-size stack may cover the interaction button.
    await expect(
      page.locator(".pig-hud-bottom-right").getByRole("button", { name: "Gårdsdagbok" }),
    ).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await expectHudDisjoint(page, ".pig-touch-actions", ".pig-hud-bottom-right");
    await expectHudDisjoint(page, ".pig-touch-pad", ".pig-hud-bottom-right");
    await expectHudDisjoint(page, ".pig-hotbar", ".pig-hud-bottom-right");
    await expectHudTargets(page, ".pig-touch-actions button, .pig-hud-bottom-right button");
    await page.setViewportSize({ width: 390, height: 844 });
    const original = await page.locator("canvas").evaluate((el) => {
      el.dataset.testIdentity = "original";
      return el.dataset.testIdentity;
    });
    expect(original).toBe("original");
    const before = (await snapshot(page)).story.worldPosition!;
    // This rotated seed now starts west of the farmhouse doorway. North
    // meets the real wall after 0.73m; take the clear south walkway instead.
    const pad = page.getByRole("button", { name: "Gå ned", exact: true }),
      box = await pad.boundingBox();
    expect(box).not.toBeNull();
    const client = await page.context().newCDPSession(page);
    const point = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    try {
      await expect
        .poll(
          async () => {
            const p = (await snapshot(page)).story.worldPosition!;
            return Math.hypot(p.x - before.x, p.z - before.z);
          },
          { timeout: 60000 },
        )
        .toBeGreaterThan(0.8);
    } finally {
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    // Actual mobile ground tap, not a React handler or directional pad.
    const beforeTap = (await snapshot(page)).story.worldPosition!;
    const surface = page.locator("canvas"),
      surfaceBox = await surface.boundingBox();
    if (!surfaceBox) throw Error("Real terrain canvas has no viewport");
    const touchPoint = { x: surfaceBox.width * 0.52, y: surfaceBox.height * 0.55 };
    expect(
      await surface.evaluate((el, p) => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.left + p.x, r.top + p.y) === el;
      }, touchPoint),
    ).toBe(true);
    await surface.tap({ position: touchPoint });
    await expect
      .poll(
        async () => {
          const p = (await snapshot(page)).story.worldPosition!;
          return Math.hypot(p.x - beforeTap.x, p.z - beforeTap.z);
        },
        { timeout: 30000 },
      )
      .toBeGreaterThan(0.7);
    await page.screenshot({ path: "test-results/v4-world-mobile.png" });
    await page.getByRole("button", { name: "Paus", exact: true }).tap();
    await expect(page.getByRole("dialog", { name: "Paus" })).toBeVisible();
    await page.getByRole("button", { name: "Fortsätt", exact: true }).tap();
    expect(await page.locator("canvas").evaluate((el) => el.dataset.testIdentity)).toBe("original");
    expect(errors).toEqual([]);
  });
});

test("real generated Volvo boards, sweeps actual terrain, exits on safe ground and reloads parked pose", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await newGame(page, 20894);
  const initial = await snapshot(page),
    car = initial.story.worldVehicle!;
  const pos = initial.story.worldPosition!;
  const dx = car.position.x - pos.x,
    dz = car.position.z - pos.z,
    key = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "d" : "a") : dz > 0 ? "s" : "w";
  await page.keyboard.down(key);
  try {
    // Measured vehicle collision now stops the walker before entering its
    // body. The real displayed context, not an impossible center distance,
    // is the correct positive boarding precondition.
    await expect(page.getByRole("button", { name: "Hoppa in i Volvon", exact: true })).toBeVisible({
      timeout: 60000,
    });
  } finally {
    await page.keyboard.up(key);
  }
  // The actual live HUD appears before the periodic pose checkpoint. Wait
  // for the safe standing position to become durable. The new home spawn
  // approaches the side of the car, not necessarily its longest bumper.
  await expect
    .poll(
      async () => {
        const p = (await snapshot(page)).story.worldPosition!;
        return Math.hypot(p.x - car.position.x, p.z - car.position.z);
      },
      { timeout: 20000 },
    )
    .toBeLessThanOrEqual(3.2);
  const atDoor = (await snapshot(page)).story.worldPosition!;
  // The center-distance lower bound assumed a longitudinal approach. Check
  // the actual oriented vehicle envelope and the avatar's 0.28 m radius
  // instead, so standing beside a door is valid but intersecting the body is not.
  const doorDx = atDoor.x - car.position.x,
    doorDz = atDoor.z - car.position.z,
    doorCos = Math.cos(car.rotationY),
    doorSin = Math.sin(car.rotationY),
    doorX = doorDx * doorCos - doorDz * doorSin,
    doorZ = doorDx * doorSin + doorDz * doorCos;
  expect(
    Math.max(Math.abs(doorX) - VOLVO_HALF_WIDTH, Math.abs(doorZ) - VOLVO_HALF_LENGTH),
  ).toBeGreaterThanOrEqual(0.28 - 0.01);
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied, { timeout: 30000 })
    .toBe(true);
  const boarded = (await snapshot(page)).story.worldVehicle!;
  const gearReadout = page.getByLabel("Växel och varvtal");
  await expect(gearReadout).toBeVisible();
  await expect(gearReadout).toContainText("Växel 1");
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  const authority = bound.authority;
  expect(
    solveVolvoGround(
      authority.sampleBase,
      { position: boarded.position, yaw: boarded.rotationY },
      boarded.position.y,
    ),
  ).not.toBeNull();
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const p = (await snapshot(page)).story.worldVehicle!.position;
          return Math.hypot(p.x - boarded.position.x, p.z - boarded.position.z);
        },
        { timeout: 60000 },
      )
      .toBeGreaterThan(1.0);
  } finally {
    await page.keyboard.up("w");
  }
  const driven = (await snapshot(page)).story.worldVehicle!;
  expect(
    solveVolvoGround(
      authority.sampleBase,
      { position: driven.position, yaw: driven.rotationY },
      driven.position.y,
    ),
  ).not.toBeNull();
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied, { timeout: 30000 })
    .toBe(false);
  const parked = await snapshot(page);
  const feet = parked.story.worldPosition!;
  expect(avatarStandStatus(authority.sampleBase, [feet.x, feet.y, feet.z])).toBe("safe");
  await page.reload();
  await continueGame(page);
  expect((await snapshot(page)).story.worldVehicle).toEqual(parked.story.worldVehicle);
  await expect(page.getByRole("button", { name: "Hoppa in i Volvon", exact: true })).toBeVisible();
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied, { timeout: 30000 })
    .toBe(true);
  expect((await snapshot(page)).story.worldVehicle?.position).toEqual(
    parked.story.worldVehicle?.position,
  );
  expect(errors).toEqual([]);
});

test("real generated Volvo boards normally and drives across the actual Solgläntan boundary on the same live Canvas", async ({
  page,
}) => {
  test.setTimeout(180000);
  const testInfo = test.info();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await newGame(page, 12345);
  const initial = await snapshot(page);
  const nativeBefore = await nativeWorld(page);
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, initial.link.identity)).toBe(true);
  expect(nativeBefore.header.sites).toEqual(bound.plan!.savedSites);
  const fixture = prepareVolvoBoundary(bound);
  // Explicit pose-only precondition on the verified generated entrance, with
  // Volvo parked and a safely standing walker. Keep the actual newly created
  // world identity, progress, inventory, terrain and all native rows intact.
  await page.evaluate(
    ({ record, parked, walker }) => {
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({
          ...record,
          story: {
            ...record.story,
            worldPosition: walker,
            worldVehicle: { position: parked.position, rotationY: parked.yaw, occupied: false },
          },
        }),
      );
    },
    { record: initial, parked: fixture.parked, walker: fixture.walker },
  );
  await page.reload();
  await continueGame(page);
  const parked = await snapshot(page);
  expect(parked.worldId).toBe(initial.worldId);
  expect(parked.link).toEqual(initial.link);
  expect(parked.story.worldVehicle?.occupied).toBe(false);
  expect(parked.story.worldVehicle?.position).toEqual(fixture.parked.position);
  expect(parked.story.checkpoint.activeSceneId).toBe("overworld");
  expect(parked.story.detective).toEqual(initial.story.detective);
  expect(await nativeWorld(page)).toEqual(nativeBefore);
  const canvas = await page.locator("canvas").elementHandle();
  expect(
    await canvas!.evaluate((element) => !!(element as HTMLCanvasElement).getContext("webgl2")),
  ).toBe(true);
  await expect(page.getByRole("button", { name: "Hoppa in i Volvon", exact: true })).toBeVisible({
    timeout: 60000,
  });
  // Normal physical boarding, never seed occupied=true in test storage.
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied, { timeout: 30000 })
    .toBe(true);
  const boarded = await snapshot(page);
  expect(boarded.story.checkpoint.activeSceneId).toBe("overworld");
  expect(
    resolvePlannedWorldLocation(bound.plan!, boarded.story.worldVehicle!.position).regionId,
  ).toBeNull();
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const record = await snapshot(page),
            vehicle = record.story.worldVehicle;
          if (!vehicle?.occupied || record.story.checkpoint.activeSceneId !== "solglantan-farm")
            return false;
          const local = siteToLocal(fixture.site.record, positionTuple(vehicle.position));
          return local[2] < fixture.gateZ - 1.0;
        },
        { timeout: 60000 },
      )
      .toBe(true);
  } finally {
    await page.keyboard.up("w");
  }
  const driven = await snapshot(page),
    vehicle = driven.story.worldVehicle!;
  expect(driven.worldId).toBe(initial.worldId);
  expect(driven.link).toEqual(initial.link);
  expect(vehicle.occupied).toBe(true);
  expect(resolvePlannedWorldLocation(bound.plan!, vehicle.position).regionId).toBe("solglantan");
  expect(driven.story.checkpoint.screen).toBe("farm");
  expect(driven.story.detective).toEqual(initial.story.detective);
  expect(
    solveVolvoGround(
      bound.authority.sampleBase,
      { position: vehicle.position, yaw: vehicle.rotationY },
      vehicle.position.y,
      fixture.obstacles,
    ),
  ).not.toBeNull();
  expect(
    await canvas!.evaluate((element) => {
      const gl = (element as HTMLCanvasElement).getContext("webgl2");
      return element === document.querySelector("canvas") && !!gl && !gl.isContextLost();
    }),
  ).toBe(true);
  expect(await nativeWorld(page)).toEqual(nativeBefore);
  await page.screenshot({ path: testInfo.outputPath("actual-volvo-boundary.png") });
  await testInfo.attach("verified boundary", {
    body: JSON.stringify(
      {
        seed: initial.seed,
        site: fixture.site.record,
        start: fixture.parked.position,
        walker: fixture.walker,
        boarded: boarded.story.worldVehicle,
        inside: vehicle,
        checkpoint: driven.story.checkpoint,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
  expect(errors).toEqual([]);
});

test("real map accepts world motion, true heading, safe public selection, touch pan and exact checkpoint restore", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await newGame(page, 12345);
  await expect
    .poll(async () => (await snapshot(page)).map.discovery.surfaceOrder.length, { timeout: 60000 })
    .toBeGreaterThan(0);
  const before = await snapshot(page),
    original = before.story.worldPosition!;
  const identity = worldMapKey(before.worldId, before.link.identity);
  expect(before.map.worldKey).toBe(identity);
  expect(before.map.discovery.worldKey).toBe(identity);
  expect(before.map.selectedId).toBeNull();
  const bound = createNewComposedTerrain(before.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, before.link.identity)).toBe(true);
  const canvas = (await page.locator("canvas").elementHandle())!;
  const compass = page.locator(".pig-compass");
  // Choose a natural cardinal direction away from the actual parked Volvo.
  // Its measured rotated AABB is the same conservative cell obstacle used
  // by the runtime. A raw-terrain-only oracle initially walked into the car
  // (correctly refused after 0.667m). Nothing here changes the saved pose.
  const car = before.story.worldVehicle!;
  expect(car.occupied).toBe(false);
  const c = Math.abs(Math.cos(car.rotationY)),
    s = Math.abs(Math.sin(car.rotationY)),
    hx = VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s,
    hz = VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s;
  const min = [car.position.x - hx, car.position.y, car.position.z - hz],
    max = [car.position.x + hx, car.position.y + VOLVO_CLEARANCE_HEIGHT, car.position.z + hz];
  const routeRead = (cell: CellCoord) => {
    const raw = bound.authority.sampleBase(cell);
    return raw === TerrainMaterial.Air &&
      cell.every((n, i) => n < max[i] - 1e-8 && n + 1 > min[i] + 1e-8)
      ? TerrainMaterial.Stone
      : raw;
  };
  // Spawn now belongs to the home farm, not the old village hub entrance.
  // The actual continuous building/plant collision must participate in this
  // route decision too; the raw terrain alone falsely approves the east wall.
  const facilities = materializePlannedFacilities(bound.plan!);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((t) => t.id === "squeaky-drawer"),
  );
  const orchard = facilities.activities.targets.find((t) => t.id === orchardAppleId);
  const feetPoint = (feet: readonly [number, number, number]) => ({
    x: feet[0],
    y: feet[1],
    z: feet[2],
  });
  const dx = original.x - car.position.x,
    dz = original.z - car.position.z;
  const directions = [
    { key: "w", x: 0, z: -1, bearing: 0 },
    { key: "s", x: 0, z: 1, bearing: 180 },
    { key: "a", x: -1, z: 0, bearing: 270 },
    { key: "d", x: 1, z: 0, bearing: 90 },
  ].sort((a, b) => b.x * dx + b.z * dz - (a.x * dx + a.z * dz));
  const route = directions.find((direction) => {
    let avatar = createTerrainAvatar([original.x, original.y, original.z]);
    const known = new Set(before.map.discovery.surfaceOrder);
    let newCell = false;
    for (let i = 0; i < 180; i++) {
      const next = advanceTerrainAvatar(
        routeRead,
        avatar,
        { x: direction.x, z: direction.z, jump: false },
        1 / 60,
      ).avatar;
      if (
        !farmhouseBlocksStep(house, feetPoint(avatar.feet), feetPoint(next.feet)) &&
        !orchardBlocksStep(orchard, feetPoint(avatar.feet), feetPoint(next.feet))
      )
        avatar = next;
      if (!known.has(mapCellKey(...mapCellAt({ x: avatar.feet[0], z: avatar.feet[2] }))))
        newCell = true;
    }
    return newCell && Math.hypot(avatar.feet[0] - original.x, avatar.feet[2] - original.z) > 4;
  });
  expect(route).toBeDefined();
  if (!route) throw Error("No genuine starter walking direction to another survey cell");
  await page.keyboard.down(route.key);
  try {
    await expect
      .poll(
        async () => {
          const p = await snapshot(page);
          return (
            p.map.discovery.surfaceOrder.length > before.map.discovery.surfaceOrder.length &&
            Math.hypot(
              p.story.worldPosition!.x - original.x,
              p.story.worldPosition!.z - original.z,
            ) > 3
          );
        },
        { timeout: 60000 },
      )
      .toBe(true);
  } finally {
    await page.keyboard.up(route.key);
  }
  await expect
    .poll(
      async () => {
        const heading = Number(await compass.getAttribute("data-bearing"));
        return Math.abs(((heading - route.bearing + 540) % 360) - 180);
      },
      { timeout: 15000 },
    )
    .toBeLessThan(5);
  const moved = await snapshot(page),
    actual = moved.story.worldPosition!;
  expect((actual.x - original.x) * route.x + (actual.z - original.z) * route.z).toBeGreaterThan(3);
  const memory = moved.map.discovery;
  expect(memory.surfaceOrder.length).toBeGreaterThan(before.map.discovery.surfaceOrder.length);
  expect(memory.surfaceOrder.length).toBeLessThanOrEqual(10);
  const [startX, startZ] = mapCellAt(original),
    [endX, endZ] = mapCellAt(actual);
  for (const key of memory.surfaceOrder) {
    const cell = memory.surfaceCells[key];
    expect(cell.x).toBeGreaterThanOrEqual(Math.min(startX, endX) - 1);
    expect(cell.x).toBeLessThanOrEqual(Math.max(startX, endX) + 1);
    expect(cell.z).toBeGreaterThanOrEqual(Math.min(startZ, endZ) - 1);
    expect(cell.z).toBeLessThanOrEqual(Math.max(startZ, endZ) + 1);
  }
  expect(memory.caves).toEqual([]);
  for (const id of memory.roadOrder) {
    const cell = memory.surfaceCells[id.slice(id.lastIndexOf("@") + 1)];
    expect(cell).toBeDefined();
    const segment = memory.roads[id];
    for (const point of [segment.from, segment.to]) {
      expect(point.x).toBeGreaterThanOrEqual(cell.x * MAP_CELL_METRES - 1e-6);
      expect(point.x).toBeLessThanOrEqual((cell.x + 1) * MAP_CELL_METRES + 1e-6);
      expect(point.z).toBeGreaterThanOrEqual(cell.z * MAP_CELL_METRES - 1e-6);
      expect(point.z).toBeLessThanOrEqual((cell.z + 1) * MAP_CELL_METRES + 1e-6);
    }
  }
  await page.screenshot({ path: "test-results/v4-map-world-hud.png" });
  const mapButton = page.getByRole("button", { name: "Öppna karta" });
  await mapButton.click();
  const modal = page.getByRole("dialog", { name: "Karta" });
  await expect(modal).toBeVisible();
  const viewport = modal.getByRole("region", { name: /Kartyta/ });
  await expect(viewport).toBeVisible();
  await expect(modal.getByRole("button", { name: "Markera Solgläntan" })).toBeVisible();
  await expect(
    modal.getByRole("button", { name: "Markera Äppelgläntans gård", exact: true }),
  ).toBeVisible();
  await expect(
    modal.getByRole("button", { name: "Markera Äppelgläntans djurhage", exact: true }),
  ).toBeVisible();
  for (const hidden of ["Tulpanfarmen", "Kvällsviken", "Granbacka"])
    await expect(modal.getByRole("button", { name: `Markera ${hidden}` })).toHaveCount(0);
  await expect(modal.getByRole("button", { name: "Grottan" })).toHaveCount(0);
  await expect(modal.getByText("Färska hovspår", { exact: true })).toHaveCount(0);
  const frozen = await snapshot(page);
  const center = await viewport.getAttribute("data-map-center"),
    span = Number(await viewport.getAttribute("data-map-span"));
  await viewport.focus();
  await page.keyboard.press("ArrowRight");
  await expect(viewport).not.toHaveAttribute("data-map-center", center!);
  await modal.getByRole("button", { name: "Förstora karta" }).click();
  expect(Number(await viewport.getAttribute("data-map-span"))).toBeLessThan(span);
  await viewport.focus();
  await page.keyboard.press("Home");
  await expect(viewport).toHaveAttribute("data-map-center", center!);
  await page.screenshot({ path: "test-results/v4-map-desktop.png" });
  // Same actual App/terrain, narrow viewport and real Chromium native touch
  // events. No second world/test fixture, CSS-only synthetic input or sleep.
  await page.setViewportSize({ width: 390, height: 844 });
  await viewport.scrollIntoViewIfNeeded();
  const box = await viewport.boundingBox();
  if (!box) throw Error("No actual touch map surface");
  const client = await page.context().newCDPSession(page),
    x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.52;
  const touchCenter = await viewport.getAttribute("data-map-center");
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  });
  try {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x - 45, y: y + 30, id: 1 }],
    });
  } finally {
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
  }
  await expect(viewport).not.toHaveAttribute("data-map-center", touchCenter!);
  await expect(viewport).toHaveAttribute("data-dragging", "false");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        document.body.scrollHeight <= innerHeight + 1 &&
        document.body.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/v4-map-touch-narrow.png" });
  await page.setViewportSize({ width: 1200, height: 900 });
  await modal.getByRole("button", { name: "Markera Solgläntan" }).click();
  await expect.poll(async () => (await snapshot(page)).map.selectedId).toBe("map.site.solglantan");
  await expect(modal).toContainText("Markerad: Solgläntan");
  await page.keyboard.down(route.key);
  // Intentional observation window: holding world input while the real map
  // modal owns it for multiple frame/pose periods must not move or discover.
  await page.waitForTimeout(1000);
  await page.keyboard.up(route.key);
  const selected = await snapshot(page);
  expect(selected.story.worldPosition).toEqual(frozen.story.worldPosition);
  expect(selected.story.worldVehicle).toEqual(frozen.story.worldVehicle);
  expect(selected.story.detective).toEqual(frozen.story.detective);
  expect(selected.map.discovery.surfaceOrder).toEqual(frozen.map.discovery.surfaceOrder);
  await page.screenshot({ path: "test-results/v4-map-selected.png" });
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(mapButton).toBeFocused();
  expect(
    await canvas.evaluate(
      (el) =>
        el === document.querySelector("canvas") && !!(el as HTMLCanvasElement).getContext("webgl2"),
    ),
  ).toBe(true);
  await page.reload();
  await continueGame(page);
  await expect.poll(async () => (await snapshot(page)).map.selectedId).toBe("map.site.solglantan");
  const restored = await snapshot(page);
  expect(restored.worldId).toBe(before.worldId);
  expect(restored.link).toEqual(before.link);
  expect(restored.map.worldKey).toBe(identity);
  for (const key of [
    "surfaceOrder",
    "surfaceCells",
    "roadOrder",
    "roads",
    "tracks",
    "caves",
    "sites",
    "truncated",
  ] as const)
    expect(restored.map.discovery[key]).toEqual(selected.map.discovery[key]);
  expect(restored.story.worldPosition).toEqual(selected.story.worldPosition);
  await page.getByRole("button", { name: "Öppna karta" }).click();
  await expect(page.getByRole("dialog", { name: "Karta" })).toContainText("Markerad: Solgläntan");
  expect(errors).toEqual([]);
});
