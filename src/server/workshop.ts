import type { SupabaseClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { draft, type Draft } from "../contracts/adventure";
import { command } from "../contracts/game";
import { db, Denied } from "./rooms";
import { compile } from "./compile";
import { Rehearsal } from "./local";
import { simulate } from "./publishing/practice";
import { reply } from "./player-api";
const sessions = new Map<string, Rehearsal>();
const request = z.strictObject({
  op: z.enum([
    "list",
    "get",
    "create",
    "save",
    "archive",
    "check",
    "preview",
    "host",
    "play",
  ]),
  id: z.uuid().optional(),
  revision: z.int().positive().optional(),
  draft: draft.optional(),
  tab: z.uuid().optional(),
  body: z.unknown().optional(),
});
// MCP supplies a UUID for safe retries. Never overwrite a draft on replay.
export async function createWorkshopDraft(
  owner: string,
  doc: Draft,
  requestId: string = crypto.randomUUID(),
) {
  const [created] = await db()
    .execute(sql`insert into dungeon.adventures(id,owner_id,draft)
    values(${requestId},${owner},${JSON.stringify(doc)}::jsonb)
    on conflict(id) do nothing returning id, revision, draft->>'entry' as entry`);
  if (created) return created;
  const [existing] = await db()
    .execute(sql`select id, revision, draft->>'entry' as entry
    from dungeon.adventures where id=${requestId} and owner_id=${owner} and not archived`);
  if (!existing) throw new Denied(409);
  return existing;
}

export async function workshop(
  owner: string,
  raw: unknown,
  subject?: string,
  client?: SupabaseClient,
) {
  const parsed = request.safeParse(raw);
  if (!parsed.success) throw new Denied(400);
  const { op, id, revision, draft: doc, body, tab } = parsed.data;
  const store = db();
  if (op === "list")
    return reply(
      await store.execute(
        sql`select id,revision,updated,draft->>'title' as title,jsonb_array_length(draft->'scenes') as count from dungeon.adventures where owner_id=${owner} and not archived order by updated desc`,
      ),
    );
  if (op === "create" && doc) {
    const saved = await createWorkshopDraft(owner, doc);
    return reply({ id: saved.id });
  }
  if (!id) throw new Denied(400);
  const where = sql`owner_id=${owner} and id=${id} and not archived`;
  if (op === "archive" || op === "save") {
    if (!revision || (op === "save" && !doc)) throw new Denied(400);
    const [saved] = await store.execute(
      sql`update dungeon.adventures set ${op === "archive" ? sql`archived=true` : sql`draft=${JSON.stringify(doc)}::jsonb`},revision=revision+1,updated=now() where ${where} and revision=${revision} returning revision`,
    );
    if (!saved) throw new Denied(409);
    return reply(saved);
  }
  const [row] = await store.execute(
    sql`select draft,revision from dungeon.adventures where ${where}`,
  );
  if (!row) throw new Denied(404);
  if (op === "get") return reply({ ...row, draft: draft.parse(row.draft) });
  if (row.revision !== revision) throw new Denied(409);
  let pkg;
  try {
    pkg = compile(
      draft.parse(row.draft),
      id,
      revision!,
      op === "preview" || op === "play" ? "rehearsal" : "publish",
    );
  } catch (e) {
    const issue = e instanceof z.ZodError ? e.issues[0] : null;
    return reply(
      {
        message: issue
          ? issue.path.join(".") + " · " + issue.message
          : (e as Error).message,
      },
      422,
    );
  }
  if (op === "check" || op === "preview") return reply({ valid: true });
  if (op === "host" && subject) {
    const doc = draft.parse(row.draft);
    let atlas: Awaited<ReturnType<typeof import("./fog-image").pinAtlas>>;
    if (doc.regions?.length) {
      const { pinAtlas } = await import("./fog-image");
      try {
        atlas = await pinAtlas(doc, owner, client);
      } catch {
        return reply(
          {
            message:
              "Cannot prepare the map. Check the background and try again.",
          },
          422,
        );
      }
    }
    const assets = new Set<string>(Object.values(pkg.itemImages ?? {}));
    for (const scene of pkg.scenes) {
      if (scene.image) assets.add(scene.image);
      for (const piece of scene.sceneMap?.pieces ?? [])
        if (piece.image) assets.add(piece.image);
      for (const action of scene.actions) {
        if (action.failureImage) assets.add(action.failureImage);
        if (action.beforeImage) assets.add(action.beforeImage);
        if (action.successImage) assets.add(action.successImage);
      }
    }
    let images = new Map<string, string>();
    if (assets.size) {
      const cached =
        await store.execute(sql`select i.asset from dungeon.revision_images i
        join dungeon.campaign_revisions r on i.revision=r.id join dungeon.campaigns c on c.id=r.campaign_id
        where c.slug=${"private:" + id} and r.version=${pkg.version}`);
      for (const row of cached) assets.delete(String(row.asset));
      if (assets.size) {
        const { prepareImages } = await import("./story-background");
        try {
          images = await prepareImages([...assets], owner, client);
        } catch {
          return reply(
            {
              message:
                "Cannot load an adventure image. Replace or remove unavailable images before hosting.",
            },
            422,
          );
        }
      }
    }
    const code = "pass" + crypto.randomUUID();
    await store.transaction(async (tx) => {
      // Serialize pass issuance with operator deletion and owner edits.
      const [current] = await tx.execute(
        sql`select id from dungeon.adventures where ${where} and revision=${revision} for share`,
      );
      if (!current) throw new Denied(409);
      await tx.execute(
        sql`delete from dungeon.host_passes where expires<now()`,
      );
      await tx.execute(
        sql`insert into dungeon.campaigns(slug) values(${"private:" + id}) on conflict do nothing`,
      );
      await tx.execute(
        sql`insert into dungeon.campaign_revisions(campaign_id,version,manifest) select id,${pkg.version},${JSON.stringify(pkg)}::jsonb from dungeon.campaigns where slug=${"private:" + id} on conflict do nothing`,
      );
      for (const [asset, bytes] of images) {
        await tx.execute(sql`insert into dungeon.revision_images(revision,asset,artwork)
          select r.id,${asset},decode(${bytes},'base64')
          from dungeon.campaign_revisions r join dungeon.campaigns c on c.id=r.campaign_id
          where c.slug=${"private:" + id} and r.version=${pkg.version} on conflict do nothing`);
      }
      if (atlas)
        await tx.execute(sql`insert into dungeon.story_atlases(revision,layout,artwork)
        select r.id,${JSON.stringify(atlas.layout)}::jsonb,decode(${atlas.artwork},'base64')
        from dungeon.campaign_revisions r join dungeon.campaigns c on c.id=r.campaign_id
        where c.slug=${"private:" + id} and r.version=${pkg.version} on conflict do nothing`);
      await tx.execute(
        sql`insert into dungeon.host_passes(code,subject,revision) select ${code},${subject},r.id from dungeon.campaign_revisions r join dungeon.campaigns c on c.id=r.campaign_id where c.slug=${"private:" + id} and r.version=${pkg.version}`,
      );
    });
    return reply({ code });
  }
  if (op === "play" && tab) {
    const key = [owner, id, revision, tab].join("/");
    const input = z
      .union([
        z.object({ start: z.string() }),
        z.object({ simulate: z.string() }),
        z.object({ switchTo: z.enum(["guest", "dm"]) }),
        z.object({ view: z.enum(["guest", "dm"]) }),
        z.object({ role: z.enum(["guest", "dm"]), command }),
      ])
      .safeParse(body);
    if (!input.success) throw new Denied(400);
    const b = input.data;
    if ("start" in b) {
      if (sessions.size >= 64) sessions.delete(sessions.keys().next().value!);
      sessions.set(key, new Rehearsal(pkg));
    }
    const room = sessions.get(key);
    if (!room) throw new Denied(404);
    if ("switchTo" in b) room.role = b.switchTo;
    if ("command" in b && (room.role !== b.role || !room.execute(b.command)))
      throw new Denied(409);
    return reply({
      view: room.view(),
      simulation: "simulate" in b ? simulate(room.pkg, room.state) : undefined,
    });
  }
  throw new Denied(400);
}
