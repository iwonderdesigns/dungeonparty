# Dungeon Party

A cooperative pixel-art RPG for 3–6 remote coworkers and one human game master. Join from a browser, pick a hero and play over an existing call. Aim for five-minute onboarding and a 45-minute adventure. No acting, RPG background or player signup required.

**[Implementation roadmap](plans/architecture/build.md) · Milestone 1** runs two local, two-scene rehearsals. No campaign is published, no infrastructure is provisioned and no human playtest has taken place.

| Need | Read |
|---|---|
| First coding session, stack, work order and boundaries | [Build guide](plans/architecture/build.md) |
| Guest identity, tables, concurrency, realtime and recovery | [Data and security](plans/architecture/data.md) |
| Requests, responses, screens and action semantics | [API and client](plans/architecture/api.md) |
| Multi-campaign engine, rules and examples | [Content contract](plans/architecture/content.md) |
| Deployments, environments, testing and recovery | [Operations](plans/architecture/operations.md) |
| RPG rules, design history and outstanding questions | [Plans index](plans/README.md) and [findings](plans/findings.md) |

## Run a solo rehearsal

Use Node 24 and npm from the repository root. No Supabase account or secrets are needed.

```sh
npm ci
ENABLE_LOCAL_FIXTURES=1 npm run dev
```

Open http://127.0.0.1:3000 in one tab. Choose either example, propose an action as the guest and switch to DM. Confirm to change the pack and available exit, or leave immediately to cancel the proposal. Advance and reset as DM. Both roles belong to the same local tester. Use only sample data. Reloading returns to the chooser and restarting the server discards all sessions.

The flag can also go in ignored .env.local. Keep the server on loopback. Production serves a landing page and rejects rehearsal requests even with the flag. Online rooms and anonymous seat recovery are planned for Milestone 2.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:production
npx playwright install chromium
npm run test:e2e
```

The production HTTP smoke test needs the build. Playwright starts its own server on port 3197. With system Chromium, skip the browser download and run `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Stop any other Next development server for this project first.

## Offline design baselines

Use Node 22 or 24. No install required for the offline examples.

```sh
node plans/tuning/preview.mjs
node --test plans/tuning/preview.test.mjs plans/architecture/examples/contract.test.mjs
```

For a tabletop rehearsal, open the [DM guide](plans/07-facilitation.md). During the market encounter share only the [player PDF](plans/08-party.pdf). The repository is public and contains plot spoilers. Keep real secrets, identity data and private campaign assets outside Git.
