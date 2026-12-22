# Rules UI walkthrough 12: "Four Corners Row" from Blank

Tester: a first-time designer with no coding skills, working only in the browser, without reading repo code or docs.
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw12/keep/ (numbered in order; 00 to 80 plus draw_step*).

## Outcome

Finished with a winner.

- Game built from Blank: 2 players (max set by hand), 4x4 board, 8 red markers per player via supply, a turn that passes, "3 in a row on Board" win, "Board is full" draw.
- Test play alone: Try it, using the Seat dropdown. Player 1 won with a vertical line of 3 down the left column (rows 2 to 4). The screen read "Game over. Winner: Player 1".
- Draw check: a full 4x4 board with no line (rows AABB/BBAA alternating, 8 each) ended with "Game over. Draw", and both supplies read "empty".

Caveats:
- Diagonal lines were not tested. The "in a row" rule's direction options were not visible, so I cannot say whether it counts diagonals.
- The "8 markers" limit was checked by the empty supply after 16 placements, not by trying a 9th.
- Try it resets when the page is reloaded. I lost state once this way, which cost one extra run.
- Effort figures are my own estimates.

## Effort

- About 65 minutes of work (estimate), about 80 short browser scripts.
- About 110 clicks and keystrokes in the app (rough count). About 40 of them went on the count problem alone.
- Clicks needed to reach the winner: about 45 for the build, 5 for the win game, 16 for the draw.

## Stumbles, in order

Format: doing → saw (quoted) → expected → tries

1. **Game tab, players.** Doing: set 2 players. Saw: "Max players" = 4 by default. Expected: a choice of 2 for a 2-player game. Tries: 1.
2. **Board & pieces, add board.** Doing: find board settings. Saw: clicking "Board" in GAME THINGS added an 8x8 board with a small popup ("Board / Edit / Count / Off / Delete"). The side panel did not open. Expected: the settings open right away. Tries: 2 (the first click to select it failed).
3. **Board size.** Doing: make the board 4x4. Saw, after selecting the board: a panel with "Paint" tabs ("Grid / Hex / Track / Ring", "dark / light / Off / Clear", "+ Kind", "Checker fill") and "Rows 8 / Columns 8" with − and +. Expected: a size control that is clearly labelled. Tries: 1 (the Rows and Columns steppers were found only after reading the panel).
4. **Pieces, add.** Doing: add the markers. Saw: clicking "Pieces" produced a toast "Add Pieces / Undo" and a chip "piece" under "NOT ON THE TABLE". No panel opened. Expected: the new piece opens for setup. Tries: 3 (first tried a selector that matched nothing; then found the chip).
5. **Renaming the piece.** Doing: rename "piece" to "Marker". Saw: a small header field "Piece" with "piece" in it, plus a "name" table lower down with "Piece" in italics. Expected: one place to rename. Tries: 3. Renaming the table row by mistake gave a row called "marker" (lowercase) that does not match the header.
6. **Each player checkbox.** Doing: give each player their own copies. Saw, after ticking "Each player": "Starts in" changed to "Board, first space"; "Colour" changed to "Each player"; "Shows" gained a chip "text ×"; markers appeared on space 0,0 on the board; and a read-only line appeared under "AT START…": "Each player gets 1 piece on space 0,0". Expected: only per-player copies, with no change to where the pieces start. Tries: 1, but fixing it took about 6 more.
7. **Starts in options.** Doing: send the markers to a supply. Saw: before ticking the box the options were "Table" and "Board, first space". After ticking it there was "Supply (each player)". Expected: the supply option visible at the start. Tries: 2.
8. **Count, direct.** Doing: change "1 each" to 8. Saw: "1 each" is a label; clicking does nothing. Expected: an editable number. Tries: 2.
9. **Presets.** Doing: set 8 in the Presets "×" box. Saw: "×" with a value 10, ranges "1 — 10", and presets like "Dice ×8" and "Tokens ×8" appear as the number changes. The piece count stayed at 1. Expected: the piece count changes. Tries: 1.
10. **More ▾ → Add column: Count.** Doing: find a count setting. Saw: the menu item says "Add column: Count", and the column that appears is headed "×" with value 1. The column disappears when I leave the piece and must be added again each time. Expected: a count setting that stays. Tries: about 4 (added, lost, re-added).
11. **Typing the count.** Doing: type 8 into the × cell. Saw: text went into the name column ("marke8", later "n8"), and a second row "item" appeared. "2 each" then showed, and supply showed (2). Expected: the number lands in the × cell. Tries: about 5. Undo was empty after the reload, so I repaired it by hand.
12. **Deleting the stray "item" row.** Doing: remove it. Saw: a trash icon in the bar above the table, next to "Presets" and "More". Expected: it clearly removes only the row. Tries: 2. It removed the row, not the piece; the result was lucky.
13. **Count fixed.** Doing: check the result. Saw: "8 each" and "Supply (8)" under "You (Player 1)", with eight red markers. Tries: total for the count, about 9 runs. After reopening, the × column was no longer shown, so the 8 is kept in the piece, but the column itself is hard to get back to.
14. **Rules, add move.** Doing: add the placing move. Saw: "+ Move" opens "What can players do?" with "Find", "Marker · Move", "Board · Move", "Board · Put the top piece of Supply on a space", and italic "needs a die / needs a deck / needs a pile / needs a value" entries. Expected: an obvious "place a marker" choice. Tries: 1, and "Marker · Move" and "Board · Move" were unclear.
15. **Move sentence.** Doing: read the move. Saw: "Move the top [1] [▾] marker of your Supply to Space". The blank ▾ after the number opens "How many markers" with "Find / the number of players / a number / Work it out / Make…". Expected: a clear place to choose the marker. Tries: 1 to work out what the ▾ does.
16. **Turn passing.** Doing: make the turn pass. Saw: "Play · Turn never passes" in the top bar and "Turn never passes" in the rules, with a button "Pass after each move" (also in the top bar). Expected: obvious how to make the turn pass. Tries: 2, found through "1 to fix" → "Pass after each move".
17. **Only if.** Doing: a space must be empty. Saw: after clicking "Add “only if”", the card said "No condition yet." Later it showed "1 condition" with the error "Not written in a way the game understands, in when it is allowed". Expected: a prompt to add a condition, not an empty one that counts. Tries: 3.
18. **Finding "empty".** Doing: pick the empty-space condition. Saw: "Add condition" → "This move / Supply / Board / Players / Any of a list… / Every one of a list… / None of a list…". The Board submenu had "Board is full", "You have 3 in a row on Board", "Someone gets 3 in a row on Board", "Another player's piece lies between two spaces". No empty option. Typing "empty" in Find showed "This move · Space is empty". Expected: an empty-space choice under Board or This move. Tries: 3.
19. **Win line.** Doing: add the 3-in-a-row win. Saw: "No end yet — +" and "No way to win yet"; the fix list offered "Add an end rule". I picked "Board · Someone gets 3 in a row on Board", and the card read "In a line — End the game, they win". Expected: about right. Tries: 1.
20. **Test-game warning.** Doing: keep working after the win rule. Saw, in a yellow box: "▲ Warning: 30 of 30 test games hit a limit and never finished. They may go on for ever." No explanation of the cause or what to change. Expected: a pointer to what to change. Tries: 1 (I could not tell whether it was a real problem; it cleared later).
21. **Draw.** Doing: make a full board a draw. Saw: the GAME END list offered "Board · Board is full". The new card said "Board full — Write “Board is full.” in the game log"; the draw sits in a "Then: End the game: nobody wins (a draw)" dropdown, visible only after scrolling. Expected: the title says draw. Tries: 2.
22. **Top-right Add menu.** Doing: add a game-end rule. Saw: the Rules "Add ▾" menu lists "When… / Move / Stage / Question / Value / Calculation / Routine / Ready-made" with no end rule. Expected: end rules listed there, or a pointer to GAME END. Tries: 1 (I looked there first).
23. **Try it, seats.** Doing: play both sides alone. Saw: "Seat: Player 1" dropdown, "Start over / Step back / Play it out", and the seat switched by itself after each move ("You (Player 2)"). Expected: this. Tries: 0 (easy).
24. **Try it after reload.** Doing: reload to check the state. Saw: the game started again at Player 1 with an empty board and no warning. Expected: a notice, or the same state. Tries: 1 (cost one run).
25. **Winner and draw screens.** Saw: "Game over. Winner: Player 1" and "Game over. Draw", with a "Game over" card and empty supplies. Expected: this. Tries: 0 (easy).

## The 5 worst problems

1. **"Each player" silently changes other settings.** Ticking one box changed where the pieces start, their colour, their label, and added shapes on the board and a read-only start rule. Nothing says why.
2. **The piece count has no normal place to set it.** "1 each" is a label. The working route is a hidden count column that appears only after a menu choice, is labelled "×", and disappears when you leave the piece.
3. **Editing table cells is fragile.** Typing lands in the wrong column, makes stray rows, and Undo is lost on reload. I had to repair the piece by hand.
4. **Half-finished rules show jargon errors.** An empty "Only if" counts as a condition and shows "Not written in a way the game understands, in when it is allowed". A test-game warning appears with no cause.
5. **Key features are hard to find.** "Space is empty" appears only by search. A draw is a dropdown inside a card titled "Board full — Write 'Board is full.' in the game log". Turn passing and the win rule need the "1 to fix" list.

## What was easy

- New game dialog: name and "Start from: Blank" were clear.
- "+ Move" → "Put the top piece of Supply on a space" gave a readable sentence ("Move the top 1 marker of your Supply to Space").
- The "1 to fix" list gave one-click fixes ("Add: pass the turn.", "Add an end rule").
- "Board · Someone gets 3 in a row on Board" was a clear win rule.
- The rule sentences read like English once set up.
- Try it: seat switching made a solo test easy; winner and draw banners were clear.

## Scripting mistakes

These were errors in my own scripts, not app problems:
- Clicked the "Board" and "Pieces" palette buttons again inside later scripts, which adds items. I checked the result each time; there was one board and one piece chip afterward.
- Wrong selectors (an input value match, a select picked by mistake, the "+ Move" button name, the "Add only if" text after it was already open). Retried by position or by label.
- Used double-click plus Ctrl+A in the count cell, which typed into the name column. Caused stumble 11.
- In a fresh session I typed the count without re-adding the × column, so "8" went into the name ("marke8"). Caused a stray value, fixed by hand.
- Tried the Undo button after a reload, when undo history was empty. The loop failed; no state changed.
- Reloaded Try it expecting the game to continue; it started over, and one move went to Player 1 instead of Player 2. I did not view the first screenshot before the next click.
