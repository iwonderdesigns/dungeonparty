# Dungeon Party UI audit · 25 December 2026

The current working list is [UI audit and improvement list · 26 December 2026](2026-12-26-improvements.md).

## Implementation follow-up

The original audit below records the starting point. The first implementation covers all six component groups. The [design guide](../../DESIGN.md) links to the shared implementations.

| Entry screen | Desktop before → after | At 320px before → after |
| --- | --- | --- |
| Join | [52px](01-join.png) → [44px](after/01-join.png) | [Before](01-join-narrow.png) → [After](after/01-join-narrow.png) |
| Workshop | [48px](02-workshop.png) → [44px](after/02-workshop.png) | [Before](02-workshop-narrow.png) → [After](after/02-workshop-narrow.png) |
| Staff | [52px](03-staff.png) → [44px](after/03-staff.png) | [Before](03-staff-narrow.png) → [After](after/03-staff-narrow.png) |

All three first fields now have a 6px label gap, #151427 surface and #71658c border in Chrome. With root text set to 200%, field text grows from 17px to 34px. All three document widths remain 320px.

The [Workshop regression test](../../tests/rooms/game.spec.ts) uses simulated auth, draft and artwork responses. It covers rapid creation, a save conflict, retry before leaving, reopening, delayed failed artwork and nested dialog focus. The [shared practice tests](../../tests/shared/lobby.spec.ts) cover rejected codes and wizard heading visibility. The navigation guard handles Workshop header links and sign-out. Document unload still uses the browser warning. Browser history navigation within the app and physical touch devices need separate checks.

## Original review

**Protect drafts first.** A fast exit can interrupt autosave, and a second click can start a second create request. For visual consistency, start with fields. The same kind of single-line control has three different treatments on three public screens.

Reviewed the working tree against [DESIGN.md](../../DESIGN.md), the [role and focus walkthrough](../11-interface.md), the bundled Web Interface Guidelines and React best practices. A TypeScript syntax scan covered 43 TSX files under `src/app`. Manual review focused on shared styles, components and the specific paths below. Line references are relative to `src/app` at review time. Recommendations are proposals.

## What Chrome showed

Playwright used a fresh profile with reduced motion. Desktop was 1152 × 800. Narrow captures were 320 × 1000 with the root font size set to 200%, following the approach in `tests/e2e/keyboard.spec.ts:7`. All three pages also fit horizontally at 320 × 640. This CSS change leaves pixel-based text at its original size. It does not establish full browser zoom support.

| Step and evidence | Health | First field at desktop → narrow | Field background / border |
| --- | --- | --- | --- |
| 1. [Join campaign](01-join.png) | Clear primary action and active tab. Field blends into panel. | 52 → 76 px | transparent / cream |
| 2. [Workshop sign-in](02-workshop.png) | Closest match. Labels and fields use the correct colors. Secondary buttons wrap cleanly but leave only 4 px between neighbors. | 48 → 48 px | #151427 / #71658c |
| 3. [Staff sign-in](03-staff.png) | Separate staff marker is visible. “Adventure workshop” competes with the actual sign-in task and the button uses gameplay styling. | 52 → 76 px | #141323 / #736b91 |

| 1 · Join | 2 · Workshop | 3 · Staff |
| --- | --- | --- |
| ![Join at 320px](01-join-narrow.png) | ![Workshop at 320px](02-workshop-narrow.png) | ![Staff at 320px](03-staff-narrow.png) |

All three inputs stayed at 17 px text. Relative padding expanded in Join and Staff. Use the guide's 44 px normal target for aligned controls, with room to grow. Set the label gap to 6 px and let the parent set the spacing between actions. Compare `rooms.tsx:407,477`, `adventures/workshop.css:24–51`, `admin/studio.tsx:131–170`, `admin/directory.css:65–70` and `style.css:392–400`. Give Staff a task-specific heading such as “Staff sign in”.

## Source findings in priority order

The following behaviors and risks come from code inspection. The screenshots cover the three public entry screens only.

### High priority

1. **A draft can lose its last edit.** `adventures/editor.tsx:119–148` delays saves 650 ms and clears the timer on unmount. The document unload warning does not cover client-side navigation. `adventures/workshop.tsx:142–145` links away and allows sign-out while the editor is dirty. Expose save and upload state to the header. Flush before leaving and keep the editor open on failure with Retry, Save a copy and an explicit discard option. Test navigation inside the debounce window, during upload and after a rejected save.
2. **Create and Duplicate can run twice.** `adventures/workshop.tsx:128–135,234–243,315–350` passes an already-started promise to a catch-only helper. Guard before invoking the operation, disable the affected action immediately and announce progress next to it. Keep creation locked through navigation. Use a polite status for “Ready to host” and “Check your email” instead of the error alert at line 150. Test rapid double activation with delayed responses.
3. **Join and recovery clear input before the result.** `rooms.tsx:237–239,392–423,465–486` starts an asynchronous request then resets the form immediately. Errors appear above the tabs at line 322. Retain a correctable campaign code on failure, associate instructions and errors with the field and focus it after a user-initiated rejection. Keep private return codes masked and ephemeral. Clear on success or dismissal and never copy them into diagnostics, URLs or persistent storage.

### Medium priority

4. **Validation differs between editors.** `adventures/editor.tsx:1270–1280` marks a duplicate name invalid but leaves the alert disconnected. `scene-map.tsx:158–186,201–219` has unlinked glyph help and drops an invalid edit on blur. Only the custom-object form explicitly styles invalid edges in `adventures/workshop.css:912–913`. Keep the attempted value separate from the saved glyph until corrected or cancelled. Link help and error IDs and use #ff9984 for both error text and edge.
5. **The wizard scrolls its accessible title away.** `hero-wizard.tsx:103–139` fixes the step counter and close button while the named, focused heading lives in the scrolling body. `style.css:510–514` removes its outline. Move the step title into the fixed heading and provide a visible keyboard focus cue. Keep the existing footer and scroll reset. Test at short heights with a wrapped title.
6. **Selected and hovered states can look identical.** `field-guide.tsx:291–301` sets aria-pressed, but `style.css:181–185` gives hover and selection exactly the same treatment. The piece picker uses background alone for selection at `adventures/workshop.css:272`. Add a persistent check or distinct shape to the selected row. Keep keyboard focus separate from selection. Apply this to glyphs at line 780 too.
7. **Artwork can move the decision while loading.** `adventure-image.tsx:65–79` renders nothing while pending and a generic text span on failure. At `table.tsx:233–249` the landscape disappears only when the scene image mounts (`style.css:376–385`). Inventory names also shift when thumbnails arrive (`field-guide.tsx:245–258`). Reserve space at the caller for pending, loaded and failed states. Use a 42 px fallback in mixed inventories and retain useful alt text for informative scenes. Keep the existing authorized loader.
8. **Revocation has no confirmation or local progress.** `adventures/connections.tsx:14–31,47–52` sends the request on the first click. Name the connection in the confirmation, disable only that row while pending and announce completion. Likewise replace the generic “Remove” in `adventures/editor.tsx:708–730` with the item or fact name and make the existing undo history reachable from that tab.

### Smaller consistency fixes

- `style.css:14–20` turns all small text into uppercase eyebrows. Save status at `adventures/editor.tsx:639,815` and glyph corrections at `scene-map.tsx:216` need sentence case. Give eyebrows an explicit class. Use the existing custom-object helper style as the reference.
- `adventures/workshop.css:159–163` replaces the white 3 px focus indicator with a gold 2 px hover outline. `markdown-field.css:75–85` uses a mint 2 px replacement. Restore the shared ring for keyboard focus on dark surfaces. Check clipping in the modal body, which has 5 px side padding for a 7 px outer ring at `style.css:1024–1030`.
- `admin/studio.tsx:159–170` and `adventures/workshop.tsx:201–218` omit credential autocomplete hints. Follow `oauth/authorize/consent.tsx:72–82` and distinguish current from new passwords in registration and reset flows.
- `layout.tsx:7–10` and `style.css:1–8` lack a dark color scheme declaration and theme color. Set the browser theme to the canvas color and check native select menus.

## What to share

| Extraction | Where repetition occurs | Boundary |
| --- | --- | --- |
| 1. Field and CredentialFields | The three captured forms, OAuth consent, lobby and item editor | Share labels, help/error IDs, invalid styling and control sizing. Keep auth clients, staff permissions and room submission separate. Use CSS variables for the existing guide pairings. |
| 2. PendingButton and usePendingAction | Workshop create, duplicate, readiness and connections. Compare the guard in `admin/studio.tsx:108–128`. | Accept a function so the guard runs first. Keep retry keys, revision checks and network behavior with the caller. |
| 3. EntryCard and EntryDialog | `adventures/editor.tsx:1344–1443` and `adventures/map-interactions.tsx:34–128` repeat the symbol, summary, heading, save status, Remove and Done. | Compose the existing ModalLayout. Unify the duplicate open/close refs at lines 61 and 10 respectively. Preserve nested Escape handling, removal prerequisites and focus return after deletion. |
| 4. IconButton and a shared hint hook | `room-icon.tsx:12–86`, `icon-button.tsx:11–49`, `scene-map.tsx:305–347` already use showHint. | Share positioning, dismissal and accessible IDs. Preserve touch hold suppression and map Escape behavior. Attach global listeners only while open. Keep rich piece content separate. |
| 5. ArtworkSlot and MoveSummary | `table.tsx:422–488`, `dm-guide.tsx:19–33,82–95`, `scene-map.tsx:1744–1759` repeat image, label and check. | Pass only visible label, glyph, art and check. Keep private outcomes and action handlers outside. Use a noninteractive summary inside the existing button. |
| 6. TabPanel paired with TabControl | `tab-control.tsx:14–40`, `rooms.tsx:337–440`, `adventures/editor.tsx:664–685,883–884,1030–1038` duplicate ID conventions. | Generate IDs per tab group and scope focus to local refs. Preserve mounted panels where form state matters. |

Keep the existing Sheet, ItemDetails, AdventureImage and ModalLayout. Eight of ten dialog declarations already use ModalLayout. The inline Markdown and story map editors switch between embedded and full-screen modes and need their own selection and viewport preservation. Avoid a wholesale dialog rewrite. Keep the map palette local and retain the motion preference guard in `style.css:933–935`.

## Verification for implementation

- Extend `tests/rooms/game.spec.ts` for interrupted saves, double activation, errors and nested dialogs. Check saved content after reopening.
- Extend `tests/shared/lobby.spec.ts` for rejected codes and wizard title visibility. Use synthetic values and keep private codes out of screenshots.
- Extend `tests/e2e/adventure.spec.ts` for delayed and failed artwork, hover versus selection and separate GM and player views. Run Copperbell and an unrelated package.
- Recheck desktop, narrow panels, 320 px, browser zoom, keyboard-only navigation and reduced motion. Screen reader announcements, actual touch input, authenticated editing and live gameplay remain unverified in this review.
