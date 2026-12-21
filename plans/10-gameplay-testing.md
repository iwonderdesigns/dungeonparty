# 10 · Gameplay testing and refinement

Use synthetic names. No calls, screens, seat codes or credentials need to be recorded. Count a human session only after real participants have played. The engine walkthroughs, CI browsers and older balance simulations are separate evidence.

## Reproduce before a session

Run the [repository checks](../README.md#verify) from a clean install. In CI, `verify` also drives Chromium. The `local-practice` job brings up a disposable Supabase project on the runner, installs migrations, seeds the examples, runs browser journeys in sequence and applies the rollback-only policy test. It has no hosted project link. On a developer machine follow the local room guide. Use a clean disposable stack for the original test presets.

| Question | Exercise | Expected result |
|---|---|---|
| Can the smallest and largest parties finish? | Run the early and late paths in `tests/adventure.test.ts` at three and six heroes. | Both reach the chime. Advancing without a bargain is rejected. |
| Is the room authoritative? | Try a second seat's lead and repeat an accepted proposal. | Reject the first request. Return the original receipt for the retry. |
| Can staff change defaults safely? | Publish twice against one release, restore by version, then revoke access. | One write wins. Both existing rooms resume with their own minimums. Further staff requests fail. |
| Can we recover? | Pause with a proposed crossing job. Restart the app, reconnect every profile and confirm the job twice with the same ID. | The rope point survives. All guests see the same roll with only one counter change. |
| Can a group fail forward? | Defend until the patrol downs everyone. Return only the borrowed tool. | The party reaches the loft with 1 HP each. Cleanup remains outstanding. |
| Can guests play silently? | Use keyboard controls and Help. Do not speak. | The lead receives one advantage. A screen reader should announce the outcome once. Verify with a person. |

## Worked observation and decision

Record the initial party size, route, first action time, time per scene, prompts requiring explanation, attempts lost after reconnect and unresolved obligations. If the group stalls at the job list, ask the lead to identify the next available job and explain what a setback costs. A long pause alone does not indicate difficulty. Record whether they were planning, waiting for permission or searching for a control.

## Human sessions pending

Run one three-hero session and one six-hero session with a separate DM. Include a new DM, a silent player and a narrow-screen participant. Measure the five-minute onboarding and 45-minute session goals. Ask each participant what they believed would happen before the last trade, whose turn it was after reconnect and which controls they could not reach. Log observations in findings before changing targets or balance. Do not overwrite the existing CSV baselines.
