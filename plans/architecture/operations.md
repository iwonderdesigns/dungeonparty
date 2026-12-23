# Delivery, testing and operations

This is a runbook for the implementation session. The hosted Supabase Dungeon Party project is reserved for production by owner decision. Keep practice, testing and seeding local. No hosted migration or deployment has run. Start offline using the [build guide](build.md). Use Bun for installs and scripts.

## Environment topology

| Environment | Data | Guardrails |
|---|---|---|
| Local offline | Deterministic memory adapter and sample content | Explicit dev/test-only switch. Production must fail closed on missing config. |
| Local connected | Local Supabase or dedicated development project | Disposable test rooms. Verify project identity before seed or migration. |
| Vercel preview | Dedicated nonproduction Supabase or isolated database branch with required Auth, Realtime and buckets | Use synthetic data. Unique test namespaces per run. Restrict previews and admin routes. No production variables. |
| Production | Dedicated Supabase project with region near Vercel compute | Controlled migrations, backups, budget alerts and named staff. No bots in live rooms. |

Use one Vercel application with separate environment bindings. Link an existing project first if available. Verify team, project, branch and Supabase project references before any hosted changes. Inspect the actual Vercel integration variable names and map them explicitly. Keep keys out of logs, chat, examples and Git. A build must not require querying a database.

| Suggested variable | Visibility and use |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public project URL and client-safe key. Validate against intended deployment before build. Public values ship with the client. |
| DATABASE_URL | Server-only pooled transaction connection with dedicated runtime permissions. Use postgres.js prepare:false and a small per-instance pool. |
| MIGRATION_DATABASE_URL | Trusted migration job only. Direct or session pool endpoint compatible with migrations. Never included in browser or ordinary deployment runtime. |
| SUPABASE_SECRET_KEY | Restricted server administration and Storage operations only if required. Bypasses ordinary policies. Never use to bypass caller checks. |
| RECOVERY_VERIFIER_KEY | Server-only managed secret. Track key version. Plan rotation without invalidating outstanding codes. |
| APP_ORIGIN, EXPECTED_SUPABASE_REF | Server-side origin and environment checks. Derive preview URLs from trusted platform config. No broad origin wildcard. |
| ENABLE_LOCAL_FIXTURES | Explicit local/test flag. Abort if true on a deployed environment. |

Keep an .env.example of empty names. At bootstrap verify CLI login and project linkage before pulling any dev settings. Never pull production secrets to run locally. Auth redirect allowlists for staff must be specific. Anonymous play has no OAuth callback requirement. Keep admin session storage independent from guest identity so starting a demo does not silently replace staff authentication.

## Deployment path

1. Preserve the pinned Bun package manager and existing preview/test scripts. Commit bun.lock when adding dependencies, then add lint, typecheck, unit tests, production build and a smoke page. Use bun run --bun next dev and bun run --bun next build for framework scripts. Record actual scripts in root README. Verify the app builds with a fixture injected for tests but rejects live room operations if required credentials are missing.
2. Connect the repository to Vercel under the chosen team. Choose the correct root and retain bunVersion: "1.4.x" in vercel.json. Verify the beta Bun runtime with the selected Next.js version in a preview before production. Use bun install --frozen-lockfile as the install command and bun run build as the build command once those inputs exist. Scope preview, development and production variables separately. Ensure preview deployments cannot access the production project. Do not expose public environment diagnostics beyond a minimal health indicator.
3. Choose one SQL migration history. Use Drizzle generation for tables and reviewed SQL for roles, grants, RLS, triggers and functions. Stage them in one ordered migration directory. Never run two migration ledgers against the same schema. No schema push or seeding on app startup or preview build. Test from empty and upgrade a copy of the previous schema. Verify policy behavior through end-user connections.
4. Enable anonymous auth with rate limiting and abuse protection. Create scoped staff roles through a trusted bootstrap operation. Configure private Realtime and Storage buckets, then prove that an ordinary auth token cannot access private data. Configure cleanup and backup retention before external trials.
5. Deploy a preview and run the three-browser flow. Run compatible add-only migrations before releasing dependent code. Gate production promotion until checks pass. Coordinate Git auto-deploy with migration order, using a staged change or explicit promotion. Remove obsolete columns only after all supported revisions and rollback builds no longer need them.
6. Release a campaign or preset by publishing a validated revision instead of rebuilding the app. Keep each original revision referenced by live or paused rooms. Track blob lifetimes and remove abandoned uploads after a safe grace period.

## Test pyramid

Today: run the root README Bun commands. The two Python baselines use Python 3.10+ standard library. For comparisons write to new scratch files. Avoid replacing tracked CSV evidence during exploration. The 123,000 combat trials and 63,000 three-fight runs measure different outcomes.

Proposed CI after scaffolding: bun install --frozen-lockfile, bun run lint, bun run typecheck, bun run test, bun run build. Add bun run test:db against isolated Postgres plus real Supabase policy checks. Run bun run test:e2e against a protected preview with synthetic identities. No privileged service keys in browser tests. Keep heavy simulations on demand outside request handlers.

| Test | Setup and required observation |
|---|---|
| Deterministic replay | Inject known dice. Rebuild from the same pre-state, actions, versions and rolls. Result and cost match, no new random draws. |
| Retry | Interrupt after commit before HTTP reply, resubmit identical ID. One action, one charge, one journal entry and the same receipt. Changed payload with same ID conflicts. |
| Race | Two clients spend last bread. One trade succeeds. Loser refreshes. Independent sill inspection remains available. |
| Visibility | DM, player A, player B, public display and outsider. Inspect responses, rendered page data, subscription payloads, signed URLs and cache. No forbidden facts, secrets or cross-room access. |
| Takeover | Rotate a seat via recovery. Old user denied reads and writes. Cached channel gets no new story. Repeated redemption fails. Lost response safely recoverable. |
| Network loss | Drop, duplicate and reorder events, including last notice. Resume at latest seq via version check. No duplicate roll animation. |
| Restart | Pause during bridge repair and redeploy. Preserve rope location, spent tracks, kit, counters, turn and lead. DM expiry blocks play until authorized resume. |
| Settings | Load old and new presets concurrently. Publish again then roll back. Verify old and late-joining heroes use pinned stats. Reject invalid config. |
| Content | Import Copperbell and train fixtures. Add a third through staff tooling. Same binary handles all. No restricted asset in public catalog. |
| Campaign routes | Exercise [Part 8](../08-authoring.md) early, late, mixed and interrupted routes. Check every loan and no duplicated achievements. |
| Accessibility | Keyboard only, muted, reduced motion, narrow screen, high zoom, silent player, non-color labels, focus returns to next action. |
| Solo rehearsals | Drive DM and multiple players in isolated browser contexts. Pause, step one bot action, replay known rolls and inspect authorized views. Practice identities never cross to real rooms. |

## Failure drills

- **Realtime down** — mark connection degraded, continue confirmed HTTP actions with fallback polling if snapshots are current. Recover by resubscribing then refetching. Back off and deduplicate fetches.
- **Database or auth outage** — disable unresolved actions. Show safe last view and retry status. Never grant a seat or fabricate an outcome offline. Retry a pending command only with its original ID.
- **Bad deployment** — roll back the Vercel release only if compatible with current data. Otherwise disable incompatible mutations, preserve rooms and deploy a forward fix. Test an old paused save. Do not undo schema changes blindly.
- **Bad campaign/preset** — move the default pointer to a known good revision for new games. Preserve affected rooms. Reproduce in a practice clone and provide an explicit migration if needed.
- **Data loss** — verify provider backup availability for the selected plan. Restore into an isolated project, validate room sequences, referenced revisions and access before cutover. Verify Storage objects separately. A database backup alone does not restore media bytes.

Measure only operational aggregates: request latency, pool waits, command conflicts, failures, reconnects, version lag, egress, realtime connections and function invocations. Exclude character names, codes, tokens, invite URLs, private dialogue and payloads. Keep error reporting redacted. Estimate per-room cost using active seats × refresh events and heartbeat/poll rate. Profile a six-player game plus DM before adding complexity. Check service quotas and restore options at launch rather than relying on a presumed free tier.

## First-session exit report

Record current commit, exact start/test commands, successfully demonstrated paths, test counts, outstanding risks, unapplied migrations, deployment state and next smallest task. Update README.md, plans/README.md and findings when decisions change. Never include secret values. If credentials are unavailable, finish the fixture-based slice first.
