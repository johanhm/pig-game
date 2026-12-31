import { expect, test } from "@playwright/test";

const playable = ["johan", "jennie", "hamna", "henny", "stella", "ture"];
const witnesses = [
  "marta-mjolk",
  "rune-rafsa",
  "kim-kiosk",
  "berta-brygga",
  "stig-staket",
  "lollo-lanterna",
  "ulla-ugn",
  "per-pall",
  "signe-signal",
];

test("all playable and witness portraits load and decode below the deployment base", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr", exact: true }).click();
  const characterPicker = page.getByRole("group", { name: "Spelbara figurer" });
  await expect(page.getByRole("heading", { name: "Välj figur", exact: true })).toBeVisible();
  const cards = characterPicker.locator("img.character-art");
  await expect(cards).toHaveCount(playable.length);
  await expect
    .poll(async () =>
      cards.evaluateAll((images) =>
        images.every(
          (image) =>
            image instanceof HTMLImageElement &&
            image.complete &&
            image.naturalWidth >= 300 &&
            image.naturalHeight >= 300,
        ),
      ),
    )
    .toBe(true);

  const cardSources = await cards.evaluateAll((images) =>
    images.map((image) => (image as HTMLImageElement).src),
  );
  const expectedCardSources = await page.evaluate(
    (ids) => ids.map((id) => new URL(`portraits/${id}-player.webp`, document.baseURI).href),
    playable,
  );
  expect(cardSources).toEqual(expectedCardSources);
  const selected = characterPicker.getByRole("button", { name: /Hamna/i });
  await selected.click();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Nästa", exact: true })).toBeEnabled();

  const paths = [
    ...playable.map((id) => `portraits/${id}-player.webp`),
    ...witnesses.map((id) => `portraits/${id}.png`),
    "portraits/onki.webp",
  ];
  const decoded = await page.evaluate(
    async (assetPaths) =>
      Promise.all(
        assetPaths.map(async (path) => {
          const image = new Image();
          image.src = new URL(path, document.baseURI).href;
          await image.decode();
          return { width: image.naturalWidth, height: image.naturalHeight, source: image.src };
        }),
      ),
    paths,
  );
  expect(decoded).toHaveLength(16);
  expect(new Set(decoded.map((image) => image.source)).size).toBe(16);
  for (const image of decoded) {
    expect(image.width).toBeGreaterThanOrEqual(300);
    expect(image.height).toBeGreaterThanOrEqual(300);
  }
});
