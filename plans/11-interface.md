# 11 · Player and GM interface

## Roles and controls

The solo chooser labels a campaign separately from the short examples. The practice lobby displays the guest range for the current published preset. The GM starts the room once the required players join. In an adventure with heroes each player recruits their own. A silent participant can lead, help, propose, or leave a decision to someone else. Solo rehearsal has **Player view** and **GM view** tabs, while durable practice gets the viewer's role from the server.

Keep the current goal, role, party and eligible actions in reading order. Shared party inventory appears in the player’s **Items** tab and the GM’s Field guide, separate from personal equipment. Announce a confirmed check with its dice and result. Show a textual pulse warning, initiative and numbered enemies. Show only the current actor's legal moves. In **GM view** a GM sees private narration, proposals, exit choices and enemy actions. The story, artwork and last result are in their **Player view** tab. Staff tools use a separate login and never provide room access.

## Player game screen

Once play starts, a player’s screen holds four things without page scrolling: the location and goal, the map, their next step, and tabs for everything else. Story opens beside the map on arrival in each scene and stays closed after the player closes it. On phones the tabs move to the bottom and an open tab covers the map but not the next step. The map stays visible in battles, with the battle areas above it.

## Room sidebar

Players and GMs share a full-width desktop layout. The GM sidebar contains invitations in the lobby, private seat recovery and **Pause game** during play. **Resume game** is on the paused screen. The Field guide is the GM’s reference during play. In the lobby the player’s character and private return code share the right margin on desktop. The pencil reopens creation. During play both move to the **Hero** tab, which stays marked until the player saves the code. On smaller screens the GM’s panels follow the scene, with a jump button above it, and the GM’s **Pause game** sits at the top.

## Shared campaign turns

Each player has a turn panel along the bottom of the screen. It announces one next step and holds the controls for it. The lead chooses a move to read it, then proposes it. Supporting players see the lead’s public options and can take the lead or help. The GM’s turn guide sits in the rail, and its button moves keyboard focus to the ruling, battle, exit or trail. Live updates do not move focus automatically.

## Worked keyboard path

At 320 CSS pixels with enlarged text, Tab to the adventure and press Enter. Focus lands on the scene heading. Tab to a hero and recruit three. After the third, focus moves to a proposal. Tab to the promise and press Enter to open it, then Tab to **Propose this move** and press Enter. Focus moves to the **Player view** tab. Press Right Arrow for **GM view**, Tab past the jump link to the proposal, confirm it and focus moves to the exits. Read the outcome in **Player view**. Advance from **GM view** using the next scene control. The player view must contain no private narration. Repeat at desktop width and after a network interruption.

## Review questions

- Can the user find the current role without color or sound? Does zoom hide any button or outline?
- Is a new scene easy to distinguish from a new action in the same scene?
- Does focus remain predictable after a retry, a seat takeover or an unsolicited live update?
- Can a GM keep private notes and return codes off shared screens?

Automated coverage checks keyboard focus, text wrapping and reduced-motion mode in Chromium. Screen reader behavior, touch targets on actual devices, high browser zoom and facilitation on a live call require human review. The existing vector landscape is decorative. Final campaign illustrations, rights records and alternative text are still open.
