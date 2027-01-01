#!/usr/bin/env bash
# Playwright browser files may be cached; Ubuntu runner libraries are not.
# Use the pinned Playwright CLI, probe the real browser and only touch apt
# if Chromium reports missing shared libraries. All attempts are bounded.
set -euo pipefail

timeout --kill-after=10s 120s ./node_modules/.bin/playwright install chromium

probe() {
  timeout --kill-after=5s 20s node --input-type=module <<'JS'
import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  headless: true,
  timeout: 10_000,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.goto("data:text/html,<title>Chromium ready</title>", { timeout: 5_000 });
  if (await page.title() !== "Chromium ready") throw new Error("Chromium page probe failed");
  console.log("Pinned Chromium launched and rendered a page.");
} finally {
  await browser.close();
}
JS
}

if output="$(probe 2>&1)"; then
  printf '%s\n' "$output"
else
  status=$?
  printf '%s\n' "$output" >&2
  # Playwright's own Linux dependency diagnostic and the dynamic linker's
  # explicit shared-library diagnostic are the only reasons to invoke apt.
  if ! grep -Eiq 'Host system is missing dependencies to run browsers|error while loading shared libraries|Missing libraries:' <<<"$output"; then
    exit "$status"
  fi
  echo "Chromium reports missing OS libraries; installing required dependencies."
  timeout --kill-after=10s 120s ./node_modules/.bin/playwright install-deps chromium
  probe
fi
