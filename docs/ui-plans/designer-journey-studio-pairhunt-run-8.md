# Walkthrough: "Pair Hunt 8" from Blank

**Tester:** Claude (Haiku 5.5 sub-agent, run cw99), playing a first-time designer who cannot code. Built only through the Studio in a browser (Playwright, 1400x900).
**Account:** matt@dev.local (dev account from the brief). Password not recorded here.
**Game:** "Pair Hunt 8", game id `03ac850f-dcc9-4d9c-a498-af6ec0b19c73`, URL `http://localhost:5173/designer/03ac850f-dcc9-4d9c-a498-af6ec0b19c73`. The account had about 40 existing games; nothing was deleted and the "too many games" limit was not hit.
**Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw99/` (all steps). Key ones copied in order to `/tmp/claude-0/s/893675177782/scratchpad/cw99/keep/` (01-24).

## Outcome
Finished in a draw, not a winner: "Game over. Tie: Player 1 and Player 2 — Points 3 / Player 2 — Points 3" (Try it, final screen, keep/24).

**Caveats (rules I bent or left out, and how the game was built):**
- Rules implemented: 12 tiles (sun, moon, leaf, wave, star, stone, two each, words as pictures), shuffled at game start, one on each of 12 spaces of a 3x4 board, all face down. A turn = pick two different face-down tiles. Match: both go to that player's Won pile, +1 Points, turn stays. Mismatch: both turn face down, turn passes. Game ends when no tiles are left; most Points wins, ties share.
- "Two different tiles" is a second pick, "another Tile from Board", with an automatic condition "A Tile where the second Tile is not the first Tile".
- Points are a player number property (`Add 1 to my Points`), not a count of the Won pile.
- Picture values were entered as 12 lines of text. The Studio collapsed the duplicates into a list of 6.
- The final pair was completed with one click. With one tile left, the second pick was filled in automatically (see Stumbles, item 17). I did not add any rule for this.
- Dropdowns had no visible labels, so I read their option lists in the page and marked the one I wanted with a temporary attribute before choosing. Tile clicks in Try it were real mouse clicks at coordinates read from screenshots. I did not open a JSON view, typed formulas, source, docs, or call the API.
- Nothing was pressed in Try it except tile clicks and one "New shuffle" (used to answer the shuffle question). "Restart" and "Step back" were not used.

## Effort
- Clicks and entries in the Studio: roughly 120 (about 60 clicks, 45 typed entries, 15 dropdown choices). Try it: 31 tile clicks, 1 New shuffle, 2 reveal clicks after the shuffle.
- Scripting mistakes: 9 (listed at the end, all retried).
- Time: first screenshot 20:58:39, last 21:12:23, so about 14 minutes of screen activity. This excludes time I spent thinking between steps.

## Stumbles, in order
Format: doing -> saw (quoted) -> expected -> tries.

1. Lobby -> "Design a game" -> Game designer list with "NEW GAME". Expected to find it easily. Fine, 1 try.
2. NEW GAME -> dialog "New game", Name, "Players 2 — 4". Set the second box ("Most players") to 2. Expected: a simple 2-player setting. Fine, labelled "Fewest players" / "Most players".
3. "+ Piece kind" -> an empty box appeared in the sidebar under PIECES (placeholder "New piece kind name"), the main panel still said "Game" with game settings. Expected: a piece editor opens. Tries: 3 (clicked the box, clicked the Tile box, scrolled the page). The piece sheet only appeared after I clicked the "Play" stage.
4. Piece sheet -> "Starts in: choose a place", and a red "Error: Tile has no starting place — choose one under Tile". Expected: a way to choose a place. The error does not say to create one. Tries: 1 (added a place).
5. "+ Place" -> sidebar box "New place name". Typing "Board" did not put Board into "Starts in" (only "a new place each player has" was listed). Expected: Board offered at once. Pressing Enter fixed it. Tries: 2.
6. Board sheet -> "none (a pile)" was selected; "square grid" showed "5 rows x 5 columns". Changed to 3 and 4 directly. Easy.
7. Tile "How many" defaulted to 1; setting 12 showed "One on each space, in order", and "shuffled when the game starts" was a separate, unticked checkbox. Expected: a face-down deck to shuffle by default. Tries: 1 to find, 1 to tick.
8. Tile "Starts face down, until turned up or moved" (checkbox) -> ticked, the preview tiles became backs. Easy.
9. "New property of each Tile" -> Type "a word from a list" revealed "Values, one per line". I typed 12 lines (sun, sun, moon, moon, ...). After ADD: "list (6)" and "12 Tiles have no Picture / 2 of every Picture / + 0 pieces / Fill in 12 pieces". Expected: 12 values to go to 12 tiles. "+ 0 pieces" and "12 pieces" are unclear. Clicking "Fill in 12 pieces" gave every tile a picture. Tries: 2 (an earlier typed name was lost on reload because I had not clicked ADD).
10. "Its face shows" -> auto-set to "Picture as words in the middle". Good.
11. Tile method "New method on Tile": "Turn up", "players do this with a Tile from Board", ADD -> editor shows "Does nothing yet / Turn stays" and the Try it warning "Turn up does nothing yet". Expected: a clear way to pick two tiles. The second pick was under "+ ask for…" -> "another Tile from Board" (with the auto condition). Tries: 3 (scrolled and searched the dropdowns).
12. "+ line in Turn up" offered 16 lines. Chose "Turn face up or down" -> "Turn [what turns…] face up", "Needs what turns". Chose "the first Tile". The top bar breadcrumb "Tile · Turn up, line 1: needs what turns" was helpful. Easy.
13. "If…" line -> "If [what to test…] is … → then…", "+ otherwise", "then stop". Test: "the first Tile's Picture" is "the second Tile's Picture". Easy once found, and the English summary under the line is good.
14. "Move [what moves…] to [where it goes…]" -> "my Won" did not exist. Created a place "Won" first (same place flow as item 5), chose "each player has their own" (Spaces then changed to "none (a hand)"). Tries: 2.
15. "Add [a value…] to [what to change…]" -> "typed number" gave a number box with placeholder "a val…", target "my Points" needed a Player property. Created "Points" under Player (number, starts at 0). Tries: 2.
16. Mismatch branch: "+ otherwise" -> "Turn [what turns…] face up" defaulted to face up. Had to switch to "face down" for both tiles (the second new line defaulted to face up again). Then "End the turn, next: who is next…" -> "the next player". Tries: 3.
17. Last tile: with stone at positions 1 and 12 left, I clicked position 1 once. The second pick was filled in automatically (the only remaining tile), it matched, all tiles went to Won, and the game ended "Game over. Tie". I expected to be asked for a second tile. The game gave no warning.
18. Game-end rule: "+ nobody can do anything" -> "End the game, who wins…" -> "whoever has the most Points (ties share)". Easy, and it did what I wanted.
19. Try it, first mismatch: after the second tile, both tiles stayed face up while "Player 2's turn" appeared (screenshot keep/18, about 1 s), then flipped to backs (keep/19). The log read "Player 1: turned leaf Tile, wave Tile face up, then face down; Player 2's turn". Expected: a visible pause so both players see both tiles. There is no hold; the flip is timed.
20. Matches: "WON (2)" cards appeared under the board and pushed it down. My tile coordinates changed after every match (checked from each screenshot). Expected: a stable board.
21. "New shuffle" -> the game restarted with "Player 1's turn" and all tiles face down. Shuffle question: yes, the order changed (position 1 was leaf before, stone after; position 2 was wave both times, so this is one sample).
22. Try it seat changes: the seat switches to the player whose turn it is (hot-seat). Clear enough.

## The 5 worst problems
1. "+ Piece kind" makes a nameless box and opens no editor; the piece sheet only appeared after I clicked the "Play" stage (3 tries).
2. The second pick for "Turn up" is hidden under "+ ask for…"; without it the method takes one tile and only says "Turn up does nothing yet".
3. A new place does not appear in "Starts in" until you press Enter in its name box, and the error "Tile has no starting place — choose one under Tile" does not say to create one.
4. The board moves whenever a Won pile appears, so tile positions shift after each match.
5. Mismatched tiles flip back on a timer with no hold, and when one tile is left the second pick is made without asking, so the last pair ended the game in a tie with one click.

## What was easy
- NEW GAME dialog and the labelled player and grid inputs ("Most players", "Rows", "Columns").
- "a word from a list" + "Fill in 12 pieces": one button gave all twelve tiles a picture.
- Sentences under each line ("If the first Tile's Picture is the second Tile's Picture → Move the first Tile to my Won…") and the top-bar breadcrumb ("needs what turns", "needs who is next") made every half-finished line easy to finish.
- "+ nobody can do anything" -> "End the game … whoever has the most Points (ties share) wins".
- Try it shows warnings and errors with links to the fix, the game log is readable, and the "Saved" indicator stayed on.

## Scripting mistakes (not app problems)
1. `getByRole('button', 'Design a game')` timed out. It is a link, not a button.
2. `getByText('DESIGN A GAME', exact)` matched 0. The text is "Design a game" and CSS uppercases it.
3. Clicking the sidebar piece name by text ("New piece ki…", "new piece kind") timed out twice. It is an input with a placeholder.
4. `fill` on "New property of each Tile" hit the wrapping form, so I retried on the inner input.
5. Clicking "Starts face down…" by exact text timed out; retried by its label.
6. "Tile" exact-text click matched 13 elements; the first was the sidebar item, so it was harmless.
7. Driver restart on port 7799 failed (EADDRINUSE) while the old process was still alive. I checked by process id, then stopped my own old process and started a new one.
8. Several dropdown selectors matched an older dropdown with the same options. I re-scoped them with temporary attributes (about 4 times).
9. Tile clicks at fixed coordinates were off once after a match moved the board. Re-read from the screenshot and clicked again.
