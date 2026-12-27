# Implementation handoff · start here

## Scene map authoring with MCP

The [scene map workflow](../../README.md#design-scene-maps-with-mcp) adds three prompts and three owner-scoped reads. The agent proposes edits. Preview applies the same map operations to a copy and returns a schematic and diagnostics. Saving uses the existing revision-checked batch. No migration or additional service is required. Run `bun run test` for context and movement checks and `bun run test:publishing` for stdio and HTTP integration against disposable data.

## Fog region corners

The Workshop uses the same map-space projection for Shift-click and Shift-drag. Run the Workshop guards check for zoomed drag, modifier toggling and undo, or `bun run test` for angle and boundary cases.

## Grid movement

The server, drag preview and animated map use `heroPath` from `src/contracts/maps.ts`. It walks four directions through open squares and ignores hidden objects. Each accepted move saves the destination in one command. Map viewers animate between committed positions. Run `bun run test` for pathfinding and command validation and `bun run test:e2e` for the animated detour and reduced motion.

## Player exploration

Rehearsals and rooms render `PlayerScreen` once `playsGame` is true. Before that, players get the story and hero picker. `usePlayerScreen` keeps the open tab and what has been seen above the screen, so a rehearsal’s role switch does not reset it. The state is local and starts fresh after a reload. The Field guide is now for GMs only. This changes no commands or projections. The engine still accepts map moves during combat, but the player screen does not offer them. Playwright checks object selection, fit at 320px and desktop widths, expansion and Escape in `tests/e2e/adventure.spec.ts`. Workshop player previews use the same compact controls. The player map uses its existing nearby squares for details, hover text and action buttons. This presentation change leaves command eligibility unchanged. GM and editing tools remain separate.

## Party discoveries

Confirmed map inspections and their unlocked follow-ups add optional public metadata to the existing bounded journal. Older rolled follow-ups are linked on read by matching the public location and action label to the latest retained unlock. No migration is needed. Unread counts are local to the mounted view. The Workshop preview returns inspection entries for the current preview session. Run `bun run test:e2e` for the simulated inspection sequence and `bun run test:publishing` for preview visibility.

## Proposals from an old view

`play` in `src/server/rooms.ts` normally refuses a command whose `observedSeq` is behind the room. A `propose` is accepted when every missed action is another seat’s `help` or `moveMapPiece`. The engine then checks the scene, lead, pending proposal and eligibility against the current state. `bun run test:publishing` covers both the accepted and refused cases.

## Shared dice

New journal entries can hold structured dice outcomes. Older entries remain readable. The engine records the injected draws with the command’s observed sequence. The GM, players, rehearsal and map preview use those values for presentation. No database migration is needed. Run `bun run test` and `TEST_SHARED=1 bunx playwright test` to check face orientation, roll recording and delivery across browsers.

The GM can also request a roll with `requestRoll`. The open request is stored in the room snapshot. `roll` is accepted only from the chosen seat and `cancelRoll` only from the GM. The server draws the dice, and the result changes no facts, items or HP. This needs no database migration.

## Local startup

After [local room setup](../../README.md#run-a-durable-practice-room), `bun run dev:full` starts local Supabase before the existing loopback dev server. It supports the default Podman machine on macOS. It does not seed or reset the database.

## Shared UI and draft safety

See the [UI audit follow-up](../ui-audit/README.md) for the shared components and visual checks. Run `TEST_SHARED=1 bun run test:e2e --workers=1` for room entry and hero creation. With the local room setup, `bun run test:rooms -g "Workshop guards"` exercises the editor using simulated auth, draft and artwork responses. No new migration is required.

## Adventure authoring MCP

[Enable MCP](../../README.md#adventure-authoring-with-mcp) with the local Workshop and migrations through `20261225000100_mcp.sql`. The stateless HTTP route and Bun stdio adapter share 24 tools. OAuth grants use hashed codes and rotating credentials, a separate encrypted Supabase session per client and a live creator identity check. The Workshop continues to own revision checks and private file handling. The remote issuer is limited to the configured HTTPS development tunnel.

Run `bun run test` and `bun run test:publishing`. For the consent, editor and revocation browser test run `TEST_MCP_BROWSER=1 bun run test:publishing` in an isolated checkout with Chromium, Node on PATH and port 3197 free. This uses disposable PostgreSQL and simulated Auth and Storage. Verify the OS keyring, real local Supabase and a ChatGPT attachment over the tunnel separately before relying on those integrations.

## Custom scene objects

[Custom scene objects](../../README.md#custom-scene-objects) use the existing piece data with `sprite: "Custom"` and a required `symbol` containing one Unicode grapheme. The Workshop and MCP use the same validation. The optional draft field `customObjects` holds reusable names, glyphs and image references for the adventure. MCP authors can use `save_custom_object` after `attach_artwork` to add a placed design to the selector. The Workshop seeds missing libraries from distinct custom pieces across scenes. An explicit empty list stays empty. Only placed copies enter published maps. Optional piece images use the same private uploads and revision pins as scene artwork. Room access follows the visible piece projection. No migration is needed.

## Scene map item links

[Map interactions](../../README.md#inspection-and-collection) compile into object-specific actions. Inspections, failed checks and pickups persist in the room snapshot. Use the success and failure controls for private outcome images, traps, inventory changes, reveals and encounters. No migration is needed. Run `bun run test` and `bun run test:publishing` for eligibility, rehearsal and shared pickup checks.

## Scene, item and action images

Apply local migrations through `20261224000300_adventure_images.sql` with Supabase Storage running. [Workshop images](../../README.md#scene-and-item-images) share the private story-maps bucket. Hosting pins WebP copies per revision. Image requests check membership and the requesting seat’s current view. [Action photos](../../README.md#scene-actions-and-routes) use the same private bucket. Only successful confirmations add the success image to the public journal. No further migration is required. Run `bun run test:publishing` for access and reveal checks.

## Story Map and fog of war

Apply the local migrations through `20261224000200_story_fog.sql` with Storage running. [Story Map](../../README.md#story-map) supports private custom artwork, zoom and polygon regions. Rehearsal and newly hosted private adventures use the same Story Map, [fog of war](../../README.md#fog-of-war) and audience projections for both Journey views. Adventures without regions show the full background. Rooms without a pinned Story Map keep the schematic route. Workshop preview and play compile a temporary draft that allows unfinished routes and placeholder text. Check and Host require complete routes, endings and valid fog triggers.

Run `bun run test` and `bun run test:publishing` for trigger, projection, authorization, replay and masked pixel checks. A two-profile Chromium walkthrough on local Supabase covered an uploaded map, author preview, manual changes and entry reveals. The full disposable-stack browser suite is CI-only. No human playtest.

## Milestone 8 · scene maps

[Scene map controls](../../README.md#scene-maps) share an SVG renderer between the Workshop and Field Guide. Maps are optional in pinned campaigns. Per-scene overrides use the existing JSON snapshot and room sequence. No SQL migration. Run `bun run test` and `bun run test:publishing` for projection, revisit, stale move and pending proposal checks. The Workshop’s **Preview as player** compiles just the open scene into an isolated in-memory rehearsal and sends the guest map to the Field Guide renderer. Run the simulated Workshop browser check with `bun run test:rooms -g "Workshop guards"`. Human touch checks remain open.

## Milestone 7 · private Adventure Workshop

[Local setup and author flow](../../README.md#adventure-workshop-for-gms) require the fourth migration and local Supabase Auth. Guest play and staff publishing remain separate. Run `bun run test:publishing` for creator ownership, stale revisions, rehearsal and private admission. The disposable CI workshop browser journey now includes a creator without active staff permissions. Full browser, email and human testing remain open. Milestone 6 is still in progress.

## Milestone 6 · local release QA in progress

See [shared rehearsal](../../README.md#host-a-shared-rehearsal) for the opt-in, single-process development lobby. The landing page opens on Host. Invitation links select Join. Resume contains seat recovery. The lobby accepts four-character campaign codes and existing 16-digit hexadecimal invitations until expiry. Private return codes remain separate. One ready player plus the DM can start a seeded campaign. Higher published minimums still apply. Both multiplayer modes use the same locked room commands and guest projections. Guests use a four-step hero dialog. Rerolls are server commands with private per-seat drafts. The selected modifiers persist for checks, initiative and character sheets. Older heroes use their original class modifiers. The DM can review private opening notes and inspect ready heroes. Existing active rooms keep their original recruitment flow.

Copperbell 1.3.0 adds the opening illustration to the solo and newly seeded campaign. Copperbell 1.2.0 added a private DM guide with conditional clue status, proposal-linked prompts and outcome previews. Only current-scene guidance is projected to the DM. The previous revision added authored scene locations, goals, action hints and private DM guidance. Solo uses the new file directly. New databases seed it by default. In an existing local catalog, import and publish the revised JSON through the workshop for new rooms. Seeding deliberately leaves an existing default and old room pins alone. Legacy saves start recording from their current location. The snapshot keeps the latest 100 visits and 256 resolved events, shared between guest and DM. Reset clears both. No database migration is needed.

The DM guide groups available moves and outcomes under the matching current-scene clues. Map, Characters and Action trail share a fixed desktop sidebar and an inline mobile toolbar. Shared campaigns include a role-specific turn guide and read-only previews for supporting players. The shared browser suite covers focus from proposal through DM review and exit. Screen-reader and human checks remain open.

See the [release matrix](release.md). The solo UI now directs focus to the next decision and the lobby lists minimum guest counts from the published rules. Run the keyboard test at a narrow viewport as part of `bun run test:e2e`. The CI runner owns its local Supabase instance. No hosted database or deployment is needed to run the suite. Human play, assistive technology, rights approval, operations drills and a protected deployment remain open.

## Milestone 5 · starter campaign

[Part 09](../09-starter-campaign.md) describes the playable route and current scope. Run the solo harness or seed the local stack again to add the new package without changing existing pins. The package extends the v1 interpreter with opt-in party state, checks, challenges, inventory costs, encounter turns and conditional narration. Existing small examples keep their original vocabulary and save format. The browser supplies intents. Seats and dice come from the server. Shared campaigns now require hero selection before start. Synthetic rehearsal paths do not constitute human playtests.

Run the [root checks](../../README.md#verify). The campaign journey includes three- and six-hero branches, pause serialization, a solo Chromium route and a four-profile restart during a pending job. Production remains disabled. Check the latest CI before marking the browser journeys verified.

## Milestone 4 · local workshop checkpoint

See [workshop setup](../../README.md#adventure-workshop). Apply the third migration before running local rooms. The loopback-only workshop uses confirmed Supabase identities and checks active staff roles on each request. Import immutable draft snapshots, publish campaign and preset pairs and restore a release without redeploying. The first practice knob is minimum guest count. Lobby creation reads the pair together. Existing rooms read their saved values. Solo DM simulations clone the current turn in memory and never write to room storage.

Verified both packages with `bun run test:publishing` against PGlite using synthetic users. Covered paused room resume, stale publication, immutable version conflicts, restore, separate staff roles and guest thresholds. The route tests mock the Auth response. The solo tunnel returned unchanged turns after both simulations. Production smoke tests deny the workshop. No hosted changes or human playtests.

The [Milestone 4 CI run](https://github.com/iwonderdesigns/dungeonparty/actions/runs/50789210565) passed on a disposable Supabase stack with Chromium. It verified staff sign-in and revocation, a race between two publish requests, restart and recovery of both room versions, Realtime and policy checks. The bots follow the first available option in each strategy. They do not exhaustively explore branches.

## Milestone 3 handoff

Base commit `ae5ddfd` on `codex/milestone-1` with the M2 and M3 working tree changes. Use the [root setup](../../README.md). **Keep practice data local.** The owner reserved the hosted Dungeon Party project for production. MCP inspection found a healthy empty project with anonymous sign-in disabled. No hosted migrations, data, settings changes or deployment.

- `20261221000200_live_rooms.sql` adds a private receive policy for the exact current room and channel epoch. The transaction trigger sends an updated sequence, plus a refresh on the previous topic at takeover. Supabase adds a message ID. Nothing in a notification authorizes access. Recheck membership for every GET view, GET version, POST heartbeat and command. Server reads determine effective pause. Expired leases commit one system pause before further play. Only the DM can resume.
- `src/client/follow.ts` subscribes, checks version after subscription and reconnect, coalesces signals and checks on focus. Visible clients check about every 30 seconds when subscribed or 5 seconds in fallback. Visible active DMs renew every 20 seconds with a 90-second deadline. Offline controls stay disabled until an authorized read. The verification suite expires only a synthetic room's deadline using the local runtime role.
- Verified with Node 24, local Supabase CLI under rootless Podman, PostgreSQL, Auth, Kong, PostgREST and Realtime. Used `supabase start -x storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`. The two migrations applied from scratch. `REQUIRE_REALTIME=1 bun run test:rooms` runs two Chromium journeys using five profiles each. SQL policy checks use `tests/rooms/policies.sql`. The local Data API rejected the private schema. Both journeys also passed with the Realtime container stopped. Lint, typecheck, 11 Vitest cases, both legacy Node suites, production build, two production isolation checks and two solo journeys passed. No human playtests. Deployment, real staff enrollment and hosted recovery drills remain open.

## Milestone 2 handoff

Base commit `ae5ddfd` on `codex/milestone-1`. [Setup and verification](../../README.md) include the new `bun run test:rooms` suite. The durable practice gate passed locally on both examples. Production still serves only the landing page and rejects both practice routes.

- The local project config and one reviewed SQL migration are in `supabase/`. Seed trusted example revisions with `scripts/seed.mjs`. Drizzle runs parameterized SQL over postgres.js with prepared statements disabled. The runtime role can read revisions and update only the mutable room fields. Rooms pin both revisions at creation. The practice rule map and sources are empty because these actions use no numerical tuning. No staff, publishing, storage or Realtime objects are installed.
- The browser creates an anonymous Supabase session on first use. The server verifies every token with Auth. POST to `/api/v1/rooms`, `/join` or `/recover` under the v1 prefix with Idempotency-Key and the matching type in the body. GET the current seat's view from `/api/v1/rooms/:id/view` and POST moves to `/api/v1/rooms/:id/commands`. See `src/contracts/room.ts`. Slot zero is the DM. Joining counts as ready. Two guests can start practice with DM approval. A one-hour invite closes at start. Refresh manually after others act.
- Admission receipts bind the subject and seat generation. Recovery rotates the verifier and increments the binding and channel epoch under a room lock. Commands require the current binding for replay. The client generates random codes locally, displays them once and retains only the room ID alongside the Supabase session after handoff. Losing a code and browser profile can strand a seat. Local counters throttle admissions per subject and across loopback. Receipts live with the room. No automated retention, deletion, invite reissue or DM rescue flow yet.
- Verified on Node 24.24.0 with lint, typecheck, 10 Vitest cases, both legacy Node suites, production build, two production isolation checks, two Chromium solo journeys and two multiplayer journeys. The latter each run a DM and two guests, restart the Next process, then race two more anonymous profiles to recover a seat. Tested against isolated PostgreSQL 17.12 and Supabase Auth v2.200.0 with a temporary loopback adapter for the Auth URL prefix. Docker access was unavailable. The Supabase CLI stack, hosted gateway, managed policies and deployment remain unverified. No human trials.

## Milestone 1 handoff

Base commit `b25cad2`. See [root instructions](../../README.md) for setup and checks. Node 24.x, Next 16.5.3, React 19.3.1, Tailwind 4.3.5 and TypeScript 5.9.3 are locked with npm. Native buttons and original placeholder landscape SVG are sufficient for the two text scenes. Revisit accessible primitives during interface design.

- The server-only registry in `src/server/local.ts` loads the two existing JSON examples. Add another trusted fixture there without changing the engine, routes or renderer. No uploads or published revisions yet. The v1 interpreter supports boolean conditions, unique party items and one open proposal. Static graph checks cannot prove conditional solvability.
- `POST /api/rehearsal` is a local solo harness with a session cookie, explicit role switch and exact sequence checks. The latest rehearsal shares a cookie across tabs. The adapter retains up to 64 sessions per process. Never reuse its role switch or memory storage for live rooms. Reset advances visit and sequence to invalidate stale requests.
- Checkpoint verification includes 15 original Node checks, 8 Vitest cases, two Chromium journeys and a production isolation smoke test. No Supabase migrations, hosted tests, Vercel deployment or human playtests. The sample actions have no numerical rules or dice. The offline tuning model remains separate.

## Next-session prompt

> Continue the Milestone 6 readiness review with the latest CI run and the human session protocol. Keep hosted production untouched. Record the remaining human, accessibility, rights and operations checks.

## Product contract

The user prioritizes simple deployment, anonymous return visits, multiple independent campaigns, hidden balance controls and solo testing. The game supplements the team's call. No video, voice capture, coworker directory, account signup or performance leaderboard. One DM facilitates. No need for an AI service. A new DM should be ready in ten minutes. An individual can play silently and skip any prompt. A late joiner gets the party level. Pausing must work mid-turn.

The first full campaign is The Trouble at Copperbell Inn. Start at the inn, investigate the tower, cross the broken bridge, visit Nib's stall, recover the dragon's drinking cup at the mill and ring the bell at the festival. Captain Gribble is a separate combat test. See [authoring](../08-authoring.md). The proposed SRD 5.1 foundation requires checking applicable attribution and actual licensed material before distribution. Use original assets with source and rights recorded.

Assume the manual flow is workable for design only. No player trials have established fun, turn duration or clarity. Parts 9–11 remain deliverables in parallel with engineering. Story rules live in 01–08. This architecture governs platform choices. If an older rule conflicts, document the resolution in findings. Keep later simulations distinct from old baselines.

## Stack and boundaries

User choices: Next.js frontend and backend, Vercel deployment, Bun instead of npm/Node. Adopt Supabase for integrated Postgres, anonymous Auth, Realtime and Storage. No Neon dependency, Docker requirement for the deployed app, Socket.IO host, Redis or persistent room worker. Proposed defaults below can change with evidence.

- Bun 1.4.5 is pinned in package.json. Use Bun for installs and scripts, commit bun.lock when dependencies are added, and use bun install --frozen-lockfile in CI. vercel.json selects Bun 1.4.x for hosted functions; Vercel manages patch versions and this runtime is currently beta. Select mutually supported stable Next.js, React and Tailwind versions at scaffold time. Record exact resolved versions. Keep strict TypeScript, ESLint, App Router and src directory. Tailwind and selected shadcn/ui primitives for accessible controls. Set dev/build scripts to bun run --bun next dev / bun run --bun next build so framework binaries do not fall back to Node.
- Server Components for public catalog and static layout. Client islands for room subscriptions, dice animation and interaction. Next.js Route Handlers running on Bun are the command entry point, not Edge functions. Use Zod for boundary validation and inferred types. Use Drizzle with postgres.js for SQL. Supabase JS for anonymous identity, private subscriptions and file access. Use Bun's test runner and Playwright once scaffolded. Existing node:fs, node:url and node:assert imports use Bun's compatible standard library, not a separate Node runtime.
- Scaffold in a temporary sibling if the generator refuses a populated directory. Transfer only intended files, preserve Git history, AGENTS.md, README and plans. Avoid nested Git repositories. Include a secrets-safe .gitignore from the first commit.
- Prefer one app with these logical directories. These are proposed paths, not existing files.

```text
src/app/                       pages, layouts, route handlers
src/components/                accessible shared primitives
src/features/{lobby,play,dm,admin}/   screens consuming allowed views
src/contracts/                 versioned Zod DTOs and campaign schemas
src/engine/                    rules, commands, reducer, dice interface
src/engine/content/            condition evaluator, allowed effects, validation
src/server/auth/               principal, role checks and guest recovery
src/server/db/                 Drizzle tables and transaction helpers
src/server/rooms/              handlers, repository, projection and corrections
src/server/publishing/         drafts, validation, revision pinning
src/client/                    room connection, reconnection and version store
supabase/migrations/           ordered SQL including constraints and RLS
campaigns/                     original public source content, never served raw
tests/{fixtures,integration,e2e}/
scripts/                       local import, benchmark and verification commands
```

Use server-only guards on secrets, repositories, private content and projection internals. Browser code imports public contracts only. Never put raw packages under public/. Avoid passing a whole room as a Server Component prop. Snapshot responses and private pages are uncached. No package should import a screen from the engine. Use dependency checks in CI.

## Build order and completion gates

| Milestone | Implement and demonstrate | Stop condition for declaring it complete |
|---|---|---|
| 1. Offline walking skeleton | Scaffold without losing plans. Define package and command types, in-memory repository adapter limited to tests/local development, generic scene renderer, DM confirmation and guest view. Load both example packages. | Same renderer runs both. Resolve one action exactly once, show a conditional exit, prove secrets excluded, advance and reset. Local modes cannot activate in deployed production. bun run build succeeds without querying a live room. |
| 2. Durable rooms | Auth, SQL migrations, lobby, joining, roles, recovery, idempotent commands and private snapshots. | Two guest browser contexts and one DM can play the first scene via HTTP, survive restart and reclaim a seat. Former owner loses access. Concurrent conflicts charge once. |
| 3. Live rooms | Private version signals, catch-up, fallback polling, pause and reconnect. | Cross-room access denied. Simulate lost, duplicate and reordered notices plus redeploy. No duplicate dice or effects. |
| 4. Rules and author tools | Staff permissions, immutable versions, validation, two campaign imports, publish/rollback, practice-only bots and cloned checkpoints. | Publish without a deployment. Concurrent rooms keep different pinned values and content. An old save resumes. |
| 5. Game systems | Character selection, support, checks, dialogue, bridge jobs, inventory, tactical combat, mill puzzle and endings. | Scripted success, failure and interruption paths for three and six heroes. Part 09 is playable end to end. |
| 6. Release | Finish accessible player/DM UI, rights review, environment isolation, operations drills and QA. | Complete the release matrix. Clearly identify any remaining human test debt. |

M1 is small enough to start without any external resources. Example one demonstrates a tower choice, not a complete campaign. M2 uses a practice-only smaller party for the two-browser test. Production start requires 3–6 ready heroes and one DM. A room can continue after an absence. No staff dashboard, payment system, marketplace, full visual editor or AI authoring in M1.

## Rules defaults to reconcile

Use [level-one cards](../01-characters.md) including 7 HP wizard and advantage on Power Strike in the baseline. Use [inventory](../06-inventory.md) to resolve the older potion placeholder at 5 HP. Trial 9 HP, Guardian Strike and reduced Power Strike separately. Default bridge 5 progress / 3 setbacks, DC 12 typical with explicit job exceptions. Lever pauses one pulse and wedge disables the belt in the Copperbell trial. Start with no automatic difficulty intervention. Match rewards to [Part 8](../08-authoring.md). Session budget, role-specific control surfaces and resume procedures follow [Part 7](../07-facilitation.md).

## Decisions still open

Proposed defaults are sufficient to prototype. Before external use settle the retention window, trusted staff enrollment, DM code loss policy, production region and service budget, licenses and legal copy. Before full game balance settle short-rest cadence, duration edge cases and duplicate class effects. Before campaign publication complete final media, all six scene cards and accessible alternatives. Do not fabricate human feedback.
