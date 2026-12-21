import { defineConfig } from "@playwright/test";
const rooms = process.env.TEST_ROOMS === "1";
const production = process.env.TEST_PRODUCTION === "1";
const baseURL = "http://127.0.0.1:3197";
export default defineConfig({
  testDir: rooms
    ? "tests/rooms"
    : production
      ? "tests/production"
      : "tests/e2e",
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: rooms
    ? undefined
    : {
        command: production
          ? "npm start -- --hostname 127.0.0.1 --port 3197"
          : "npm run dev -- --port 3197",
        url: baseURL,
        env: {
          ENABLE_LOCAL_FIXTURES: "1",
          ENABLE_LOCAL_ROOMS: production ? "1" : "0",
        },
      },
});
