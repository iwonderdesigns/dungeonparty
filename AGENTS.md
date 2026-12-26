# Dungeon Party repository guide

Read README.md, plans/12-architecture.md and the relevant files in plans/architecture before implementing. Check git status and actual files before scaffolding. Update the handoff when an implementation milestone changes what can be run.

- Read [DESIGN.md](DESIGN.md) before creating or changing UI, then follow **Changing the UI** below.
- One Next.js App Router project at repository root on Vercel. Use TypeScript and managed Supabase Postgres, Auth, private Realtime and Storage. Keep gameplay and validation in server commands. Avoid a custom persistent server.
- Keep game logic independent of UI, database, clocks and network. Inject dice and time. Reuse the engine for play and automated testing.
- All adventures are data. No story IDs, class names or named NPC branches in generic UI, transport or command routing. Keep engine operations allowlisted. Test Copperbell and an unrelated package.
- Guest play requires no email. Room membership and role are checked on every read and write. Return audience-specific projections. Never expose full state, hidden story data, service credentials, codes or tokens in browser payloads, logs or public assets.
- Pin immutable rules and content per room. Keep staff tuning separate from DM actions. Make retries safe and reconnect from durable state.
- Use Bun for dependency management, scripts and the server runtime. Commit bun.lock when dependencies are added. Run the checks listed under **Checks**. Document unrun checks and blockers. Preserve previous simulations as reproducible baselines. Do not describe them as human playtests.
- Preserve the campaign worksheets, PDFs and existing local changes. Keep plans/findings.md current. Distinguish approved product constraints from proposed engineering defaults.

## Changing the UI

DESIGN.md is the standard for colors, type, wording, screen structure and shared components. The UI once had several versions of most controls, so keep to one of each.

1. **Search before building.** Look in `src/app` for the component or class that already does the job. Extend it if it is close. Add a new one only when nothing fits.
2. **Use tokens.** Colors, corners, control heights and text sizes come from the variables at the top of `src/app/style.css`. Do not add literal values in a screen's styles. `bun run lint` and `bun run test` reject most of them. Fix the cause before adding an exception.
3. **Use the approved words** in everything people read: GM, player, adventure, room, object. Database, API and code names stay as they are. Published story text is pinned.
4. **Protect work.** Ask with `useConfirm` before losing something Undo cannot restore. Keep Undo reachable for the rest. Never drop a private return code or unsaved draft silently.
5. **Remove what you replace.** Delete the old component, styles and wording in the same change.
6. **Keep the docs true.** If a change adds or alters a token, shared component, term or screen structure, update DESIGN.md in the same commit. Update README.md when the steps a person follows change. If DESIGN.md and the code disagree, find out which is right and fix the other.
7. **Look at it.** Check desktop and 320px widths, keyboard focus and Escape, and both the GM and player views.

Tests find controls by their visible or accessible names. When you rename one, search `tests` for the old name, including `tests/rooms` and `tests/publishing`, which need extra setup to run.

## Checks

| Command | Covers | Needs |
| --- | --- | --- |
| `bun run lint`, `bun run typecheck`, `bun run test` | UI rules, types, engine and contracts | Nothing |
| `bunx prettier --check "src/app/**/*.tsx" "tests/**/*.ts"` | Formatting. CI does not run it | Nothing |
| `bun run test:e2e` | Solo rehearsal | Chromium |
| `TEST_SHARED=1 bunx playwright test` | Room chooser, lobby and shared play | Chromium |
| `TEST_ROOMS=1 bunx playwright test --workers=1 -g "Workshop guards"` | Workshop editing with stubbed data | Chromium, plus placeholder values for `DATABASE_URL`, the public Supabase settings and `RECOVERY_VERIFIER_KEY` |
| `bun run test:rooms` | Durable rooms, staff tools and Workshop | A disposable local Supabase stack |
| `bun run test:publishing` | Publishing rules in an in-memory database | Nothing |
| `bun run build`, `bun run test:production` | Production build with practice disabled | The build, for the second command |

Browser tests start their own server on port 3197. Never run them, or any write, against the hosted Supabase project or someone's working database.
