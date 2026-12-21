# 06 · Inventory, treasure and progression | v0.1

First playtest proposal. For Copperbell, start each character with one 5 HP potion. Give the party one shared tool choice in the market. End the one-shot with a festival keepsake. For a longer campaign, also offer a level-up at the chapter break.

## What a player carries

| Location | Capacity | What goes here |
|---|---|---|
| Equipped | One class loadout plus one charm | Starting weapons, armor and signature tools stay together. Switch weapons automatically. Only one charm effect active. |
| Pockets | Two single-use items | Start with one potion and one empty space. Show these beside combat actions. |
| Party pack | One supply space per active hero | Extra consumables, trade goods and shared tools. Each item takes one space. |
| Story items | Uncapped, shared | Letters, keys, borrowed rope and anything needed to advance. Track location and condition. |
| Journal | Uncapped | Clues, titles, outstanding favors and cosmetic keepsakes. |

No weight, ammunition tracking or individual currency in the first adventure. Show quantity, effect, owner, use timing and any cost before confirmation. Class gear never occupies pockets. A tool does only what its description allows, even when stored as a story item.

**Example view after the tower**

    PIP   5 / 9 HP         Pockets   [Potion +5] [Empty]
    Party pack   2 / 4     Bread ×1 · Repair wax ×1
    Story items            Signed introduction · Tower rope (rigged)
    Promise                Return the rope to restore the lift

Between encounters, offer, accept, equip and redistribute freely. Owners approve personal transfers. Use the [party decision rules](03-dialogue.md) for contested loot, promises and shared spending. A confirmed action spends an item once. A failed distraction consumes bread already thrown. A refused trade keeps it. If full, offer use, swap, leave or decline. Never silently discard anything. An unclaimed optional reward can stay at its source.

In combat use a pocket item as the action. Give one to a willing ally in the same zone as an action, or administer it directly. The pack is closed during combat except for explicitly scene-ready tools and story interactions. Allow a quick gear check before initiative where the story permits.

## Healing and rests

| Situation | Resolution |
|---|---|
| Drink or administer potion | One action in combat. Restore 5 HP up to maximum to self or a same-zone ally, including one at zero. Show actual healing. Prevent use at full health. No item bonus from Gift of Life. |
| Revive without supplies | One action, same zone, restore a downed ally to 1 HP. A downed hero cannot drink unaided. |
| Combat ends | Return downed heroes to 1 HP after victory or negotiated safety. Refresh encounter charges. Retain other HP and spent supplies. Resolve total defeat through the story first. |
| Breather | Between scenes, offer one potion per recipient from willing owners, then repack. No automatic healing. Encounter healing spells are combat actions only. |
| Safe camp | DM-designated story beat. Restore full HP and all ability charges, clear short-term conditions. Keep inventory and promises unchanged. Skip potion prompts immediately before camp. |
| Pause and resume | Preserve resources. Reconnecting or splitting a meeting does not create a rest or refill items. |

For three standard battles, try one safe camp before the finale. For a one-battle session no scheduled camp is necessary. Don't add extra combat solely to consume resources. A rest point can be used once per visit scripted by the adventure. Revisiting the same map cannot generate unlimited charges.

## Treasure that changes a decision

At the goblin market, honor the [bridge result](04-cooperation.md). Early groups get a free answer. Late groups can help fold the vendor’s awning to earn it. Either way, the vendor offers a festival loan of **one** tool. Show a preview of the mill before asking the party to choose.

| Loan | Use at the mill | Tradeoff |
|---|---|---|
| Brass wedge | A hero beside the lever spends an action to jam the conveyor for the encounter. | The lever stays fixed, so the party cannot restart it for a ride. |
| Repair wax | Before initiative, silence the squeaky maintenance door. Start one willing hero by the winding key. | That hero starts away from the group. |
| Signal whistle | Once, spend an action to draw the broom guards one zone toward the caller. | The caller attracts the guards. |

Loan occupies one pack space and becomes scene-ready at the mill. Return the surviving tool or its empty tin at the festival. If the party declines, normal lever and key actions still work. No vendor purchase is required. These tools are proposed for the optional [mill keeper](05-combat.md) encounter. Test the wax shortcut in particular.

**Worked handoff.** Pip has 1/9 HP after an earlier encounter. Willow offers her potion. Pip accepts and goes to 6/9. Remove Willow’s potion once. At the bridge the party retrieves the tower rope and carries it back. At the festival the DM asks whether they return it. Returning it restores the lift and closes the obligation. If the return is deferred, keep it in the party pack’s story section and keep the lift disabled. Do not automatically award a second rope.

## Progression for returning groups

Use shared story milestones, no XP or personal kill rewards. Announce the next milestone in the journal. Advance together at the end of a chapter marked by the author, at most once per chapter. No leveling during a fight. Offer two choices and a suggested default, with free changes at the next safe camp. All mechanical upgrades below await testing. Keep base HP, attack bonuses and save DCs fixed through this first progression trial.

| Level | Reward | Example |
|---|---|---|
| 1 | Complete starting kit | Play immediately. |
| 2 | Pick one shared talent | Helping Hand lets a helper add +2 after a failed assisted check once per rest. Quick Pack lets you hand off one pocket item in your zone for free once per rest. Handing off never administers it. |
| 3 | Pick one class specialty | See below. |
| 4 | Improve either talent or specialty | Gain one extra use of the chosen feature per rest. |
| 5 | Unlock a team rescue | Once per party per rest, after a failed group challenge roll, another willing hero can attempt a different approach before marking the setback. Resolve only the replacement roll. |

Each specialty works once per rest, with no extra action. Choose before the relevant roll unless specified. One upgrade per check. Extra uses never multiply the party rescue.

| Class | Option A | Option B |
|---|---|---|
| Fighter | Guardian extends Protect Ally to a neighboring zone | Vanguard moves one willing ally along on a move |
| Ranger | Tracker rerolls a failed tracking check | Lookout ignores cover on one shot |
| Rogue | Locksmith keeps tools silent after a failed check | Courier moves one extra zone |
| Wizard | Scholar asks for one true clue about a magical object | Conjurer moves two small objects with Mage Hand |
| Cleric | Medic grants +2 HP on a supply-free revive | Guide extends Help to a visible ally across zones |
| Bard | Diplomat learns one negotiable NPC need | Conductor lets an inspired ally move one zone immediately |

For a one-shot, grant a shared title such as Bellbringers, a portrait accessory or a party illustration instead of unused advancement. For recurring play, keep permanent rewards inside the campaign. Offer cosmetic rewards to the whole group without scoring coworkers.

**Joining and absence.** New heroes enter at a scene break at party level with class gear and one potion. Offer a suggested build they can change later. Returning heroes keep inventory and catch up on milestone choices. A reconnect never grants another kit. Absent heroes retain pockets. Shared story items remain accessible. If pack capacity drops, keep existing items available and pause new deposits until below capacity. Checkpoint level, choices, remaining uses, item ownership and location, obligations, and claimed rewards against the existing character or party. No new personal details required.

## Three-patrol recovery experiment

[Model](recovery.py) · [Results](recovery.csv) · [Original benchmark](combat.py). Run `python -B plans/recovery.py` from the workspace. Python 3.10+. Each cell below is the percentage of 3,000 starts clearing all three patrols without defeat. Party order differs by lineup. Every patrol has a captain, two scouts and an archer. These are stress tests, not the Copperbell itinerary.

| Recovery | Fighter/ranger/rogue/wizard | Fighter/rogue/wizard/bard | Fighter/wizard/cleric/bard |
|---|---:|---:|---:|
| No potions or camp | 64.1% | 72.3% | 92.4% |
| 3 HP potions | 76.1% | 82.0% | 94.4% |
| 5 HP potions | 84.2% | 87.1% | 95.9% |
| 7 HP potions | 88.5% | 90.2% | 96.4% |
| Camp before last fight only | 84.3% | 85.5% | 96.3% |
| 5 HP potions and camp before last | 90.6% | 91.3% | 97.7% |
| Camp after every victory, no potions | 94.0% | 94.4% | 98.5% |

Each run starts fresh with seed 61000 plus run index. Carry HP, restore downed survivors to 1 HP and reset encounter charges. When enabled, four freely shared potions last the whole run. At breaks without a camp, automatically give at most one to each hero at half HP or below, lowest fraction first. No combat potions, signatures, improvised revives, ancestry benefits or proposed Part 5 variants. Full rest models HP only because special charges already refresh. Lineups change multiple classes, so differences between them cannot isolate healing alone.

**Interpretation.** Five HP plus camp passed 90% for each tested lineup while leaving an injury possible. Mean doses spent per start were 1.30, 0.97 and 0.56 of four. This leaves considerable surplus even without restocking. Keep healing charges unchanged for now. Test two pooled potions versus four personal ones, combat rescues, and a 9 HP wizard before fixing scarcity.

**Human test.** Invite one silent player to claim a tool, cancel one trade, reconnect after a potion and add a new hero at level 3. Verify one deduction, no duplicate kit and continued access to the letter. Time the market choice and level-up. Target under one minute each. Ask whether the party remembers what it owes and whether the loan changed its plan.
