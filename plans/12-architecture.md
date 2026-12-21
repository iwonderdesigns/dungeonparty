# 12 · Multiplayer architecture and adjustable rules | implementation handoff 0.5

Design started ahead of steps 9–11. Assume the tabletop flow works for planning purposes. No human playtest has occurred. Preserve that uncertainty by making balance experiments cheap, reversible and isolated. No production service or admin panel exists yet.

## Read in this order

| Document | Use it for |
|---|---|
| [Build guide and next-session prompt](architecture/build.md) | Constraints, modules, initial scaffold, milestones and rules to reconcile |
| [Content contract](architecture/content.md) | Story-independent behavior, authored operations, two example adventures |
| [Storage and identity](architecture/data.md) | Migration order, authoritative state, secret handling, disaster and retry boundaries |
| [API and client](architecture/api.md) | Role-scoped routes, command examples, concurrency, UI and reconnect protocol |
| [Operations](architecture/operations.md) | Environments, Vercel releases, migrations, failure drills and test plan |

Milestones 1–3 run locally. Both fixtures support solo rehearsal and durable HTTP practice with Supabase Auth and PostgreSQL. See the build guide for implemented routes, migration scope, test environment and remaining gaps. Private Realtime and the HTTP fallback run on the local stack. Keep all practice data local. Hosted deployment, admin and advanced rules remain specifications.

## What the game designer does

Open a separate, access-controlled Rules page. Duplicate the published preset, search for “wizard”, change starting HP from 7 to 9 and select Preview. The form shows the default, inherited value, effective value, where it came from, units, bounds and Reset. Show which character cards, scenes, and simulations use it. Give the draft a name and a reason. Run checks, start a private practice room, then choose whether to publish for new games. A rejected edit leaves the previous version intact. No code deployment for supported values.

| Control | Example | Who can change it |
|---|---|---|
| Engine behavior | Validate turn, charge once, determine visibility, sample dice | Code and tests only |
| Global preset | HP, potion amount, Power Strike advantage, inspiration cap | Authorized game designer |
| Campaign revision | Bridge targets, monster rosters by party size, hints, alternate endings | Author in a draft for that campaign |
| Room setup | Published preset and duration at lobby creation, guidance switchable anytime | DM, from permitted options |
| Private experiment | Specific allowed overrides for one test room | Designer only, before start |
| Live ruling | Apply a one-time modifier, skip optional scene, correct an item | DM through explicit game actions |

Keep tuning controls out of normal player and DM navigation. Hidden means restricted editing, not secret changes to the odds. The DM sees a summary of active house rules. Players see their actual HP, benefits, action costs and applicable modifiers before committing. Never send unrevealed enemy stats, DM notes, future consequences or admin credentials to a player. Do not provide a “force roll” switch.

## Recommended first deployment

**Selected direction: one Next.js App Router project on Vercel and one Supabase project per persistent environment.** The user selected Vercel, Bun and Supabase. Supabase was chosen over Neon for integrated private realtime, storage and anonymous identity. Neon with short polling is a reasonable fallback if we remove live push. No custom persistent server, separate Socket.IO deployment, Redis or always-running game process.

    Player / DM browser  ── HTTPS ──> Next.js Route Handlers on Vercel
             ↑                          │ validate intent, run TypeScript rules
             │                          ↓
    Supabase Realtime   <── trigger ── Supabase Postgres
       private room notice             snapshots, revisions, actions
    Designer → protected Next.js admin → published campaigns + Storage

- Use Next.js Route Handlers on Bun, Zod validation and Drizzle with the Supabase transaction pooler. vercel.json selects Bun 1.4.x; Vercel's Bun runtime is currently beta and needs preview validation before production. Run Next.js dev/build scripts explicitly on Bun as described in the build guide. Disable prepared statements for transaction mode. Run each command in one short transaction. Use a migration-compatible connection for schema changes. Keep Vercel compute near the database. No sessions, locks or scheduled game actions depend on a warm function.
- Use Supabase Auth anonymous sign-in for browser identity. Guests never enter a name beyond their character or supply an email. This creates a technical auth record, so define cleanup for abandoned identities. Keep identity separate from a character seat. A private recovery code lets a new anonymous identity reclaim the seat, revoking previous membership. Staff use identified sign-in with a separate explicit role check. Anonymous users must never qualify as staff.
- Browsers use the publishable key and a user-scoped token for Realtime. Use the Supabase client for anonymous token management. Verify the access token and current seat membership server-side for every room read or command. Never expose database credentials or secret keys. Keep raw game tables in an unexposed schema. Require private channels with membership-based Realtime authorization on realtime.messages. Deny browser broadcast writes. Keep admin edits outside room channels.
- Broadcast only a room version from a database trigger on committed room changes, using a private topic per room. Never broadcast the underlying row, private rolls, commands or story content. Each browser fetches its filtered view from a private, uncached Next.js endpoint. Coalesce duplicate notices. Subscribe first, then read the snapshot. Refresh on reconnect, tab focus, or a low-frequency version check to recover even a lost final notice. Fall back to polling if Realtime is unavailable. Presence is advisory only.
- Store public art in a public Storage bucket and unrevealed assets in a private bucket with short-lived authorized links. Import validated JSON campaign packages via admin, publish immutable revisions and pin each game to one revision. Test importing a second campaign without code changes. Replace the Copperbell-only demo catalog restrictions with per-package rule declarations before production.

### Minimal operations checklist

1. Connect the GitHub repository to one Vercel project. Provision Supabase once for production, enable anonymous sign-in, configure private Realtime access and apply versioned migrations for roles, tables, triggers, policies and buckets. Protect anonymous signup against abuse.
2. Scope project URL, publishable key, server-only pooled URL and any required secret keys by environment. Keep migration credentials in the migration job. Point Vercel previews to a separate nonproduction Supabase project or isolated branch. Fail closed if missing. Never use live rooms for previews.
3. Run type checks and automated tests on changes. Apply backward-compatible migrations once in a controlled release step before dependent application code, never per function or preview build. Run long simulations locally or in CI. Publishing a preset or campaign needs no Vercel deployment.
4. Smoke-test two guests plus a DM, blocked cross-room subscriptions, lost and duplicated notifications, an expired DM heartbeat and recovery after redeploy. Check connection, message, storage and invocation usage before choosing paid tiers. Test backup restoration before real sessions.

Treat these as modules with defined responsibilities inside the service.

- **Rules** takes current game state, validated intent, resolved rules and a dice source. Returns events or a rejection. No database or UI imports. Production draws server-side, tests inject known rolls, replay uses recorded results.
- **Content** defines scene cards, allowed actions, typed conditions and outcomes such as grant item, move object or reveal clue. Validate references and exit paths on publish. No executable campaign scripts or arbitrary formulas. Adding a new behavior such as teleportation requires a tested engine change. Adding an item using an existing heal effect requires data only.
- **Rooms** owns membership, progression, initiative, pending choices and persistence. It checks role, scene and turn and handles conflicts. Clients request actions by identifier and target. They cannot assert damage, healing, a cost, a dice result or authority.
- **Views** builds a fresh public, personal, DM or admin projection on the server. Requesting player preview as DM uses the real public projection. UI descriptions, dice previews and narration tokens use the same effective values as resolution. Avoid hardcoding “five successes” into copy or images.
- **Experiments** runs the same engine offline under fixed strategies, party mixes and reproducible dice streams. Compare clear rate, knockdowns before acting, turns per hero, potion use and unresolved exits. Keep legacy Python results as reference data. They do not automatically consume this configuration.

## Rule lifecycle

The [catalog](tuning/catalog.json) declares type, scope, default, permitted range or choices and label. Extend entries with units, help text, audience, dependencies and display grouping before building the form. Keep the initial catalog with code. Store editable preset revisions in Postgres. The public repository may hold example defaults. Never commit production experiments, guest codes or credentials.

1. Resolve catalog defaults → global preset → campaign-specific fields → authorized private test-room overrides. Presets and campaign fields have disjoint ownership. The last layer is absent in regular rooms. DM preferences never grant override privileges. Reset removes an override so the next lower value applies.
2. Reject unknown keys, invalid types, unsupported campaign IDs and invalid combinations at each layer. Check starting inspiration ≤ cap, no more than eight distinct bridge jobs needed, valid dice and bounded effects. Warn if the ordinary lever makes the borrowed wedge redundant. Show the exact reason beside the field.
3. Draft edits use revision checks to prevent two designers overwriting each other. Publication creates an immutable revision with a reason and change summary. Set the new-game default pointer atomically. Rollback selects an earlier revision for future rooms. Keep referenced revisions.
4. When creating a lobby, before character previews, save the **full resolved values**, sources, content revision, rules revision, engine compatibility version and state format version with the room. Reconnecting tomorrow, joining late or resuming after a release uses that room’s snapshot. A new player joining an older room starts under that room’s rules.
5. No automatic mid-session migration. To try a change now, duplicate a checkpoint into an isolated practice room with new guest capabilities. Never carry test outcomes back. For production upgrades support old engine semantics or provide a tested, explicit migration with checkpoint backup. A frozen configuration alone cannot preserve changed code.

## Multiplayer and recovery

Persist rooms with snapshot and sequence, participant slots with character name and role, capability verifiers, immutable content and rule revisions, and room actions with a unique command ID, actor slot, result and sequence. Keep public and restricted results separate. A full snapshot after every accepted action is affordable at this scale. Use the action history for corrections and diagnostics without requiring full event replay on every reconnect.

**Worked collision.** Pip offers theft while Willow proposes bread. Both proposals can coexist. DM confirms the trade for the letter’s current version. In one database transaction lock the room, check for a prior command ID, verify role and current object, consume one bread, transfer one signed letter, close the theft proposal, update the snapshot and append the outcome. Let the transaction trigger a version-only notification delivered after commit. A retry returns the original acknowledgement. A different stale theft request returns the new situation without charging or rolling. Use object versions for unrelated simultaneous exploration and turn numbers during combat.

If delivery fails after commit, fetch the latest authorized snapshot on reconnect or sequence gap. A database failure leaves no confirmed action. Pause freezes play, preserving proposals and private clues. Persist a DM heartbeat deadline. Check expiry on the next read or command, pausing before any gameplay change. No background timer is needed. Undo is a compensating action with a preview. Keep previous roll outcomes and never claim a revealed secret was erased.

## Guest access and privacy

No player-facing registration. The lobby invitation allows a new seat while open. Issue a separate opaque high-entropy recovery code per character and a distinct DM code. Redeem codes once over HTTPS against the validated anonymous identity and issue a replacement recovery code. Store only verifiers of the codes. Keep raw codes out of URLs, logs, analytics, recaps and exports. Rate-limit join and recovery, check browser origins, protect state-changing requests, rotate codes on replacement and revoke old access. DM can reissue a player seat after checking with that player on the call.

Use identified Supabase staff sign-in with a separate staff session and role allowlist. A DM code is never a designer credential. Authorize every admin operation server-side. A hidden route, query parameter or local browser flag cannot unlock it. Keep staff records separate from guest game data.

Store only game state and character aliases for participants. Keep free-form backstory local. Persist structured outcomes instead of raw proposals, voice, chat, emails or real names. Use predefined reasons for live adjustments. Give the DM a delete-room action and show the retention policy when creating the room. Decide an inactivity period before deployment. Avoid recording identifying telemetry during balancing.

## Try the local reference

From the repository root, after bun install --frozen-lockfile with Bun 1.4.5:

    bun run preview
    bun run test

Copy [trial.json](tuning/trial.json), edit the copy, then run the preview with its path as an argument. The example changes the wizard default in a preset and the bridge goal in one practice room. For causal experiments vary just one field per run. This is an offline demonstration of validation, precedence, immutable scalar snapshots and exact bridge odds. It does not authenticate users, store revisions or execute a campaign.

At +5 vs DC 12 throughout with no aids, moving from five to four successes before three setbacks raises early arrival from 64.7% to 74.4%. Mixed abilities, Help and equipment change that result. A shorter challenge can also reduce how many people get to lead.

## Cross-milestone acceptance scenarios

1. **First playable slice.** Create room, join two guests, inspect tower, resolve the bread conflict, pause and restore after process restart. Test retries and simultaneous confirmations. Confirm no unpublished or DM-only data appears in player responses.
2. **Tuning and release.** Implement the admin form and revision store. Run two simultaneous rooms with wizard HP 7 and 9. Reconnect to both, publish a new default, then roll back. Existing rooms must remain unchanged. Test a forged player edit and DM edit, including direct HTTP requests.
3. **Bridge and combat.** Share rule evaluation with automated bots. Check every legal roster size, failed checks, unused advantages, recovery, smoke duration and rest limits. Test that changing a potion from 5 to 3 changes the card, preview, actual healing and simulation together.
4. **Human validation when available.** Solo rehearsal can catch invalid choices, pacing estimates and state bugs. Only real players can assess fun, comfort speaking up, clarity and whether a first-time DM feels prepared.
