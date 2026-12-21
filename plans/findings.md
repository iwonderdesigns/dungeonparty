# Findings and open questions
Keep entries tied to a step. Label each as proposal, walkthrough, playtest observation or decision. Record evidence and what would change the rule. No human playtests yet.

| Step | Evidence | Finding | Next check |
|---|---|---|---|
| 01 | Scripted bridge | One archer hit left the wizard at 2/7. A maximum normal hit could down them. | Compare 7 HP, 9 HP and a defensive reaction. |
| 01 | Scripted bridge | One heal erased the full hit. Flame Burst removed one enemy and nearly finished another. | Compare parties with zero, one and two healers and vary enemy spacing. |
| 01 | Walkthrough | Smoke prevented a hit. Protect Ally and Mark Target may struggle to justify a whole action. Mage Hand depends on available props. | Track choices, prevented damage and unused turns. |
| 01 | Scripted bridge | Negotiation ended combat early in round two. | Time minor fights at 1–2 rounds, standard 2–3, hard 3–4 and bosses 4–6. |
| 01 | Rules review | Rest frequency, potions and encounter charges outside combat are unsettled. | Define before testing a full chapter. |
| 02 | Worked example | Two approaches to the paper can become a single assisted attempt. | Test lead switching and whether the fastest player dominates. |
| 02 | Walkthrough | A free route clue lets players skip the rest of the tower. | Check whether optional advantages and the rope tradeoff justify staying. |
| 02 | Proposal | Public clues reduce repetition but may interrupt narration. | Compare notebook updates with spoken recaps. |
| 02 | Proposal | A failed bracket check has a weak cost without time pressure. | Try giving the clue freely if the roll adds little. |
| 02 → 03 | Open | The goose can receive conflicting offers. | Decide who speaks, when to spend items and when a conversation becomes a party decision. |
| 03 | Proposal answering 02 | Party suggestions stay tentative until delivered. One lead resolves a goal. Trades cost on acceptance, consumed distractions on use. | Cancel a trade while another player proposes theft. Check the inventory and journal. |
| 03 | Rules review | A bard with +5 against DC 10 succeeds 80% normally and 96% with advantage. Help cannot improve Silver Tongue further. | Test whether showing evidence and non-CHA approaches keep others involved. |
| 03 | Walkthrough | Gribble’s toll buys passage. Surrender plus a route clue asks for more and warrants the example roll. | Test a failed parley and confirm the next turn and unspent sandwich. |
| 03 → 04 | Open | The rope and navigation clue could both apply to the first crossing. | Define whether automatic success preserves advantage for a later check. |
| 04 | Proposal answering 03 | Rope grants one progress. Tracks apply to the first rolled navigation check, including after the rope. | Check players can predict both benefits. |
| 04 | Exact model | At 70% per ordinary check, early arrival rises from 64.7% to 80.9% with both tower benefits. At 60% it rises from 42.0% to 62.7%. | Compare actual bonuses and frequency of Help. |
| 04 | Participation | With six heroes and no benefits at 70%, 33.1% of crossings end before six leads are possible. | Test pairs and silent clue sharing before rolls. |
| 04 → 08 | Campaign proposal | Early arrival grants a free question. Late arrival requires a favor. | Write both vendor branches at the goblin camp. |
| 05 | Simulation | Matched goblin patrols averaged 2.38–3.28 rounds. About half saw a knockdown. | Time three and six heroes at the table. |
| 05 | Simulation | Against four foes the example wizard went down 31.8% at 7 HP and 21.2% at 9. Opening Protect Ally increased modeled risk. | Test 9 HP and a defensive attack separately. |
| 05 | Simulation | Four fighters averaged 1.96 rounds and four bards 5.07. Pip secured a truce in 9.1% of original patrol fights. | Try objective shortcuts and an earlier morale cue. |
| 05 → 06 | Open | Potions and rest-limited powers were excluded. | Test recovery costs over consecutive fights. |
| 06 | Simulation | Five-HP potions plus a camp before fight three gave 90.6–97.7% three-patrol clears across three lineups. | Keep ability charges unchanged and test combat potions. |
| 06 | Simulation | Mean use was only 0.56–1.30 of four potions with camp. | Compare two pooled doses with four personal ones. |
| 06 | Proposal | Level milestones are shared. Personal pockets persist during absence. | Test late entry, a cancelled trade and reconnect without duplicate rewards. |
| 06 → 07 | Open | The mill tool loan and tower rope create separate return obligations. | Show outstanding loans and locations in the DM wrap-up. |
| 07 | Walkthrough | The lever and wedge had overlapping effects. Trial rule makes the lever stop one pulse and the wedge stop all remaining pulses. | Compare both against using wax to reach the key. |
| 07 | Proposal | First-time DMs can offer one visible maintenance round after two pre-turn knockdowns. | Check whether a rescue window is needed and record use separately from baseline combat. |
| 07 | Recovery drill | Undo can reverse a transaction but cannot retract a spoken secret. | Test a potion correction, private clue and mid-bridge pause with a new DM. |
| 07 → 08 | Authoring | Rope location, vendor loan and miller favor need independent resolution. | Trace early and late market arrivals, skipped loans and an unresolved bell before drafting the finale. |
| 08 | Route walkthrough | Late arrival changes the price of one answer. Directions and tool loan stay available. The vendor never consumes the miller’s letter. | Test declining both favor and loan. |
| 08 | Authoring | Recovering the bell, returning it and ringing it are distinct events. | Pause on the journey home and check that the apprentice stays hidden. |
| 08 → 09 | Open | A celebration can coexist with independent debts. | Draft wrap-up lines for rope, tin or tool, and cleanup. Check the short crossing and wax shortcut. |
| 08 revision | Market rehearsal | Keep directions, answer and loan independent. Unspent answer expires after a departure reminder in this trial. | Check the three-minute scene and whether players want to save questions. |
| 12 | Planning assumption | Treat the tabletop flow as viable for architecture work. No human trial took place. | Keep usability and enjoyment unverified. |
| 12 | Exact model | Four rather than five progress raises unaided early arrival from 64.7% to 74.4% at +5 vs DC 12. | Check participation before changing defaults. |
| 12 | Rule validation | A challenge can run out of jobs if target plus setbacks minus one exceeds eight. | Check authored job counts and preserve saved rules across releases. |
| 12 revision | Hosting | Vercel selected. Recommend Supabase private version notifications plus filtered Next.js reads. | Verify reconnect, seat recovery and preview isolation before launch. |
| 12 handoff | Implementation sequencing | Pin rules and content at lobby creation so character previews and late joins agree. First prove two fixture campaigns locally. | Replace the test-only condition walker with production schemas and server-side authorization. |
| 12 M1 | Automated walkthrough | Both examples use the same proposal, confirmation, conditional exit and reset logic. A repeated confirmation returns its original sequence. Skipping cancels pending effects. | Test concurrent seats and lost responses against Postgres in M2. |
| 12 M1 | Engineering default | One local tester controls both roles. Exact sequence and one pending proposal suffice for these fixtures. Vercel and Supabase are selected. | Replace simulated roles with verified membership for multiplayer. Keep independent proposals possible under object version checks. |
| 12 M2 | Automated walkthrough | For each fixture, two guests and a DM resumed after Next restarted. Concurrent confirmations produced one accepted change. Two fresh profiles raced to recover one seat. One won and the previous owner lost reads and retries. | Repeat on the full Supabase stack and test already-open subscriptions after rotation. |
| 12 M2 | Engineering default | Local practice uses a two-guest minimum, joining as readiness, one proposal, exact sequence, a one-hour invitation and manual refresh. Revision pins have empty tuning maps for these fixtures. | Preserve the 3–6 ready hero requirement for live play. Resolve retention and lost credentials before external trials. |
| 12 M3 | Owner decision | Reserve the hosted Supabase Dungeon Party project for production. Keep practice data local. | Review environment isolation and release procedures before any production migration. |
| 12 M3 | Automated walkthrough | Both adventures used private local Supabase notices. Pausing preserved the proposal. An expired lease rejected advancement and a heartbeat did not resume play. The previous owner lost access after a race to reclaim the seat. | Continue covering stale versions, dropped notices and provider outages during later gameplay work. |
| 12 M3 | Browser regression | A late HTTP response could clear the offline warning during disconnection. Check connectivity before reporting a successful sync. Both journeys caught up on reconnect. | Check suspended mobile tabs and slow networks before external use. |
| 12 tooling | Owner decision | Use Bun for dependency management, scripts and server runtime. CI uses bun.lock and Vercel targets Bun 1.4.x. | Verify hosted runtime compatibility before production. |
| 12 solo | Tunnel regression | Next.js accepted the development hostname but the rehearsal API rejected adventure starts. Allow the matching HTTPS host and origin for solo fixtures. | Keep multiplayer local and restrict tunnel access to trusted testers. |
| 12 M4 | Engineering default | Minimum guest count is a versioned local practice rule. The default is two. Publication swaps the campaign and preset together. | Retain the live 3–6 requirement. Confirm balancing knobs before extending presets. |
| 12 M4 | Automated integration | With PGlite and synthetic identities both examples survived changing the default, resuming an older room and restoring the earlier version. The runtime role can read staff roles without needing update grants. Solo bot paths left the original turn unchanged. | Check actual Supabase Auth, simultaneous transactions, browser flows and private updates on the local stack. |
| 09 M5 | Automated walkthrough | Three and six heroes reached both celebration variants. A failed bargain kept the party in the loft. Pausing the simulated crossing preserved the proposal and kit. The forced wipe left a cleanup obligation independent of the returned tin. | Measure onboarding, challenge length and shortcut use with people. |
| 09 M5 | Engineering default | The rehearsal chooser separates full campaigns and one-encounter examples. Repeating a lever action could cycle a bot. Each strategy now tries each action once per visit. | Exercise non-linear campaigns where an action legitimately repeats. |
| 12 M4 | Local Supabase CI | The original seed and first new release can have identical timestamps. Select a rollback by campaign and version. Before restarting a development server, disconnect the live reload socket to keep browser navigation deterministic. Both profile recoveries and the publish race passed on the disposable stack. | Repeat release recovery on an isolated preview before launch. |
| 11 M6 | Interface check | The solo role change and the proposal button can be separated by the party roster. Direct keyboard focus to the role switch, confirmation and roll outcome. Keep the role control in view on taller displays. | Test the sequence with screen readers and large text on real devices. |
