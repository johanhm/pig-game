import { defineConfig } from "@playwright/test";
import rootConfig from "./playwright.config";

export default defineConfig({
  ...rootConfig,
  use: { ...rootConfig.use, baseURL: "http://127.0.0.1:4173/pig-game/" },
  webServer: {
    command: "npm run preview:pages -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/pig-game/",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
