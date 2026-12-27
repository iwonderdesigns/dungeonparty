# Dungeon Party

A cooperative pixel-art RPG for 1–6 remote players and one human game master. Join from a browser, pick a hero and play over an existing call. Aim for five-minute onboarding and a 45-minute adventure. No acting, RPG background or player signup required.

**[Implementation roadmap](plans/architecture/build.md) · Milestone 5** adds [a playable starter campaign](plans/09-starter-campaign.md) alongside the two original one-encounter examples. The hosted Supabase project is reserved for production. No campaign is published and no human playtest has taken place.

| Need | Read |
|---|---|
| First coding session, stack, work order and boundaries | [Build guide](plans/architecture/build.md) |
| Guest identity, tables, concurrency, realtime and recovery | [Data and security](plans/architecture/data.md) |
| UI design, color tokens, components and review checklist | [Design guide](DESIGN.md) |
| Requests, responses, screens and action semantics | [API and client](plans/architecture/api.md) |
| Multi-campaign engine, rules and examples | [Content contract](plans/architecture/content.md) |
| Deployments, environments, testing and recovery | [Operations](plans/architecture/operations.md) |
| RPG rules, design history and outstanding questions | [Plans index](plans/README.md) and [findings](plans/findings.md) |

## Dice at the table

When the GM confirms a check or a combat move rolls dice, everyone sees the same roll. The action appears above the dice. Once they settle, you can read the result and any outcome text. With advantage, the higher d20 counts. **Close** or Escape dismisses the roll on your screen only. The action trail keeps the result. Turn on reduced motion in your device settings to skip the tumble.

In an adventure with heroes, the GM can also choose **Ask for a roll**. Pick a hero and up to 12 dice in any mix of d4, d6, d8, d10, d12 and d20. The stat, DC and reason are optional. That player gets a **Roll** button. The dice and the stat’s modifier are added together, and everyone sees the total. With a DC, the roll also shows success or setback. The GM decides what it means for the story. Only one request can be open at a time, and it ends if the GM cancels it or moves to the next scene.

## Party discoveries

When the GM confirms a map inspection, everyone gets a brief **New discovery** or **Inspection failed** notice after any dice dialog closes. Choose **View discoveries** to read the outcome, see any artwork and check which scene actions opened up. Dismissing the notice leaves the new count in place.

Players open **Log**, then **Discoveries**. The GM opens **Discoveries** beside **Action trail**. Both review inspections across locations, newest first. After you complete an unlocked action, its result appears above the original inspection with the object name. The list includes failed attempts and retries from the most recent 256 party events. Opening it clears the count on your screen. Rejoining starts with earlier results marked as read. In the Workshop, **Preview as player** keeps its own discoveries until you close the preview.

## Host a shared rehearsal

For a single development process without Docker, enable `ENABLE_LOCAL_FIXTURES=1` and `ENABLE_SHARED_PRACTICE=1` in ignored `.env.local`. Set `RECOVERY_VERIFIER_KEY` once with a fresh value from `openssl rand -hex 32`. Leave `ENABLE_LOCAL_ROOMS` off. Run `bun run dev`. Use only sample data and restrict tunnel access to trusted testers.

Open the site at the address players will use. Under **Host**, choose Copperbell and select **Create room**. Share the four-character **Room code** or use the copy icon beside the code to copy the invite link. On desktop the invitation stays in the upper right while the lobby is open. Codes are case-insensitive and unique to each hosted room. For recovery, open **Save private return code** off screen before reloading. The invitation lasts one hour or until start. The same tab remembers the invitation through reload. Each player joins from a separate browser profile, saves a private code, and opens the hero creator. Choose identity, class and stats, then review the summary and select **Ready up**. **Randomize** jumps to a complete summary. **Reroll stats** shuffles the other modifiers while keeping the highest in place. The GM starts once at least one player joins and everyone is ready. Use **Resume last room** on the original device or a private code in a new profile. Choose **Start solo rehearsal** below the room controls to play both roles.

This mode uses an HttpOnly cookie per browser and checks for updates every 1.5 seconds. Embedded Postgres stores practice rooms in ignored `.practice-db/`, seeded on first use. Keep the key and directory private and stable. Use a separate clean checkout for `TEST_SHARED=1 bunx playwright test`. Production disables both practice modes.

## Run a solo rehearsal

Use Bun 1.4.5 and Node 24 for tooling from the repository root. No Supabase account or secrets are needed.

```sh
bun install --frozen-lockfile
ENABLE_LOCAL_FIXTURES=1 bun run dev
```

Open http://127.0.0.1:3000 in one tab. Choose **Copperbell · The Missing Festival Bell**. Under **Players**, add three to six heroes. Each stands in for one player, and you control them all. Each hero card has icon buttons. Point at one to see its name. **Remove** takes a hero out again until you leave the first scene. Use **Lead** to choose who proposes the next move and **Help** to improve their roll. Once three heroes join, the game screen opens. The goal is at the top, the map is in the middle and your next step is at the bottom. Choose the promise to find the bell, then **Propose this move**, and open the **GM view** tab. Confirm the proposal and climb to the belfry. Return to **Player view** for each new decision. You can also select a short example to practice the proposal loop. Confirm to change the pack and available exit, or leave immediately to cancel the proposal. Advance and reset as GM. In **GM view** select **Test both paths** to compare confirming actions with leaving immediately. The bots use independent copies of the current turn and return only step counts and outcomes. Both roles belong to the same local tester. Use only sample data. Reloading returns to the chooser and restarting the server discards all sessions.

Players have six tabs. **Story** describes the scene and opens by itself when you arrive. **Hero** has character sheets, **Party** chooses who leads or helps, **Items** lists what you carry, **Journey** shows the route so far and **Log** keeps public decisions and outcomes. A gold dot marks a tab with something new. Choose an open tab again or press **Escape** to close it. The latest result appears over the map until you dismiss it. In battles the map stays visible, with the areas and who is in each one above it. The GM finds the same details under **Characters**, **Journey** and **Action trail**. Open **GM view** for the private **Scene guide**, proposals and exits. It leaves out the story and last result, which stay in **Player view**. The GM of a hosted room has the same two tabs, and their **Player view** is read-only. A gold dot on **GM view** means a proposal is waiting. Open a discovery under **Behind the scene** to see a prompt, the hidden information and when to reveal it. The proposed move opens its related notes automatically. Each clue groups its read-aloud cue with eligible player responses and their outcomes. The desktop **Field guide** keeps reference tools in the right margin. These tools work in solo and durable practice. The two short examples have no heroes.

Solo rehearsal also accepts direct HTTPS subdomains of karim.cloud through a tunnel that preserves the Host header. Restrict tunnel access to trusted testers. Anyone who can reach this development site can start a sample session and switch to GM.

The flag can also go in ignored .env.local. Keep the server on loopback. Production serves a landing page and rejects rehearsal requests even with the flag.

## Run a durable practice room

After the one-time setup below, run `bun run dev:full` from the repository root to start local Supabase and then Next.js. Stop any existing Next.js dev server first. Ctrl+C stops Next.js and leaves Supabase running. Use `bun run dev` for Next.js alone.

Start Docker first if you use Docker. On macOS with only Podman installed, the command starts the existing default Podman machine if stopped and uses its socket for Supabase. An explicit `DOCKER_HOST` takes precedence.

Use a fresh **local** Supabase project with PostgreSQL 17 and anonymous sign-in. Keep this disposable and on loopback. The app refuses hosted targets and production. Use the Supabase CLI with Docker or a compatible engine. The [handoff](plans/architecture/build.md) lists the tested services. Keep local Supabase ports isolated from untrusted networks. Never link practice to the hosted production project.

1. Run `supabase start` at the repository root with the checked-in config. Confirm the project is `dungeonparty-dev` and all migrations in `supabase/migrations` ran. On an existing disposable stack use `supabase migration up --local`. Keep the local credentials private.
2. In a trusted psql session on that local database, run `ALTER ROLE dungeon_runtime LOGIN;` then `\password dungeon_runtime` and set a fresh hex password. Supply the local owner connection in `MIGRATION_DATABASE_URL` only for `bun scripts/seed.mjs`. The seed expects a numeric loopback host, explicit port, database `postgres` and no query string. It leaves existing revisions intact. Never give the app the owner connection.
3. In ignored `.env.local`, set `ENABLE_LOCAL_ROOMS=1`, `APP_ORIGIN=http://127.0.0.1:3000`, `NEXT_PUBLIC_SUPABASE_URL` to the local API origin (normally `http://127.0.0.1:55321`), and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its publishable key. Set `DATABASE_URL` to `postgresql://dungeon_runtime:<password>@127.0.0.1:<db-port>/postgres`. Generate `RECOVERY_VERIFIER_KEY` once with `openssl rand -hex 32`. Keep it stable across restarts. Leave the solo flag off for multiplayer only.
4. Run `bun run dev`. Open http://127.0.0.1:3000 in four separate browser profiles for the campaign or three for a short example. Host a room and save your private GM return code separately from the four-character room code. Share only the invitation with the players. Every player saves a different private return code. For party adventures each player chooses a hero and readies up before the GM starts. In short examples joining counts as ready. A player proposes and the GM confirms or leaves. **Live** means the private channel is subscribed. **Polling** checks for changes about every five seconds. **Refresh room** forces a read. The GM can pause and resume with a proposal pending. **Resume game** is on the paused screen. If the GM stops sending heartbeats for 90 seconds the game pauses until explicitly resumed.
5. Restart Next.js and use **Resume last room** in the same profiles. To transfer a seat, enter its private code in a fresh profile and save the replacement. The old profile loses access on its next request. Each profile remembers only the latest room ID. Use synthetic data only. Rooms and anonymous accounts remain until the disposable database is removed.

Run `REQUIRE_REALTIME=1 bun run test:rooms` with the same local setup and Chromium installed. It starts and restarts Next.js on port 3197, overriding the app origin. Stop other Next dev processes first. It creates disposable practice data and expires a test room’s GM lease. Run `psql -v ON_ERROR_STOP=1 -f tests/rooms/policies.sql` as the local migration owner on that same database after both journeys. The policy check rolls back its test messages. Omit `REQUIRE_REALTIME` to exercise polling with Realtime disabled. Keep browser tracing and screenshots disabled for code handoff.

## Adventure Workshop for GMs

Use the durable local Supabase setup above, including the workshop migration. Restart the local Supabase stack after changing Auth configuration. Open **My adventures** at http://127.0.0.1:3000/adventures. Register a disposable account and use the local email inbox shown by `supabase status` to confirm it or reset a password. No staff grant is needed. The embedded shared rehearsal, solo-only mode and production do not enable creator accounts.

For trusted testers, route a direct HTTPS subdomain such as `https://macmini.karim.cloud` to the game server and preserve the Host header. Only expose the game port. The workshop and player sessions use same-origin Auth requests and room polling on the tunnel. Only macmini.karim.cloud also supports staff access. The test inbox stays local. Open confirmation and recovery emails on the machine running Supabase. Each hostname has its own browser session. Restart local Supabase after changing redirect URLs.

Choose **New adventure** and start with **The Last Beacon** or a blank story. Create scenes and connect routes. In any item or fact dropdown, choose **Add item…** or **Add fact…**, enter a name and choose **Add and select**. The new entry is selected immediately and is available throughout the adventure under **Items & Facts**. Actions can give items or set facts, with separate results for a failed check. An ending has no routes or actions. Wait for **Saved** before navigating. A conflicting edit can be saved as a separate adventure.

Story text, action outcomes, map descriptions and GM notes support Markdown syntax coloring. Select text and use the toolbar for bold, italics, headings, lists or quotes. Use the outward arrows to fill the screen and Esc or the inward arrows to return. Edits use the same save behavior in both views.

Write Markdown in the introduction and **Read aloud** fields. Try `**bold**`, `*italics*`, `> a quotation` or a list starting with `- `. A single newline breaks the line and a blank line starts a paragraph. **Copy preview** and the game render the same formatting. Web links open in a new tab. Embedded images show their alt text and raw HTML displays as text.

**Check readiness** checks the saved adventure against the same structural rules as **Host privately**. The results dialog lists what needs fixing. Choose the button beside an issue to open its editor, or press Escape to stay where you are. Check again after saving changes. A pass cannot guarantee every conditional path is playable. **Rehearse** starts an isolated, in-memory test using standard heroes. You can try unfinished routes before writing an ending. Rehearsal uses temporary labels and narration for blank fields, skips routes without destinations and uses the saved Story Map. Switch between player and GM to check fog, visited scenes and travel paths. Reveals and conceals last only for this rehearsal. It preserves the saved draft. A dead end may require restarting rehearsal. Invalid references and rule errors still need correction. **Host privately** opens the lobby chooser for the saved version. Select **Create room**, then share the lobby invitation. Later changes do not affect existing rooms. Creator sign-out leaves the guest session intact.

### Link to an editor

Open an editor and copy the address bar. A signed-in author with access sees the saved draft with the same tab and dialogs open. Escape closes the top dialog. Unsaved form values stay out of the URL.

For example, `/adventures/<id>/edit?tab=items&modal1=edititem|lens&modal2=editscene|<sceneId>` opens Edit Scene above the lens. Browsers may encode `|` as `%7C`. Use `tab=map` for Story Map or omit the tab for Overview. Number dialogs from the bottom up. A missing or invalid target stops the stack at the last valid dialog.

Scene maps use `editscene|<sceneId>|map` with an optional object ID. Actions and routes use `editaction|<sceneId>|<index>` and `editroute|<sceneId>|<index>`. These indexes start at zero and can point to another entry after deletion or reordering.

### Scene actions and routes

In **Edit Scene**, select an action card or choose **Add action**. Pick a glyph, set the player choice and requirements, and write the outcome. Choose an ability to set the skill, difficulty and failure outcome. The hand is the default glyph. Changes autosave. Choose **Done** or press **Escape** to return to the cards.

Actions support optional photos. **Before Action** shows the picture with the choice and while the party waits for confirmation. **On Success** reveals a picture with the result and in the action trail. A failed check or cancelled proposal never reveals it. For an action without a check, GM confirmation counts as success. For checks, **On Failure** shows an alternative image only on failure. The icons in the upper right of each cover let you replace or remove that photo. Each card accepts a still PNG, JPEG or WebP up to 4 MB and 32 megapixels.

Route cards use the same S-shaped icon as **Connect route**. Select a card or choose **Add route** to edit the label, destination and optional item or fact requirement. Choose **Done** to return to Scene details. You can also edit a route by selecting its arrow on the Story Map.

### Scene and item images

In **Items & Facts**, filter by **Items** or **Facts**, or search by name or public description. Each card groups uses by scene, showing up to two scenes and two uses per scene. Map objects that offer a scene action appear alongside its reward. Select a card to see **Where used** alongside the fields or below them on narrow screens. Select a scene, action, route, object, inspection or collection action to open its editor. Changes there save automatically. Close it to return to your unsaved item or fact. Edit the entry, then choose **Save changes** or **Cancel**. On **Overview**, use **Preview scene** to switch the copy preview between the introduction and individual scenes.

Items have two optional Markdown fields in **Items & Facts**, **Add item** and **Edit item**. **Description** is public when the item is visible on a map or in party inventory. Expand the item in inventory to read it. **GM description · Private** is only sent to the GM during play. Map objects keep their own descriptions and private notes.

Scene, item and action image selectors show a landscape placeholder. Use the top-right picture icon to add an image, then the swap and trash icons to replace or remove it. The banner crops the preview to fit. Find these controls at the top of Scene details or on the item in **Items & Facts**. You can also attach a picture when choosing **Add item…** in a scene dropdown. Each scene and item supports one still PNG, JPEG or WebP up to 4 MB and 32 megapixels. Wait for **Saved** before leaving.

The Story Map sidebar previews the selected scene’s image. In rehearsal and hosted rooms, the scene illustration appears above the narration and item pictures appear in the player’s **Items** tab and the GM’s Party inventory when acquired. Hosted rooms keep their own copies. Removing an attachment keeps the private upload available for undo and draft copies.

### Story Map

Choose the question mark beside **Full screen** at the right of the toolbar for **Story Map help**, including keyboard shortcuts.

Choose **Upload background** in the Story Map toolbar to place your own map behind the scene pins and routes. Use a still PNG, JPEG or WebP up to 4 MB and 32 megapixels. Wait for **Saved** before leaving. **Replace background** swaps the image and **Reset background** restores the valley. Neither moves the scenes. Both support undo.

Use the **Zoom out** and **Zoom in** magnifying glasses to zoom the background, scenes and routes together. **Fit map** shows the entire map. Choose **Full screen** to fill the browser window with the toolbar, map and sidebar. Press **Escape** or choose **Exit full screen** to return. Hold **Ctrl** or **⌘** and scroll to zoom around the pointer. Hold **Space** and drag to pan. Zoom resets when you reopen the map and never changes saved positions.

Uploads require local Supabase Storage and the story maps migration. The server strips metadata and converts the image to WebP within 2480 × 4840 pixels. The private bucket keeps prior images for undo and copied drafts. The draft saves only a private reference. Hosting with fog enabled pins a private copy of the artwork to that adventure revision.

Use the **Overview**, **Story Map** and **Items & Facts** tabs to navigate the editor. In **Story Map**, choose **Place scene** and click open ground or choose **Use next free spot**. Move an existing scene by dragging it or pressing the arrow keys. Hover over a scene and drag an edge handle onto another scene to create a route. Press Escape or drop on empty ground to cancel. You can also select the starting scene, choose **Connect route**, then select its destination. Each arrow represents one-way travel. Add a return route separately if needed.

Hover over a route arrow or focus it with **Tab** to see its name and any required item or fact. Click the arrow or press **Enter** or **Space** to select it. The sidebar shows the source scene and lets you edit the route label, destination and requirement. Return routes curve away from the outward route. Choose **Done** or select a scene pin to return to scene details.

Select a scene to see read-only previews in the sidebar. Each text preview shows up to three lines. Choose **Edit Scene** to edit the full scene, actions, routes and tactical map in a dialog. Changes autosave. Close the dialog to return to the same map view. Positions save with the draft and determine where visited scenes appear on the revealed map.

### Fog of war

1. In **Story Map**, select a scene and choose **Fog of War**. Choose **New region** above the map for each area. Click at least three corners and choose **Finish region**. Name the region and choose when to reveal it in the sidebar.
2. Click inside a region, click its number, or use **Selected region** in the sidebar. A gold outline and filled number mark the selection. Bright areas start visible and dim areas start hidden. Drag a corner, or choose **Redraw** to edit the existing shape. Hold **Shift** while dragging or placing a corner to snap the edge from the previous corner to the nearest 45° increment. When dragging the first corner, the last corner anchors the edge. Release **Shift** during a drag to move freely. Click an edge to insert a corner. Select a corner and press **Delete** or **Backspace**, or use **Delete corner**. **Clear corners** starts over. Use **Undo** and **Redo** at the top to step through corner changes, **Cancel** to discard edits, or **Finish region** to save the shape.
3. Select **Visible from the start**, **On entering a scene**, **On completing a scene**, or **GM only**. Any checked scene triggers a reveal. Leaving a scene counts as completing it. Ending scenes complete on arrival. Include a scene pin’s center in the region to show it once visited.
4. Choose **Preview as player** and follow routes to check the map. Preview ignores item and fact requirements. **Restart preview** lets you try a different branch. Choose **Done**, wait for **Saved**, then **Host privately**. Without regions, the whole background is visible and players see only visited scene pins and travelled paths.
5. During rehearsal or a hosted game, open **Journey**. The GM sees the full map with dimmed hidden areas and can **Reveal** or **Conceal** individual regions. Reveals persist across scenes and reconnects. Overlaps remain visible while any covering region is revealed. A later matching scene trigger can reveal a concealed region again.

Players receive a server-rendered image with hidden pixels removed. They see visited pins in visible areas and paths they travelled between them. Concealing an area cannot erase what a player already saw or saved. Changes to the draft apply to newly hosted rooms only.

### Scene maps

Select a scene on the **Story Map**, then choose **Edit Scene** and **Scene map**. Open the leaf menu in the upper left to resize the grid or choose an indoor room, forest clearing, village street, dungeon chamber or **Willowbrook**. Willowbrook is a 39 × 22 riverside village. Hide the floating tools to reach covered squares. The grid starts at 20 × 15 and supports 5–60 squares per side. Use the **Landscape** and **Structures** tabs above the tiles to switch layers. Each remembers its last tile. Switching starts the brush or keeps your active Fill or Rectangle tool. The **Objects** tab starts with the first six objects in the library, then remembers the last six distinct objects selected for this adventure in this browser. Select one to place more copies, or use the last button to browse **All objects**. The left toolbar groups Select and Pan above the painting tools, followed by Party, rotation and zoom. Drag the dotted grip at its top, or focus the grip and use the arrow keys, to move it. This browser remembers the spot. Double-click the grip or press **Home** to put it back. Click or tap each square where you want another copy, or use the arrow keys and **Enter**. Press **Escape** or choose **Select** to stop placing copies. Each placement can be undone separately. Use **Item details** to edit the latest object’s footprint and visibility. In the Workshop and GM view, a gold lock marks an object fixed in place during play. A crossed-out eye and dashed outline mark an object hidden from players. These settings are independent. Select an object and use the rotation arrows in the left toolbar, R or Shift+R to turn it in 90-degree increments. During play only the GM can rotate movable objects. Hover in Select mode to see the whole footprint. Mint indicates a draggable object. Drag **Erase** to clear all touched pieces, structures and terrain back to grass. Undo restores the stroke. **Party** sets hero starting squares. The editor shows all six starts.

Choose **Preview as player** beside **Close** to explore the current scene with a fresh three-hero party and empty inventory. Move the lead hero beside an object to see it under **Nearby**. The sidebar shows available inspection and collection buttons. Use **Scene actions** to try other eligible choices. **Item found** automatically shows each new item’s public description and artwork when available. After your next move, open the item in **Party inventory** to read it again. On narrow screens these controls appear below the map. The preview confirms proposals automatically and hides GM notes and unrevealed objects. Close it to resume editing without keeping the moves. Use **Rehearse** to carry items between scenes or play through combat.

#### Custom scene objects

On the **Objects** tab, select **Browse objects**, choose the **Custom** tile with the question mark, and enter an **Object name**. Use the picture icon to upload a still PNG, JPEG or WebP up to 4 MB and 32 megapixels, or enter one emoji, symbol or letter in **Custom glyph**. If you provide both, the image appears on the map and the glyph serves as a fallback. Image-only objects use ◆ as their fallback.

Choose **Create and place**, then click each square where you want a copy. Press **Escape** to stop. The saved object appears right after **Custom** in **All objects** for every scene in this adventure. Select its tile to place more copies.

With MCP, call `save_custom_object` with the scene and piece IDs after attaching the artwork. The selector reuses entries with the same name, glyph and image. Saving a tile leaves placed copies unchanged.

Use the pencil on a saved tile to edit or delete it. Changes apply to future placements. Existing copies stay on their maps. In **Item details**, use **Map image** to add, replace or remove the image on any one object. Removing it restores the glyph or built-in artwork. The linked inventory item keeps its own picture.

#### Inspection and collection

1. Select an object in **Scene map**. Put visible details in **Description · Players** and keep private directions in **GM notes**. When the object description is blank, the map uses the visible linked item’s public description. The built-in description appears only if both are blank.
2. Choose **Add inspection** to make a discovery possible without an inventory item. Set the player choice, optionally add a check, and put the secret in **Success** and **On Success**. The lead proposes the action from the map. Once the GM confirms a successful inspection, everyone can see the discovery on that object. Resetting positions preserves discoveries.
3. To allow pickup, choose a **Linked item** or **Add item…**, then enable **Collectible**. Use **Edit item** beside the dropdown to change its name, image and descriptions everywhere in the adventure without leaving the map. A visible link displays the item's name and image. With no collection action any player can take the object directly. The party receives the item and the object leaves the map.
4. Choose **Add collection action** for a GM-confirmed pickup. If the object has an inspection, **After inspection** lets you require success or grant advantage on a collection check. A failed check leaves the object in place unless you enable **Collect the item even on failure**. Retries are off by default for both interactions.

For a trapped painting, put the wire in the inspection's success text. Give collection a Dexterity check, choose advantage after successful inspection, and set **Failure effects → Damage to lead hero**. A player can try to take the painting without investigating first. For a chest with hidden contents, award an item on inspection success and leave the chest unlinked. **Award via scene action** also connects a linked reward to an existing scene action that grants it. That action remains available in the normal action list independently of map visibility.

Scene actions and map interactions share the same outcomes. Give an item or set a fact, then expand **Success effects** or **Failure effects** to remove an item, damage the lead hero, reveal a map object or start an encounter. Removal requires the party to have that item before the attempt. Trap damage leaves at least 1 HP. Encounters use one melee enemy per hero with 6 HP, AC 11 and 1d4 damage. All encounter triggers in a scene share the enemy name.

For a grand entrance, choose **All objects** → **Double Door**. Both leaves form one fixed 2 × 1 object. Press **R** to turn it to 1 × 2. **Door** still occupies one square.

**Item size** appears in the item details. Chairs, doors, chests, beds and other fixed-size props keep their saved dimensions. Plain rectangular tables, benches and footbridges let you change width and height independently. Their edges and corners keep their shape while the material repeats. Round tables, banquet tables, rugs and other resizable artwork scale proportionally. Changing one dimension adjusts the other to the nearest grid square. Artwork stays centered when its proportions differ from the grid.

In **Select**, Shift-click items to add or remove them, or drag from an empty square to select all objects touched by the box. Drag any selected item to move the group together. Terrain, structures and party starts stay in place. If any item would extend past the grid, the whole group stays put. To remove the selected items, choose **Delete** with the item count in the sidebar or press **Delete** or **Backspace** with the grid focused. **Undo** reverses the entire move or deletion in one step. Press **Escape** to clear the group.

With the grid focused, use the arrow keys and **Shift+Enter** to toggle items. Choose **Move group**, move the cursor to the new top-left square of the first selected item, then press **Enter**.

Hold **Space** and drag to pan in the Workshop or Field guide. **Ctrl** or **⌘** plus the scroll wheel zooms around the pointer. Drag a piece to preview its footprint and top-left square. Red marks a position outside the grid. Release to commit or press **Escape** to cancel. Workshop doors always occupy one square. Older drafts keep the door’s top-left square when opened, and existing rooms keep their original maps.

When the party is ready and outside combat, players can walk the map in the middle of their screen. Choose an empty square beside an object to see its details and available actions under **Nearby**. Use **Open full map** in the map’s top right corner for a larger view.

For the GM, characters, the scene map, journey and action trail each open in their own dialog. Use **Close** or **Escape** to return to the Field guide and choose another detail.

On either scene map, selecting a distant object shows its name, position and a prompt to move closer. Select a nearby object to focus on its details. To move, drag your highlighted hero or tap an empty square. With the grid focused, use the arrow keys and press Enter on a free square to move. Heroes follow a shortest route one square at a time, horizontally or vertically. Other heroes, visible objects, walls, windows and fences block the route. Hidden objects do not. Door, bridge and stair tiles allow passage. If there is no route, your hero stays put. Reduced motion skips the animation. Visible objects one square away (including diagonals) automatically show their public descriptions. No roll or GM confirmation is needed. Movement is free across the grid and does not affect combat zones. In solo rehearsal you control the current lead. In adventures without character sheets each guest gets a numbered token.

The GM sidebar shows the party lead, character sheets, current goal, location, journey, latest party action and inventory. In a shared room, use the pause or play icon in the top card to pause or resume. Hover over a room icon, focus it with Tab or press and hold it to see a hint. The private scene guide stays beside the story. Open **Party Location** by selecting its map thumbnail. Inspect a piece by tapping it or using the list, which also reaches overlapping pieces. The GM can drag movable pieces, or select **Move** and pick a destination. Arrow keys and Enter work on the grid. **Reset positions** preserves reveals. Terrain is public, and map positions are independent of combat zones. Changes persist on return visits.

Fresh seeds include Copperbell 1.4.1 and short adventures 0.2.0. Use staff publishing to select mapped versions for an older local catalog. Earlier room snapshots stay pinned. Existing workshop drafts gain blank grids on their next edit.

## Adventure authoring with MCP

Connect Codex locally or ChatGPT over the development tunnel to the same **My adventures** library. Each connection can read private GM notes and edit **all active drafts** for the account you approve. Changes save directly. Wait for **Saved** before switching tools and reload an open editor to see agent edits. Under **Connected agents**, revoke any connection independently.

### Enable the server

1. Follow the durable local Supabase setup above with Storage and a confirmed Workshop account. Apply migrations through `20261225000100_mcp.sql` with `supabase migration up --local`. Keep this on disposable local data.
2. Run `bun install --frozen-lockfile`. In ignored `.env.local`, set `ENABLE_MCP=1` and set `MCP_SESSION_KEY` to a separate, fresh 64-character hex value from `openssl rand -hex 32`. Keep it stable and private. It protects each client's separate Supabase session. Revoke connections before rotating it.
3. For local image uploads, set `MCP_ARTWORK_DIR` to the absolute path of a dedicated image folder. For remote clients, set `MCP_TUNNEL_ORIGIN` to one direct HTTPS tunnel origin such as `https://macmini.karim.cloud` without a trailing slash. Leave either unset to disable that feature.
4. Restart `bun run dev`. The server requires local rooms and the configured loopback origin. Production, solo rehearsal and embedded practice cannot enable MCP.

### Codex over stdio

From the repository root run `bun run mcp:login`. Sign in and approve the client in your browser. Port 37129 on loopback must be free during login. The adapter saves rotating credentials in the OS keyring. Configure [Codex MCP](https://developers.openai.com/codex/mcp/) with the actual checkout path and a Bun executable on PATH.

```toml
[mcp_servers.dungeon_party]
command = "bun"
args = ["run", "mcp"]
cwd = "/absolute/path/to/dungeonparty"
```

Use `bun run mcp:logout` to remove the local keyring entry. Revoke server access from **Connected agents**. If a grant expires or is revoked, sign in again.

### ChatGPT over Streamable HTTP

Preserve the Host header and expose only the game port through the trusted tunnel. Configure a remote MCP connection at `https://macmini.karim.cloud/api/mcp` with your configured hostname. Choose OAuth, sign in and approve access. The server advertises authorization metadata and accepts public client registration only for the predefined [ChatGPT callback](https://developers.openai.com/apps-sdk/build/auth/) at `https://chatgpt.com/connector_platform_oauth_redirect` with issuer identification, or the local adapter callback on loopback. The remote client ID is `chatgpt`. The grant includes `adventures:read`, `adventures:write` and `artwork:write` together. Clients must use S256 PKCE.

### Author a draft

Try asking the agent to “Create a short lighthouse mystery with two endings. Add a hidden object, a clue and a route that still works if the players fail their check. Preview the map, validate the adventure and give me the editor link.”

- Start with `get_authoring_guide`, `get_capabilities` and `list_adventures`. The general prompts are `create_adventure`, `expand_adventure` and `review_adventure`.
- Give `create_adventure` a fresh UUID v4 requestId. It becomes the adventure ID. Repeating it reopens the original draft. Use `get_adventure` and `get_scene` to inspect existing work.
- Pass the latest revision on edits. `apply_changes` accepts up to 150 ordered operations. Each uses its tool name as `op` and omits the outer adventure and revision. Assign stable keys to new scenes, pieces and things so other changes in that batch can reference them. Indexes are zero-based and reflect earlier changes in the same batch. Use `dryRun: true` to inspect edits without saving. On conflict, reread before merging.
- `get_map` returns a schematic PNG and structured map data. Supply a scene for the grid or omit it for story pins, routes and fog. On grids, H1–H6 are hero starts and numbers identify the pieces array. Use `resetTo` only to replace a whole grid.
- Use `list_artwork` or `upload_artwork`, then `attach_artwork`. Codex accepts a file path inside the designated directory. ChatGPT uses [file attachments](https://developers.openai.com/plugins/reference) with temporary download links. Files must be still PNG, JPEG or WebP up to 4 MiB and 32 megapixels. Uploads are separate from draft changes. Previewing an attachment does not undo an earlier upload.
- Run `validate_adventure` and review its diagnostics. Reachability assumes rewards can be combined and ignores item consumption. Rehearse in the Workshop to check individual branches. Agents cannot host, publish, archive, administer or control rooms.

### Design scene maps with MCP

Try “Preview maps for the untouched scenes in my adventure. Match the mood and recurring landmarks. Leave existing maps and gameplay alone. Show me the proposed layouts before saving.”

Use `generate_scene_map` for one scene, `generate_adventure_maps` for missing and default grids, or `enhance_scene_map` to improve an existing grid. Clients without prompt support can read `mapGuide` from `get_authoring_guide`. The connected agent designs the layout. The server supplies the scene data, renders the grid and checks movement.

1. Call `get_map_context` with `adventure` and `scene`. It returns private author context, the target scene, neighboring narration and routes, nearby map palettes, related items and facts, and each scene's map status. A default grid matches the untouched blank layout exactly. An intentionally blank grid can look identical. Keep secrets out of player descriptions.
2. Send `preview_scene_map` the same IDs, the returned `revision` and up to 150 ordered `changes`. Each change repeats the scene ID and uses `configure_scene_map`, `paint_map` or `upsert_map_piece`. Inspect the schematic PNG, structured grid, adventure review and spatial analysis. This tool never saves.
3. Check for blocked, shared or isolated starts, separated walking areas, overlapping objects and objects with no reachable nearby square. `analyze_scene_map` runs the same checks on a saved grid. The checks assume other heroes can move aside and use any valid start. Hidden objects are ignored. Water and door tiles allow movement. Visible door objects block it.
4. To save, use `apply_changes` with the same adventure, revision and changes. Omit the outer scene field. Reread after each save or conflict. The prompts guide preservation of customized maps. Existing write tools still allow replacement. Rehearse to check reveals and conditional actions.

## Staff publishing workshop

The workshop requires the local room setup above. Open http://127.0.0.1:3000/admin or https://macmini.karim.cloud/admin and sign in separately from My adventures. Staff sign-in survives reloads in the same tab. Use **Sign out** to end the session. Other tunnel hosts have no staff access. Use disposable, confirmed email/password accounts created in local Supabase Studio. In a local database owner session, substitute a confirmed local account UUID and grant only the intended role. Repeat for each assignment.

```sql
insert into dungeon.staff_roles(user_id, role)
select id, 'author' from auth.users
where id = '<local-account-uuid>' and not is_anonymous and email_confirmed_at is not null;
```

- An **operator** manages all active and archived GM adventures at /admin. Apply the administration, pagination and room deletion migrations with `supabase migration up --local` and substitute `operator` for `author` above. Each entry shows the creator’s current email (or account ID), scene count, revision and timestamps. Older edits have an unknown creation time. Confirming **Delete** permanently removes the saved draft and unused hosting passes. Existing rooms and immutable campaign revisions remain. Staff releases are managed separately.
- **Running campaigns** lists active and paused rooms and open lobbies, newest first. The short room reference is for identification only. Player counts exclude the GM and include disconnected seats. Use **Refresh** to update the list. Operators can select **Delete** and confirm the room reference to permanently remove a single room, its history, seats, invitations and return codes. This leaves the adventure and other rooms intact. If the room changes before confirmation, refresh and review it again. Both tables default to 25 rows per page. Choose 10, 25, 50 or 100 rows, or enter a page number and press Enter.
- An **author** imports a JSON file from `plans/architecture/examples/`. The workshop validates references and simulates two sample routes. A successful run does not establish that every branch is solvable.
- A **designer** saves a versioned minimum of 1–6 players. Seeded campaigns default to one player. Short examples still require at least two.
- A **publisher** selects both drafts. Use a fresh version when changing a document. Publish, reload the practice lobby and host a new room. Restore a previous release to change the default for future rooms. Existing rooms retain their original adventure and rules. Solo examples remain fixed.

Run `bun run test:publishing` without external services. It creates an in-memory PGlite instance, applies the migrations with stub Auth and Realtime schema dependencies, then tests publication and room pins with the app database role. It does not exercise Supabase sign-in or concurrent connections.

## Release checks

See the [release checklist](plans/architecture/release.md), [playtesting protocol](plans/10-gameplay-testing.md) and [interface walkthrough](plans/11-interface.md). CI runs Chromium against a new disposable local Supabase stack on each push. Staff tests are restricted to that ephemeral setup. The production build intentionally keeps practice unavailable.

## Verify

```sh
bun run lint
bun run typecheck
bun run test
bun run test:publishing
bun run build
bun run test:production
bunx playwright install chromium
bun run test:e2e
```

The production HTTP smoke test needs the build. Playwright starts its own server on port 3197. With system Chromium, skip the browser download and run `CHROMIUM_PATH=/usr/bin/chromium bun run test:e2e`. Stop any other Next development server for this project first.

## Offline design baselines

Use Bun 1.4.5 (pinned in package.json). No dependency install is required for the offline examples.

```sh
bun run preview
bun run test
```

Commit bun.lock when dependencies change. Vercel targets Bun 1.4.x via vercel.json.

For a tabletop rehearsal, open the [GM guide](plans/07-facilitation.md). During the market encounter share only the [player PDF](plans/08-party.pdf). The repository is public and contains plot spoilers. Keep real secrets, identity data and private campaign assets outside Git.
