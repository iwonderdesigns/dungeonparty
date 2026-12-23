# Release readiness

**Local practice only.** Keep production closed until the release evidence below is reviewed. No hosted migration, Vercel release, remote staff enrollment or public room access is part of these changes.

| Area | Evidence available | Before public play |
|---|---|---|
| Content and rules | [Starter campaign](../09-starter-campaign.md), original short fixtures and automated branch tests | Review campaign copy, class and ability scope, tool balance and all ending obligations with a DM. |
| Multiplayer | Disposable database and authenticated local browser journeys | Repeat the room, policy, token refresh, member removal and outage drills on an isolated preview. Verify concurrency under expected load. |
| Interface | [Controls and keyboard checks](../11-interface.md) | Review screen readers, browser zoom, touch input, private display and recovery with people. |
| Human evidence | [Session protocol](../10-gameplay-testing.md) | Run both group sizes. Record observed outcomes and unresolved accessibility issues. |
| Content rights | Existing landscape `src/app/horizon.svg` originated in repository commit `ae5ddfd`. Campaign text and class cards derive from the checked-in plans. | Confirm ownership and permission for each asset, review derived rules and include the required attribution before distribution. Review dependency notices. |
| Deployment | Production smoke tests require local play, workshop and room endpoints to be unavailable. | Approve a separate hosted configuration, production authorization and environment isolation. Test backup restore, compatible rollback, retention, incident ownership and monitoring. |

## Source and change record

The character plan identifies material from [System Reference Document 5.1](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf) by Wizards of the Coast LLC under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode). Review the attribution statement on page 1 before publication. Dungeon Party uses simplified character cards, group challenges, zone movement, party approvals and campaign-specific recovery. The linked reference does not describe those house rules.

## Stop and recover

On an unexpected access grant or hidden-data disclosure, stop invitations and disable the affected route. Preserve only sanitized diagnostics. If a bad preset is selected, restore its predecessor by version. Confirm a newly created room and an older paused room independently. For an incompatible build, freeze mutations and use the [operations runbook](operations.md) before rolling back. Never overwrite immutable revisions or force an old room onto a new release.

## Opening illustration

`public/scenes/inn-noon-v1.webp` is an AI-generated preview created with OpenAI image generation from the opening scene description, encoded as WebP at 1942 × 809. It depicts only the public opening cues. The package supplies alternative text. Keep private discoveries out of public art. Review the preview for the final visual style and release permissions before distribution.

Copperbell 1.3.1 uses `public/scenes/inn-noon-v2.webp` (1944 × 809). The revised illustration removes the extra arm on the fiddler. Retain v1 for previously pinned rooms.
