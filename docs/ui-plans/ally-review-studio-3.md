# Ally review 3: Studio, play table, room and token page

Date: 2026-12-25. HEAD ef978d9. Code read only: nothing was run. Standard: WCAG 2.2 AA.

**Verdict: Blocked. Fix the 12 "Must fix" items before merge.**

`studio/` is `apps/frontend/src/platform/designer/studio/`, `custom/` is `apps/frontend/src/games/custom/`, `room/` and `account/` are under `apps/frontend/src/platform/`. Contrast ratios are worked out by hand from the theme values, so treat the second decimal as approximate.

## Previous items

| Item | State | Where |
|---|---|---|
| M1 token owner by colour | Fixed for plain tokens and panels. Designed faces: new M4 | `custom/components/PlacePieces.tsx:56-67`, `widgets/Places.tsx:60` |
| M2 link holder by colour | Fixed: seat number, dashed or solid edge | `BoardView.tsx:486-492`, `styles.module.css:338-343` |
| M3 map links not read | Fixed. One-way direction is still not said | `BoardView.tsx:357-372,528,549` |
| M4 Try it loses focus and voice | Fixed: announces seat and changes, returns focus | `studio/TryIt.tsx:60-80` |
| M5 others' moves silent | Fixed for up to 6 changes; see new M9 for the log | `custom/viewChanges.ts:34-59`, `useTableModel.ts:280,297` |
| M6 arrows commit on a closed list | Fixed for both. Another plain select: new M7 | `platform/designer/HeldSelect.tsx` |
| M7 focus lost on delete and add | Fixed. Hide and Show are new: M8 | `studio/focus.ts:39-42`, `Board.tsx:191`, `Settings.tsx:58` |
| M8 empty squares invisible | Partly: fine on dark tables, fails on light themes (M2) | `custom/styles.module.css:1101,1260` |
| M9 games list muted text | Fixed | `platform/designer/designer.css` |
| S1 linking silent | Fixed | `studio/Board.tsx:159-163` |
| S2 ring tab order | Fixed | `BoardView.tsx:379` |
| S3 hex editor spots 48px | Not | `studio/studio.css:148` |
| S4 paint state | Fixed | `studio/Board.tsx:236` |
| S5 unstyled remove buttons | Fixed | `studio/Board.tsx:197,205` |
| S6 identical hidden choices | Not | `src/Meepliton.Engine/Runtime/HiddenIds.cs:112-119` |
| S7 turned pieces' names | Not in the name | `custom/components/Cards.tsx:47-49` |
| S8 disabled with no reason | Fixed | `studio/ObjectPanel.tsx:373` |
| S9 table setup focus | Fixed | `designer/TableSetup.tsx:47` |
| S10 focus after Enter, Undo, OK | Not | `studio/PropertyForm.tsx:35`, `StudioPage.tsx:170-171,180` |
| S11 plain words | Partly: more "Delete". Methods, Events, Rulesets, Refuse, Raise, give back, worked out remain; "Remove" still mixed in | `ObjectPanel.tsx:182-233`, `RulesetEditor.tsx:186,191,200,242`, `model/reach.ts:274,285`, `PropertyForm.tsx:41` |
| Warnings tied to their field | Partly: rule lines yes, table cells no | `studio/RulesetEditor.tsx:70`, `Properties.tsx:165` |
| Silent revert of bad values | Partly: announced, not shown | `studio/Pick.tsx:141`, `PropertyForm.tsx:39` |
| "?" in card and square labels | Not | `custom/richText.tsx:39-41` |
| 18px checkboxes | Partly | `studio/studio.css:27,78` |
| Painted words cut off | Not | `studio/studio.css:140` |
| One-line space labels | Not: a later rule makes every space label one cut line (S3 below) | `custom/styles.module.css:1118` |

## Must fix

**1. Designer colours are not checked.** `custom/theme.ts:87-92`, `studio/Looks.tsx:186-191`. Accent and piece ink are corrected; Text never is, and the editor says nothing. Grey text on white ships as is. Choosing only a light Panels colour sets black text while the table stays dark (`theme.ts:90-92`, `styles.module.css:41`), about 1:1.
- Blocks: every player of that game, low-vision players first (1.4.3).
- Fix: run text through `readableOrFix` against both table and panels; derive or keep the platform pair when only one of them is set; show "Hard to read: 2.1:1" beside the swatch.

**2. Ready-made themes fail where the table mixes colours.** `looks.test.ts:20-25` checks flat pairs only.
- Empty space edge against the board (`styles.module.css:1101`): Parchment 2.5, Orchard 2.4, Meadow 2.5, Chalk 2.7 (needs 3:1). "Outline" spaces (`:1260`, 30% text): about 2:1 even on Felt (1.4.11).
- Track numbers already passed (`look.module.css:92`): Felt 3.7, Slate 3.7, Ember 4.1, Dusk 4.2, Clay under 3 (10px bold, needs 4.5).
- Clay: text on overlay (tray, gear panel, "why" note, count badges) 4.0; table text under the top highlight (`styles.module.css:1017`) about 4.2.
- Fix: stronger mixes (edge at 60% or more on light tables), passed steps at 25% accent, darker Clay panels; add the mixed pairs to `looks.test.ts`.

**3. Words and pictures that only the face shows are never read.** A face is `aria-hidden` (`Cards.tsx:279`, `Shows.tsx`). Its text alternative is the name and property lines only (`studio/model/objects.ts:326-336`). "The same on every one" words, pictures, symbols and colours, and "Its own picture" (`model/looks.ts:258-266`), are left out. With no name property, every picture card is just "Card".
- Blocks: blind players cannot tell pieces apart or read their rule text (1.1.1).
- Fix: add fixed words to the `detail`; give each library picture a "What it shows" field and use it for fixed, per-row and symbol pictures.

**4. A designed piece with a name loses its owner.** `objects.ts:336` uses the title as the label, so "Ada's" is gone; the usual owned face paints the seat colour (`looks.ts:176-177`). `Cards.tsx:263-265` then finds no owner and draws no seat number (`:327`).
- Blocks: colour-blind players (1.4.1); screen reader users on boards hear no owner (1.3.1).
- Fix: send the owner with the piece, always draw `ownerMark` for owned pieces, and put the owner in the name.

**5. Arranging needs a drag or a keyboard.** `custom/components/Handles.tsx:51-57` (move, resize), `studio/Looks.tsx:339-351` (lining spaces up).
- Blocks: people who use a pointer but cannot drag, and touch users (2.5.7).
- Fix: after a tap on a handle or space, offer arrow buttons (and wider/taller), or number fields for column, row and size.

**6. "Replace" picture has no visible focus.** `studio/Looks.tsx:128-131`: the file input is `sr-only` and its label has no `:focus-within` style (only `.st-drop` has one, `studio.css:215`).
- Blocks: sighted keyboard users (2.4.7).
- Fix: add `st-drop` to that label.

**7. "Add others'" acts on an arrow press.** `studio/TryIt.tsx:108-111`.
- Blocks: keyboard and screen reader users on Windows add a widget just by browsing the list (3.2.2).
- Fix: use `HeldSelect`.

**8. Hide and Show drop keyboard focus.** `Handles.tsx:55`, `studio/TryIt.tsx:105-106`: the pressed button disappears.
- Blocks: keyboard and screen reader users restart from the top (2.4.3).
- Fix: after Hide, focus its "Show" button; after Show, focus the new "Move" button; announce both.

**9. With a full log, new lines go unannounced.** The engine keeps 50 lines (`GameState.cs:23,488-492`). `custom/useTableModel.ts:283-287` then only sees a changed last line: earlier new lines, and a repeated identical line, are dropped.
- Blocks: blind players in longer games (4.1.3).
- Fix: have the view send the running total of lines (`LogTotal`) and slice by it.

**10. Token page: messages and focus go missing.**
- `account/account.css:377` hides the empty live region with `display: none`, so "Token created" and "copied" may not be announced (4.1.3). Fix: delete that rule.
- Cancel (`AiAssistants.tsx:99,296`) and Keep (`:271`) focus a button that is not rendered yet; focus drops to the page (2.4.3). Fix: focus in an effect after it is back.

**11. Room bar: who is offline is a coloured dot only.** `room/RoomSubNav.tsx:42-45` puts `aria-label` on an empty `span` with no role, which screen readers ignore.
- Blocks: screen reader users (1.1.1); the dot also differs only in shade and hue.
- Fix: `sr-only` "online" or "offline" text as in `RoomWaitingScreen.tsx:30`, and a hollow dot for offline. The join code (`:33-35`) is hidden the same way: use real `sr-only` text.

**12. Muted text in the room is 2.7:1 on the dark theme.** `room/room.css:35` (Lobby link), `:198` (join address), `:382` ("Waiting for the host to start").
- Blocks: low-vision players (1.4.3).
- Fix: `var(--text-primary)`.

## Should fix

1. **A value shown "as a colour" has no words on the face** (`Shows.tsx:57,79-82`). Sighted colour-blind players must open the detail for each piece. Write the word or add a shape, or warn in Studio.
2. **Moving a widget announces what was asked, not what happened** (`Handles.tsx:22,41`): no clamping, no mention of widgets pushed aside. Space nudges (`Looks.tsx:340,350`) change only the button's name; announce them and mention Shift.
3. **Space names are cut to one .6rem line** (`styles.module.css:1118` overrides `:395`). Allow two lines.
4. **Handles.** Dashed edge and resize square use platform gold, under 2:1 on light tables (`free.module.css:66,73`). "Hide" is invisible but tappable on touch (`:71`): show it on coarse pointers.
5. **Align spots** are white text on a 35% black wash, about 2.4:1 over a light picture (`studio.css:224-225`). Use 70%. Hand-drawn spots can be under 24px on a narrow screen.
6. **Unset colour pickers show grey** (`Looks.tsx:189,278`), which reads as a chosen colour. Say "not set" beside them.
7. **Fanned cards that cannot be chosen are not focusable** (`Cards.tsx:416`), so a keyboard user cannot lift the covered half; only the "All pieces" list helps.
8. **Loading screens say nothing**: all children are `aria-hidden` and the label is on the live region itself (`RoomPage.tsx:349-369`). Put the text in as content.
9. **Token snippet**: `aria-label` on a `pre` may be ignored (`AiAssistants.tsx:213`; add `role="region"`). "Select the text instead" (`:149`) is hard without a mouse; offer a "Select" button. A second copy repeats the same words and may be silent.
10. **Board pictures have no text alternative** (`BoardView.tsx:446`). Prompt the designer to name the spaces that the picture labels.
11. **Carried over:** previous S3, S6, S7, S10, S11 and the "?", checkbox, cut-words and silent-revert rows above.
12. **Small typefaces.** Classic, Hand and Poster at .6 to .75rem are hard to read (`styles.module.css:105,1104`). Set a floor of .8rem for them.

## Checked and fine from the code

- Reading and tab order follow the rectangles, top then left, on desktop and phone (`FreeTable.tsx:96`, `widgets/order.ts`), so moving a widget moves its place in the order.
- Dice, tracks and token counts are read as words and numbers (`VarValue.tsx`). Covers and thumbnails are decorative beside their names. Picture widgets use their `alt`.
- Move, resize and space alignment work with arrow keys. Board and hand choices are real buttons with two-tone focus rings.
- Legal targets and chosen things differ by thickness, markers or ticks, not colour alone. Seats carry numbers.
- Die, track and travel animations are off under reduced motion (`look.module.css:103`, `motion.ts:55-56`, `tokens.css:844`). Nothing flashes.
- The token is focus-announced as "shown once", copyable by button, and removed from the page on "Done" or on leaving.
- No gendered, ableist or coded terms found in product text ("Crazy Eights" is the game's common name).

## Could not judge from code

- NVDA and VoiceOver: held dropdown values, the two table live regions plus Studio's speaking together, `aria-describedby` on hidden spans, the token announcement when focus moves at the same time.
- 320px and 400% zoom, and text-spacing overrides: `.fit` and `.placeBox` clip (`widgets.module.css:58,62`), piece labels are measured without extra letter spacing, the desktop arranging grid gets cells of about 13px.
- Whether focus stays on a handle when its widget changes place in the order (React should restore it).
- Contrast over uploaded table, board and mat pictures; colour-vision simulation with seats 1 to 6; axe on each Studio tab, the table and the room.

**Sign-off: Blocked. Must-fix items 1 to 12 remain.**
