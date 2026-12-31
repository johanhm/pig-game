import { expect, type Page } from "@playwright/test";
/** Live DOM geometry, not a screenshot or mocked CSS metric. Wait for the
 * mounted game HUD, then require independent visible rectangles and native
 * hit-testing at the target center and both interior corners. */
export async function expectHudDisjoint(page: Page, first: string, second: string) {
  await expect(page.locator(first)).toBeVisible();
  await expect(page.locator(second)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        ([a, b]) => {
          const x = document.querySelector(a)?.getBoundingClientRect();
          const y = document.querySelector(b)?.getBoundingClientRect();
          if (!x || !y) return false;
          return (
            Math.min(x.right, y.right) - Math.max(x.left, y.left) <= 1 ||
            Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) <= 1
          );
        },
        [first, second],
      ),
    )
    .toBe(true);
}
export async function expectHudTargets(page: Page, selector: string) {
  await expect(page.locator(selector).first()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate((query) => {
        const buttons = [...document.querySelectorAll(query)].filter(
          (el) => el.getClientRects().length,
        );
        return (
          buttons.length > 0 &&
          buttons.every((el) => {
            const box = el.getBoundingClientRect();
            return (
              box.width >= 43.9 &&
              box.height >= 43.9 &&
              [
                [0.2, 0.2],
                [0.5, 0.5],
                [0.8, 0.8],
              ].every(([x, y]) =>
                el.contains(
                  document.elementFromPoint(box.left + box.width * x, box.top + box.height * y),
                ),
              )
            );
          })
        );
      }, selector),
    )
    .toBe(true);
}
