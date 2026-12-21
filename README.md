# Dungeon Party

A cooperative pixel-art RPG for 1–6 remote players and one human game master. Join from a browser, pick a hero and play over an existing call. Aim for five-minute onboarding and a 45-minute adventure. No acting, RPG background or player signup required.

**[Implementation roadmap](plans/architecture/build.md) · Milestone 5** adds [a playable starter campaign](plans/09-starter-campaign.md) alongside the two original one-encounter examples. The hosted Supabase project is reserved for production. No campaign is published and no human playtest has taken place.

| Need | Read |
|---|---|
| First coding session, stack, work order and boundaries | [Build guide](plans/architecture/build.md) |
| Guest identity, tables, concurrency, realtime and recovery | [Data and security](plans/architecture/data.md) |
| Requests, responses, screens and action semantics | [API and client](plans/architecture/api.md) |
| Multi-campaign engine, rules and examples | [Content contract](plans/architecture/content.md) |
| Deployments, environments, testing and recovery | [Operations](plans/architecture/operations.md) |
| RPG rules, design history and outstanding questions | [Plans index](plans/README.md) and [findings](plans/findings.md) |

## Host a shared rehearsal

For a single development process without Docker, enable `ENABLE_LOCAL_FIXTURES=1` and `ENABLE_SHARED_PRACTICE=1` in ignored `.env.local`. Set `RECOVERY_VERIFIER_KEY` once with a fresh value from `openssl rand -hex 32`. Leave `ENABLE_LOCAL_ROOMS` off. Run `bun run dev`. Use only sample data and restrict tunnel access to trusted testers.

Open the site at the address players will use. Host Copperbell and share the four-character **Campaign code** or use the copy icon beside the code to copy the invite link. On desktop the invitation stays in the upper right while the lobby is open. Codes are case-insensitive and unique to each hosted room. For recovery, open **Save private return code** off screen before reloading. The invitation lasts one hour or until start. The same tab remembers the invitation through reload. Each player joins from a separate browser profile, saves a private code, and opens the hero creator. Choose identity, class and stats, then review the summary and select **Ready up**. **Randomize** jumps to a complete summary. **Reroll stats** shuffles the other modifiers while keeping the highest in place. The DM starts once at least one player joins and everyone is ready. Use **Resume last room** on the original device or a private code in a new profile. Solo rehearsal is available below the room controls.

This mode uses an HttpOnly cookie per browser and checks for updates every 1.5 seconds. Embedded Postgres stores practice rooms in ignored `.practice-db/`, seeded on first use. Keep the key and directory private and stable. Use a separate clean checkout for `TEST_SHARED=1 bunx playwright test`. Production disables both practice modes.

## Run a solo rehearsal

Use Bun 1.4.5 and Node 24 for tooling from the repository root. No Supabase account or secrets are needed.

```sh
bun install --frozen-lockfile
ENABLE_LOCAL_FIXTURES=1 bun run dev
```

Open http://127.0.0.1:3000 in one tab. Choose **Copperbell · The Missing Festival Bell**. Recruit three to six heroes, propose the promise to find the bell and switch to DM. Confirm the proposal and climb to the belfry. Switch back to guest for each new decision. You can also select a short example to practice the proposal loop. Confirm to change the pack and available exit, or leave immediately to cancel the proposal. Advance and reset as DM. In DM mode select **Test both paths** to compare confirming actions with leaving immediately. The bots use independent copies of the current turn and return only step counts and outcomes. Both roles belong to the same local tester. Use only sample data. Reloading returns to the chooser and restarting the server discards all sessions.

Use **Map** for the route so far, **Characters** for current hero sheets and **Action trail** for public decisions and outcomes. Switch to DM for the private **Scene guide**. Open a discovery under **Behind the scene** to see a prompt, the hidden information and when to reveal it. The proposed move opens its related notes automatically. Each clue groups its read-aloud cue with eligible player responses and their outcomes. The desktop **Field guide** keeps reference tools in the right margin. These tools work in solo and durable practice. The two short examples have no heroes.

Solo rehearsal also accepts https://macmini.karim.cloud through a tunnel that preserves the Host header. Restrict tunnel access to trusted testers. Anyone who can reach this development site can start a sample session and switch to DM.

The flag can also go in ignored .env.local. Keep the server on loopback. Production serves a landing page and rejects rehearsal requests even with the flag.

## Run a durable practice room

Use a fresh **local** Supabase project with PostgreSQL 17 and anonymous sign-in. Keep this disposable and on loopback. The app refuses hosted targets and production. Use the Supabase CLI with Docker or a compatible engine. The [handoff](plans/architecture/build.md) lists the tested services. Keep local Supabase ports isolated from untrusted networks. Never link practice to the hosted production project.

1. Run `supabase start` at the repository root with the checked-in config. Confirm the project is `dungeonparty-dev` and all three migrations in `supabase/migrations` ran. On an existing disposable stack use `supabase migration up --local`. Keep the local credentials private.
2. In a trusted psql session on that local database, run `ALTER ROLE dungeon_runtime LOGIN;` then `\password dungeon_runtime` and set a fresh hex password. Supply the local owner connection in `MIGRATION_DATABASE_URL` only for `bun scripts/seed.mjs`. The seed expects a numeric loopback host, explicit port, database `postgres` and no query string. It leaves existing revisions intact. Never give the app the owner connection.
3. In ignored `.env.local`, set `ENABLE_LOCAL_ROOMS=1`, `APP_ORIGIN=http://127.0.0.1:3000`, `NEXT_PUBLIC_SUPABASE_URL` to the local API origin (normally `http://127.0.0.1:54321`), and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its publishable key. Set `DATABASE_URL` to `postgresql://dungeon_runtime:<password>@127.0.0.1:<db-port>/postgres`. Generate `RECOVERY_VERIFIER_KEY` once with `openssl rand -hex 32`. Keep it stable across restarts. Leave the solo flag off for multiplayer only.
4. Run `bun run dev`. Open http://127.0.0.1:3000 in four separate browser profiles for the campaign or three for a short example. Host a room and save your private DM return code separately from the four-character campaign code. Share only the invitation with the guests. Every guest saves a different private return code. For campaigns each guest chooses a hero and readies up before the DM starts. In short examples joining counts as ready. A guest proposes and the DM confirms or leaves. **Live** means the private channel is subscribed. **Polling** checks for changes about every five seconds. **Refresh room** forces a read. The DM can pause and resume with a proposal pending. If the DM stops sending heartbeats for 90 seconds the game pauses until explicitly resumed.
5. Restart Next.js and use **Resume last room** in the same profiles. To transfer a seat, enter its private code in a fresh profile and save the replacement. The old profile loses access on its next request. Each profile remembers only the latest room ID. Use synthetic data only. Rooms and anonymous accounts remain until the disposable database is removed.

Run `REQUIRE_REALTIME=1 bun run test:rooms` with the same local setup and Chromium installed. It starts and restarts Next.js on port 3197, overriding the app origin. Stop other Next dev processes first. It creates disposable practice data and expires a test room’s DM lease. Run `psql -v ON_ERROR_STOP=1 -f tests/rooms/policies.sql` as the local migration owner on that same database after both journeys. The policy check rolls back its test messages. Omit `REQUIRE_REALTIME` to exercise polling with Realtime disabled. Keep browser tracing and screenshots disabled for code handoff.

## Adventure workshop

The workshop requires the local room setup above. Keep it on http://127.0.0.1:3000/admin. The Cloudflare rehearsal hostname has no staff access. Use disposable, confirmed email/password accounts created in local Supabase Studio. In a local database owner session, substitute a confirmed local account UUID and grant only the intended role. Repeat for each assignment.

```sql
insert into dungeon.staff_roles(user_id, role)
select id, 'author' from auth.users
where id = '<local-account-uuid>' and not is_anonymous and email_confirmed_at is not null;
```

- An **author** imports a JSON file from `plans/architecture/examples/`. The workshop validates references and simulates two sample routes. A successful run does not establish that every branch is solvable.
- A **designer** saves a versioned minimum of 1–6 guests. Seeded campaigns default to one player. Short examples still require at least two.
- A **publisher** selects both drafts. Use a fresh version when changing a document. Publish, reload the practice lobby and host a new room. Restore a previous release to change the default for future rooms. Existing rooms retain their original adventure and rules. Solo examples remain fixed.

Run `bun run test:publishing` without external services. It creates an in-memory PGlite instance, applies the migrations with stub Auth and Realtime schema dependencies, then tests publication and room pins with the app database role. It does not exercise Supabase sign-in or concurrent connections.

## Release checks

See the [release checklist](plans/architecture/release.md), [playtesting protocol](plans/10-gameplay-testing.md) and [interface walkthrough](plans/11-interface.md). CI runs Chromium against a new disposable local Supabase stack on each push. Staff tests are restricted to that ephemeral setup. The production build intentionally keeps practice unavailable.

## Verify

```sh
bun run lint
bun run typecheck
bun run test
bun run test:publishing
bun run build
bun run test:production
bunx playwright install chromium
bun run test:e2e
```

The production HTTP smoke test needs the build. Playwright starts its own server on port 3197. With system Chromium, skip the browser download and run `CHROMIUM_PATH=/usr/bin/chromium bun run test:e2e`. Stop any other Next development server for this project first.

## Offline design baselines

Use Bun 1.4.5 (pinned in package.json). No dependency install is required for the offline examples.

```sh
bun run preview
bun run test
```

Commit bun.lock when dependencies change. Vercel targets Bun 1.4.x via vercel.json.

For a tabletop rehearsal, open the [DM guide](plans/07-facilitation.md). During the market encounter share only the [player PDF](plans/08-party.pdf). The repository is public and contains plot spoilers. Keep real secrets, identity data and private campaign assets outside Git.
