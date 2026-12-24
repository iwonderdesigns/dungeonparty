import { createRequire } from "node:module";
import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { Transaction } from "@electric-sql/pglite";
import story from "../../campaigns/bellbringers.json";

export function embeddedEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV &&
    process.env.ENABLE_LOCAL_FIXTURES === "1" &&
    process.env.ENABLE_LOCAL_ROOMS !== "1" &&
    process.env.ENABLE_SHARED_PRACTICE === "1" &&
    (process.env.RECOVERY_VERIFIER_KEY?.length ?? 0) >= 32
  );
}

// Single-process development only. No listening database port or staff access.
async function open() {
  if (!embeddedEnabled()) throw Error();
  const load = createRequire(process.cwd() + "/package.json");
  const { PGlite } = load(
    "@electric-sql/pglite",
  ) as typeof import("@electric-sql/pglite");
  const pg = await PGlite.create(".practice-db");
  await pg.transaction(async (tx) => {
    if (
      !(await tx.query("select 1 from pg_namespace where nspname='dungeon'"))
        .rows.length
    ) {
      await tx.exec(`create role authenticated; create role anon;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql as 'select null::uuid';
 create schema realtime;create table realtime.messages(extension text,topic text);
 create function realtime.topic() returns text language sql as 'select null::text';`);
      for (const file of readdirSync("supabase/migrations")
        .filter((f) => f.endsWith(".sql"))
        .sort())
        await tx.exec(readFileSync("supabase/migrations/" + file, "utf8"));
      await tx.exec(`grant usage on schema auth to dungeon_runtime;grant insert on auth.users to dungeon_runtime;
 insert into dungeon.rule_revisions(version,effective_rules,rule_sources) values('practice-v1','{}','{}');`);
      await tx.query("insert into dungeon.campaigns(slug) values($1)", [
        story.id,
      ]);
      await tx.query(
        "insert into dungeon.campaign_revisions(campaign_id,version,manifest) select id,$1,$2::jsonb from dungeon.campaigns where slug=$3",
        [story.version, JSON.stringify(story), story.id],
      );
      await tx.exec(
        "update dungeon.campaigns c set current_revision=r.id from dungeon.campaign_revisions r where c.id=r.campaign_id",
      );
    }
  });
  await pg.exec("set role dungeon_runtime");
  return pg;
}
const runtime = globalThis as typeof globalThis & {
  sharedPracticeDb?: ReturnType<typeof open>;
};
const dialect = new PgDialect();
function executor(tx: Pick<Transaction, "query">) {
  return {
    async execute(statement: SQL) {
      const { sql, params } = dialect.sqlToQuery(statement);
      return (await tx.query<Record<string, unknown>>(sql, params)).rows;
    },
  };
}
export type Executor = ReturnType<typeof executor>;
async function database() {
  if (!embeddedEnabled()) throw Error();
  return (runtime.sharedPracticeDb ??= open());
}
export const embedded = {
  async execute(statement: SQL) {
    return executor(await database()).execute(statement);
  },
  async transaction<T>(fn: (tx: Executor) => Promise<T>) {
    return (await database()).transaction((tx) => fn(executor(tx)));
  },
};
