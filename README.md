# Dungeon Party

A cooperative pixel-art RPG for 3–6 remote coworkers and one human game master. Join from a browser, pick a hero and play over an existing call. Aim for five-minute onboarding and a 45-minute adventure. No acting, RPG background or player signup required.

**Implementation starts [here](plans/12-architecture.md).** This repository contains planning documents, paper materials and offline experiments. At this handoff there is no web app, published campaign, provisioned infrastructure or completed human playtest.

| Need | Read |
|---|---|
| First coding session, stack, work order and boundaries | [Build guide](plans/architecture/build.md) |
| Guest identity, tables, concurrency, realtime and recovery | [Data and security](plans/architecture/data.md) |
| Requests, responses, screens and action semantics | [API and client](plans/architecture/api.md) |
| Multi-campaign engine, rules and examples | [Content contract](plans/architecture/content.md) |
| Deployments, environments, testing and recovery | [Operations](plans/architecture/operations.md) |
| RPG rules, design history and outstanding questions | [Plans index](plans/README.md) and [findings](plans/findings.md) |

## Run today

Use Node 22 or 24. No install required for the offline examples.

```sh
node plans/tuning/preview.mjs
node --test plans/tuning/preview.test.mjs plans/architecture/examples/contract.test.mjs
```

For a tabletop rehearsal, open the [DM guide](plans/07-facilitation.md). During the market encounter share only the [player PDF](plans/08-party.pdf). The repository is public and contains plot spoilers. Keep real secrets, identity data and private campaign assets outside Git.
