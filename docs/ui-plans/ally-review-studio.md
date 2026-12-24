# Ally review: Studio (the new game editor) and its play-table changes

Date: 2026-12-24. Branch: `claude/clever-feynman-39q8zp`. Code read only; nothing was run in a browser and no code was changed.

**Sign-off: Blocked. Fix the 10 "Must fix" items before merge.**

Paths are short: `studio/` is `apps/frontend/src/platform/designer/studio/`, `custom/` is `apps/frontend/src/games/custom/`, `tokens.css` is `packages/ui/src/styles/tokens.css`. Contrast ratios are computed from the token values for the default dark theme.

## Must fix

### M1. Dropdowns used as "add" menus act on the first arrow key
- Where: `studio/Pick.tsx:44-45`. Used by "+ line", "+ also", "do…" (`RulesetEditor.tsx:69,177`), "+ this … arrives at / leaves" (`ObjectPanel.tsx:204`), method picks (`ObjectPanel.tsx:124`), and every slot.
- Who: keyboard and screen-reader users on Windows and Linux. A closed native select fires `change` on each arrow press. "+ line" adds the first verb and resets, so later verbs cannot be reached with arrows. A method pick can also move the user to another object (`ObjectPanel.tsx:120`). WCAG 3.2.2.
- Fix, in `Pick` only: when the change comes from the keyboard with the list closed, hold the choice locally and apply it on Enter or on leaving the field (Escape drops it). Mouse and touch picks still apply at once. A menu button with a listbox would also do.

### M2. Focus is thrown to the top of the page
- Where: `studio/Pick.tsx:74` calls `blur()` after every Add (object, property, method, ruleset, value forms). Also lost when an in-place "New …" form is added or cancelled (`Pick.tsx:29-37,81`, `ObjectPanel.tsx:279-281`), an object, row, property or method is deleted (`ObjectPanel.tsx:100,165`; `Properties.tsx:52,142`), or the view changes from a problem link, the "Unfinished line" button or a narrow-screen object pick (`StudioPage.tsx:83,102`).
- Who: keyboard and screen-reader users, who must Tab from the start again each time. WCAG 2.4.3.
- Fix: remove the `blur()`. One small helper "focus this after the next render": after Add, the name field of the form (or the new thing's header); after cancel, the control that opened the form; after delete, the next item or the section's add control; after `show()`, the panel title or the opened ruleset header.

### M3. "Press a button, then choose a square" drops focus and says nothing
- Where: `custom/useActionPicker.ts:315-317` sets the waiting state without dispatching. The pressed button is then removed (`useActionPicker.ts:398`), `focusWanted` is never set (`useTableModel.ts:107-115`), and the hint "…: choose a space" (`ActionBar.tsx:44`) is not announced (`useTableModel.ts:265`).
- Who: keyboard and screen-reader users, in play and in Try it. WCAG 2.4.3, 4.1.3.
- Fix: when a button arms, put focus on the Actions group (`actionsRef`) or the first choosable square, and set the announcement to "{action}: choose a space. Escape cancels."

### M4. What is painted on an empty square is hidden from screen readers
- Where: `custom/components/BoardView.tsx:455` sets `aria-hidden` on any space with no pieces and nothing to choose. The visible label is itself `aria-hidden` (`:458`), as is the name layer (`:510`).
- Who: screen-reader users cannot learn where "Mud" or "Rich" squares are, or any named empty space. That can make a game unplayable for them. WCAG 1.1.1, 1.3.1.
- Fix: hide the space only when it also has no label beyond the default "row, column" one and no state words. Otherwise render the same `sr-only` name that occupied spaces get (`:467`).

### M5. Form labels and placeholders are far below contrast
- Where: the global `label { color: var(--text-muted) }` (`tokens.css:360-365`) reaches every label without its own colour: `.st-form label` (Name, Type, Filled in, Rows, New method, New ruleset), the radios and checkboxes in `.st-values` and `.st-facts` (`studio.css:56,59,120`). Also placeholders (`tokens.css:359`: "New value", "values, one per line", "reason", "New event") and the phone-width property labels (`studio.css:84`).
- Ratios: `#3d5a78` is 2.8:1 on base, 2.7:1 on raised, 2.6:1 on float. Text needs 4.5:1. The light theme passes. WCAG 1.4.3.
- Who: low-vision users, and most people on a phone outdoors.
- Fix: one line, the same as `workshop/workshop.css:220`: `.st-page { --text-muted: var(--text-primary); }` (13.9:1). The token itself is for `ux`.

### M6. Results and warnings are not announced
- Where:
  - The problems list has no live region (`studio/TryIt.tsx:44-54`).
  - "Nothing runs this", "Nothing moves here", "Nothing raises this", "Not finished", "over 5" appear silently (`ObjectPanel.tsx:94-95,223-224`; `RulesetEditor.tsx:51`; `Properties.tsx:139`).
  - "Game changed; replayed…", "Game over", "stuck" and the refusal toast are inserted together with their `role="status"`, which screen readers often skip (`TryIt.tsx:57,59`; `custom/widgets/Actions.tsx:128`; `custom/components/Tray.tsx:70`). The toast is where a refused square or card says why.
  - Placing a start square moves on to the next piece silently (`studio/Board.tsx:147`).
- Who: screen-reader users. WCAG 4.1.3.
- Fix: one always-mounted `sr-only` `role="status"` in `StudioPage` and a small `announce(words)` passed down, for: problem count and newest problem, a new warning mark, replay, game over, "Placed Pawn 1; now Pawn 2". On the table, send the toast and stuck text through the region that already exists (`CustomGame.tsx:54`, `m.announce`).

### M7. Whose piece it is can be shown by colour alone
- Where: `custom/components/Cards.tsx:53-59` strips "Ada's " when the name does not fit, then may cut to one letter. `studio/model/objects.ts:292` adds the owner's name exactly "so it is not told by colour alone"; the cut undoes that.
- Who: sighted users with colour vision deficiency (about 8% of men), on small squares and phones. A hover title does not help touch users. WCAG 1.4.1.
- Fix, in `fitFace`: when an owner prefix is cut, keep a non-colour owner mark, such as a seat number or the owner's initial beside the piece initial ("AP", "BP"). Use the seat number when initials match ("Player 1", "Player 2"). Check that the player panels show the same mark.

### M8. Ruleset line buttons are 22px wide and touching
- Where: `studio/studio.css:109-110` (↑ ↓ × on lines, and × on tests and outcomes). Three adjacent 22px targets at widths of 1000px and over, which includes touch tablets and laptops.
- Who: people with tremor or limited dexterity. WCAG 2.5.8 (24px).
- Fix: `min-width: 24px` or more on both rules (32px matches `.st-icon`).

### M9. Visible text is not in the accessible name
- Where: `studio/Properties.tsx:68`. The button reads "when it changes" but is named "When Gold changes".
- Who: voice control users who say what they see. WCAG 2.5.3.
- Fix: `aria-label={`when it changes: ${p.name}`}`.

### M10. Fields in the property and piece tables have no visible edge
- Where: `studio/studio.css:70` sets table text fields and selects to `--edge-subtle`: 1.2:1 against the page, and the fill is 1.1:1.
- Who: low-vision users cannot see where the fields are. WCAG 1.4.11.
- Fix: drop that `border-color` override so they keep `--edge-strong` (3.4:1).

## Should fix

### Keyboard
- `studio/Board.tsx:12-33`: every square is a Tab stop (a 10 x 10 board is 100). Give `GridPicture` one Tab stop with arrow, Home and End keys (roving `tabindex`). This covers the paint, step and start-square grids.
- `RulesetEditor.tsx:40-58`: line keys are indexes, so after ↑ focus stays on the position, not the moved line, and a second ↑ swaps it back. Move focus to the moved line's button and announce "Line moved to 1".
- `studio.css:65,126`: the scroll wrappers clip the focus ring on edge squares and cells. Add 4px padding inside each.
- `StudioPage.tsx:64`: Ctrl+Z in a number field or select undoes the whole game. Skip `input:not([type=checkbox]):not([type=radio])`.

### Names, roles, states
- `ObjectPanel.tsx:167`: only Game and Player have an `h1`; a piece or place page has none. Add one `sr-only` `h1` with the object's name.
- `RulesetEditor.tsx:154`: `aria-label` on a plain span is ignored, so "→" reads as "right arrow". Use `aria-hidden` on the arrow plus `sr-only` "then".
- `RulesetEditor.tsx:171,203`: "Remove outcome 1" and "Remove test 1" repeat on every line. Add the line: "Remove test 1 of line 2".
- `RulesetEditor.tsx:177`: "do…" is a poor name. Use "add what happens to line 2", keeping the visible words.
- `ObjectList.tsx:19-24`: tie "Pieces" and "Places" to their lists with `aria-labelledby`.
- `Properties.tsx:139`, `RulesetEditor.tsx:51`: link the warning to its field with `aria-describedby`.
- `Pick.tsx:104-115`, `PropertyForm.tsx:24-28`: an out-of-range number or a duplicate value reverts silently. Say why ("2 to 8 players").
- `custom/components/VarValue.tsx:8`: "?" is often not spoken, and is unexplained on screen. Render "?" hidden from readers plus `sr-only` "hidden", with a `title`. Do the same where "?" is inside a card or square label (`custom/richText.tsx`, `spoken`).
- `custom/components/BoardView.tsx:465`: a square that only explains a refusal is a button that looks and sounds like any other. Add "cannot be chosen now" to its name and a dashed outline.

### Visual, touch, reflow
- `studio.css:19`: table checkboxes ("on the table") are 18px. Use 24px, or wrap each in a label that fills the cell.
- `studio.css:128` and `Board.tsx:112`: painted words and piece marks are cut off inside 32-56px squares. Let the grid squares grow to fit, or show a short mark with a key under the grid.
- `custom/styles.module.css:370`: a space label is one cut line at .6rem, and pieces can cover it, leaving the tint as the only cue. Let it wrap to two lines and stay above the piece, or show an initial that has a key.
- `studio.css:2-9`: at 400% zoom (320 x 256) the fixed-height page leaves very little room under the header and tabs. Below about 500px height, let the whole page scroll (WCAG 1.4.10; verify in a browser).
- `tokens.css:843-849`: the reduced-motion rule exists. Infinite pulses at 0.01ms can flicker; `ux` should add `animation-iteration-count: 1 !important`.

### Plain words
Keep the fixes to renames, not added prose. Items marked (decision) change the product's vocabulary and need `analyst` or the owner.

| Where | Now | Suggest |
|---|---|---|
| `ObjectPanel.tsx:183` | Methods, "Players can" | "Actions", or just "Players can" (decision) |
| `ObjectPanel.tsx:199` | Events, "When" | "When" (decision) |
| `ObjectPanel.tsx:232-234` | Rulesets, New ruleset | "Steps", "New set of steps" (decision) |
| `RulesetEditor.tsx:97`, `reach.ts:700` | New ruleset…, "Ruleset" | same word as above |
| `ObjectPanel.tsx:223` | Nothing raises this / Nothing listens | "Nothing starts this" / "Nothing happens on this" |
| `reach.ts:210` | Raise | "Start event" |
| `reach.ts:200` | Refuse… (checked first) | "Don't allow if…" |
| `RulesetEditor.tsx:162` | Refuse | "Don't allow, say" |
| `RulesetEditor.tsx:157`, `reach.ts:720` | give back | "is" or "the answer is" |
| `Properties.tsx:75`, `PropertyForm.tsx:136,39` | worked out | "calculated" |
| `RulesetEditor.tsx:179` | stop | "then stop" |
| `ObjectList.tsx:37`, `ObjectPanel.tsx:164` | Piece kind / kind of piece | one of the two, everywhere |
| `TryIt.tsx:11` | Too much to work out at once… | "Some values are too big to show on the table" |
| `TryIt.tsx:49` | Problem in X (engine text in Details) | name the field and the next step |

Also pick one word each for "Delete" and "Remove", and for "place", "space" and "square". No gendered or ableist wording was found in either folder (test fixture game names aside).

## Fine as is

- All actions are native `button`, `select`, `input`, `a` or `summary`. Icon-only ×, ↑, ↓ and "+ and"/"+ or" have names.
- Focus ring is 2px cyan (11:1) and beats the global `outline: none`. The table has its own two-tone ring.
- Object list uses `nav` and `aria-current`; narrow tabs use `aria-pressed` with border and bold; fieldsets have legends.
- Grid squares have "row, column" names and `aria-pressed`; drag has a press alternative; painting can be undone.
- Refused choices stay focusable with `aria-disabled`, a dashed border and the reason in the name. Dimmed cards are grey and dashed, not colour alone.
- Unfinished lines: dashed border plus "Not finished". Problems say "Error" or "Warning" in words.
- Narrow screens give most controls 40px. Large boards have a skip link. Refusal and error boxes use `role="alert"`.
- Text, accent, warning, error and `--edge-strong` colours pass on all dark surfaces.

## Needs manual verification

- NVDA with Firefox and Chrome, and VoiceOver on iOS: M1, M3, M6, and the property table at phone width, where `display: flex` on rows (`studio.css:81`) can strip table semantics.
- axe DevTools on each tab; 200% and 400% zoom; Chrome "Emulate vision deficiency" on a board with two players' pieces and painted squares.
- Board tints under labels (`studio/model/boards.ts:84`) with each game theme.
- Game over inside Try it: `Tray.tsx:30-34,83-89` with `bare` could open an empty "Game over" dialog with only "Close" and move focus to it, if the game has no actions widget.

## Top 10, in priority order

1. M1: keyboard-safe `Pick`.
2. M2: keep focus after add, cancel, delete and jumps.
3. M3: focus and announcement when a button waits for a square.
4. M4: stop hiding painted or named empty squares.
5. M5: one-line `--text-muted` override for Studio.
6. M6: one live region for Studio, and route table messages through the table's.
7. M7: owner mark on shortened piece names.
8. M8: line buttons at least 24px.
9. M10: visible borders on table fields.
10. M9: "when it changes" accessible name.
