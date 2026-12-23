# API, room protocol and user experience

All names below are proposed v1 contracts. Mount under /api/v1 using Next.js App Router Route Handlers running on Bun, not Edge functions. UUIDs for room, seat, proposal and command IDs. Pass codes only in POST bodies. Require validated bearer identity except public listings. Return Cache-Control: private, no-store for all personalized data. Limit body sizes, reject unknown fields, use UTC timestamps and a decimal string for database sequence numbers. Compare sequences numerically.

| Endpoint | Request and effect | Access |
|---|---|---|
| GET /campaigns, /campaigns/:slug | Public title, teaser, cover, duration choices, compatible published preset names and player range | Public |
| POST /rooms | Campaign slug, preset ID, duration, mode, replacement recovery secret. Resolve current immutable revisions and pin rules when lobby is created. Return room and DM seat IDs plus invite access. | Guest, practice restricted to designer |
| POST /join | Invite code and fresh recovery secret. Reserve existing or new slot under room lock. Late joins require DM approval at a scene boundary. | Guest |
| POST /recover | Current and replacement recovery secrets. Rotate and rebind atomically. | New guest identity |
| GET /rooms/:id/view | Self-scoped projection including version and realtime descriptor. Optional audience=party for DM screen sharing. | Active seat |
| GET /rooms/:id/version | Current sequence, epoch and effective pause status. No state. | Active seat |
| POST /rooms/:id/commands | Validated intent envelope. Return receipt with command ID and committed version. Restricted results come through the refreshed view. | Active seat per command |
| POST /rooms/:id/heartbeat | Extend DM lease while eligible. Cannot silently resume an expired lease. | Active DM |
| POST /rooms/:id/invites | Rotate or close lobby access. Use a separate response if privately issuing a fresh code. | DM |
| POST /rooms/:id/media | Asset key. Verify currently revealed and allowed for this audience, then return short-lived access. | Active seat |
| DELETE /rooms/:id | Explicit confirmation, current version, revoke seats and remove room data. | DM |
| POST /admin/drafts, PATCH /admin/drafts/:id | Kind, content, expected draft revision for updates. | Author or designer by kind |
| POST /admin/drafts/:id/validate, /publish | Return structured findings or atomically publish immutable revision plus new default pointer. | Editor for preview, publisher for release |
| POST /admin/practice | Authorized overrides and optional checkpoint. New isolated room, synthetic seats, no guest credentials copied. | Designer |

Use Idempotency-Key on non-command mutations, commandId on gameplay. Bind retries to verified subject and identical intent. A lobby invite is an invitation to join, not a recovery credential. Optional share links use a fragment read locally and immediately cleared. Do not include codes in URL paths or analytics.

## Example envelope

```json
{
  "commandId": "bfae3611-cabb-4bc8-8a02-403e2311c042",
  "observedSeq": "41",
  "sceneVisit": "visit-2",
  "type": "proposal.confirm",
  "payload": {
    "proposalId": "93703d5c-99a6-48d6-9cf3-9fbc05338084",
    "expectedObjectVersion": 3
  }
}
```

A committed receipt returns commandId, acceptedSeq and replayed. Keep private results in the view. Errors return a stable code, safe message, optional current version and recommended next action. Do not include stack traces, credential details, private object IDs or hidden outcomes.

| Status | Examples | Client behavior |
|---|---|---|
| 400 / 422 | Invalid input, impossible target, validation issue | Correct choice, never silently change intent |
| 401 / 403 / 404 | Session expired, forbidden role or unknown room | Refresh auth once, then recover. Conceal inaccessible rooms |
| 409 | Stale object, wrong turn, paused, duplicate key mismatch | Refetch. Ask for a new choice if still relevant |
| 429 | Rate limit | Honor Retry-After |
| 5xx / offline | Result unknown | Check version and retry same command ID with backoff |

## Command families and concurrency

- Lobby: choose ancestry/class and alias, randomize, ready. DM starts with eligible seats and locked content. Derive HP and equipment on server. Duplicate classes allowed. Late arrival gets current milestone and a single kit.
- Exploration: look, share clue, propose approach, help, roll requested check, withdraw. Distinct objects can advance independently even if observedSeq is old. Revalidate visit, referenced object, targets and resource versions under lock. A stale visit cannot act in a revisited scene. One lead, one credible helper. Private brainstorm stays off the NPC record until confirmation.
- DM: confirm/reject shared proposal, request custom check, reveal, advance, begin encounter, operate foes, grant reward, pause, resume, undo and correct. Use exact sequence on scene changes, undo and multi-party commitments where required. Preview cost and consequences again when anything material changes.
- Combat: move, ability, use item, help, defend, revive, parley, end turn. Require active turn ID and remaining action budget. Revalidate target zone, visibility, range, charges and effects. Downed heroes get only their permitted support actions. Track durations by explicit round/turn boundaries. Resolve lethal damage, morale and alternative victory before auto-advancing.
- Resources: offer, accept, equip at rest, administer, spend inspiration, milestone choice. Confirm owner and shared cost at commitment. A canceled request costs nothing. Record one-time rewards with unique room/award keys and visit semantics where repeatable.

### Worked trace

At sequence 40, Pip proposes theft. At 41, Willow proposes a bread trade. Both reference the letter at version 3. DM confirms the trade at 42. Consume one crust and deliver one signed letter, closing both proposals. A retry returns 42. Another confirmation fails without revealing an unpublished decision or rolling dice. An independent earlier inspection of the sill may still succeed if the same visit is open. If the next action is undo, restore linked effects as a new event without erasing 42.

## Client protocol

Connect to private channel using an authorized descriptor from a first view. After subscription succeeds, immediately read the view again to cover the initial race. Server sends only game.updated with version string. Maintain highest requested version, refetch once per burst and discard older responses. If a response trails the latest notice, refetch until caught up with bounded backoff. On token refresh update Realtime authentication, rejoin after epoch change, and discard cached private state on logout or denial. Pause background polling for hidden tabs and refresh on focus. Suggested starting intervals: visible version check every 30s, fallback every 5s with jitter, DM heartbeat every 20s with 90s grace. Tune against costs and browser suspensions. Display stale state and disable new confirmed actions while offline. Reconcile a pending receipt before enabling resubmission.

Use public event IDs to animate newly seen rolls once. A reconnect shows the last result without replaying a long animation queue. Reduced motion skips animation. Announcements have text equivalents, sound is independently muted. Keep dice results separate from animation timing. Keyboard navigation, readable object lists and click-to-contribute are essential. No task requires speaking or pixel hunting.

## Views and routes

| Page | Contents |
|---|---|
| /, /campaigns, /campaigns/[slug] | Public listings only, no unpublished media or solutions |
| /create, /join, /resume | Invitation, private code handoff, character setup and ready state |
| /game/[roomId] | Version, status, location, visible objects, eligible actions with costs and previews, party summary, own character, named clues, public journal |
| /game/[roomId]/display | DM's separate shareable window. Public projection only, omit even personal clues, tokens and proposals. No restricted data in hydration or network payloads. |
| /game/[roomId]/dm | Guided/compact modes, DM facts, suggestions, pending choices, party status, pace and consequence previews. Never guest recovery secrets. |
| /admin | Staff-only campaign, rules, media, revision and practice tools. Staff access alone does not grant play-room membership. |

State progression: lobby → active → paused → active → ended. Within active use one current scene and encounter mode. Pausing retains mode, counters and pending proposals. Ending allows recap reads and deletion. Distinguish a pause from a rest. Advancing a scene must not spend an unresolved proposal or reveal a future secret.
