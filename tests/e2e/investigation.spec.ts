import { test, expect } from "@playwright/test";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
const bundle = new Map<string, { body: string | Uint8Array; contentType: string }>();
test.beforeAll(async () => {
  const results = await build({
    configFile: false,
    plugins: [react()],
    base: "/__investigation/",
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve("tests/e2e/fixtures/investigation.html") },
    },
  });
  for (const output of Array.isArray(results) ? results : [results])
    if ("output" in output)
      for (const item of output.output) {
        const type = item.fileName.endsWith(".html")
          ? "text/html"
          : item.fileName.endsWith(".css")
            ? "text/css"
            : "application/javascript";
        if (item.type === "chunk")
          bundle.set(item.fileName, { body: item.code, contentType: type });
        else
          bundle.set(item.fileName, {
            body: typeof item.source === "string" ? item.source : new Uint8Array(item.source),
            contentType: type,
          });
      }
  if (![...bundle.keys()].some((key) => key.endsWith("investigation.html")))
    throw Error("Missing investigation fixture HTML");
});

async function openFixture(page: import("@playwright/test").Page) {
  await page.route("**/__investigation/**", (route) => {
    const key = new URL(route.request().url()).pathname.slice("/__investigation/".length),
      asset = bundle.get(key);
    if (!asset && /^portraits\/[a-z0-9-]+\.svg$/.test(key))
      return route.fulfill({ path: resolve("public", key), contentType: "image/svg+xml" });
    if (!asset) return route.fulfill({ status: 404, body: "missing fixture asset " + key });
    return route.fulfill({
      contentType: asset.contentType,
      body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
    });
  });
  await page.goto(
    "/__investigation/" + [...bundle.keys()].find((k) => k.endsWith("investigation.html"))!,
  );
}

test("real campaign evidence interview and fair deduction in themed notebook", async ({
  browser,
}, info) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openFixture(page);
  // The actual compact HUD exposes optional conversations through the
  // secondary activities disclosure, not a permanent quick-action button.
  const more = page.getByRole("button", { name: "Fler aktiviteter" });
  const talk = page.getByRole("button", { name: "Prata med Märta" });
  await expect(talk).toHaveCount(0);
  await more.tap();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await talk.tap();
  await expect(page.getByRole("dialog", { name: "Samtal med Märta Mjölk" })).toBeVisible();
  await page.locator('[data-interview-id="ask-sol-echo"]').tap();
  await expect(page.getByRole("region", { name: "Vad som sagts" })).toContainText(
    "Ljudet slog tillbaka kort och hårt",
  );
  await page.screenshot({ path: info.outputPath("interview-mobile.png") });
  await page.getByRole("button", { name: "Stäng" }).tap();
  await expect(page.getByTestId("real-progress")).toHaveText("0|3");
  await page.getByRole("button", { name: "Anteckningsbok" }).tap();
  const dialog = page.getByRole("dialog", { name: "Anteckningsbok" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Äppelbit" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Tulpanmärke 1" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("evidence-mobile.png") });
  await dialog.getByRole("button", { name: "Uppdrag", exact: true }).tap();
  await expect(dialog.getByRole("progressbar", { name: "Lösta delutredningar" })).toHaveAttribute(
    "value",
    "0",
  );
  await dialog.getByRole("button", { name: "Hypotes", exact: true }).tap();
  await dialog.getByRole("radio", { name: "Röda lagården" }).check();
  await dialog.getByRole("button", { name: "Pröva hela hypotesen" }).tap();
  await expect(dialog.getByRole("alert")).toContainText("Pröva en annan slutsats");
  await expect(page.getByTestId("real-progress")).toHaveText("0|3");
  await dialog.getByRole("radio", { name: "Äppelkällaren" }).check();
  await dialog.getByRole("button", { name: "Pröva hela hypotesen" }).tap();
  await expect(dialog.getByRole("alert")).toContainText("Fler belägg behövs");
  await dialog.getByRole("checkbox", { name: /Äppelbit/ }).check();
  await dialog.getByRole("checkbox", { name: /Färska hovspår/ }).check();
  await expect(dialog.getByText("2 belägg valda")).toBeVisible();
  await page.screenshot({ path: info.outputPath("deduction-mobile.png") });
  await expect(dialog.getByRole("button", { name: "Stäng" })).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "Pröva hela hypotesen" }).tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("real-progress")).toHaveText(/^1\|/);
  await page.getByRole("button", { name: "Anteckningsbok" }).tap();
  await expect(page.getByRole("heading", { name: /Kvällsviken/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(errors).toEqual([]);
  await ctx.close();
});
test("themed notebook bounded panel, focus return and current proof visible at desktop", async ({
  page,
}, info) => {
  await openFixture(page);
  const button = page.getByRole("button", { name: "Anteckningsbok" });
  await button.click();
  const dialog = page.getByRole("dialog", { name: "Anteckningsbok" });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: info.outputPath("notebook-desktop.png") });
  await dialog.getByRole("button", { name: "Hypotes", exact: true }).click();
  await dialog.getByRole("radio", { name: "Äppelkällaren" }).check();
  await dialog.getByRole("checkbox", { name: /Äppelbit/ }).check();
  await expect(dialog.getByText("1 belägg valda")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
});
