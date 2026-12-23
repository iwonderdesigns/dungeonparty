import story from "../campaigns/bellbringers.json" with { type: "json" };
import postgres from "postgres";
import tower from "../plans/architecture/examples/copperbell.json" with { type: "json" };
import train from "../plans/architecture/examples/midnight-express.json" with { type: "json" };

const url = new URL(process.env.MIGRATION_DATABASE_URL);
if (
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/postgres" ||
  url.search ||
  process.env.VERCEL
)
  throw Error("Use a disposable local Supabase database");
const sql = postgres(url.href, { max: 1, prepare: false });
try {
  await sql.begin(async (tx) => {
    await tx`insert into dungeon.rule_revisions(version,effective_rules,rule_sources)
      values ('practice-v1','{}','{}') on conflict do nothing`;
    for (const pkg of [story, tower, train]) {
      await tx`insert into dungeon.campaigns(slug) values (${pkg.id}) on conflict do nothing`;
      await tx`insert into dungeon.campaign_revisions(campaign_id,version,manifest)
        select id,${pkg.version},${tx.json(pkg)} from dungeon.campaigns where slug=${pkg.id}
        on conflict do nothing`;
      await tx`update dungeon.campaigns c set current_revision=r.id from dungeon.campaign_revisions r
        where c.slug=${pkg.id} and c.id=r.campaign_id and r.version=${pkg.version} and c.current_revision is null`;
    }
  });
} finally {
  await sql.end();
}
