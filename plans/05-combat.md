# 05 · Combat balance and monster design | v0.1

Use one foe per hero as a first estimate for the goblin patrol below. Keep the original three-foe fight for a quick introduction. Test 9 wizard HP and a more useful defensive turn. [Chapter 01](01-characters.md) remains the comparison ruleset. These are proposed variants pending playtests.

## Build a patrol

Start with one captain. Alternate scouts and archers, starting with a scout. Keep archers apart from the main group. Give players a visible way to close the gap or change the battlefield. The bridge in this chapter is Gribble’s standalone test, separate from the campaign’s [broken bridge](04-cooperation.md).

| Heroes | Captain + scouts + archers | Win | Mean rounds | Actions both sides | Any hero down | Original three foes, mean rounds |
|---|---|---:|---:|---:|---:|---:|
| 3 | 1 + 1 + 1 | 93.0% | 3.28 | 13.24 | 51.1% | 3.28 |
| 4 | 1 + 2 + 1 | 98.5% | 2.81 | 14.81 | 48.9% | 2.32 |
| 5 | 1 + 2 + 2 | 99.8% | 2.63 | 17.13 | 51.9% | 1.92 |
| 6 | 1 + 3 + 2 | 99.9% | 2.38 | 18.25 | 49.3% | 1.61 |

For a first session, prioritize opportunities to act and recover over increasing losses. At six heroes the original fight ends in one round 40.7% of the time. At three heroes adding just one scout drops wins to 82.5%. Keep extra pressure optional. For six, group DM narration while rolling attacks separately. Time actual turns before promising a five-minute fight.

## DM cards

Use one attack per turn, plus the captain’s one order. Each foe has WIS +0. The visible cue lets players anticipate the ability. Optional movement, cover and morale below are for table play.

| Foe | Stats | Behavior and cue | Counterplay and morale |
|---|---|---|---|
| Pot-helmet captain | 18 HP, AC 14, DEX +1, scimitar +5 for 1d8+2 | Raises a ladle before ordering one standing ally to attack immediately, once per encounter on his turn. | Drop allies first or bargain. Below 5 HP lower the sword and mention lunch. |
| Toll scout | 7 HP, AC 12, DEX +2, blade +4 for 1d6+1 | Tests a loose plank, targets isolated heroes, may retreat one zone after a hit. | Block the escape with a dropped cargo net. Surrenders if alone. |
| Crate archer | 6 HP, AC 12, DEX +2, bow +4 for 1d6+1 | Moves behind crates for +2 AC vs ranged attacks from other zones. | Tip crates or close the distance. Offers directions in exchange for safe passage when cornered. |

**Run it.** Put heroes in the forest, melee foes on the bridge and archers on the far bank. Ask for the toll before initiative. Show a hanging net, crates and the captain's lunch bag. Allow a simple adjacent interaction to tip crates or release the net as an action. Use [the truce rules](03-dialogue.md) when someone proposes terms. On defeat, open the next scene in the toll hut with a chance to work off the debt.

**Write a new monster.** Choose a job, borrow the closest stat line, give it one visible trick, a way to thwart it, a motive and an exit condition. Mark anything granting extra attacks or denying a player turn for separate testing. Change one variable per trial. Don't extrapolate this table to solo bosses.

**Untested mill finale.** For four heroes reskin the captain as a wind-up mill keeper, two scouts as broom guards and an archer as a flour sprayer. Replace the extra order with a flashing belt that pulls everyone in the wheel zone one zone toward the hopper at round end. No damage. A nearby lever stops it. A hero in the wheel zone can reach the keeper's winding key and spend an action to shut the guards down. Foreshadow the key before initiative. Record whether the team discovers this shortcut and everyone gets to act.

## What changed in the model

Among mixed four-hero teams against four foes, the chance of going down at least once when present was fighter 5.7%, ranger 11.6%, cleric 12.3%, rogue 20.1%, bard 20.8%, wizard 32.1%. The party can win after a knockdown. These rates do not measure individual contribution.

For Bramble, Pip, Lyra and Willow against four foes, change one tactic at a time.

| Trial | Wins | Rounds | Any down | Wizard down |
|---|---:|---:|---:|---:|
| Baseline | 98.4% | 2.63 | 53.6% | 31.8% |
| Wizard 9 HP | 99.0% | 2.57 | 46.9% | 21.2% |
| No healing | 95.6% | 2.72 | 53.2% | 32.9% |
| Opening smoke | 97.6% | 2.84 | 53.6% | 32.9% |
| All enemies together | 98.5% | 2.47 | 52.9% | 18.5% |
| Fire Bolt only | 96.5% | 3.27 | 61.5% | 39.9% |
| Opening Protect Ally | 97.2% | 2.93 | 63.1% | 38.1% |
| Power Strike without advantage | 97.2% | 2.88 | 58.1% | 36.8% |

- **Try 9 HP.** Wizard knockdowns fell 10.6 percentage points. Keep the original numbers for comparison.
- **Test a defensive attack.** Spending the opening attack on protection left more enemies acting. Try a basic strike plus +3 AC to one ally in the same zone against the next attack before the fighter's next turn. It replaces Protect Ally and cannot combine with Power Strike. Test separately. Smoke here expires at round end, so late initiative limits its value.
- **Keep healing for now.** With fighter, wizard, cleric and bard, disabling healing lowered wins from 99.6% to 93.8%. Try longer adventuring days before changing charges.
- **Check repeated classes.** Four fighters averaged 1.96 rounds, rangers 2.45, rogues 2.89, wizards 2.20, clerics 4.82 and bards 5.07. Removing Power Strike advantage brought fighters to 2.45. Try an environmental shortcut for support-heavy groups. Keep duplicate classes available.
- **Signal negotiation early.** In the original patrol, waiting for Pip’s turn with the captain at 1–4 HP produced a successful truce in only 9.1% of all fights. This includes fights without an opportunity. Try letting the captain call for terms immediately when first wounded below half but still standing. Keep actual negotiation on a player turn.

## Reproduction and limits

[Python model](combat.py) · [Full results](combat.csv). From the workspace run `python plans/combat.py` for CSV on stdout. 41 scenarios × 3,000 fights, seed 521 reset per scenario. Numeric teams cycle evenly through distinct class combinations. Other labels specify the lineup. F fighter, R ranger, P rogue, W wizard, C cleric, B bard. K captain, S scout, A archer. Class columns report percent ever down conditional on presence. Dry disables healing, plain removes Power Strike advantage, nine changes wizard HP. Typical worst-case sampling uncertainty roughly ±1.8 percentage points per 3,000-fight rate, larger for subsets. Small gaps deserve retesting.

Fresh encounters, random initiative ties, free melee access between two adjacent zones, no cover or retreats. Enemies target random standing heroes. Captain orders immediately if possible. Heroes focus lowest HP, Double Shot stays on one foe. Wizard bursts the largest group twice. Cleric and bard heal the lowest proportional HP at 40% or below including revivals, otherwise attack. Actions count actor turns and orders, excluding downed turns. Truce tests give Pip one +1 vs DC 10 attempt with a sandwich. Wins include deals. No ancestry, signatures, potions, inspiration, universal revives, downed support or DM improvisation. No claim about measured playtime or enjoyment.

## First human test
Run three and six heroes with the scaled patrol. Then replay four with just one proposed variant. Record minutes, turns missed, knockdowns before first action, unused support, and whether players noticed the surrender cue. Ask who felt they changed the outcome. Revisit after Part 06 defines potion costs.
