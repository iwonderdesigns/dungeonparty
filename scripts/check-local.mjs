// CI only. Discover the disposable stack without writing credentials to disk
// or passing the owner connection to the application.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { readFileSync } from "node:fs";
if (process.env.GITHUB_ACTIONS !== "true")
  throw Error("Requires a disposable Actions runner");
const local = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
);
const url = new URL(local.DB_URL);
if (
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/postgres" ||
  url.search ||
  local.API_URL !== "http://127.0.0.1:55321"
)
  throw Error("Expected local Supabase");
const owner = postgres(url.href, { max: 1 });
try {
  const secret = randomBytes(32).toString("hex");
  await owner.unsafe(
    "alter role dungeon_runtime login password '" + secret + "'",
  );
  execFileSync("bun", ["scripts/seed.mjs"], {
    stdio: "inherit",
    env: { ...process.env, MIGRATION_DATABASE_URL: url.href },
  });
  url.username = "dungeon_runtime";
  url.password = secret;
  execFileSync("bun", ["run", "test:rooms"], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: url.href,
      RECOVERY_VERIFIER_KEY: randomBytes(32).toString("hex"),
      REQUIRE_REALTIME: "1",
      TEST_WORKSHOP: "1",
      NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        local.PUBLISHABLE_KEY || local.ANON_KEY,
    },
  });
  await owner.unsafe(readFileSync("tests/rooms/policies.sql", "utf8"));
} finally {
  await owner.end();
}
