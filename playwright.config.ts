import { defineConfig } from "@playwright/test";
const shared = process.env.TEST_SHARED === "1";
const rooms = process.env.TEST_ROOMS === "1";
const production = process.env.TEST_PRODUCTION === "1";
const baseURL = "http://127.0.0.1:3197";
export default defineConfig({
  testDir: shared
    ? "tests/shared"
    : rooms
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
          ? "bun run start --hostname 127.0.0.1 --port 3197"
          : "bun run dev --port 3197",
        url: baseURL,
        env: {
          ENABLE_SHARED_PRACTICE: shared ? "1" : "0",
          ...(shared ? { RECOVERY_VERIFIER_KEY: crypto.randomUUID() } : {}),
          ENABLE_LOCAL_FIXTURES: "1",
          ENABLE_LOCAL_ROOMS: production ? "1" : "0",
        },
      },
});
