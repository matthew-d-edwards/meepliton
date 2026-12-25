# Ally review 2: Studio and its play table

Date: 2026-12-25. HEAD c08fa9c. Code read only: nothing was run, no source changed. Standard: WCAG 2.2 AA.

**Verdict: Blocked. Fix the 9 "Must fix" items before merge.**

`studio/` is `apps/frontend/src/platform/designer/studio/`, `designer/` its parent, `custom/` is `apps/frontend/src/games/custom/`. Ratios are computed from the default dark tokens.

## Previous items

| Item | State | Where |
|---|---|---|
| M1 add menus act on arrow keys | Fixed for `Pick`. Plain selects remain (new M6) | `studio/Pick.tsx:75-86` |
| M2 focus thrown to page top | Partly: new controls still drop it (new M7) | `studio/focus.ts:12-43`, `StudioPage.tsx:109-112` |
| M3 press a button, then choose | Fixed: focus moves, choice announced, cancel returns | `custom/useTableModel.ts:146-167` |
| M4 painted empty squares hidden | Fixed | `custom/components/BoardView.tsx:453,461,476` |
| M5 muted labels and placeholders | Fixed inside Studio. The games list still has one (new M9) | `studio/studio.css:3` |
| M6 results not announced | Partly: one live region added. Moves, reveals and links silent (new M5) | `StudioPage.tsx:37-59,143`, `TryIt.tsx:38-48` |
| M7 owner by colour alone | Partly: cards fixed; round tokens lose the mark (new M1) | `custom/components/Cards.tsx:251-255,305` |
| M8 22px line buttons | Fixed | `studio/studio.css:116,181` |
| M9 "when it changes" name | Fixed | `studio/Properties.tsx:72` |
| M10 invisible table fields | Fixed | `studio/studio.css:71` |
| One Tab stop per grid | Fixed for square grids; hex, ring, map are one stop per space | `studio/Board.tsx:16-32,105-122` |
| Focus follows moved line | Fixed | `studio/RulesetEditor.tsx:43-48` |
| Clipped focus rings | Fixed | `studio/studio.css:66,132` |
| Ctrl+Z in number field or select | Fixed | `studio/StudioPage.tsx:90` |
| `h1` on piece and place | Fixed | `studio/ObjectPanel.tsx:141` |
| Arrow "then", outcome and test names, "do…", list labels | Fixed | `RulesetEditor.tsx:183,200,206,242`, `ObjectList.tsx:25` |
| Warnings tied with `aria-describedby` | Not | `Properties.tsx:147`, `RulesetEditor.tsx:82` |
| Silent revert of bad values | Partly: below-minimum and duplicate are announced, not shown | `Pick.tsx:152`, `PropertyForm.tsx:24,38` |
| "?" spoken as hidden | Partly: values yes, "?" in card or square labels no | `custom/components/VarValue.tsx:10`, `custom/richText.tsx:39` |
| Refused square looks like any other | Fixed | `BoardView.tsx:474`, `styles.module.css:383` |
| 18px checkboxes | Partly: table ones are 24px; others rely on their label | `studio/studio.css:21,72` |
| Painted words cut off | Not | `studio/studio.css:134` |
| One-line space labels | Partly: two lines; token spaces still one line at .55rem | `custom/styles.module.css:382,425` |
| 400% zoom, repeating animations | Fixed | `studio.css:184`, `tokens.css:847` |
| Plain words: "Nothing starts this", "then stop", table warning | Fixed | `ObjectPanel.tsx:212-213`, `RulesetEditor.tsx:208`, `TryIt.tsx:18` |
| Plain words: Methods, Events, Rulesets, Raise, Refuse, give back, worked out | Not | `ObjectPanel.tsx:171,188,221`, `model/reach.ts:280,291`, `RulesetEditor.tsx:186,191`, `Properties.tsx:79` |
| One word each for delete/remove, piece kind | Not | `Board.tsx:190`, `RulesetEditor.tsx:89,200`, `ObjectList.tsx:40` |

## Must fix

**M1. Whose token it is shows by colour alone on hex, ring and map boards.** `custom/components/PlacePieces.tsx:54` cuts a name over 4 letters to its first letter before `Piece` sees it, so `ownerSeat` (`Cards.tsx:253`) finds no owner and draws no seat number. "Player 1's Pawn" and "Player 2's Pawn" both read "P".
- Blocks: colour-blind players (1.4.1).
- Fix: work out the seat from the full label and pass it to `Piece`. Also show the seat number in the per-player board and zone panels (`widgets/Places.tsx:60` has none, unlike `PlayerPanels.tsx:75`).

**M2. Who holds a link shows by colour alone.** `custom/styles.module.css:312-330`, `BoardView.tsx:395-398`. Owned links differ from unowned by width, but not by owner; only numbers get a chip. Seats 5 and 6 (`dark`, `plain`) are near-identical whites. An owned side that can still be chosen looks exactly like one that cannot (`:322,328`), and a chosen side looks much like a gold owned one.
- Blocks: colour-blind players (1.4.1).
- Fix: draw the owner's seat number at the link midpoint (as `.ownerMark` on spaces), and give owned targets and chosen links a second outline or tick.

**M3. A screen reader cannot learn which spaces a map connects.** `BoardView.tsx:391` hides the line layer. Links that are not pick targets and have no label or pieces get no text (`:320,365,515`).
- Blocks: blind players cannot plan a move on a "spaces I link myself" board (1.1.1, 1.3.1).
- Fix: add to each space's name or description "linked to B, D", with costs and direction where the game has them.

**M4. Try it throws focus away and goes silent whenever the turn passes.** `studio/TryIt.tsx:96` keys the table by seat, and `designer/useTry.ts:98-101` changes the seat after a move. The table is rebuilt, including its live region.
- Blocks: keyboard users restart from the top after each turn; screen reader users do not hear the turn change (2.4.3, 4.1.3).
- Fix: drop the `key` and reset seat-bound state inside the table, or have `TryIt` announce "Now Player 2" and put focus back on the table's Actions group.

**M5. Other players' moves and reveals are never announced in a Studio game.** The table only speaks new log lines and turn text (`custom/useTableModel.ts:277-298`). Studio's verbs include no log line (`model/reach.ts:280-291`), and the runtime adds one only for skipped or taken-back moves.
- Blocks: blind players do not know what moved, what was turned face up, or what was shown only to them, especially with several moves in one turn (4.1.3, 1.3.1).
- Fix: have the engine log each move ("Ada: Move, Pawn to row 2, column 3") and each show ("Ada showed you King"), respecting who may see the piece.

**M6. Arrow keys on a closed list still commit changes.** `studio/PropertyForm.tsx:76-80` (type of a property): on Windows each arrow press changes the type, can raise a refusal or confirm box, and passing "list" jumps focus to a text box (`:85`), so later types cannot be reached by arrows. `designer/DesignerListPage.tsx:141`: one arrow press makes a private game public.
- Blocks: keyboard and screen reader users (3.2.2).
- Fix: use `Pick`'s hold-until-Enter behaviour in both places.

**M7. Focus is still lost after several deletes and adds.** `studio/Settings.tsx:60` (delete setting), `Board.tsx:190,198` (remove space, remove link), `ObjectPanel.tsx:356` (the button and its section vanish), and `focus.ts:39` on narrow screens (the object list it targets is `display: none`).
- Blocks: keyboard and screen reader users (2.4.3).
- Fix: add `data-del` and `data-list` to the first three, focus the new property after "Add Turned and Facing", and fall back to the panel title on narrow screens.

**M8. Empty squares are nearly invisible on the play table.** `custom/styles.module.css:366` rings a space with `--g-edge-subtle`: 1.2:1 against the board, and the fill is 1.0:1.
- Blocks: low-vision players cannot see the grid, hex or ring they are playing on (1.4.11).
- Fix: use `--g-edge-strong` (3.4:1) for unfilled spaces; check game themes, where it is a 45% mix.

**M9. "Not finished" and "3 to do" on the games list are 2.7:1.** `designer/designer.css:44` uses `--text-muted`; the fallback never applies.
- Blocks: low-vision users (1.4.3).
- Fix: `color: var(--text-primary)`.

## Should fix

1. **Linking is silent.** `Board.tsx:156-161`: after the second press nothing says "Linked A to B" or "Link removed". Announce both, and "From A: now press the other space".
2. **Ring tab order jumps across the loop.** `BoardView.tsx:321` sorts by height, then left to right. Keep loop order when `board.loop`.
3. **Hex boards in the editor.** `studio.css:139-142`: 48px buttons at percentage spots overlap; a 10 by 10 at 320px wide leaves under 24px per space. Size spots from the pitch, let the map scroll, and give it arrow keys.
4. **Paint state is misleading.** `Board.tsx:229`: a space reads "pressed" when any property is painted. Base it on the property being painted.
5. **Unstyled remove buttons.** `.st-tool` (`Board.tsx:190,198`) has no CSS, so × is about 12px wide with browser default colours (2.5.8 passes only by spacing). Use `st-icon`.
6. **Identical hidden choices.** `src/Meepliton.Engine/Runtime/HiddenIds.cs:112-119` names every one "a hidden piece in Deck". Number them: "hidden piece 2 of 5 in Deck" (2.4.6).
7. **Turned pieces.** `Cards.tsx:42-45` names a piece by label and mark only. Where sides turn, add "up: Road, right: Field" to the name.
8. **Disabled with no reason.** "Add Turned and Facing" (`ObjectPanel.tsx:343`) does not say the four must differ and share a type.
9. **Table setup dialog** starts focus on "Start the table", past the settings (`TableSetup.tsx:47`). Start on the first setting.
10. **Focus after Enter or Undo.** `PropertyForm.tsx:34` and `Settings.tsx:54` blur on Enter; Undo, Redo and Save disable themselves while focused (`StudioPage.tsx:151-154`); the note's "OK" (`:161`) removes itself.
11. **Plain words** (the "Not" rows above): "Refuse" to "Don't allow", "Raise" to "Start event", "give back" to "is", "worked out" to "calculated", "Delete" everywhere. Object-model words (Methods, Events, Rulesets) need the owner's call.

## Fine from the code

- A keyboard-only user can link spaces (checkbox, then press both), pick a link (link buttons), pick an open space on a growing board (space buttons, zoom and scroll region), paint properties (grid arrows or space buttons) and copy a line (named, focus and announcement follow).
- Chosen-before-play settings, "only when" pickers, Side up/right/down/left and the phone tabs (`aria-pressed`, border and bold) have names.
- Face-down pieces are counted in words. Refused choices stay focusable and carry the reason. Legal spaces get a thicker ring, not colour alone.
- Motion is off under `prefers-reduced-motion`. Pictures are decorative where a label already names the thing, and fall back to text if they fail.
- Studio text is `--text-primary` or brighter; field edges, map lines and focus rings are over 3:1. No gendered or ableist wording found.

## Could not judge from code

- NVDA with Firefox and Chrome, VoiceOver on iOS: `Pick`'s held value; the two live regions speaking over each other in Try it; `display: contents` rows in rule sentences; table semantics of `.st-props` at phone width.
- Whether a virtual-cursor or touch screen reader pick fires without a key press and so applies at once (intended, not verified).
- 320px and 400% zoom: the ruleset sentences, the map's side margins (`studio.css:139`), the pieces table and Try it.
- Whether focus returns to "Play" after cancelling table setup, since the button is disabled while loading (`DesignerListPage.tsx:136`).
- Per-player boards: whether copies placed in the tray (`Tray.tsx:42`) say whose they are.
- Contrast on picture boards and custom game themes; hex adjacency as heard from row and column names alone.
- Colour vision simulation with two or more players' tokens and links; axe on each Studio tab.

**Sign-off: Blocked. M1 to M9 must be fixed before merge.**
