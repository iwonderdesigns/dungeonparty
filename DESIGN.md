# Dungeon Party UI guide

Use this guide for new screens and when cleaning up existing UI across play, the lobby, Adventure Workshop and staff tools. Follow the [player and DM walkthrough](plans/11-interface.md) for role, reading order and focus behavior.

**Keep the adventure easy to read and the next action easy to find.** Give the story and artwork room on a dark violet surface. Use cream for important text, gold for the main decision and mint for supporting cues. Let pixel art, serif headings, thin borders and hard shadows carry the tabletop feel. Keep controls quiet enough to scan while listening to a call.

## Color tokens

Use the CSS variables defined at the top of [shared styles](src/app/style.css) and preserve these pairings. Do not write a new hex value in a screen's styles. If nothing fits, add a named token here first.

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
| Behind dialogs | `--backdrop` | Every modal |
| Focus | white | 3px outline with 4px offset on dark surfaces |

**Corners.** Controls use `--radius` (7px). Dialogs, cards and map frames use `--radius-panel` (12px). Page panels, tabs and callouts with a colored edge stay square.

**Map exception.** Inside `.map-stage`, retain the dark green canvas (`#131a1b`), translucent dock (`#171b1cf5`) and pressed tool pairing (`#63f6b1` with `#102822`). Keep these colors local to the map. Surrounding forms and dialogs use the violet palette.

## Type and hierarchy

| Family | Use | Reference |
| --- | --- | --- |
| Georgia, serif | Brand, page and dialog titles, section headings, location names | Bold. Page title `clamp(30px, 5vw, 43px)/1.1`, section titles 22–26px |
| Georgia, serif | Story prose and read-aloud GM cues | Regular. Story 24px/1.4, cue 1.2rem/1.45 |
| system-ui, sans-serif | Instructions, controls, values, card summaries, status and errors | Body 17px/1.55, fields 17px/1.5, compact copy 14–15px. Use weight 600–700 for actions and item names |
| Monospace | Short category labels, codes and Markdown source | Eyebrows 13px bold uppercase with 0.11em tracking. Preserve case and normal spacing in codes and source |

Choose by purpose. A scene title and its narration use Georgia. The same scene’s **Edit scene** button, form label, editable text and save status use system UI. Reserve uppercase for short markers. Helper text stays in sentence case even when rendered with `small`.

## Layout and forms

- Keep the current decision in the main column. Put supporting information in a rail when space permits. On narrow or short screens, return sticky content to the reading flow before it obscures a control.
- Align headings, labels, controls and help to shared left edges. Use 6px from label to field, 8–12px between related controls, 14–16px inside cards and 20–24px between groups as starting points. Let the parent own the gap. Reset inherited margins inside grids and toolbars.
- Put visible labels above fields. Group related choices with a legend. Give text fields the flexible column using `minmax(0, 1fr)`. Keep compact controls only as wide as their content needs.
- **Align the controls themselves.** Single-line inputs, selects, previews and adjacent buttons should share a 44px height at normal text size. Align their bottom edges and allow growth for zoom or wrapping. Top-align multiline editors. Place help and errors in a separate row so one message cannot push its field out of line.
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

Use a clear verb for the next step. Give the main commit action gold (`className="primary"`), secondary actions the default outline and destructive actions red (`className="danger"`). Reserve `.choice` for gameplay. Equivalent choices share the same emphasis. Separate destructive actions from the primary action and name what will be removed.

Use [IconButton](src/app/icon-button.tsx) for compact map tools with accessible names and keyboard hints. Keep essential instructions visible without hover. Expose selection with the appropriate native or ARIA state and a visible indicator beyond color.

Show pending work near its trigger and prevent duplicate submissions. Explain unavailable actions. Announce confirmed outcomes without stealing focus on live updates. Keep private information explicitly labeled and limited to its authorized audience. Respect reduced motion.

## Dialogs with fixed actions

Use a named native `<dialog>` opened with `showModal()`. Put [ModalLayout](src/app/modal-layout.tsx) directly inside the dialog or its form. The shared CSS relies on that structure for the background, border, corners, padding and backdrop, so a new dialog sets only its width. See the [hero wizard](src/app/hero-wizard.tsx) for a form and [DetailDialog](src/app/detail-dialog.tsx) for a read-only view.

| Region | Behavior |
| --- | --- |
| Heading | Stays visible. Name the task or item and associate the title with the dialog |
| Body | The only scrolling region in a standard dialog. Keep fields, previews, validation and local editing tools here |
| Action footer | Stays visible inside the dialog. Put removal at the leading edge, then group Cancel or Back and the primary action at the trailing edge. Allow wrapping |

Pass footer controls through `actions`. Use the shared flex layout with `min-height: 0` and body overflow. Bound the dialog to the available viewport, following the entry editor’s 94vw and 90dvh limits. Avoid viewport-fixed buttons or overlays that cover the last field.

A read-only detail can use **Close** in the heading and omit the footer. An autosaving editor should communicate save status and offer **Done** or **Close**. Reserve **Save** and **Cancel** for changes that can actually be committed or discarded.

Move focus inside on open. Escape dismisses the topmost dialog and closing returns focus to its trigger. Preserve the parent’s scroll position, selection and map zoom. Keep focused fields reachable when the keyboard opens.

## Shared UI

- Use [Field and CredentialFields](src/app/field.tsx) for labeled inputs and account forms. Keep each sign-in flow responsible for its own session. Use `.eyebrow` for short uppercase markers.
- Use [PendingButton and usePendingAction](src/app/pending-button.tsx) for async actions. Pass a function so the guard runs before work starts.
- Use [AppHeader](src/app/app-header.tsx) at the top of every page.
- Use [useConfirm or ConfirmDialog](src/app/dialog.tsx), never the browser's `confirm()`, before discarding work that Undo cannot restore. It starts focus on the safe choice. When Undo can restore a removal, act at once and announce it.
- Compose [EntryCard and EntryDialog](src/app/adventures/entry.tsx) for Workshop actions, routes and object interactions. Supply the removal rules from the editor.
- Use [IconButton](src/app/icon-button.tsx) for room and map tools. Use [TabControl and TabPanel](src/app/tab-control.tsx) with a shared, unique group ID per tab set.
- Use [AdventureImage and ArtworkSlot](src/app/adventure-image.tsx) for authorized artwork and placeholders. Give [MoveSummary](src/app/move-summary.tsx) only the visible fields needed by that audience.

## Review before merging

- [ ] Compare the changed screen with its closest existing counterpart. Check token pairings, type roles, alignment and action hierarchy.
- [ ] Check desktop, a narrow panel and 320 CSS pixels with enlarged text. Try long names, wrapped labels and errors. No page-level horizontal scrolling or clipped focus rings.
- [ ] Compare cards with and without art, including loading and failure. Verify the name and action remain usable.
- [ ] Tab through a long dialog, reach the last field and verify both heading and actions stay visible. Test Escape, nested dialogs and focus return.
- [ ] Check pending, disabled, selected and error states without relying on color. Verify player and GM views separately with safe sample content.
