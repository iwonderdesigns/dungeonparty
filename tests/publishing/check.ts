import { workshop } from "../../src/server/workshop";
import { blankAction, createDraft } from "../../src/contracts/adventure";
import story from "../../campaigns/bellbringers.json";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";
import { staff, staffCommand } from "../../src/server/publishing/catalog";
import {
  admit,
  play,
  db as pool,
  readRoom,
  roomAtlas,
  roomImage,
  publishedCatalog,
} from "../../src/server/rooms";

// Model only Supabase's schema dependencies. All app operations below
// run as dungeon_runtime through the regular PostgreSQL driver.
const db = await PGlite.create();
await db.exec(`create role authenticated; create role anon;create role service_role;
create schema auth;create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql as 'select null::uuid';
create schema realtime;create table realtime.messages(extension text,topic text);
create function realtime.topic() returns text language sql as 'select null::text';`);
for (const file of readdirSync("supabase/migrations")
  .filter((s) => s.endsWith(".sql"))
  .sort())
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
await db.exec(`insert into auth.users select ('00000000-0000-4000-8000-00000000000'||n)::uuid from generate_series(1,6)n;
insert into dungeon.staff_roles select id,case right(id::text,1) when '1' then 'author' when '2' then 'designer' else 'publisher' end from auth.users where right(id::text,1) in ('1','2','3');
insert into dungeon.staff_roles(user_id,role) values ('00000000-0000-4000-8000-000000000006','operator');
update auth.users set email='creator@example.com' where right(id::text,1)='1';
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
  const act = async (n: number, body: object, observedSeq?: string) =>
    play(subject(n), room, {
      observedSeq:
        observedSeq ?? (await readRoom(subject(n), room)).observedSeq,
      sceneVisit: 1,
      commandId: uuid(),
      ...body,
    } as Parameters<typeof play>[2]);
  // Any other change still refuses a proposal made from an old view.
  const old = { type: "propose", action: "volunteer" };
  await act(4, { type: "requestRoll", hero: 0, dice: [20] });
  await assert.rejects(act(5, old, "8"), { status: 409 });
  const { rollRequest } = (await readRoom(subject(4), room)).scene!;
  await act(4, { type: "cancelRoll", requestId: rollRequest!.requestId });
  await assert.rejects(act(5, old, "8"), { status: 409 });
  const proposal = {
    type: "propose",
    action: "volunteer",
    sceneVisit: 1,
    observedSeq: "10",
    commandId: uuid(),
  } as const;
  await assert.rejects(play(subject(6), room, proposal), { status: 409 });
  // Helping or walking must not refuse the lead's proposal.
  await act(6, { type: "help", index: 1 });
  const walker = (await readRoom(subject(1), room)).scene!.sceneMap!;
  const hero = walker.pieces.find((p) => p.mine)!;
  let walked = false;
  for (const [x, y] of [
    [0, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
  ]) {
    if (walked) break;
    walked = await act(1, {
      type: "moveMapPiece",
      piece: hero.id,
      x: hero.x + x,
      y: hero.y + y,
    }).then(
      () => true,
      () => false,
    );
  }
  assert.ok(walked);
  const ahead = { ...proposal, commandId: uuid(), observedSeq: "99" };
  await assert.rejects(play(subject(5), room, ahead), { status: 409 });
  const first = await play(subject(5), room, proposal);
  assert.equal(first.acceptedSeq, "13");
  assert.equal(
    (await readRoom(subject(5), room)).scene!.party!.helper,
    1,
    "the helper stays",
  );
  assert.equal((await play(subject(5), room, proposal)).replayed, true);
  const dm = await readRoom(subject(4), room);
  assert.equal(dm.scene?.pending?.proposalId, proposal.commandId);
  assert.equal(dm.scene?.party?.sheets.length, 3);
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
  const box = (x: number) => [
    { x, y: 0 },
    { x: x + 200, y: 0 },
    { x: x + 200, y: 260 },
    { x, y: 260 },
  ];
  const unfinished = createDraft();
  unfinished.background = "a".repeat(1800);
  unfinished.scenes[0].secret = "b".repeat(300);
  unfinished.scenes[0].exits.push({ label: "", to: "", when: "" });
  unfinished.regions = [
    { name: "Unassigned", trigger: "enter", scenes: [], polygon: box(0) },
  ];
  const created = await (
    await workshop(subject(1), { op: "create", draft: unfinished })
  ).json();
  const pendingDraft = { id: created.id, revision: 1 };
  for (const op of ["check", "host"]) {
    const blocked = await workshop(
      subject(1),
      { op, ...pendingDraft },
      subject(2),
    );
    assert.equal(blocked.status, 422);
    const rejection = await blocked.json();
    assert.match(rejection.message, /fog region/);
    if (op === "check") {
      assert.deepEqual(
        rejection.issues.map(
          (issue: { target: { kind: string } }) => issue.target.kind,
        ),
        ["map", "scene", "route", "route"],
      );
    }
  }
  assert.equal(
    (await workshop(subject(1), { op: "preview", ...pendingDraft })).status,
    200,
  );
  const playDraft = { ...pendingDraft, op: "play", tab: uuid() };
  const startDraft = await workshop(subject(1), {
    ...playDraft,
    body: { start: created.id },
  });
  assert.equal(startDraft.status, 200);
  const guestDraft = (await startDraft.json()).view;
  assert.equal(guestDraft.role, "guest");
  assert.ok(!JSON.stringify(guestDraft).includes(unfinished.background));
  const switchDraft = await workshop(subject(1), {
    ...playDraft,
    body: { switchTo: "dm" },
  });
  assert.equal((await switchDraft.json()).view.role, "dm");
  const previewRequest = { op: "mapPreview", id: created.id, tab: uuid() };
  const previewScene = { ...structuredClone(doc.scenes[0]), exits: [] };
  const reward = {
    ...doc.things[0],
    description: "A **polished** lens.",
    gmDescription: "Private lens secret",
    image: uuid(),
  };
  const previewDoc = { ...doc, things: [reward], scenes: [previewScene] };
  const beacon = previewScene.sceneMap!.pieces[2];
  beacon.notes = "Private beacon cue";
  beacon.inspect = {
    ...blankAction(),
    label: "Examine beacon",
    success: "Found the latch",
    onSuccess: { reveal: "gLens" },
  };
  const startMap = { ...previewRequest, draft: previewDoc };
  await assert.rejects(workshop(subject(2), startMap), { status: 404 });
  const mapSnapshot = await (await workshop(subject(1), startMap)).json();
  assert.ok(mapSnapshot.sceneMap.pieces.some((p: { mine: boolean }) => p.mine));
  assert.doesNotMatch(
    JSON.stringify(mapSnapshot),
    /Private beacon cue|gLens|Found the latch/,
  );
  assert.deepEqual(mapSnapshot.pack, []);
  assert.ok(!JSON.stringify(mapSnapshot).includes(reward.image));
  assert.ok(!JSON.stringify(mapSnapshot).includes(reward.description));
  assert.equal(mapSnapshot.sceneMap.pieces[2].proposals[0].kind, "inspect");
  assert.deepEqual(
    mapSnapshot.actions.map((a: { label: string }) => a.label),
    ["Search the stairs"],
  );
  const inspect = {
    ...previewRequest,
    body: {
      type: "propose",
      action: mapSnapshot.sceneMap.pieces[2].proposals[0].id,
      commandId: uuid(),
      observedSeq: mapSnapshot.observedSeq,
      sceneVisit: mapSnapshot.sceneVisit,
    },
  };
  const discovered = await (await workshop(subject(1), inspect)).json();
  assert.equal(discovered.result, undefined);
  assert.equal(
    discovered.discoveries[0].inspection.narration,
    "Found the latch",
  );
  assert.match(JSON.stringify(discovered.sceneMap), /Found the latch/);
  assert.match(JSON.stringify(discovered.sceneMap), /gLens/);
  assert.deepEqual(
    await (await workshop(subject(1), inspect)).json(),
    discovered,
  );
  assert.deepEqual(
    await (await workshop(subject(1), { ...startMap, tab: uuid() })).json(),
    mapSnapshot,
  );
  const step = {
    ...previewRequest,
    body: {
      type: "moveMapPiece",
      piece: "hero0",
      x: 3,
      y: 3,
      commandId: uuid(),
      observedSeq: discovered.observedSeq,
      sceneVisit: discovered.sceneVisit,
    },
  };
  const moved = await (await workshop(subject(1), step)).json();
  assert.equal(
    moved.sceneMap.pieces.find((p: { mine: boolean }) => p.mine).x,
    3,
  );
  assert.equal(
    (
      await workshop(subject(1), {
        ...previewRequest,
        body: {
          ...step.body,
          piece: beacon.id,
          commandId: uuid(),
          observedSeq: moved.observedSeq,
        },
      })
    ).status,
    409,
  );
  assert.equal(moved.result, undefined);
  const searched = await (
    await workshop(subject(1), {
      ...previewRequest,
      body: {
        ...inspect.body,
        commandId: uuid(),
        action: moved.actions[0].id,
        observedSeq: moved.observedSeq,
      },
    })
  ).json();
  assert.match(searched.result, /spare lens/i);
  assert.doesNotMatch(searched.result, /Gained/);
  assert.deepEqual(searched.pack, ["Spare_lens"]);
  assert.deepEqual(searched.itemDescriptions, {
    Spare_lens: { description: reward.description },
  });
  assert.deepEqual(searched.itemImages, { Spare_lens: reward.image });
  assert.ok(!JSON.stringify(searched).includes(reward.gmDescription));
  assert.deepEqual(searched.actions, []);
  const unmodified = await workshop(subject(1), { op: "get", id: created.id });
  assert.deepEqual(
    (await unmodified.json()).draft,
    JSON.parse(JSON.stringify(unfinished)),
  );
  await run(6, { type: "deleteAdventure", ...pendingDraft });
  doc.regions = [
    { name: "Lighthouse coast", trigger: "start", scenes: [], polygon: box(0) },
    {
      name: "Secret harbour",
      trigger: "enter",
      scenes: [doc.scenes[2].id],
      polygon: box(400),
    },
    {
      name: "Hidden cove",
      trigger: "complete",
      scenes: [doc.entry],
      polygon: box(200),
    },
  ];
  const { id } = await (
    await workshop(subject(1), { op: "create", draft: doc })
  ).json();
  await assert.rejects(workshop(subject(2), { op: "get", id }), {
    status: 404,
  });
  const sharp = (await import("sharp")).default;
  const art = await sharp({
    create: { width: 40, height: 20, channels: 3, background: "#86572a" },
  })
    .webp()
    .toBuffer();
  const [opening, ending, lens] = [uuid(), uuid(), uuid()];
  const beforeAction = uuid(),
    successImage = uuid();
  doc.scenes[0].actions[0].beforeImage = beforeAction;
  doc.scenes[0].actions[0].successImage = successImage;
  doc.scenes[0].image = opening;
  doc.scenes[2].image = ending;
  doc.things[0].image = lens;
  doc.things[0].description = "Blue crystal lens";
  doc.things[0].gmDescription = "Cracks at midnight";
  const portrait = uuid();
  doc.things.push({
    id: "portrait",
    name: "Antique Portrait",
    item: true,
    image: portrait,
    description: "A faded **portrait**",
    gmDescription: "Hidden wire behind the frame",
  });
  const [picture, container] = doc.scenes[0].sceneMap!.pieces;
  const mapArt = uuid(),
    secretArt = uuid();
  Object.assign(picture, { sprite: "Custom", symbol: "◆", image: mapArt });
  doc.scenes[0].sceneMap!.pieces.find((p) => p.hidden)!.image = secretArt;
  picture.link = { item: "portrait", mode: "collect" };
  const etching = uuid(),
    trap = uuid();
  picture.inspect = {
    ...blankAction(),
    label: "Check frame",
    success: "A mark",
    successImage: etching,
  };
  picture.collect = {
    ...blankAction(),
    label: "Lift frame",
    inspection: "required",
    ability: "dex",
    dc: 30,
    failureImage: trap,
    collectOnFailure: true,
    onFailure: { damage: 2 },
  };
  container.link = { item: "lens", mode: "action" };
  const files = new Set(
    [
      opening,
      mapArt,
      secretArt,
      ending,
      lens,
      beforeAction,
      successImage,
      portrait,
      etching,
      trap,
    ].map((key) => subject(1) + "/" + key + ".webp"),
  );
  const storage = {
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => ({
          data:
            bucket === "story-maps" && files.has(path)
              ? new Blob([new Uint8Array(art)])
              : null,
        }),
      }),
    },
  } as unknown as import("@supabase/supabase-js").SupabaseClient;
  const clear = createDraft(true);
  clear.storyBackground = opening;
  clear.scenes[0].storyPosition = { x: 743, y: 354 };
  const plain = await (
    await workshop(subject(1), { op: "create", draft: clear })
  ).json();
  const playPlain = (body: unknown) =>
    workshop(
      subject(1),
      { op: "play", id: plain.id, revision: 1, tab: plain.id, body },
      undefined,
      storage,
    );
  const clearMap = (await (await playPlain({ start: plain.id })).json()).atlas;
  assert.equal(clearMap.width, 1200);
  assert.deepEqual(clearMap.pins, [
    { name: clear.scenes[0].name, current: true, x: 743, y: 354 },
  ]);
  const clearPixels = await (
    await playPlain({ atlas: "guest", version: 0 })
  ).arrayBuffer();
  const clearGM = (await (await playPlain({ switchTo: "dm" })).json()).atlas;
  assert.equal(clearGM.pins.length, clear.scenes.length);
  assert.equal(clearGM.controls, undefined);
  assert.deepEqual(
    await (await playPlain({ atlas: "dm", version: 0 })).arrayBuffer(),
    clearPixels,
  );
  const clearSample = await sharp(clearPixels)
    .extract({ left: 20, top: 20, width: 1, height: 1 })
    .raw()
    .toBuffer();
  assert.ok(clearSample[0] > 100);
  await run(6, { type: "deleteAdventure", id: plain.id, revision: 1 });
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
  const { view: rehearsal, atlas: previewMap } = await response.json();
  const rehearse = (body: unknown) =>
    workshop(subject(1), { op: "play", id, revision: 2, tab, body });
  const previewImage = (atlas: string, version = 0) =>
    rehearse({ atlas, version });
  await assert.rejects(previewImage("dm"), { status: 409 });
  const guestPixels = await (await previewImage("guest")).arrayBuffer();
  const toggle = {
    type: "setRegion",
    region: 1,
    visible: true,
    commandId: uuid(),
    observedSeq: "0",
    sceneVisit: rehearsal.sceneVisit,
  };
  await assert.rejects(rehearse({ role: "guest", command: toggle }), {
    status: 409,
  });
  const gmMap = (await (await rehearse({ switchTo: "dm" })).json()).atlas;
  const gmPixels = await (await previewImage("dm")).arrayBuffer();
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await (
      await rehearse({ role: "dm", command: toggle })
    ).json();
    assert.equal(result.atlas.version, 1);
    assert.equal(result.atlas.controls[1].visible, true);
  }
  await rehearse({ switchTo: "guest" });
  await assert.rejects(previewImage("guest"), { status: 409 });
  assert.notDeepEqual(
    await (await previewImage("guest", 1)).arrayBuffer(),
    guestPixels,
  );
  await rehearse({ switchTo: "dm" });
  const reset = await rehearse({
    role: "dm",
    command: {
      type: "reset",
      commandId: uuid(),
      observedSeq: "1",
      sceneVisit: rehearsal.sceneVisit,
    },
  });
  assert.deepEqual((await reset.json()).atlas, gmMap);
  assert.equal(rehearsal.image, opening);
  assert.equal(rehearsal.sceneMap.pieces[0].image, mapArt);
  assert.ok(!JSON.stringify(rehearsal).includes(secretArt));
  assert.ok(!JSON.stringify(rehearsal).includes(lens));
  assert.ok(!JSON.stringify(rehearsal).includes(ending));
  const { code: pass } = await (
    await workshop(
      subject(1),
      { op: "host", id, revision: 2 },
      subject(2),
      storage,
    )
  ).json();
  assert.ok(pass);
  files.clear();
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
  const secondPass = await (
    await workshop(subject(1), { op: "host", id, revision: 2 }, subject(2))
  ).json();
  const fogRoom = String(
    (
      await admit(subject(2), uuid(), {
        ...host,
        invite: "F3GG",
        campaign: secondPass.code,
        secret: code(48),
      })
    ).roomId,
  );
  await admit(subject(3), uuid(), {
    type: "join",
    invite: "F3GG",
    secret: code(48),
  });
  await assert.rejects(roomImage(subject(3), fogRoom, opening), {
    status: 404,
  });
  await assert.rejects(roomAtlas(subject(3), fogRoom), { status: 404 });
  await play(subject(3), fogRoom, {
    type: "ready",
    kind: 0,
    profile: { name: "Fog", ancestry: "Elf", appearance: "Blue robes" },
    observedSeq: "1",
    commandId: uuid(),
  });
  await play(subject(2), fogRoom, {
    type: "start",
    observedSeq: "2",
    commandId: uuid(),
  });
  await assert.rejects(roomAtlas(subject(1), fogRoom), { status: 404 });
  const openingArt = await roomImage(subject(3), fogRoom, opening);
  assert.equal(openingArt.headers.get("cache-control"), "private, no-store");
  assert.equal(
    (await sharp(await openingArt.arrayBuffer()).metadata()).format,
    "webp",
  );
  await assert.rejects(roomImage(subject(1), fogRoom, opening), {
    status: 404,
  });
  assert.equal(
    (await roomImage(subject(3), fogRoom, beforeAction)).status,
    200,
  );
  assert.equal((await roomImage(subject(3), fogRoom, mapArt)).status, 200);
  assert.equal((await roomImage(subject(2), fogRoom, secretArt)).status, 200);
  for (const asset of [lens, ending, successImage, secretArt])
    await assert.rejects(roomImage(subject(3), fogRoom, asset), {
      status: 404,
    });
  assert.equal((await roomImage(subject(3), fogRoom, portrait)).status, 200);
  for (const seat of [2, 3]) {
    const room = await readRoom(subject(seat), fogRoom);
    const preview = room.scene!.sceneMap!.pieces.find(
      (p) => p.id === picture.id,
    )!.itemPreview!;
    assert.equal(preview.description, "A faded **portrait**");
    assert.equal(
      preview.gmDescription,
      seat === 2 ? "Hidden wire behind the frame" : undefined,
    );
    if (seat === 3) {
      assert.ok(!JSON.stringify(room).includes("Hidden wire behind the frame"));
      assert.ok(!JSON.stringify(room).includes("Blue crystal lens"));
    }
  }
  const firstMap = (await readRoom(subject(3), fogRoom)).atlas!;
  assert.deepEqual(previewMap, JSON.parse(JSON.stringify(firstMap)));
  assert.deepEqual(gmMap, (await readRoom(subject(2), fogRoom)).atlas);
  assert.deepEqual(
    guestPixels,
    await (await roomAtlas(subject(3), fogRoom)).arrayBuffer(),
  );
  assert.deepEqual(
    gmPixels,
    await (await roomAtlas(subject(2), fogRoom)).arrayBuffer(),
  );
  assert.equal(firstMap.controls, undefined);
  assert.deepEqual(
    firstMap.pins.map((p) => p.name),
    ["The lighthouse"],
  );
  assert.ok(!JSON.stringify(firstMap).includes("Secret harbour"));
  assert.deepEqual(
    (await readRoom(subject(2), fogRoom)).atlas!.controls?.map(
      (r) => r.visible,
    ),
    [true, false, false],
  );
  async function pixel(n: number, x: number) {
    const response = await roomAtlas(subject(n), fogRoom);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    return [
      ...(await sharp(await response.arrayBuffer())
        .extract({ left: x, top: 100, width: 1, height: 1 })
        .raw()
        .toBuffer()),
    ];
  }
  const dark = [23, 22, 39];
  assert.deepEqual(await pixel(3, 505), dark);
  assert.notDeepEqual(await pixel(2, 505), dark);
  assert.notDeepEqual(await pixel(3, 115), dark);
  const revealRegion = {
    type: "setRegion",
    region: 1,
    visible: true,
    observedSeq: "3",
    commandId: uuid(),
  } as const;
  await assert.rejects(play(subject(3), fogRoom, revealRegion), {
    status: 409,
  });
  await play(subject(2), fogRoom, revealRegion);
  assert.equal((await play(subject(2), fogRoom, revealRegion)).replayed, true);
  assert.notDeepEqual(await pixel(3, 505), dark);
  await play(subject(2), fogRoom, {
    ...revealRegion,
    visible: false,
    observedSeq: "4",
    commandId: uuid(),
  });
  assert.deepEqual(await pixel(3, 505), dark);
  const search = uuid();
  await play(subject(3), fogRoom, {
    type: "propose",
    action: "action0",
    sceneVisit: 1,
    observedSeq: "5",
    commandId: search,
  });
  for (const user of [2, 3]) {
    const pending = await readRoom(subject(user), fogRoom);
    assert.equal(pending.scene!.pending?.beforeImage, beforeAction);
    assert.ok(!JSON.stringify(pending).includes(successImage));
    await assert.rejects(roomImage(subject(user), fogRoom, successImage), {
      status: 404,
    });
  }
  await play(subject(2), fogRoom, {
    type: "confirm",
    proposalId: search,
    sceneVisit: 1,
    observedSeq: "6",
    commandId: uuid(),
  });
  const acquired = (await readRoom(subject(3), fogRoom)).scene!;
  assert.equal(acquired.history.at(-1)?.successImage, successImage);
  assert.equal(
    (await roomImage(subject(3), fogRoom, successImage)).status,
    200,
  );
  await assert.rejects(roomImage(subject(3), fogRoom, beforeAction), {
    status: 404,
  });
  assert.equal(acquired.itemImages?.Spare_lens, lens);
  assert.deepEqual(acquired.itemDescriptions?.Spare_lens, {
    description: "Blue crystal lens",
  });
  assert.ok(!JSON.stringify(acquired).includes("Cracks at midnight"));
  assert.equal((await roomImage(subject(3), fogRoom, lens)).status, 200);
  await assert.rejects(
    play(subject(3), fogRoom, {
      type: "collectMapItem",
      piece: picture.id,
      sceneVisit: 1,
      observedSeq: "7",
      commandId: uuid(),
    }),
    { status: 409 },
  );
  for (const [seq, label, asset] of [
    [7, "Check frame", etching],
    [9, "Lift frame", trap],
  ] as const) {
    const projected = (await readRoom(subject(3), fogRoom)).scene!;
    const proposal = projected.sceneMap!.pieces.find(
      (p) => p.id === picture.id,
    )!.proposals![0];
    assert.equal(proposal.label, label);
    assert.ok(!JSON.stringify(projected).includes(asset));
    const proposalId = uuid();
    await play(subject(3), fogRoom, {
      type: "propose",
      action: proposal.id,
      sceneVisit: 1,
      observedSeq: String(seq),
      commandId: proposalId,
    });
    for (const n of [2, 3])
      await assert.rejects(roomImage(subject(n), fogRoom, asset), {
        status: 404,
      });
    const confirmation = {
      type: "confirm",
      proposalId,
      observedSeq: String(seq + 1),
      sceneVisit: 1,
      commandId: uuid(),
    } as const;
    await play(subject(2), fogRoom, confirmation);
    assert.equal(
      (await play(subject(2), fogRoom, confirmation)).replayed,
      true,
    );
    for (const n of [2, 3])
      assert.equal((await roomImage(subject(n), fogRoom, asset)).status, 200);
  }
  const updated = (await readRoom(subject(2), fogRoom)).scene!;
  assert.ok(updated.pack.includes("Antique_Portrait"));
  assert.ok(!updated.sceneMap!.pieces.some((p) => p.id === picture.id));
  assert.equal(updated.itemImages?.Antique_Portrait, portrait);
  await assert.rejects(roomImage(subject(3), fogRoom, mapArt), { status: 404 });
  assert.equal(
    updated.itemDescriptions?.Antique_Portrait.gmDescription,
    "Hidden wire behind the frame",
  );
  assert.equal(
    updated.itemDescriptions?.Spare_lens.gmDescription,
    "Cracks at midnight",
  );
  const guestInventory = await readRoom(subject(3), fogRoom);
  assert.deepEqual(guestInventory.scene!.itemDescriptions?.Antique_Portrait, {
    description: "A faded **portrait**",
  });
  assert.ok(
    !JSON.stringify(guestInventory).includes("Hidden wire behind the frame"),
  );
  await play(subject(2), fogRoom, {
    type: "advance",
    exit: 1,
    sceneVisit: 1,
    observedSeq: "11",
    commandId: uuid(),
  });
  assert.deepEqual(
    (await readRoom(subject(2), fogRoom)).atlas!.controls?.map(
      (r) => r.visible,
    ),
    [true, true, true],
  );
  assert.deepEqual(
    (await readRoom(subject(3), fogRoom)).atlas!.pins.map((p) => p.name),
    ["The lighthouse", "Torchlight"],
  );
  await assert.rejects(roomImage(subject(3), fogRoom, opening), {
    status: 404,
  });
  assert.equal((await roomImage(subject(3), fogRoom, ending)).status, 200);
  assert.equal(
    (await roomImage(subject(3), fogRoom, successImage)).status,
    200,
  );
  console.log(
    "Private action, scene and inventory art, membership, pinning and visibility passed",
  );
  console.log("Fog pixels, membership, GM controls, replay and arrival passed");
  async function adventurePage(page = 1, size: 10 | 25 = 25) {
    const result = await run(6, { type: "list", page, size });
    assert.ok("adventures" in result && result.adventures);
    return result;
  }
  const directory = async () => (await adventurePage()).adventures!;
  const [entry] = await directory();
  assert.equal(entry.creator, "creator@example.com");
  assert.equal(entry.title, doc.title);
  assert.equal(entry.scenes, doc.scenes.length);
  assert.ok(entry.created_at);
  assert.ok(!("draft" in entry));
  const remove = { type: "deleteAdventure", id, revision: 2 } as const;
  for (const actor of [1, 2, 3]) {
    assert.ok(!("adventures" in (await run(actor, { type: "list" }))));
    await assert.rejects(run(actor, remove), { status: 403 });
  }
  const unused = await (
    await workshop(subject(1), { op: "host", id, revision: 2 }, subject(2))
  ).json();
  await workshop(subject(1), { op: "archive", id, revision: 2 });
  assert.equal((await directory())[0].archived, true);
  await assert.rejects(run(6, remove), { status: 409 });
  await run(6, { ...remove, revision: 3 });
  await run(6, { ...remove, revision: 3 });
  assert.equal((await directory()).length, 0);
  assert.notDeepEqual(await pixel(3, 505), dark);
  await assert.rejects(
    admit(subject(2), uuid(), {
      ...host,
      invite: "K4L9",
      campaign: unused.code,
    }),
    { status: 404 },
  );
  assert.ok(await readRoom(subject(2), String(privateRoom.roomId)));
  const live = { type: "list", view: "campaigns" } as const;
  await assert.rejects(run(3, live), { status: 403 });
  async function runningGames() {
    const result = await run(6, live);
    assert.ok("campaigns" in result && result.campaigns);
    return result.campaigns;
  }
  const rooms = await runningGames();
  const privateLobby = rooms.find((r) => r.roomId === privateRoom.roomId)!;
  assert.equal(privateLobby.phase, "lobby");
  assert.equal(privateLobby.players, 0);
  assert.equal(privateLobby.title, doc.title);
  assert.deepEqual(Object.keys(privateLobby).sort(), [
    "created_at",
    "epoch",
    "last_action",
    "observedSeq",
    "phase",
    "players",
    "roomId",
    "title",
    "version",
  ]);
  const game = rooms.find((r) => r.roomId === room)!;
  assert.equal(game.phase, "active");
  assert.equal(game.players, 3);
  const deletion = ({
    roomId,
    observedSeq,
    epoch,
    phase,
  }: Record<string, unknown>) =>
    staffCommand.parse({
      type: "deleteCampaign",
      roomId,
      observedSeq,
      epoch,
      phase,
    });
  for (const actor of [1, 2, 3, 4])
    await assert.rejects(run(actor, deletion(game)), { status: 403 });
  await assert.rejects(run(6, deletion({ ...game, observedSeq: "0" })), {
    status: 409,
  });
  await assert.rejects(run(6, deletion({ ...game, epoch: "99" })), {
    status: 409,
  });
  await run(6, deletion(privateLobby));
  await run(6, deletion(privateLobby));
  await assert.rejects(readRoom(subject(2), String(privateRoom.roomId)), {
    status: 404,
  });
  await assert.rejects(
    admit(subject(3), uuid(), {
      type: "join",
      invite: host.invite,
      secret: code(48),
    }),
    { status: 404 },
  );
  await assert.rejects(
    admit(subject(3), uuid(), {
      type: "recover",
      previous: host.secret,
      secret: code(48),
    }),
    { status: 404 },
  );
  assert.ok(await readRoom(subject(4), room));
  await pool()
    .$client`update dungeon.rooms set dm_deadline=now()-interval '1 second' where id=${room}`;
  assert.equal(
    (await runningGames()).find((r) => r.roomId === game.roomId)?.phase,
    "paused",
  );
  await assert.rejects(run(6, deletion(game)), { status: 409 });
  await run(6, deletion({ ...game, phase: "paused" }));
  await assert.rejects(readRoom(subject(5), room), { status: 404 });
  const [remaining] = await pool()
    .$client`select count(*) as n from dungeon.actions where room_id=${room}`;
  assert.equal(Number(remaining.n), 0);
  const active = rooms.find((r) => r.phase === "active" && r.roomId !== room)!;
  await run(6, deletion(active));
  assert.ok(!(await runningGames()).some((r) => r.roomId === active.roomId));
  const ended = rooms.find(
    (r) => r.phase === "lobby" && r.roomId !== privateRoom.roomId,
  )!;
  await pool()
    .$client`update dungeon.rooms set phase='ended',dm_deadline=null where id=${String(ended.roomId)}`;
  await assert.rejects(run(6, deletion(ended)), { status: 409 });
  assert.ok(!(await runningGames()).some((r) => r.roomId === ended.roomId));
  assert.ok((await publishedCatalog()).some((c) => c.id === tower.id));
  assert.ok(!(await runningGames()).some((r) => r.roomId === game.roomId));
  await pool().$client`insert into dungeon.adventures(owner_id,draft)
    select ${subject(1)},${JSON.stringify(doc)}::jsonb from generate_series(1,26)`;
  const firstPage = await adventurePage();
  const lastPage = await adventurePage(2);
  assert.equal(firstPage.adventures!.length, 25);
  assert.equal(lastPage.adventures!.length, 1);
  const lastId = String(lastPage.adventures![0].id);
  assert.ok(!firstPage.adventures!.some((a) => a.id === lastId));
  await run(6, { type: "deleteAdventure", id: lastId, revision: 1 });
  assert.equal((await adventurePage(2)).paging?.page, 1);
  assert.equal((await adventurePage(1, 10)).adventures!.length, 10);
  console.log(
    "Workshop ownership, conflict, rehearsal and private host passed",
  );
  await (await import("./mcp")).checkAgents(subject(1), subject(2));
} finally {
  await pool().$client.end();
  await server.stop();
  await db.close();
}
