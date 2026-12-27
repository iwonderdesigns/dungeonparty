# Dungeon Party UI guide

Use this guide for new screens and when cleaning up existing UI across play, the lobby, Adventure Workshop and staff tools. Follow the [player and GM walkthrough](plans/11-interface.md) for role, reading order and focus behavior. This guide describes the code as it is. When a change needs a different rule, update the rule in the same change.

**Keep the adventure easy to read and the next action easy to find.** Give the story and artwork room on a dark violet surface. Use cream for important text, gold for the main decision and mint for supporting cues. Let pixel art, serif headings, thin borders and hard shadows carry the tabletop feel. Keep controls quiet enough to scan while listening to a call.

## Color tokens

Use the CSS variables defined at the top of [shared styles](src/app/style.css) and preserve these pairings. Do not write a new hex value in a screen's styles. If nothing fits, add a named token there and a row here first.

| Role | Token | Where to use it |
| --- | --- | --- |
| Page | `--canvas` | Page background |
| Panel | `--panel`, `--panel-edge`, `--shadow` | Main section and dialogs, 1px edge, hard shadow 4–6px below |
| Card | `--card`, `--card-edge` | Workshop entries, image cards, quiet insets and dialog dividers |
| Raised | `--raised` | Hovered cards, table heads and toolbars |
| Field | `--field`, `--field-border` | Inputs, selects and textareas |
| Text | `--ink`, `--muted`, `--label` | Story and values, descriptions, form labels |
| Main action and headings | `--gold`, `--primary-ink`, `--choice-shadow` | Brand, section headings and gold buttons. Gameplay choices add the lower edge |
| Supporting accent | `--mint` | Eyebrows, underlined links, roll hints and outcomes |
| Buttons | `--button-border`, `--hover`, `--hover-ink` | Outlined buttons |
| Private | `--private`, `--private-inset` | GM-only notes with a visible audience label |
| Error | `--error` | Invalid field edge and explanatory text |
| Destructive | `--danger`, `--danger-edge` | Delete, remove, archive and revoke |
| Selected map tool | `--map-active`, `--map-active-ink` | Pressed tools and captions inside `.map-stage` |
| Behind dialogs | `--backdrop` | Every modal |
| Focus | white | 3px outline with 4px offset on dark surfaces |

**Corners.** Controls use `--radius` (7px). Dialogs, cards and map frames use `--radius-panel` (12px). Page panels, tabs and callouts with a colored edge stay square.

**Exceptions.** Three groups keep literal colors in the CSS. The scene map (`.map-stage`) has a dark green canvas and translucent dock. The Story Map has parchment, pins and route ink. Shadows and scrims over artwork are translucent. Keep these local. Surrounding forms and dialogs use the violet palette.

## Type and hierarchy

| Family | Use | Reference |
| --- | --- | --- |
| Georgia, serif | Brand, page and dialog titles, section headings, location names | Bold. Page title `--text-title`, section titles `--text-xl` or `--text-lg` |
| Georgia, serif | Story prose and read-aloud GM cues | Regular. Story `--text-xl`/1.4, cue `--text-lg`/1.45 |
| system-ui, sans-serif | Instructions, controls, values, card summaries, status and errors | Body and fields `--text-body`, buttons `--text-md`, helper copy `--text-sm`. Use weight 600–700 for actions and item names |
| Monospace | Short category labels, codes and Markdown source | Eyebrows `--text-xs` bold uppercase with 0.11em tracking. Preserve case and normal spacing in codes and source |

Sizes come from seven tokens in [shared styles](src/app/style.css): `--text-xs` 13px, `--text-sm` 14px, `--text-md` 15px, `--text-body` 17px, `--text-lg` 20px, `--text-xl` 24px and `--text-title` 30–43px. Do not add another size. Tailwind’s `text-sm` is the only size utility in use and matches `--text-sm`. Authored Markdown scales its own headings in `em`. Map docks and captions use 12px.

Choose by purpose. A scene title and its narration use Georgia. The same scene’s **Edit scene** button, form label, editable text and save status use system UI. Reserve uppercase for short markers. Helper text stays in sentence case even when rendered with `small`.

## Words

| Say | For | Not |
| --- | --- | --- |
| GM | The person running the game | DM, game master |
| Player | Everyone else at the table | Guest |
| Adventure | The content someone writes and hosts | Campaign |
| Room | One live session of an adventure | Campaign |
| Object | Anything placed on a scene map | Piece, glyph, map item |
| Item, fact | Things the party can hold or know | Object |

Say “game” only for play itself, as in **Pause game** and **Game paused**. These rules cover what people read, including errors, `aria-label`s, server messages and the action trail. Code, database tables and API fields keep their existing names (`dm`, `guest`, `campaign`, `piece`). Story text in a published adventure is pinned, so wording there changes only with a new version.

Name buttons with a verb and its object: **Create room**, **Join room**, **Add image**, **Remove route**. Use the same name for the same action everywhere.

## Screens

| Screen | Structure to keep |
| --- | --- |
| Start page | Tabs in the order Join, Host, Resume, opening on Join. Hosting picks an adventure, then **Create room**. Solo rehearsal replaces the chooser |
| GM and player views | The GM has **Player view** and **GM view** tabs, in rehearsals and rooms. GM view holds only private notes, proposals, roll requests, exits, enemy turns and the progress needed to run them. Discoveries and possible player responses are expandable rows with the name and check in view. Responses start collapsed unless there is only one. Player view has the story, artwork and last result. A rehearsal tab changes role, so clicking it moves focus to the next decision, while arrow keys keep focus on the tabs. A gold dot marks the GM view tab while a proposal waits and Player view is open. In a room, the GM starts on GM view and Player view is read-only. A **Current Goal** link reopens the tab that holds its target |
| Lobby | Invitation and return code first, then progress and Start |
| Play | Scene location as the page heading with the adventure title as an eyebrow. **GM:** the scene, with reference panels in the right rail at 960px. **Player:** one game screen that fills the window without page scrolling. See [Player game screen](#player-game-screen) |
| Paused | The GM gets **Resume game**. Players read that they are waiting |
| My adventures | One card per adventure with **Edit**, **Check readiness** and a menu. Check readiness opens the same results dialog as the editor |
| Editor | Adventure title and save status beside Check readiness, Rehearse and Host privately. Show readiness results only in the shared dialog. List the location, correction and a button for each issue. Wait for the author to choose a destination. Closing the dialog leaves the current view unchanged. Undo and Redo stay at the right of this bar on every tab, and at the right of the scene dialog’s title row. That row holds the title, save status, Undo and Redo, with the **Scene details** and **Scene map** tabs below it. It stays the same on both tabs |
| Staff tools | Tabs for Adventures, Rooms and Publishing |

Give each page one `h1`. The editor’s Story Map tab is the one exception and relies on the adventure title above the tabs. Below 960px the GM’s **Pause game** sits above the scene. Inside a room the banner is 64px, and it disappears when the scene has artwork.

## Layout and forms

- Keep the current decision in the main column. Put supporting information in a rail when space permits. On narrow or short screens, return sticky content to the reading flow before it obscures a control.
- Align headings, labels, controls and help to shared left edges. Use 6px from label to field, 8–12px between related controls, 14–16px inside cards and 20–24px between groups as starting points. Let the parent own the gap. Reset inherited margins inside grids and toolbars.
- Put visible labels above fields. Group related choices with a legend. Give text fields the flexible column using `minmax(0, 1fr)`. Keep compact controls only as wide as their content needs.
- **Align the controls themselves.** Single-line inputs, selects, previews and adjacent buttons should share a 44px height (`--control`) at normal text size. Map and text toolbars use `--control-compact` (36px) and grow to 44px on touch screens. Align their bottom edges and allow growth for zoom or wrapping. Top-align multiline editors. Place help and errors in a separate row so one message cannot push its field out of line.
- Use the existing breakpoints before adding one: 960px for the play rail, 760px for the Story Map panel and 440px for phones. Prefer grids that wrap, such as `repeat(auto-fit, minmax(min(100%, 300px), 1fr))`.
- Keep tab, step and heading words whole at 320px.
- Stack fields in reading order as soon as labels or actions crowd each other. Size to the available panel or dialog width. For the existing [.custom-object form](src/app/adventures/workshop.css), the name and submit action span the row at 620px and the grid becomes one column at 310px.
- Associate instructions and errors with the field. Show the correction in words, set `aria-invalid` and keep the entered value. Test both empty and populated rows.

For example, the preview and Add button share the input row even after validation.

```text
Artwork       Symbol      Name
[Preview]     [ ★    ]    [ Lantern                 ]    [ Add ]
                          Enter a unique name.
```

## Cards and artwork

**Represent an item with artwork as a card.** Keep the image, visible name, useful detail and action together. Use a grid for browsing and a compact horizontal card for a picker or sidebar. Plain text lists still work for short entries without media.

- For a cover, follow `.image-card` in [Workshop styles](src/app/adventures/workshop.css). Use a 12px radius, 1px border, 16:9 media area, divider and padded caption. Align media and caption starts across neighboring cards. Keep actions at a common bottom edge when descriptions vary.
- For a compact entry, follow `.entry-card`. Place the thumbnail or 42px symbol first, a wrapping name and summary in the flexible middle column, and an optional action last. The existing grid uses a 12px gap and fits as many 280px cards as space allows, shrinking to one on phones.
- Reserve the media slot during loading. Use a glyph or labeled fallback for missing or failed art in a mixed collection. Contain transparent pieces and preserve crisp pixel edges. Crop scenic covers only when the subject remains clear. Keep room art behind [AdventureImage](src/app/adventure-image.tsx) and the authorized view.
- Give informative art useful alt text. Use empty alt text when the adjacent name already conveys everything. Never reveal hidden content through captions, fallbacks or alt text.
- For one action, make the card a single button or link. For several actions, use a noninteractive container with separate controls. Keep hover and keyboard focus visible around the whole target.

## Actions and feedback

Use a clear verb for the next step. Give the main commit action gold (`className="primary"`), secondary actions the default outline and destructive actions red (`className="danger"`). Reserve `.choice` for full-width decisions in play and on the start page, such as proposing a move or creating a room. Use `.text-link` for alternatives such as **Register**. Equivalent choices share the same emphasis. Separate destructive actions from the primary action and name what will be removed.

Use [IconButton](src/app/icon-button.tsx) for compact map tools with accessible names and keyboard hints. Keep essential instructions visible without hover. Expose selection with the appropriate native or ARIA state and a visible indicator beyond color.

Show pending work near its trigger and prevent duplicate submissions. In a room, name the request on its own button and rely on the delayed “Working…” note for the rest. Explain unavailable actions. Fit an error to what the person just tried and give the next step. Room and return code refusals list likely causes without confirming whether a room exists. Announce confirmed outcomes without stealing focus on live updates. Keep private information explicitly labeled and limited to its authorized audience. Respect reduced motion.

### Fog of War editing

Keep the Shift shortcut visible alongside the corner editing instructions. Shift constrains the edge from the preceding corner to horizontal, vertical or diagonal while placing or dragging. Preview modifier changes immediately and commit the drag as one undoable edit.

### Player game screen

[PlayerScreen](src/app/player-screen.tsx) opens once the party is ready. The page never scrolls. Each part scrolls inside its own area.

- **Head:** location and current goal, always in view. In a room it also holds **Refresh room** and **Back to rooms**. The banner is slim on desktop and hidden below 760px.
- **Tabs:** Story, Hero, Party, Items, Journey and Log, down the left side. One opens at a time in a panel beside the map. Choose the tab again, **Close** or Escape to close it. Below 760px the tabs run along the bottom and the panel covers the map, never the action bar. Put new reference material in a tab instead of adding a block to the screen.
- **Map:** the middle of the screen, including during battles. Battle areas sit above it with the heroes and foes in each one. The map cannot be walked during a battle, because positions there come from the areas. A scene without a map shows its story here and has no Story tab.
- **Action bar:** hero HP and the turn panel, always in view. Never put a decision in a tab.

The story opens by itself on arrival in each scene. After that it stays as the player left it. A gold dot, with a reason for screen readers, marks a tab with something new: a changed story, a new result or discovery, or a return code the player has not saved. The latest result floats over the map until the player dismisses it or another replaces it, and stays in Log. These choices survive a rehearsal’s switch to GM view.

### Exploring a scene

Show the playable [scene map](src/app/scene-map.tsx) in the middle of the player’s game screen. Animate heroes and their numbered markers together along open grid squares. Skip the animation for reduced motion. Show unreachable destinations as invalid while dragging and explain why the move failed on release. Players explore via **Nearby**. Show details and actions within one square, including diagonals. For distant objects, show a prompt to move closer. Keep the object picker in GM and editor views only. On the game screen, details float on the side away from the hero and disappear when nothing is near. Below 760px they sit under the map, and the map keeps its size. In dialogs, keep the inspector beside the map when space allows and below it on narrow screens. Keep pan, zoom and expand controls clear of playable squares. Reserve dimensions, shortcut hints, tool visibility, grid and coordinate settings for the GM and editor. **Open full map** shows the same map in a dialog.

### Inspection notifications

Use [DiscoveryNotice](src/app/discovery-notice.tsx) for confirmed map inspections. Announce **New discovery** or **Inspection failed** with the public object name. Keep the notice nonmodal and leave focus in place. Allow eight seconds of visible time, pausing for hover, keyboard focus, other dialogs and background tabs. A notice can appear inside the open map. If several results arrive together, show the latest and count all unread inspections.

**View discoveries** opens the newest-first **Discoveries** list, in the **Log** tab for players and in **Action trail** for the GM. After the first inspection, the GM also has a **Discoveries** shortcut beside **Action trail**. On the player’s game screen the notice appears at the top, clear of the action bar. Use text and color to distinguish outcomes. Preserve partial clues from failures, reveal only earned artwork and label newly available scene actions **Unlocked**. Give each confirmed follow-up its own entry headed by the action, with **Follow-up** or **Follow-up failed** and the original object beneath it.

### Dice rolls

[RollDialogs](src/app/roll-dialog.tsx) shows a new public roll once per connected screen. This gameplay dialog uses a centered **Close** button in the fixed footer so players can dismiss it independently with a tap or Escape. Keep the roller and action above the pixel-art dice. Reveal the outcome, numbers and public narration below them. Render the dice from the recorded faces using the shared palette. Set the outcome in Georgia and the numbers in system UI. Use `--mint` for a success or hit and `--error` for a setback or miss, always with the word. Blur the page only while the dice are moving, so the result behind the dialog stays hidden. Hide the decorative canvas from assistive technology and announce the text result. Reduced motion shows the final faces immediately. Closing returns focus to the next control, the last result or the next exits.

The GM’s **Ask for a roll** opens a form for the hero, stat, DC, dice and reason. Requested dice add up, unlike a check with advantage. Everyone sees the request in a `.roll-request` callout. Only the chosen player gets the gold **Roll** button, and only the GM can cancel. Keep the draft when the form closes or the request is refused.

## Dialogs with fixed actions

Handle a dialog’s `close` event only when `event.target === event.currentTarget`. React can also deliver events from a nested dialog rendered through a portal. Closing a dice roll must leave the player preview open and usable.

Use a named native `<dialog>` opened with `showModal()`. Put [ModalLayout](src/app/modal-layout.tsx) directly inside the dialog or its form. The shared CSS relies on that structure for the background, border, corners, padding and backdrop, so a new dialog sets only its width. See the [hero wizard](src/app/hero-wizard.tsx) for a form and [DetailDialog](src/app/detail-dialog.tsx) for a read-only view.

| Region | Behavior |
| --- | --- |
| Heading | Stays visible. Name the task or item and associate the title with the dialog |
| Body | The only scrolling region in a standard dialog. Keep fields, previews, validation and local editing tools here |
| Action footer | Stays visible inside the dialog. Put removal at the leading edge, then group Cancel or Back and the primary action at the trailing edge. Allow wrapping |

Pass footer controls through `actions`. Use the shared flex layout with `min-height: 0` and body overflow. Bound the dialog to the available viewport, following the entry editor’s 94vw and 90dvh limits. Avoid viewport-fixed buttons or overlays that cover the last field.

A read-only detail uses [CloseButton](src/app/dialog.tsx), an × in the heading, and omits the footer. The [dice roll](#dice-rolls) is the one exception. An autosaving editor should communicate save status and offer **Done**. Reserve **Save** and **Cancel** for changes that can actually be committed or discarded.

| Dialog | How it closes | Escape |
| --- | --- | --- |
| Read-only | × in the heading | Closes |
| Dice roll | **Close** in the footer | Closes on that screen only |
| Autosaving editor | **Done** | Closes. An untouched new entry is dropped |
| Form | **Cancel** or a named save button | Closes, or asks first when there are changes |
| Confirmation | Safe choice first, then the named action | Takes the safe choice |

Render a new dialog only while it is open, with the `showDialog` ref and `escapeDialog` from [dialog.tsx](src/app/dialog.tsx). They cover nested dialogs, deep links and starting focus. A few older dialogs stay mounted and call `showModal()` themselves. Move focus inside on open. Escape dismisses the topmost dialog and closing returns focus to its trigger. Preserve the parent’s scroll position, selection and map zoom. Keep focused fields reachable when the keyboard opens.

## Shared UI

- Use [Field, SelectField and CredentialFields](src/app/field.tsx) for labeled inputs, menus and account forms. Keep each sign-in flow responsible for its own session. Use `.eyebrow` for short uppercase markers.
- Use [PendingButton and usePendingAction](src/app/pending-button.tsx) for async actions. Pass a function so the guard runs before work starts.
- Use [AppHeader](src/app/app-header.tsx) at the top of every page.
- Use [useConfirm or ConfirmDialog](src/app/dialog.tsx), never the browser's `confirm()`, before discarding work that Undo cannot restore. It starts focus on the safe choice. When Undo can restore a removal, act at once and announce it.
- Compose [EntryCard and EntryDialog](src/app/adventures/entry.tsx) for Workshop actions, routes and object interactions. Supply the removal rules from the editor. Reuse `EntryActions` when the same entry is edited outside a dialog. Order fields by effect on play: choice, requirement, check and outcome first, then icon and images.
- Use [HistoryButtons](src/app/adventures/history-buttons.tsx) for Undo and Redo, always as a pair in the top bar. Do not add another pair to a map toolbar or side panel. When a map fills the screen and covers the bar, the pair moves to the map’s top right corner. If a tool keeps its own history, such as a region outline, pass that history to the same buttons. Dim them when there is nothing to undo, and never hide them.
- Use [MoreMenu](src/app/more-menu.tsx) for secondary actions on a list entry. Keep the main action visible beside it.
- Use [ImageField](src/app/adventures/image-field.tsx) for uploads. An empty slot is a dashed Add image button, never sample artwork.
- To start a dialog on a particular field, add `data-first-focus` to it.
- Use [IconButton](src/app/icon-button.tsx) for icon-only controls. It provides the only tooltip style, so do not add a `title` attribute to a control. Pattern hints on inputs, and pins and handles positioned on a map, are the exceptions. Use Phosphor icons. Hand-drawn SVG is for maps, sprites and action glyphs.
- Use [Timestamp](src/app/timestamp.tsx) for every date, with `time` where the hour matters.
- Give each page a `title` in its metadata. Use [usePageTitle](src/app/page-title.ts) when the tab should name an open adventure or room.
- Use [PlayersPanel](src/app/players-panel.tsx) to add heroes and choose who leads or helps. Heroes in the party are `.hero-card` list items. Heroes to add are dashed `.hero-card` buttons named **Add Fighter** and so on. Lead, Help and Remove are icon buttons with tooltips. The line above the cards shows the Lead and Help icons with their meaning, so touch users need no hover. In a rehearsal, **Remove** needs no confirmation because the same hero can be added again. Players in a room change their hero in the lobby.
- Show a hero’s `name`, with `detail` on a smaller `.hero-detail` line.
- Use [TabControl and TabPanel](src/app/tab-control.tsx) for separate panels, with a shared, unique group ID per tab set. Pass `marker` to flag a tab that needs attention, with a reason for screen readers. Use [Segmented](src/app/segmented.tsx) to switch views of the same content.
- Use [RollDialogs](src/app/roll-dialog.tsx) wherever a view can receive public rolls. Pass its history and sequence number.
- Use [TurnPanel](src/app/turn-panel.tsx) for a player’s next step: a roll, battle choice, proposal, move, exploring or waiting. Show one step at a time. A gold edge and a title starting **Your turn** or **Next** mean the person must act. Mint means they are waiting. Moves are buttons. Choosing one replaces the list with its details, **Propose this move** and **Back to moves**. The current goal is in the screen’s head. In a room it also holds **Help** and **Take the lead**. The GM’s next step is [TurnGuide](src/app/turn-guide.tsx) in the rail.
- Use [RollRequest](src/app/roll-request.tsx) for the GM’s roll form and the player’s prompt.
- Use [ZoomControl](src/app/zoom-control.tsx) on every map. Set limits that suit the map's size.
- Keep every scene map tool in one [MapToolbar](src/app/map-toolbar.tsx), split into `.tool-group` sections: select and pan, painting, party, rotate, zoom. It starts on the left side for the GM and editor, who can drag its grip to move it. The browser remembers one spot for all maps. It stays across the top for players. Do not float a tool elsewhere on the map. Dim rotation when no single object can turn.
- Use [AdventureImage and ArtworkSlot](src/app/adventure-image.tsx) for authorized artwork and placeholders. Give [MoveSummary](src/app/move-summary.tsx) only the visible fields needed by that audience.

**Before adding a component or class,** search `src/app` for one that does the job and extend it if it is close. A new shared component goes in `src/app`, or in `src/app/adventures` if only the Workshop uses it, and gets a line in this list. Remove the version it replaces in the same change.

## Review before merging

CI fails on literal colors, extra text sizes, undocumented tokens, browser popups, `title` tooltips and one-off date formats. The style rules are in [tests/ui-style.test.ts](tests/ui-style.test.ts) and the component rules in [eslint.config.mjs](eslint.config.mjs). Each failure means one of two things.

- A token or shared component already fits. Use it.
- The exception is deliberate. Add the color to the list in the test, or an ESLint disable comment that gives the reason. Remove listed colors that are no longer used.


- [ ] Compare the changed screen with its closest existing counterpart. Check token pairings, type roles, alignment and action hierarchy.
- [ ] Check desktop, a narrow panel and 320 CSS pixels with enlarged text. Try long names, wrapped labels and errors. No page-level horizontal scrolling or clipped focus rings.
- [ ] Compare cards with and without art, including loading and failure. Verify the name and action remain usable.
- [ ] Tab through a long dialog, reach the last field and verify both heading and actions stay visible. Test Escape, nested dialogs and focus return.
- [ ] Check pending, disabled, selected and error states without relying on color. Verify player and GM views separately with safe sample content.
