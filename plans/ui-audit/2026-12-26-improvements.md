# UI audit and improvement list · 26 December 2026

Working list for UI cleanup. Tick items as they land and note anything decided differently. It follows the [25 December audit](README.md). [DESIGN.md](../../DESIGN.md) remains the standard.

**Method.** Read the UI components and styles, then inspected about 45 rendered states at 320, 375 and 1280px in a scratch copy. Workshop and staff data were stubbed. Not covered: combat, fog with drawn regions, real uploads, the GM's proposal ruling and screen readers. File references are relative to `src/app` at commit `645286a`.

**Main finding.** `DESIGN.md` describes one system while the code has several parallel versions of it. A few workflows can also lose work. The palette, pixel art and headings work well, and no tested page scrolled sideways at 320px.

## Order of work

1. Safety: 1–6
2. High-impact layout: 7–9, 18–20
3. Shared foundation: 28–42
4. Everything else, one screen at a time, with the wording pass (43)

## Safety

- [x] 1. **Private return code can vanish.** Collapsed, no Copy button, held only in memory. Back to rooms or a reload discards it (`rooms.tsx:276`, `:577`). Add Copy and warn before leaving.
- [x] 2. **Edit item discards changes silently** on Escape or Cancel. Ask first when the form has changes.
- [x] 3. **Removals have no visible undo.** Affects actions, routes, regions and unreferenced items. Overview and Scene details have no Undo. Put Undo and Redo beside the save status.
- [x] 4. **Save conflicts dead-end.** The message says to reload but offers Retry, which resends the stale revision (`editor.tsx:657`). Offer the latest version.
- [x] 5. **Untouched entries remain.** Add action then Done leaves "Untitled action". Drop untouched entries on close.
- [x] 6. **Reset adventure runs immediately** beside Change adventure (`table.tsx:224`). Confirm it.

## Play screens

- [x] 7. **Every scene has the same heading**, the campaign title (`engine/game.ts:815`). Use the scene or location name with the campaign as a small label.
- [x] 8. **On phones the story starts below the fold.** Six reference panels fill about 800px first at 320px. Put turn guide, story and choices first.
- [x] 9. **GM scene map is worse than the player's.** The inspector and Reset positions fall below the fold. Use the same two-pane layout.
- [x] 10. **Host is the default tab** though most visitors are joining. Lead with Join or show two clear choices.
- [x] 11. **Hosting creates a room on the first click.** Separate choosing an adventure from Create room.
- [x] 12. **Solo rehearsal opens under the room chooser**, giving two page headings. Replace the chooser instead.
- [x] 13. **The paused screen tells the GM "The game master can resume".** Give the GM a labeled Resume game button there.
- [x] 14. **Room actions show no progress.** Use `PendingButton`.
- [x] 15. **A failed resume says "Check your invitation"** even when none was used. Tailor the error to the action.
- [x] 16. **Hero names carry the whole description** and wrap. Show the name, with the rest as secondary text.
- [x] 17. **The banner takes about 215px** in the lobby and on the paused screen. Shrink it inside a room.

## Workshop

- [x] 18. **Check, Rehearse and Host are unlabeled icons.** The padlock suggests "locked". Add text labels.
- [x] 19. **The editor doesn't show which adventure is open** on Story Map or Items & Facts. Put the title beside the save status.
- [x] 20. **"Edit Scene" doesn't name the scene and isn't a heading** (`adventures/editor.tsx:959`). Use "Edit scene · The lighthouse".
- [x] 21. **Empty image slots look like finished artwork.** Use a quiet "Add image" placeholder.
- [x] 22. **Action images push the rules down.** Put check, outcome and effects first.
- [x] 23. **Routes have two editors** with different Remove buttons. Share one form and footer.
- [x] 24. **Check readiness reports at the top of the page** without naming the adventure. Show it on the card.
- [x] 25. **The adventure list has no obvious Open button.** Add a primary Edit, move Duplicate and Archive to a menu, and move Connected agents down.
- [x] 26. **A tooltip covers the New custom object form on open.** Focus the name field instead of the image button.
- [x] 27. **Sign in, Register and Forgot password look equal.** Make the last two text links.

## Inconsistency and duplication

| Done | # | What | Now | Recommendation |
| --- | --- | --- | --- | --- |
| [x] | 28 | Colors | 129 hex values in CSS, 103 not in `DESIGN.md`, three near-identical golds | Named tokens, merge near-matches |
| [x] | 29 | Corners | Square inputs beside 7px selects, square and 14px dialogs | One radius for controls, one for containers |
| [x] | 30 | Type | 21 font sizes, 37 font shorthands | Scale of 6–7 sizes |
| [x] | 31 | Dialogs | Eight styled shells, four backdrop shades | One `Dialog` with size options |
| [x] | 32 | Dismissal | ×, Close, Done, gold and outlined | × for read-only, Done for autosave, Cancel/Save for forms |
| [x] | 33 | Confirmations | Eight browser popups, one custom dialog | One `ConfirmDialog` |
| [x] | 34 | Main button | `.gold`, `.primary`, `.choice` and a wizard-only rule | One `Button` with variants, `.choice` for gameplay |
| [x] | 35 | Delete button | Four reds, plus unstyled Remove route and Delete region | One danger variant |
| [x] | 36 | Control height | 28–48px, often mixed in a row | 44px for forms, one compact toolbar size |
| [x] | 37 | Tabs and toggles | `TabControl`, staff's own tabs, gold Player/GM buttons | Reuse `TabControl`, add a segmented control |
| [x] | 38 | Tooltips | Two custom styles plus browser `title` | One tooltip |
| [x] | 39 | Fields | `Field` in some places, raw inputs elsewhere | Extend `Field` to selects and numbers |
| [x] | 40 | Icons | Phosphor plus hand-drawn copies | Phosphor for interface icons |
| [x] | 41 | Zoom | Three sets of controls with different limits | One zoom control |
| [x] | 42 | Page header | Four versions, brand links only in the Workshop, none on consent | One `AppHeader` |

- [x] 43. **Wording drifts.** Terms approved by the owner on 26 December 2026:
  - GM, not DM or Game master
  - Player, not guest
  - Adventure for the content and room for a live session, not campaign for both
  - Object for map pieces, not piece, glyph or item
  - Adventure Workshop for authors only, since the staff page uses the same title

## Accessibility and polish

- [x] 44. **Long dialogs show stray white bars** when opened by a deep link, because the focus outline on the scrolling body is clipped. Focus the heading or first field.
- [x] 45. **Icon buttons repeat themselves to screen readers.** "Undo" is both name and description. Skip a matching description.
- [x] 46. **Every page has the browser title "Dungeon Party".** Add specific titles.
- [x] 47. **Disabled buttons use a "wait" cursor** (`style.css:87`). Use `not-allowed`.
- [x] 48. **Markdown buttons are 30px and map tools about 30–38px.** Enlarge them on touch screens.
- [x] 49. Smaller fixes:
  - [x] "1 scenes"
  - [x] "Actions" and "Routes" headings break mid-word at 320px in the scene editor
  - [x] three date formats
  - [x] class cards touching the wizard steps
  - [x] full-width Publish selection button
  - [x] staff forms stacked on one long page

## Progress log

**26 December 2026 · Safety, items 1–6**

- Return code: Copy code sits beside the collapsed code, which stays hidden because players often share screens. Leaving through Back to rooms, a Workshop link or a reload warns until the code is copied or dismissed.
- Item and fact forms ask before discarding. Cancelling the image file picker no longer dismisses the form. The browser Back button still closes the form without asking.
- Removals stay one click and announce Undo instead of asking for confirmation. Undo and Redo sit beside the save status on Overview, Items & Facts and Scene details. Story Map and Scene map keep them in their own toolbars, because undoing while a fog outline is being drawn could change the wrong region.
- Conflicts offer Load newer version and Save a copy. Retry remains for other save failures.
- Untouched actions and routes disappear when their dialog closes, except through the browser Back button. A new map inspection is kept because its label is filled in.
- `ConfirmDialog` in `dialog.tsx` is the start of item 33. The older `confirm()` calls are still to move.

**26 December 2026 · Layout, items 7–9 and 18–20**

- Scenes are headed by their location, with the adventure title as a small label. Packages without location names fall back to the scene ID, as the sidebar already did.
- During play the reference panels follow the story in the page, so narrow screens open on the scene. A jump button leads to them. Desktop keeps the fixed rail, but keyboard focus now reaches the story before the rail. Lobby and paused screens still show the invitation and controls first.
- On phones the GM reaches Pause through that jump button. Consider keeping Pause at the top when item 13 is done.
- The GM and players share one two-pane scene map layout.
- Check, Rehearse and Host privately have text labels, and Host uses a group icon instead of a padlock. The adventure title sits beside the save status, and the scene dialog names its scene.

**26 December 2026 · Foundation part 1, items 28, 29, 31, 33–35, 42 and 47**

- Colors are named tokens in `style.css`, and near-matches were merged. The hex values left in the styles belong to the scene map, the parchment Story Map, image overlays and one staff status.
- Controls have 7px corners, dialogs and cards 12px. Page panels, tabs and callouts with a colored edge stay square on purpose.
- Dialogs share one shell through `ModalLayout`, and each sets only its width. Full-screen Story Map and the Markdown editor keep their own layouts.
- Every browser `confirm()` now uses `ConfirmDialog` through `useConfirm`. The map template replacement keeps its own dialog on the shared shell.
- Buttons use `.primary`, `.danger` or `.choice`. These are classes on native buttons, not a React component.
- `AppHeader` is on every page. The brand is plain text on the home page, where players may be in a room.
- Dismissing the image file picker no longer closes the custom object form.
- Remaining in this group: 30, 32, 36–41.

**26 December 2026 · Foundation part 2 and wording, items 30, 32, 36–41, 43, 45 and 48**

- Seven text sizes replace 21, set in rem so they follow the browser's font size.
- Read-only dialogs close with ×, autosaving editors with Done, forms with Cancel and Save.
- `SelectField` and `Field` cover the hero wizard, map size, fog regions and staff forms. Compact inspector inputs and checkbox rows keep raw inputs. The staff table's page controls and the play map's object menu keep native menus.
- Staff pages use `TabControl`. The Player and GM preview uses the new `Segmented` control.
- `IconButton` has the only tooltip style for controls. `title` remains where it shows the full text of a shortened name, on map handles and the map settings menu, and as form validation text.
- `ZoomControl` is on all three maps with one step size. Limits still differ because the maps differ in size.
- Interface icons are Phosphor. Text arrows and check marks inside labels stay as text.
- Wording covers the interface, action trail and server messages. Database, API and code names are unchanged. Story text inside published adventures still says "DM", because room content is pinned. New versions of those adventures should change it. Actions recorded before this change keep "DM" and "Guest". The agent tool descriptions in `src/mcp` still say "piece", matching their field names.

**26 December 2026 · Play screens, items 10–17**

- Join is the first tab. The Workshop still opens on Host, because its author has just chosen Host privately. Hosting picks an adventure, then Create room. A single adventure is already selected.
- Solo rehearsal replaces the room chooser. Back to rooms asks first once a rehearsal is loaded, since leaving loses it.
- The paused screen has Resume game for the GM. On narrow screens Pause game sits at the top of the scene. The return code follows the paused message instead of preceding it.
- Entry, start and resume buttons name their progress. Other room actions show a "Working…" note after 0.4 seconds, so quick responses don't flash it.
- Refusals depend on the action. Join and return code messages list the likely causes without saying whether a room exists.
- Hero sheets carry the name and a separate `detail` for ancestry, class and appearance. The party list shows name and class only.
- The banner is 64px inside a room.

**26 December 2026 · Workshop, items 21–27**

- Empty image slots are a dashed Add image button. The scene, item and action editors share it.
- Action, inspection and collection editors list the choice, check, outcome and effects first, then the icon and images.
- Routes use the same fields, title, Remove route and Done beside the Story Map and in the scene editor. Done replaces View source. The scene editor keeps its dialog because there is no side panel there.
- Check readiness reports on the adventure's own card. Edit is the main action, Duplicate and Archive are in a menu, and Connected agents follows the list. The title is no longer a link, so each card has one link.
- The custom object form starts in Object name.
- Register and Forgot password are text links under the sign-in button.

**26 December 2026 · Accessibility and polish, items 44, 46 and 49**

- A dialog that opens before its controls are ready focuses its heading, and a scrolling body draws its focus outline inside.
- Pages have their own titles. An open adventure or room names the tab.
- Dates use one component. Staff publishing forms moved to a Publishing tab, shown beside Adventures and Rooms for operators.
- Tab, wizard step and entry headings stay whole at 320px. The class cards had already been spaced by the earlier field work.
- The action icon picker uses the shared tooltip instead of `title`.
- DESIGN.md and AGENTS.md now describe the finished system. All 49 items are done.
- CI now enforces the color, text size, token, popup, tooltip and date rules through ESLint and `tests/ui-style.test.ts`.
