import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import { parseCampaign } from "../../engine/content";
import { preset, simulate } from "./practice";

const change = { requestId: z.uuid(), expected: z.uuid().nullable() };
export const staffCommand = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("list") }),
  z.strictObject({
    type: z.literal("draft"),
    requestId: z.uuid(),
    kind: z.enum(["campaign", "preset"]),
    document: z.unknown(),
  }),
  z.strictObject({
    type: z.literal("publish"),
    ...change,
    campaign: z.uuid(),
    preset: z.uuid(),
  }),
  z.strictObject({ type: z.literal("restore"), ...change, release: z.uuid() }),
]);
type Command = z.infer<typeof staffCommand>;
export class PublishingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function conflict(): never {
  throw new PublishingError(
    409,
    "Version or selection changed. Refresh and check the current release.",
  );
}
function deny(): never {
  throw new PublishingError(403, "Staff permission required.");
}
export function validateDraft(kind: "campaign" | "preset", raw: unknown) {
  try {
    if (kind === "preset") return preset.parse(raw);
    const pkg = parseCampaign(raw);
    z.string()
      .regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,63}$/)
      .parse(pkg.version);
    return pkg;
  } catch (e) {
    const path = e instanceof z.ZodError ? e.issues[0].path.join(".") : "";
    throw new PublishingError(
      422,
      path
        ? "Check " + path
        : "Invalid document. Check version, scene links and declared references.",
    );
  }
}
export async function staff(db: PostgresJsDatabase, user: string, c: Command) {
  return db.transaction(async (tx) => {
    const roles = (
      await tx.execute(
        sql`select role from dungeon.staff_roles where user_id=${user} and active`,
      )
    ).map((r) => String(r.role));
    if (!roles.length) deny();
    if (c.type === "list") {
      const drafts =
        await tx.execute(sql`select id,kind,document->>'id' as slug,document->>'title' as title,document->>'version' as version,
 document->>'minimumGuests' as minimum from dungeon.drafts order by created_at desc`);
      const releases =
        await tx.execute(sql`select l.id,c.slug,r.version,p.version as preset,c.current_release=l.id as current
 from dungeon.releases l join dungeon.campaigns c on c.id=l.campaign_id
 join dungeon.campaign_revisions r on r.id=l.revision join dungeon.rule_revisions p on p.id=l.rules order by l.created_at desc`);
      return { roles, drafts, releases };
    }
    if (c.type === "draft") {
      if (!roles.includes(c.kind === "campaign" ? "author" : "designer"))
        deny();
      const doc = validateDraft(c.kind, c.document);
      const json = JSON.stringify(doc);
      await tx.execute(
        sql`insert into dungeon.drafts(id,owner_id,kind,document) values(${c.requestId},${user},${c.kind},${json}::jsonb) on conflict do nothing`,
      );
      const [saved] = await tx.execute(
        sql`select id from dungeon.drafts where id=${c.requestId} and owner_id=${user} and kind=${c.kind} and document=${json}::jsonb`,
      );
      if (!saved) conflict();
      return {
        id: saved.id,
        simulation: "scenes" in doc ? simulate(doc) : undefined,
      };
    }
    if (!roles.includes("publisher")) deny();
    let slug: string, revision: string, rules: string;
    if (c.type === "publish") {
      const [pair] =
        await tx.execute(sql`select a.document as campaign,b.document as preset from dungeon.drafts a,dungeon.drafts b
 where a.id=${c.campaign} and a.kind='campaign' and b.id=${c.preset} and b.kind='preset'`);
      if (!pair) conflict();
      const pkg = parseCampaign(pair.campaign);
      const rule = preset.parse(pair.preset);
      slug = pkg.id;
      await tx.execute(
        sql`insert into dungeon.campaigns(slug) values(${slug}) on conflict do nothing`,
      );
      const json = JSON.stringify(pkg);
      const values = JSON.stringify({ minimumGuests: rule.minimumGuests });
      await tx.execute(sql`insert into dungeon.campaign_revisions(campaign_id,version,manifest)
 select id,${pkg.version},${json}::jsonb from dungeon.campaigns where slug=${slug} on conflict do nothing`);
      await tx.execute(sql`insert into dungeon.rule_revisions(version,effective_rules,rule_sources)
 values(${rule.version},${values}::jsonb,jsonb_build_object('minimumGuests',${rule.version}::text)) on conflict do nothing`);
      const [match] =
        await tx.execute(sql`select r.id,p.id as rules from dungeon.campaign_revisions r join dungeon.campaigns c on c.id=r.campaign_id
 cross join dungeon.rule_revisions p where c.slug=${slug} and r.version=${pkg.version} and r.manifest=${json}::jsonb
 and p.version=${rule.version} and p.effective_rules=${values}::jsonb`);
      if (!match) conflict();
      revision = String(match.id);
      rules = String(match.rules);
    } else {
      const [old] = await tx.execute(
        sql`select c.slug,l.revision,l.rules from dungeon.releases l join dungeon.campaigns c on c.id=l.campaign_id where l.id=${c.release}`,
      );
      if (!old) conflict();
      slug = String(old.slug);
      revision = String(old.revision);
      rules = String(old.rules);
    }
    const [head] = await tx.execute(
      sql`select id,current_release,current_revision from dungeon.campaigns where slug=${slug} for update`,
    );
    const restored = c.type === "restore" ? c.release : null;
    const [prior] =
      await tx.execute(sql`select id from dungeon.releases where id=${c.requestId} and actor=${user} and revision=${revision} and rules=${rules}
 and restored_from is not distinct from ${restored}::uuid and previous is not distinct from ${c.expected}::uuid`);
    if (prior) return { id: prior.id };
    if (head.current_release !== c.expected) conflict();
    // Capture the pre-authoring seed so it too can be restored.
    if (!head.current_release && head.current_revision) {
      await tx.execute(sql`insert into dungeon.releases(id,actor,campaign_id,revision,rules)
 select gen_random_uuid(),${user},${head.id},${head.current_revision},id from dungeon.rule_revisions where version='practice-v1'`);
    }
    const [release] =
      await tx.execute(sql`insert into dungeon.releases(id,actor,campaign_id,revision,rules,previous,restored_from)
 values(${c.requestId},${user},${head.id},${revision},${rules},${c.expected},${restored}) on conflict do nothing returning id`);
    if (!release) conflict();
    await tx.execute(
      sql`update dungeon.campaigns set current_revision=${revision},current_release=${c.requestId} where id=${head.id}`,
    );
    return { id: release.id };
  });
}
