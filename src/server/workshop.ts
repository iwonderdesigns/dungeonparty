import type { SupabaseClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { draft, type Draft } from "../contracts/adventure";
import { atlasView } from "../engine/fog";
import { command, rehearsalRegion } from "../contracts/game";
import { db, Denied } from "./rooms";
import { readinessIssues } from "./readiness";
import { compile } from "./compile";
import { Rehearsal } from "./local";
import { simulate } from "./publishing/practice";
import { reply } from "./player-api";
const sessions = new Map<string, Rehearsal>();
const mapPreviews = new Map<string, Rehearsal>();
const request = z.strictObject({
  op: z.enum([
    "list",
    "get",
    "summary",
    "create",
    "save",
    "archive",
    "check",
    "preview",
    "mapPreview",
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
  if (op === "summary")
    return reply({
      revision: row.revision,
      title: draft.parse(row.draft).title,
    });
  if (op === "get") return reply({ ...row, draft: draft.parse(row.draft) });
  if (op === "mapPreview" && tab)
    return previewMap(
      [owner, id, tab].join("/"),
      id,
      Number(row.revision),
      doc,
      body,
    );
  if (row.revision !== revision) throw new Denied(409);
  let pkg, saved;
  try {
    saved = draft.parse(row.draft);
    pkg = compile(
      saved,
      id,
      revision!,
      op === "preview" || op === "play" ? "rehearsal" : "publish",
    );
  } catch (e) {
    const issue = e instanceof z.ZodError ? e.issues[0] : null;
    const message = issue
      ? issue.path.join(".") + " · " + issue.message
      : (e as Error).message;
    const issues =
      saved && op === "check" ? readinessIssues(saved, message) : undefined;
    return reply({ message, issues }, 422);
  }
  if (op === "check" || op === "preview") return reply({ valid: true });
  async function prepareMap(doc: Draft) {
    const { pinAtlas } = await import("./fog-image");
    try {
      return await pinAtlas(doc, owner, client);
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
  if (op === "host" && subject) {
    const atlas = await prepareMap(saved);
    if (atlas instanceof Response) return atlas;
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
        z.object({
          atlas: z.enum(["guest", "dm"]),
          version: z.int().nonnegative(),
        }),
        z.object({ simulate: z.string() }),
        z.object({ switchTo: z.enum(["guest", "dm"]) }),
        z.object({ view: z.enum(["guest", "dm"]) }),
        z.object({
          role: z.enum(["guest", "dm"]),
          command: z.union([command, rehearsalRegion]),
        }),
      ])
      .safeParse(body);
    if (!input.success) throw new Denied(400);
    const b = input.data;
    if ("start" in b) {
      saved.scenes.forEach((scene, i) => {
        scene.name = pkg.scenes[i].location?.name ?? scene.name;
      });
      const atlas = await prepareMap(saved);
      if (atlas instanceof Response) return atlas;
      if (sessions.size >= 64) sessions.delete(sessions.keys().next().value!);
      sessions.set(key, new Rehearsal(pkg, atlas));
    }
    const room = sessions.get(key);
    if (!room?.atlas || !room.fog) throw new Denied(404);
    const { layout, artwork } = room.atlas;
    if ("atlas" in b) {
      if (
        b.atlas !== room.role ||
        (b.atlas === "guest" && b.version !== room.fog.version)
      )
        throw new Denied(409);
      const { atlasResponse } = await import("./fog-image");
      return atlasResponse(
        layout,
        artwork,
        b.atlas === "dm" ? undefined : room.fog.visible,
      );
    }
    if ("switchTo" in b) room.role = b.switchTo;
    if ("command" in b && (room.role !== b.role || !room.execute(b.command)))
      throw new Denied(409);
    return reply({
      view: room.view(),
      atlas: atlasView(layout, room.fog, room.state.route, room.role === "dm"),
      simulation: "simulate" in b ? simulate(room.pkg, room.state) : undefined,
    });
  }
  throw new Denied(400);
}

// Use the editor snapshot so a pending autosave never changes a running preview.
function previewMap(
  key: string,
  id: string,
  revision: number,
  doc: Draft | undefined,
  body: unknown,
) {
  let room = mapPreviews.get(key);
  let showResult = false;
  if (doc) {
    if (doc.scenes.length !== 1 || !doc.scenes[0].sceneMap)
      throw new Denied(400);
    try {
      room = new Rehearsal(compile(doc, id, revision, "rehearsal"));
    } catch (e) {
      return reply({ message: (e as Error).message }, 422);
    }
    for (const kind of [0, 1, 2])
      if (
        !room.execute({
          type: "recruit",
          kind,
          sceneVisit: room.state.visit,
          observedSeq: String(room.seq),
          commandId: crypto.randomUUID(),
        })
      )
        throw new Denied(422);
    if (mapPreviews.size >= 64)
      mapPreviews.delete(mapPreviews.keys().next().value!);
    mapPreviews.set(key, room);
  } else {
    if (!room)
      return reply({ message: "Preview expired. Close and reopen it." }, 404);
    const input = command.safeParse(body);
    if (
      !input.success ||
      !["moveMapPiece", "collectMapItem", "propose"].includes(input.data.type)
    )
      throw new Denied(400);
    showResult = input.data.type !== "moveMapPiece";
    const receipt = room.execute(input.data);
    if (!receipt)
      return reply(
        {
          message: "That move is unavailable. Try another square or action.",
        },
        409,
      );
    if (!receipt.replayed && room.state.pending) {
      room.role = "dm";
      try {
        if (
          !room.execute(
            {
              type: "confirm",
              proposalId: room.state.pending.proposalId,
              commandId: crypto.randomUUID(),
              observedSeq: String(room.seq),
              sceneVisit: room.state.visit,
            },
            { mapPreview: true },
          )
        )
          throw new Denied(409);
      } finally {
        room.role = "guest";
      }
    }
  }
  const {
    sceneMap,
    terminal,
    sceneVisit,
    observedSeq,
    party,
    history,
    actions,
    pack,
    itemDescriptions,
    itemImages,
  } = room.view();
  return reply({
    sceneMap,
    terminal,
    sceneVisit,
    observedSeq,
    actions,
    pack,
    itemDescriptions,
    itemImages,
    combat: !!party?.combat,
    discoveries: history.filter((entry) => entry.inspection),
    rollEntry: showResult && history.at(-1)?.rolls ? history.at(-1) : undefined,
    result: showResult ? history.at(-1)?.result || undefined : undefined,
  });
}
