import { workshop } from "../../src/server/workshop";
import { createDraft } from "../../src/contracts/adventure";
import story from "../../campaigns/bellbringers.json";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";
import { staff } from "../../src/server/publishing/catalog";
import {
  admit,
  play,
  db as pool,
  readRoom,
  publishedCatalog,
} from "../../src/server/rooms";

// Model only Supabase's schema dependencies. All app operations below
// run as dungeon_runtime through the regular PostgreSQL driver.
const db = await PGlite.create();
await db.exec(`create role authenticated; create role anon;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as 'select null::uuid';
create schema realtime;create table realtime.messages(extension text,topic text);
create function realtime.topic() returns text language sql as 'select null::text';`);
for (const file of readdirSync("supabase/migrations")
  .filter((s) => s.endsWith(".sql"))
  .sort())
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
await db.exec(`insert into auth.users select ('00000000-0000-4000-8000-00000000000'||n)::uuid from generate_series(1,6)n;
insert into dungeon.staff_roles select id,case right(id::text,1) when '1' then 'author' when '2' then 'designer' else 'publisher' end from auth.users where right(id::text,1) in ('1','2','3');
insert into dungeon.rule_revisions(version,effective_rules,rule_sources) values('practice-v1','{}','{}');set role dungeon_runtime;`);
const server = new PGLiteSocketServer({
  db,
  port: 0,
  host: "127.0.0.1",
  maxConnections: 5,
});
await server.start();
process.env.DATABASE_URL =
  "postgres://dungeon_runtime:local@" + server.getServerConn() + "/postgres";
process.env.RECOVERY_VERIFIER_KEY = crypto.randomUUID();
const subject = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
const uuid = () => crypto.randomUUID();
const code = (n: number) =>
  crypto.randomUUID().replaceAll("-", "").repeat(2).slice(0, n);
const run = (n: number, c: Parameters<typeof staff>[2]) =>
  staff(pool(), subject(n), c);
try {
  await assert.rejects(run(4, { type: "list" }), { status: 403 });
  await assert.rejects(
    run(3, {
      type: "draft",
      kind: "campaign",
      requestId: uuid(),
      document: tower,
    }),
    { status: 403 },
  );
  await pool().$client.begin(async (tx) => {
    await tx`insert into dungeon.campaigns(slug) values(${tower.id})`;
    await tx`insert into dungeon.campaign_revisions(campaign_id,version,manifest)
      select id,${tower.version},${JSON.stringify(tower)}::jsonb from dungeon.campaigns where slug=${tower.id}`;
    await tx`update dungeon.campaigns c set current_revision=r.id from dungeon.campaign_revisions r where c.id=r.campaign_id`;
  });
  for (const fixture of [tower, train]) {
    const publish = async (
      version: string,
      min: number,
      expected: string | null,
    ) => {
      const campaign = uuid(),
        preset = uuid();
      const draft = {
        type: "draft",
        kind: "campaign",
        requestId: campaign,
        document: {
          ...fixture,
          version,
          title: fixture.title + version + (min === 4 ? "changed" : ""),
        },
      } as const;
      await run(1, draft);
      await run(1, draft);
      await run(2, {
        type: "draft",
        kind: "preset",
        requestId: preset,
        document: { version: "rules-" + min, minimumGuests: min },
      });
      const command = {
        type: "publish",
        requestId: uuid(),
        campaign,
        preset,
        expected,
      } as const;
      await assert.rejects(run(1, command), { status: 403 });
      await run(3, command);
      await run(3, command);
      return command.requestId;
    };
    async function host() {
      const invite = code(4).toUpperCase();
      const { roomId } = await admit(subject(4), uuid(), {
        type: "rooms",
        campaign: fixture.id,
        invite,
        secret: code(48),
      });
      for (const n of [5, 6])
        await admit(subject(n), uuid(), {
          type: "join",
          invite,
          secret: code(48),
        });
      return String(roomId);
    }
    const seeded = fixture === tower ? await host() : null;
    const first = await publish("v1", 2, null);
    if (seeded) {
      assert.equal((await readRoom(subject(4), seeded)).title, tower.title);
      const list = await run(3, { type: "list" });
      assert.ok(
        "releases" in list &&
          list.releases?.some((r) => r.version === tower.version),
      );
      assert.ok(!JSON.stringify(list).includes(tower.scenes[0].dm.secret!));
    }
    const old = await host();
    const move = (
      id: string,
      type: "start" | "pause" | "resume",
      seq: number,
    ) =>
      play(subject(4), id, {
        type,
        observedSeq: String(seq),
        commandId: uuid(),
      });
    await move(old, "start", 2);
    await move(old, "pause", 3);
    const second = await publish("v2", 3, first);
    const recent = await host();
    await assert.rejects(move(recent, "start", 2), { status: 409 });
    await assert.rejects(publish("v3", 4, first), { status: 409 });
    await assert.rejects(publish("v1", 4, second), { status: 409 });
    await move(old, "resume", 4);
    assert.equal((await readRoom(subject(4), old)).title, fixture.title + "v1");
    await run(3, {
      type: "restore",
      release: first,
      expected: second,
      requestId: uuid(),
    });
    assert.equal((await readRoom(subject(4), recent)).minimumGuests, 3);
    assert.equal(
      (await readRoom(subject(4), recent)).title,
      fixture.title + "v2",
    );
    assert.equal((await readRoom(subject(4), await host())).minimumGuests, 2);
    assert.ok(
      (await publishedCatalog()).some((c) => c.title === fixture.title + "v1"),
    );
    console.log(fixture.id, "publish, resume, restore and pins passed");
  }
  const campaign = uuid(),
    preset = uuid();
  await run(1, {
    type: "draft",
    requestId: campaign,
    kind: "campaign",
    document: story,
  });
  await run(2, {
    type: "draft",
    requestId: preset,
    kind: "preset",
    document: { version: "full", minimumGuests: 1 },
  });
  await run(3, {
    type: "publish",
    campaign,
    preset,
    expected: null,
    requestId: uuid(),
  });
  const invite = "K7QM";
  const room = String(
    (
      await admit(subject(4), uuid(), {
        type: "rooms",
        campaign: story.id,
        invite,
        secret: code(48),
      })
    ).roomId,
  );
  await assert.rejects(
    admit(subject(5), uuid(), {
      type: "rooms",
      campaign: train.id,
      invite,
      secret: code(48),
    }),
    { status: 422 },
  );
  for (const n of [5, 6, 1])
    await admit(subject(n), uuid(), { type: "join", invite, secret: code(48) });
  const lobby = await readRoom(subject(4), room);
  assert.equal(lobby.minimumGuests, 1);
  assert.ok(lobby.lobby?.prep);
  assert.equal((await readRoom(subject(1), room)).lobby?.prep, undefined);
  const start = { type: "start", observedSeq: "3", commandId: uuid() } as const;
  await assert.rejects(play(subject(4), room, start), { status: 409 });
  const roll = {
    type: "reroll",
    profile: { name: "River", ancestry: "Elf", appearance: "Blue robes" },
    kind: 2,
    commandId: uuid(),
    observedSeq: "3",
  } as const;
  await assert.rejects(play(subject(4), room, roll), { status: 409 });
  await play(subject(5), room, roll);
  const draft = (await readRoom(subject(5), room)).lobby!.draft!;
  assert.notDeepEqual(draft.stats, story.heroes[2].stats);
  assert.equal((await readRoom(subject(4), room)).lobby?.draft, undefined);
  assert.equal((await readRoom(subject(6), room)).lobby?.draft, undefined);
  assert.equal((await play(subject(5), room, roll)).replayed, true);
  for (const [i, n] of [1, 6, 5].entries()) {
    const ready = {
      type: "ready",
      kind: i,
      profile: {
        name: "River " + i,
        ancestry: "Elf",
        appearance: "Blue robes",
      },
      observedSeq: "4",
      commandId: uuid(),
    } as const;
    await play(subject(n), room, ready);
    assert.equal((await play(subject(n), room, ready)).replayed, true);
  }
  await assert.rejects(play(subject(5), room, { ...start, observedSeq: "7" }), {
    status: 409,
  });
  await play(subject(4), room, { ...start, observedSeq: "7" });
  assert.match(
    (await readRoom(subject(5), room)).scene!.party!.sheets[0]!.name,
    /River 2/,
  );
  const proposal = {
    type: "propose",
    action: "volunteer",
    sceneVisit: 1,
    observedSeq: "8",
    commandId: uuid(),
  } as const;
  await assert.rejects(play(subject(6), room, proposal), { status: 409 });
  const first = await play(subject(5), room, proposal);
  assert.equal(first.acceptedSeq, "9");
  assert.equal((await play(subject(5), room, proposal)).replayed, true);
  const dm = await readRoom(subject(4), room);
  assert.equal(dm.scene?.pending?.proposalId, proposal.commandId);
  assert.equal(dm.scene?.party?.heroes.length, 3);
  assert.deepEqual(dm.scene?.party?.sheets[0]?.stats, draft.stats);
  const secretPiece = dm.scene!.sceneMap!.pieces.find((p) => p.hidden)!;
  const reveal = {
    type: "setMapVisibility",
    piece: secretPiece.id,
    hidden: false,
    observedSeq: dm.observedSeq,
    commandId: uuid(),
    sceneVisit: 1,
  } as const;
  const guestBefore = await readRoom(subject(5), room);
  assert.ok(!JSON.stringify(guestBefore).includes(secretPiece.id));
  assert.ok(guestBefore.scene!.sceneMap!.pieces.some((p) => p.mine));
  await assert.rejects(play(subject(5), room, reveal), { status: 409 });
  await play(subject(4), room, reveal);
  assert.equal((await play(subject(4), room, reveal)).replayed, true);
  await assert.rejects(
    play(subject(4), room, { ...reveal, commandId: uuid() }),
    { status: 409 },
  );
  const guestAfter = await readRoom(subject(5), room);
  assert.ok(
    guestAfter.scene!.sceneMap!.pieces.some((p) => p.id === secretPiece.id),
  );
  assert.equal(guestAfter.scene!.pending?.proposalId, proposal.commandId);
  assert.deepEqual(guestAfter.scene!.history, guestBefore.scene!.history);
  console.log("Published party, seats and idempotent commands passed");
  const doc = createDraft(true);
  const { id } = await (
    await workshop(subject(1), { op: "create", draft: doc })
  ).json();
  await assert.rejects(workshop(subject(2), { op: "get", id }), {
    status: 404,
  });
  const save = { op: "save", draft: doc, id, revision: 1 };
  await workshop(subject(1), save);
  await assert.rejects(workshop(subject(1), save), { status: 409 });
  const tab = uuid();
  const response = await workshop(subject(1), {
    op: "play",
    id,
    revision: 2,
    tab,
    body: { start: id },
  });
  assert.ok((await response.json()).view);
  const { code: pass } = await (
    await workshop(subject(1), { op: "host", id, revision: 2 }, subject(2))
  ).json();
  assert.ok(pass);
  const host = {
    type: "rooms",
    campaign: pass,
    secret: code(24),
    invite: "J9K3",
  } as const;
  await assert.rejects(admit(subject(3), uuid(), host), { status: 404 });
  const privateRoom = await admit(subject(2), uuid(), host);
  assert.ok(privateRoom.roomId);
  await assert.rejects(admit(subject(2), uuid(), host), { status: 404 });
  assert.ok(!(await publishedCatalog()).some((c) => c.title === doc.title));
  console.log(
    "Workshop ownership, conflict, rehearsal and private host passed",
  );
} finally {
  await pool().$client.end();
  await server.stop();
  await db.close();
}
