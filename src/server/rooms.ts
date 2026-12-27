import { fogState, atlasLayout } from "../contracts/fog";
import { arrive, atlasView, setRegion } from "../engine/fog";
import { mapChanges } from "../contracts/maps";
import { embedded, embeddedEnabled, type Executor } from "./embedded";
import { randomInt } from "node:crypto";
import { partyState, rerollStats } from "../engine/party";
import "server-only";
import { practiceRules } from "./publishing/practice";
import { createHmac } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { z } from "zod";
import {
  id,
  inspectionResult,
  rollEvent,
  rollRequest,
  type Role,
} from "../contracts/game";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import type { Admission, Move, RoomView, RoomVersion } from "../contracts/room";
import { parseCampaign } from "../engine/content";
import { initial, project, resolve, startingSheet } from "../engine/game";

export function roomsEnabled() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.ENABLE_LOCAL_ROOMS !== "1"
  )
    return false;
  return (
    /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_ORIGIN ?? "") &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    ) &&
    !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    /^postgres(ql)?:\/\/dungeon_runtime:[\w%-]+@127\.0\.0\.1:\d+\/postgres$/.test(
      process.env.DATABASE_URL ?? "",
    ) &&
    (process.env.RECOVERY_VERIFIER_KEY?.length ?? 0) >= 32
  );
}

function connect() {
  return drizzle(
    postgres(process.env.DATABASE_URL!, {
      prepare: false,
      max: 3,
      idle_timeout: 10,
    }),
  );
}
let pool: ReturnType<typeof connect> | undefined;
export function db() {
  return (pool ??= connect());
}
type Tx = Executor;
function store(): typeof embedded {
  return embeddedEnabled() ? embedded : db();
}
export class Denied extends Error {
  constructor(readonly status: number) {
    super();
  }
}
function digest(kind: string, value: unknown) {
  return createHmac("sha256", process.env.RECOVERY_VERIFIER_KEY!)
    .update(JSON.stringify([kind, value]))
    .digest("hex");
}

// All requests originate on loopback. Count failed attempts outside the game transaction.
async function throttle(subject: string) {
  for (const [key, limit] of [
    ["loopback", 120],
    [subject, 20],
  ] as const) {
    const [counter] = await store()
      .execute(sql`insert into dungeon.attempts as a(bucket,hits)
      values (${digest("limit", key)},1)
      on conflict(bucket) do update set
        hits=case when a.created_at < now()-interval '1 minute' then 1 else a.hits+1 end,
        created_at=case when a.created_at < now()-interval '1 minute' then now() else a.created_at end
      returning hits`);
    if (Number(counter.hits) > limit) throw new Denied(429);
  }
}

export async function publishedCatalog() {
  const rows = await store().execute(
    sql`select c.slug,r.manifest->>'title' as title,
       greatest(case when r.manifest ? 'heroes' then 1 else 2 end,
         (p.effective_rules->>'minimumGuests')::int) as minimum
       from dungeon.campaigns c join dungeon.campaign_revisions r on r.id=c.current_revision
       left join dungeon.releases l on l.id=c.current_release
       left join dungeon.rule_revisions p on p.id=l.rules order by c.slug`,
  );
  return rows.map((row) => ({
    id: String(row.slug),
    title: String(row.title),
    minimum: Number(row.minimum),
  }));
}

async function createLobby(
  subject: string,
  tx: Tx,
  input: Extract<Admission, { type: "rooms" }>,
) {
  const [revision] = await tx.execute(
    input.campaign.startsWith("pass") && input.campaign.length === 40
      ? sql`with ticket as (delete from dungeon.host_passes where subject=${subject} and code=${input.campaign} and expires>now() returning revision) select r.id,r.manifest,null::uuid as rules,a.layout from ticket join dungeon.campaign_revisions r on r.id=ticket.revision left join dungeon.story_atlases a on a.revision=r.id`
      : sql`select r.id,r.manifest,l.rules from dungeon.campaigns c
    left join dungeon.releases l on l.id=c.current_release
    join dungeon.campaign_revisions r on r.id=c.current_revision where c.slug=${input.campaign}`,
  );
  if (!revision) throw new Denied(404);
  const pkg = parseCampaign(revision.manifest);
  const state = initial(pkg);
  const fog = revision.layout
    ? arrive(
        atlasLayout.parse(revision.layout).regions,
        pkg.entry,
        !!pkg.scenes.find((s) => s.id === pkg.entry)?.terminal,
      )
    : undefined;
  const [room] =
    await tx.execute(sql`insert into dungeon.rooms(campaign_revision,rule_revision,effective_rules,rule_sources,snapshot)
    select ${revision.id},id,effective_rules,rule_sources,${JSON.stringify({ ...state, fog })}::jsonb from dungeon.rule_revisions
    where id=coalesce(${revision.rules}::uuid,(select id from dungeon.rule_revisions where version='practice-v1')) returning id`);
  const [reserved] = await tx.execute(
    sql`insert into dungeon.invites(room_id,verifier) values(${room.id},${digest("invite", input.invite)}) on conflict(verifier) do nothing returning room_id`,
  );
  // Roll the room back. Only a confirmed collision permits a new code on retry.
  if (!reserved) throw new Denied(422);
  return room.id as string;
}

async function findRoom(subject: string, tx: Tx, input: Admission) {
  if (input.type === "rooms") return createLobby(subject, tx, input);
  const [room] = await tx.execute(
    input.type === "join"
      ? sql`select r.id from dungeon.rooms r join dungeon.invites i on i.room_id=r.id
      where i.verifier=${digest("invite", input.invite)} and r.phase='lobby' and i.expires_at>clock_timestamp() for update of r`
      : sql`select r.id from dungeon.rooms r join dungeon.seats s on s.room_id=r.id
      join dungeon.recovery k on k.seat_id=s.id where k.verifier=${digest("seat", input.previous)} for update of r`,
  );
  if (!room) throw new Denied(404);
  return room.id as string;
}

export async function admit(subject: string, key: string, input: Admission) {
  await throttle(subject);
  const fingerprint = digest("admit", input);
  const verifier = digest("seat", input.secret);
  return store().transaction(async (tx) => {
    // Serialize identical requests even when the lobby doesn't exist yet.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${subject + key},0))`,
    );
    const [prior] =
      await tx.execute(sql`select s.room_id,s.owner_id,s.binding=p.binding as current_binding,p.fingerprint
      from dungeon.receipts p join dungeon.seats s on p.seat_id=s.id
      where p.subject=${subject} and p.request_id=${key} for share of s`);
    if (prior) {
      if (
        !prior.current_binding ||
        prior.owner_id !== subject ||
        prior.fingerprint !== fingerprint
      )
        throw new Denied(409);
      return { roomId: prior.room_id };
    }
    if (embeddedEnabled())
      await tx.execute(
        sql`insert into auth.users(id) values(${subject}) on conflict do nothing`,
      );
    const roomId = await findRoom(subject, tx, input);
    const seats = await tx.execute(
      sql`select owner_id from dungeon.seats where room_id=${roomId}`,
    );
    if (seats.some((s) => s.owner_id === subject)) throw new Denied(409);
    let seat;
    if (input.type === "recover") {
      // Recheck after acquiring the room lock. A competing claim may have rotated the verifier.
      const [old] =
        await tx.execute(sql`select s.id from dungeon.seats s join dungeon.recovery k on k.seat_id=s.id
        where s.room_id=${roomId} and k.verifier=${digest("seat", input.previous)} for update of s,k`);
      if (!old) throw new Denied(404);
      [seat] = await tx.execute(
        sql`update dungeon.seats set owner_id=${subject},binding=binding+1 where id=${old.id} returning id,binding`,
      );
      await tx.execute(
        sql`update dungeon.recovery set verifier=${verifier} where seat_id=${seat.id}`,
      );
      await tx.execute(
        sql`update dungeon.rooms set channel_epoch=channel_epoch+1 where id=${roomId}`,
      );
    } else {
      if (seats.length >= 7) throw new Denied(404);
      [seat] = await tx.execute(
        sql`insert into dungeon.seats(room_id,slot,owner_id) values(${roomId},${seats.length},${subject}) returning id,binding`,
      );
      await tx.execute(
        sql`insert into dungeon.recovery(seat_id,verifier) values(${seat.id},${verifier})`,
      );
      if (input.type === "join")
        await tx.execute(
          sql`update dungeon.rooms set seq=seq+1 where id=${roomId}`,
        );
    }
    await tx.execute(sql`insert into dungeon.receipts(subject,request_id,seat_id,binding,fingerprint)
      values(${subject},${key},${seat.id},${seat.binding},${fingerprint})`);
    return { roomId };
  });
}

const snapshotV1 = z.strictObject({
  fog: fogState.optional(),
  maps: mapChanges.default({}),
  route: z.array(id).max(100).optional(),
  history: z
    .array(
      z.strictObject({
        rolls: z.array(rollEvent).optional(),
        inspection: inspectionResult.optional(),
        place: z.string(),
        actor: z.string(),
        action: z.string(),
        result: z.string(),
        successImage: z.uuid().optional(),
        failureImage: z.uuid().optional(),
      }),
    )
    .max(256)
    .default([]),
  earlierOmitted: z.boolean().default(false),
  party: partyState.optional(),
  scene: id,
  visit: z.int().positive(),
  pack: z.array(id),
  facts: z.record(id, z.boolean()),
  pending: z.strictObject({ action: id, proposalId: z.uuid() }).nullable(),
  rollRequest: rollRequest.nullable().default(null),
});

async function member(tx: Tx, roomId: string, subject: string, write: boolean) {
  if (write)
    await tx.execute(
      sql`select id from dungeon.rooms where id=${roomId} for update`,
    );
  const [row] =
    await tx.execute(sql`select r.seq::text,r.channel_epoch::text, r.dm_deadline<=clock_timestamp() as expired,r.effective_rules,r.snapshot,r.campaign_revision,r.phase,c.manifest,s.id,s.slot,s.binding,
    (select count(*)::int-1 from dungeon.seats where room_id=r.id) as guests
    from dungeon.rooms r join dungeon.seats s on s.room_id=r.id
    join dungeon.campaign_revisions c on c.id=r.campaign_revision
    where r.id=${roomId} and s.owner_id=${subject} and r.engine_version=1 and r.state_version=1`);
  if (!row) throw new Denied(404);
  const role: Role = row.slot === 0 ? "dm" : "guest";
  const { fog, ...snapshot } = snapshotV1.parse(row.snapshot);
  const [atlas] = fog
    ? await tx.execute(
        sql`select layout from dungeon.story_atlases where revision=${row.campaign_revision}`,
      )
    : [];
  const layout = fog ? atlasLayout.parse(atlas.layout) : undefined;
  const pkg = parseCampaign(row.manifest);
  return {
    revision: row.campaign_revision,
    pkg,
    fog,
    layout,
    state: {
      ...snapshot,
      route: snapshot.route ?? [snapshot.scene],
      party: snapshot.party,
    },
    slot: Number(row.slot) - 1,
    role,
    seq: String(row.seq),
    guests: Number(row.guests),
    minimumGuests: Math.max(
      pkg.heroes ? 1 : 2,
      practiceRules.parse(row.effective_rules).minimumGuests,
    ),
    phase: row.phase as RoomVersion["phase"],
    epoch: String(row.channel_epoch),
    expired: row.expired === true,
    seat: row.id,
    binding: row.binding,
  };
}

export function readRoom(subject: string, roomId: string): Promise<RoomView> {
  return store().transaction(async (tx) => {
    const {
      pkg,
      fog,
      layout,
      state,
      role,
      seq,
      phase,
      guests,
      slot,
      minimumGuests,
      epoch,
      expired,
    } = await member(tx, roomId, subject, false);
    const projection = project(pkg, state, role, Number(seq), {
      seat: slot,
      size: guests,
    });
    return {
      roomId,
      title: pkg.title,
      epoch,
      phase: expired ? "paused" : phase,
      role,
      observedSeq: seq,
      guests,
      minimumGuests,
      atlas:
        phase !== "lobby" && layout && fog
          ? atlasView(layout, fog, state.route, role === "dm")
          : undefined,
      scene: phase === "lobby" ? undefined : projection,
      lobby:
        phase === "lobby" && projection.party && pkg.heroes
          ? {
              party: projection.party,
              options: pkg.heroes.map(startingSheet),
              draft:
                role === "guest"
                  ? (state.party?.drafts?.[slot] ?? undefined)
                  : undefined,
              prep:
                role === "dm"
                  ? {
                      read: projection.read,
                      note: projection.note,
                      discoveries: projection.discoveries,
                    }
                  : undefined,
            }
          : undefined,
    };
  });
}

export async function version(
  subject: string,
  roomId: string,
): Promise<RoomVersion> {
  const [row] = await store()
    .execute(sql`select r.seq::text, r.channel_epoch::text,
    case when r.dm_deadline<=clock_timestamp() then 'paused' else r.phase end as phase
    from dungeon.rooms r join dungeon.seats s on s.room_id=r.id
    where r.id=${roomId} and s.owner_id=${subject} and r.engine_version=1 and r.state_version=1`);
  if (!row) throw new Denied(404);
  return {
    observedSeq: String(row.seq),
    epoch: String(row.channel_epoch),
    phase: row.phase as RoomVersion["phase"],
  };
}

// Call only after the room lock. Returning a conflict outside the transaction
// ensures the system pause survives the rejected move.
async function expire(tx: Tx, roomId: string) {
  const [paused] =
    await tx.execute(sql`update dungeon.rooms set seq=seq+1,phase='paused',dm_deadline=null
    where id=${roomId} and phase='active' and dm_deadline<=clock_timestamp() returning seq`);
  if (!paused) return false;
  await tx.execute(sql`insert into dungeon.actions(room_id,seq,command_id,kind,fingerprint)
    values (${roomId},${paused.seq},gen_random_uuid(),'lease_expired','system')`);
  return true;
}

export async function heartbeat(subject: string, roomId: string) {
  return store().transaction(async (tx) => {
    const { role, phase } = await member(tx, roomId, subject, true);
    if (role !== "dm") throw new Denied(403);
    if (phase !== "active" || (await expire(tx, roomId)))
      return { active: false };
    await tx.execute(
      sql`update dungeon.rooms set dm_deadline=clock_timestamp()+interval '90 seconds' where id=${roomId}`,
    );
    return { active: true };
  });
}

export async function play(subject: string, roomId: string, c: Move) {
  const receipt = await store().transaction(async (tx) => {
    const {
      pkg,
      fog,
      layout,
      state,
      role,
      seq,
      phase,
      guests,
      slot,
      minimumGuests,
      seat,
      binding,
    } = await member(tx, roomId, subject, true);
    const fingerprint = digest("play", c);
    const [prior] =
      await tx.execute(sql`select seq::text,seat_id,binding,fingerprint from dungeon.actions
      where room_id=${roomId} and command_id=${c.commandId}`);
    if (prior) {
      if (
        prior.seat_id !== seat ||
        prior.binding !== binding ||
        prior.fingerprint !== fingerprint
      )
        throw new Denied(409);
      return { commandId: c.commandId, acceptedSeq: prior.seq, replayed: true };
    }
    const expired = await expire(tx, roomId);
    if (expired && (role !== "dm" || c.type !== "resume")) return null;
    if (seq !== c.observedSeq && c.type === "propose") {
      // Others can offer help or walk while the lead decides. The engine checks
      // the move again below. Any other change needs a fresh look.
      const missed = BigInt(seq) - BigInt(c.observedSeq);
      const [harmless] = await tx.execute(
        sql`select count(*)::text as n from dungeon.actions where room_id=${roomId} and seq>${c.observedSeq}
          and seat_id<>${seat} and kind in ('help','moveMapPiece')`,
      );
      if (missed < 0n || BigInt(harmless.n as string) !== missed) return null;
    } else if (seq !== c.observedSeq) {
      // Other seats can finish concurrently. Never replay a stale draft after this seat changed.
      if (
        phase !== "lobby" ||
        (c.type !== "ready" && c.type !== "reroll") ||
        BigInt(c.observedSeq) > BigInt(seq)
      )
        return null;
      const [changed] = await tx.execute(
        sql`select 1 from dungeon.actions where room_id=${roomId} and seat_id=${seat} and seq>${c.observedSeq} limit 1`,
      );
      if (changed) return null;
    }
    let next = state;
    let visibility = fog;
    const setup =
      c.type === "ready" || c.type === "edit" || c.type === "reroll";
    if (setup) {
      if (phase !== "lobby" || role !== "guest" || !state.party)
        throw new Denied(409);
      const drafts = (state.party.drafts ??= []);
      const priorDraft = drafts[slot];
      const current = state.party.heroes[slot];
      if (c.type === "edit") {
        if (!current) throw new Denied(409);
        if (current.profile)
          drafts[slot] = {
            kind: current.kind,
            profile: current.profile,
            stats: current.stats ?? pkg.heroes![current.kind].stats,
          };
        state.party.heroes[slot] = null;
      } else if (c.type === "reroll") {
        const card = pkg.heroes?.[c.kind];
        if (!card || current) throw new Denied(409);
        const base =
          priorDraft?.kind === c.kind ? priorDraft.stats : card.stats;
        drafts[slot] = {
          kind: c.kind,
          profile: c.profile,
          stats: rerollStats(base, (n) => randomInt(1, n + 1)),
        };
      } else {
        const result = resolve(
          pkg,
          state,
          role,
          {
            type: "recruit",
            kind: c.kind,
            sceneVisit: state.visit,
            observedSeq: seq,
            commandId: c.commandId,
          },
          { seat: slot, size: guests },
        );
        const hero = result?.party?.heroes[slot];
        if (!hero || !result) throw new Denied(409);
        hero.profile = c.profile;
        if (priorDraft?.kind === c.kind) hero.stats = priorDraft.stats;
        result.party!.drafts![slot] = null;
        next = {
          ...result,
          history: state.history,
          earlierOmitted: state.earlierOmitted,
        };
      }
    } else if (c.type === "setRegion") {
      if (
        role !== "dm" ||
        phase !== "active" ||
        !fog ||
        !layout?.regions[c.region]
      )
        throw new Denied(409);
      visibility = setRegion(fog, c.region, c.visible);
    } else if (c.type === "pause" || c.type === "resume") {
      if (
        role !== "dm" ||
        (c.type === "pause"
          ? phase !== "active"
          : phase !== "paused" && !expired)
      )
        throw new Denied(409);
    } else if (c.type === "start") {
      if (
        phase !== "lobby" ||
        role !== "dm" ||
        guests < minimumGuests ||
        (state.party &&
          (state.party.heroes.length !== guests ||
            !state.party.heroes.every(Boolean)))
      )
        throw new Denied(409);
    } else {
      if (phase !== "active" || !("sceneVisit" in c)) throw new Denied(409);
      // Journal entries and dice belong to the turn that ran.
      const result = resolve(
        pkg,
        state,
        role,
        { ...c, observedSeq: seq },
        {
          seat: slot,
          size: guests,
          roll: (sides) => randomInt(1, sides + 1),
        },
      );
      if (!result) throw new Denied(409);
      next = result;
    }
    if (c.type === "start" && next.party) delete next.party.drafts;
    const ended = pkg.scenes.find((s) => s.id === next.scene)?.terminal;
    if (layout && fog && c.type === "advance")
      visibility = arrive(
        layout.regions,
        next.scene,
        !!ended,
        fog,
        state.scene,
      );
    const [updated] =
      await tx.execute(sql`update dungeon.rooms set seq=seq+1,phase=${setup ? "lobby" : ended ? "ended" : c.type === "pause" ? "paused" : "active"},
      dm_deadline=${ended || c.type === "pause" ? sql`null` : c.type === "resume" || c.type === "start" ? sql`clock_timestamp()+interval '90 seconds'` : sql`dm_deadline`},
      snapshot=${JSON.stringify({ ...next, fog: visibility })}::jsonb where id=${roomId} returning seq::text`);
    await tx.execute(sql`insert into dungeon.actions(room_id,seq,command_id,seat_id,binding,fingerprint,kind)
      values(${roomId},${updated.seq},${c.commandId},${seat},${binding},${fingerprint},${c.type})`);
    return {
      commandId: c.commandId,
      acceptedSeq: updated.seq,
      replayed: false,
    };
  });
  if (!receipt) throw new Denied(409);
  return receipt;
}

export async function roomAtlas(subject: string, roomId: string) {
  const [row] = await db()
    .execute(sql`select s.slot,a.layout,encode(a.artwork,'base64') as artwork,r.snapshot->'fog' as fog
    from dungeon.rooms r join dungeon.seats s on s.room_id=r.id
    join dungeon.story_atlases a on a.revision=r.campaign_revision
    where r.id=${roomId} and s.owner_id=${subject} and r.phase<>'lobby'`);
  if (!row || !row.fog) throw new Denied(404);
  const { atlasResponse } = await import("./fog-image");
  return atlasResponse(
    atlasLayout.parse(row.layout),
    row.artwork as string | null,
    Number(row.slot) === 0 ? undefined : fogState.parse(row.fog).visible,
  );
}

export async function roomImage(
  subject: string,
  roomId: string,
  asset: string,
) {
  return db().transaction(async (tx) => {
    const { revision, phase, pkg, state, role, seq, guests, slot } =
      await member(tx, roomId, subject, false);
    if (phase === "lobby") throw new Denied(404);
    // Use exactly the requesting seat's projection, never the full list of pinned images.
    const view = project(pkg, state, role, Number(seq), {
      seat: slot,
      size: guests,
    });
    if (
      view.image !== asset &&
      !view.sceneMap?.pieces.some(
        (p) =>
          p.image === asset ||
          p.itemPreview?.image === asset ||
          p.discovery?.image === asset ||
          p.interactionResult?.image === asset ||
          p.proposals?.some((a) => a.beforeImage === asset),
      ) &&
      !Object.values(view.itemImages ?? {}).includes(asset) &&
      view.pending?.beforeImage !== asset &&
      !view.actions.some((a) => a.beforeImage === asset) &&
      !view.leadMoves?.some((a) => a.beforeImage === asset) &&
      !view.guide?.some((a) => a.beforeImage === asset) &&
      !view.history.some(
        (event) => event.successImage === asset || event.failureImage === asset,
      )
    )
      throw new Denied(404);
    const [row] = await tx.execute(sql`select encode(artwork,'base64') as image
      from dungeon.revision_images where revision=${revision} and asset=${asset}`);
    if (!row) throw new Denied(404);
    return new Response(
      new Uint8Array(Buffer.from(row.image as string, "base64")),
      {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  });
}
