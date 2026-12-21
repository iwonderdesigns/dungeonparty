import { defineConfig } from "@playwright/test";
const production = process.env.TEST_PRODUCTION === "1";
const baseURL = "http://127.0.0.1:3197";
export default defineConfig({
  testDir: production ? "tests/production" : "tests/e2e",
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: production
      ? "npm start -- --hostname 127.0.0.1 --port 3197"
      : "npm run dev -- --port 3197",
    url: baseURL,
    env: { ENABLE_LOCAL_FIXTURES: "1" },
  },
});
