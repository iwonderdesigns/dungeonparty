# Implementation handoff · start here

## Milestone 1 handoff

Base commit `b25cad2`. See [root instructions](../../README.md) for setup and checks. Node 24.x, Next 16.5.3, React 19.3.1, Tailwind 4.3.5 and TypeScript 5.9.3 are locked with npm. Native buttons and original placeholder landscape SVG are sufficient for the two text scenes. Revisit accessible primitives during interface design.

- The server-only registry in `src/server/local.ts` loads the two existing JSON examples. Add another trusted fixture there without changing the engine, routes or renderer. No uploads or published revisions yet. The v1 interpreter supports boolean conditions, unique party items and one open proposal. Static graph checks cannot prove conditional solvability.
- `POST /api/rehearsal` is a local solo harness with a session cookie, explicit role switch and exact sequence checks. The latest rehearsal shares a cookie across tabs. The adapter retains up to 64 sessions per process. Never reuse its role switch or memory storage for live rooms. Reset advances visit and sequence to invalidate stale requests.
- Checkpoint verification includes 15 original Node checks, 8 Vitest cases, two Chromium journeys and a production isolation smoke test. No Supabase migrations, hosted tests, Vercel deployment or human playtests. The sample actions have no numerical rules or dice. The offline tuning model remains separate.

## Next-session prompt

> Read AGENTS.md, the root README and architecture documents. Start Milestone 2 with an isolated Supabase development target and the first reviewed migrations from [data](data.md). Establish verified anonymous identity, immutable revision pins at room creation and membership-scoped reads. Then implement transactional commands, joining and recovery. Prove two guests plus one DM can resume after restart. Keep local rehearsals working and defer Realtime until persistence passes.

## Product contract

The user prioritizes simple deployment, anonymous return visits, multiple independent campaigns, hidden balance controls and solo testing. The game supplements the team's call. No video, voice capture, coworker directory, account signup or performance leaderboard. One DM facilitates. No need for an AI service. A new DM should be ready in ten minutes. An individual can play silently and skip any prompt. A late joiner gets the party level. Pausing must work mid-turn.

The first full campaign is The Trouble at Copperbell Inn. Start at the inn, investigate the tower, cross the broken bridge, visit Nib's stall, recover the dragon's drinking cup at the mill and ring the bell at the festival. Captain Gribble is a separate combat test. See [authoring](../08-authoring.md). The proposed SRD 5.1 foundation requires checking applicable attribution and actual licensed material before distribution. Use original assets with source and rights recorded.

Assume the manual flow is workable for design only. No player trials have established fun, turn duration or clarity. Parts 9–11 remain deliverables in parallel with engineering. Story rules live in 01–08. This architecture governs platform choices. If an older rule conflicts, document the resolution in findings. Keep later simulations distinct from old baselines.

## Stack and boundaries

User choices: Next.js frontend and backend, Vercel deployment. Adopt Supabase for integrated Postgres, anonymous Auth, Realtime and Storage. No Neon dependency, Docker requirement for the deployed app, Socket.IO host, Redis or persistent room worker. Proposed defaults below can change with evidence.

- npm and a committed package-lock. Pin a Vercel-supported Node LTS in package.json and local tooling, starting with 24 if supported. Select mutually supported stable Next.js, React and Tailwind versions at scaffold time. Record exact resolved versions. Keep strict TypeScript, ESLint, App Router and src directory. Tailwind and selected shadcn/ui primitives for accessible controls.
- Server Components for public catalog and static layout. Client islands for room subscriptions, dice animation and interaction. Node.js Route Handlers are the command entry point. Use Zod for boundary validation and inferred types. Use Drizzle with postgres.js for SQL. Supabase JS for anonymous identity, private subscriptions and file access. Use Vitest and Playwright once scaffolded.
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
| 1. Offline walking skeleton | Scaffold without losing plans. Define package and command types, in-memory repository adapter limited to tests/local development, generic scene renderer, DM confirmation and guest view. Load both example packages. | Same renderer runs both. Resolve one action exactly once, show a conditional exit, prove secrets excluded, advance and reset. Local modes cannot activate in deployed production. npm run build succeeds without querying a live room. |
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
