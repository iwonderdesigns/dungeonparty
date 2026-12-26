# Dungeon Party repository guide

Read README.md, plans/12-architecture.md and the relevant files in plans/architecture before implementing. Check git status and actual files before scaffolding. Update the handoff when an implementation milestone changes what can be run.

- Read [DESIGN.md](DESIGN.md) before creating or changing UI. Follow its patterns for new screens and existing UI cleanup, and run the applicable review checks.
- One Next.js App Router project at repository root on Vercel. Use TypeScript and managed Supabase Postgres, Auth, private Realtime and Storage. Keep gameplay and validation in server commands. Avoid a custom persistent server.
- Keep game logic independent of UI, database, clocks and network. Inject dice and time. Reuse the engine for play and automated testing.
- All adventures are data. No story IDs, class names or named NPC branches in generic UI, transport or command routing. Keep engine operations allowlisted. Test Copperbell and an unrelated package.
- Guest play requires no email. Room membership and role are checked on every read and write. Return audience-specific projections. Never expose full state, hidden story data, service credentials, codes or tokens in browser payloads, logs or public assets.
- Pin immutable rules and content per room. Keep staff tuning separate from DM actions. Make retries safe and reconnect from durable state.
- Use Bun for dependency management, scripts and the server runtime. Commit bun.lock when dependencies are added. At initial handoff run the two Bun commands in README.md. When app scripts exist, run the relevant type, unit, integration and browser checks. Document unrun checks and blockers. Preserve previous simulations as reproducible baselines. Do not describe them as human playtests.
- Preserve the campaign worksheets, PDFs and existing local changes. Keep plans/findings.md current. Distinguish approved product constraints from proposed engineering defaults.
