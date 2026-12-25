# Campaign and rules contract

## Author workflow

1. Draft an invitation, DM truth, pacing budget and ending using [the worksheet](../campaign-template.md). Build a shortest route that survives every optional failure. Decide which state changes have later consequences.
2. Start with one JSON document. As content grows split into manifest, scenes, encounters, actors, items, assets and scoped settings. Resolve these into one canonical validated document at import time. Keep authoring paths local to a package. A visual editor can later emit the same format.
3. Validate a draft, inspect every audience, dry-run success and failure, and publish an immutable revision. Pin catalog, rules and campaign when creating a lobby, before character previews. Retire revisions from new listings without breaking existing saves. A semver label is human-readable. Use immutable revision IDs for references.
4. Import and publish another compatible package through staff tooling without a code deployment. Keep application behavior generic. Source control is useful for reviewing authored files but a Git commit is not the publication mechanism.

## First executable specification

[The tower](examples/copperbell.json) and [the carriage](examples/midnight-express.json) are two-scene demonstrations. Each ends at a placeholder destination; neither is a finished campaign. Run [the test](examples/contract.test.mjs) with the root README command. Its small reference evaluator only checks the sample vocabulary. It has no runtime validation, authorization, persistence or transactional guarantees. Implement strict production schemas separately and reuse these files as fixtures.

| Field | v1 minimum |
|---|---|
| schemaVersion, id, version, title | Integer 1, unique stable package slug, release label, public plain text |
| entry, scenes | Existing entry ID and array of unique scene IDs. Terminal scenes declare terminal=true. Other scenes have at least one reachable exit. |
| items, facts | Local unique item IDs and typed initial facts. Fixtures start with empty story inventory and boolean facts. No cross-room globals. |
| scene.read, scene.dm | Approved player copy and restricted private directions. Never serialize raw scene to a guest. |
| actions | Local stable ID, descriptive label including cost, requires, resolution and effects. Target by scene visit and action ID. |
| requires | Exactly one predicate: all(list), not(predicate), hasItem or fact with equals. Extend with any, role/class, clue, objective, valid target and encounter status after tests. Empty or ill-typed expressions rejected. |
| resolution | partyConfirmation creates a proposal. Execute after DM confirmation and revalidation. Extend with direct, abilityCheck, groupChallenge, dialogue, partyVote, combat and rest. |
| effects | Ordered allowlisted commands. Use givePartyItem, spendItem, setFact, damageLead, revealPiece or encounter. Resolve against a temporary state and validate the entire result before committing. An invalid later effect cancels all. |
| exits | Label, to and requires. Return only available exits. DM confirms departure; leaving cancels open proposals with no pending charge. |

Scope IDs by revision and entity kind. Proposed limits for initial import are 1 MiB JSON, 100 scenes, 50 scene actions plus up to two object interactions per map piece, predicate depth 8, 32 effects per outcome. Reject unknown fields, duplicate IDs, reserved property names, mismatched primitive types, dangling references and unsupported engine versions. Produce errors with a path and suggested correction. No dynamic imports from content, script execution, HTML or arbitrary remote fetches. For archive support later, bound compressed and expanded size, sanitize paths, reject symlinks and external references, allowlist media types, check rights and alt text. Stage files privately until publish. Enforce path authorization independently of hidden filenames.

## Expansion set

- Extend facts with declared booleans, bounded integers and enums. Derive conditions such as lift availability from one canonical rope location in the full adventure. The example's boolean is a two-scene simplification. Validate consistency if storing an inventory item and location. Persistent effects target party, one character, named recipients or DM. Scene-only buffs expire on exit. One-time claims require a unique scope (room, milestone or visit).
- An ability check declares an allowed modifier, optional proficiency, DC or validated rule reference, help policy, visible stakes, cost timing and two outcome lists. A distraction spends its cost on attempt. A trade spends on acceptance. Failure changes the situation and grants an alternative route. No duplicate rolls for the same goal. Reject outcome loops without player input.
- The generic skill challenge takes progress and failure targets, a list of distinct jobs, repeat policy and completion effects. If each job is usable once, validate that available jobs suffice for target + setbacks − 1 in every supported party. A class-specific shortcut cannot be a required job. Provide a retreat route. Do not hardcode the number eight.
- Tactical encounters reference reusable monster stat blocks, party-size rosters, connected zones, visible hazards, initiative policy, end conditions, surrender triggers and defeat alternatives. Use a deterministic event ordering: action cost → roll → effects → reactions explicitly allowed by rules → check objectives and defeat → morale prompts → end-turn expiry → zone/round effects → next eligible participant. Re-evaluate victory after damage from hazards. No skipped turns after a pause.
- Dialogue uses authored lines, eligibility, delivery vs private suggestion, consequences and fallback. Puzzles define named clues, public controls and fallback if a player passes. Journal entries come from structured confirmed outcomes. Per-scene short/extended variants preserve costs and obligations.
- Scope media keys and alt text to the same audience as their reveal. Never return a hidden portrait path, file metadata or descriptive spoiler before a reveal. Record creative source, license and rights clearance. The first slice can use accessible text and original placeholders.

## Balancing without code edits

Separate global capability catalog (engine-defined keys/types/ranges), immutable published presets, package knobs declared against known components, and staff-only test overrides. Reference values by key inside typed parameters. Never evaluate arbitrary expressions. Use one resolver for server actions, previews, printed descriptions and bots. A setting changes behavior only if the engine consumes it. A brand-new capability requires code, tests and a minimum engine version.

The [offline preview](../tuning/preview.mjs) deliberately knows one adventure. Replace its literal campaign ID, bridge arithmetic and mill warning with declarations and component validators. An adventure without a bridge should load without any bridge keys. Validate sources on each layer and again after merge. Source labels are staff-only. Build the form from bounds, labels, options, grouping, descriptions and Reset. Preview the actual value and affected UI before release. Test false, zero, missing, reset, conflicts and invalid ranges separately. Draft changes must never alter a live room.

## Import test routes

Two packages, same operations and renderer. Try taking an item, skipping it, resolving an old proposal after changing scenes, granting twice and seeing hidden notes in an unauthorized view. Reject invalid fixture copies for unknown operation, malformed nested predicates and invalid exit. Traverse the static graph for unreachable scenes and missing terminals. Conditional solvability still needs scripted walks; graph reachability alone is insufficient. Test an author importing a new package with application build unchanged.
