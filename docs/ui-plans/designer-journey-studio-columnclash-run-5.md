# Walkthrough: "Column Clash 5" from Blank

- **Tester:** Claude subagent (Haiku 5.5), playing a first-time designer who cannot code. No source, docs, specs or API used.
- **Account:** rick@dev.local (sign-in via the Meepliton sign-in page).
- **Game id:** b4a7cf94-3862-47c2-89c3-51a06631dc01 (named "Column Clash 5"). The account already had two games ("Field Claim 3", "Side Tricks 8"); neither was touched.
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw106/ (scripts and all screenshots); kept copies in /tmp/claude-0/s/893675177782/scratchpad/cw106/keep/ (numbered 01–24 in order).
- **Browser:** Chromium via Playwright, 1400x900, one persistent page driven over the DevTools port for the whole run.

## Outcome

Not finished: stuck at column-by-column scoring (comparing how many of each player's stones sit in a column), after 4 tries on that step.

**Caveats (rules bent or left out):**
- Built so far: 2 players fixed (Players 2–2); a Hand per player; a 3-row by 4-column grid called "Square"; a "Stone" piece kind with 6 per player starting in Hand (Shape left at "Card"; the owner colour was applied automatically); a Stone property "Points" (number, starts at 1); a Player property "Columns won" (number, starts at 0); a "Place" method on Stone from Hand that chooses an empty Square, moves the stone there and ends the turn; a "Play" stage containing that method.
- Not built: the column loop's comparison (partly built, see Stumbles 9–11); the "board full ends the game" rule; the tally of "Columns won" per player; the final winner rule. So the game has not been played to an end, and nothing has been verified past the first hand display in Try it.
- I did not play any moves in Try it; the Place method was only checked for warnings, not in play.
- The "Saved" word in the header was replaced by the warning link once the scoring line became incomplete (see Stumbles 11).

## Effort

- **Clicks / actions:** about 58 browser actions in total (including 7 read-only screen checks and 2 screenshot reviews per step). Roughly 46 were real design actions, about 12 were scripting mistakes or exploration.
- **Scripting mistakes:** about 9 (listed at the end, not counted as app problems).
- **Minutes:** roughly 45 (estimate; I did not time it precisely).

## Stumbles, in order

Format: doing -> saw (quoted) -> expected -> tries.

1. **Sign in.** Typed email and password, clicked SIGN IN -> landed on the lobby with "NEW GAME" options and "DESIGN A GAME" -> expected: success. Fine. 1 try.
2. **Opened the Designer.** Clicked "DESIGN A GAME" -> "Game designer", "My games" (Field Claim 3, Side Tricks 8), "NEW GAME" -> expected to create a new one. Fine, but the two existing games made it hard to tell which card was new. 1 try.
3. **New game dialog.** "New game", Name, Players "2 — 4" -> I set the max to 2 -> "CREATE" -> opened "Column Clash 5", header "Saved", Players: from 2 to 2. 1 try.
4. **Piece kind.** "+ Piece kind" -> a new piece named "Piece" with "Starts in: choose a place" and "How many: 1" -> renamed it "Stone". Works. Warning appeared right away: "Stone has no starting place — choose one under Stone" -> expected: a hint to make a place first. The warning was accurate but it appeared before any place existed, with no link to create one. 1 try.
5. **Hand place.** "+ Place" -> "Place" with "Who has one: everyone shares one / each player has their own", "Spaces: none (a pile) / none (side by side) / none (a hand) / a row or grid of squares / square grid that grows / hex grid ...", "Who sees the pieces: everyone / only its player / nobody". I set "each player has their own", "none (a hand)", "only its player" and renamed it "Hand". The jargon ("none (a hand)", "Who has one") is not obvious; the meaning only became clear from the Try-it panel showing "HAND (6)". 1 try.
6. **Square grid.** "+ Place" -> "Square" with "a row or grid of squares": "5 rows × 5 columns" preview -> set 3 rows and 4 columns; the preview updated live. Good. The header said "Board" next to "Square" (it is the type label; it looked like a second name). 1 try.
7. **Stone starts in Hand.** Chose "Starts in: Hand", "How many: 6" -> the field shows "each" next to it; Try it showed "HAND (6)" for each player. Good. 1 try.
8. **Place method.** "New method on Stone": typed "Place", "players do this with a Stone from: Hand" -> ADD -> the builder showed "choose a Stone from Hand", "any one I choose", "+ and…", "+ line in Place" -> expected a clear "choose a space" step. I added "a space on Square" via "+ and…" and the test "A space where [there is no] Stone on the chosen space" via "+ test" -> readable sentence. Then "+ line in Place" -> "Move" -> "what moves… / where it goes…" -> "this Stone / the chosen space". Then "+ End the turn" -> "End the turn, next: the next player". The header warnings guided each step ("needs what moves", "needs what to test"). Mostly understandable. But the label "Turn stays" on the method header meant nothing until I added the end-of-turn line. 2 tries for the whole method.
9. **Column loop.** "+ line in Place" -> "For" with "what to go through…" -> "each column of Square" -> the loop body was empty, warning "needs a line inside" -> added "If…" inside the loop. The If reads "If [what to test…] [is] [then…]" with "+ otherwise". The "what to test" list is long (about 28 entries, grouped under headings like "This Stone", "The chosen space", "Players", "Pieces", "Places", "Calculations"). 2 tries.
10. **Column test.** Chose "the total of" -> "[a property…] of [which ones…] [is] [compared with…]" -> "a property…" said "add a number property first"; I added "Points" to Stone and "Columns won" to Player. Then "which ones…" -> "Stone on Square" -> "+ where" appeared with "its space's column" and "its owner" options; "compared with…" offered "that column". The same label "that column" appears in two different groups and in two different dropdowns (the main comparator and the where-row comparator), which makes it hard to know which one applies. 2 tries.
11. **Comparing the two players.** To say "more stones of this player than the other player" I needed a player comparison. "is" only offers "is", "is not", "<", "≤", ">", "≥"; "compared with…" offers "typed number", "that column", "the number of", "the most with the same…", and more. I could not find a plain "more than the other player" test (the "players" options are under "which ones"/"the current player", not as a comparator). After the where-row was set to "its space's column", the second comparator was still "compared with…" and the header changed from "Saved" to the warning link "Stone · Place, line 2: needs compared with". That is the 4th try on this step. Stopped here.
12. **Stage and Stone checks.** Stage "Play" shows "Who acts: the current player, in turn" and lists the Place method with its lines; the Player page shows "New property of Player" with "Starts at 0". Both were easy to find (sidebar) but I did not finish wiring the end of game (board full), so no end-of-game check was made.

## The 5 worst problems

1. **Comparing players in a column is not expressible in plain terms.** There is no "more stones than the other player" test; the nearest route is a nested For-each + If + "the total of … where … compared with…" with four dropdowns and repeated labels ("that column" appears in two groups and in two places).
2. **Ambiguous repeated labels.** "that column", "its space's column", "Stone on Square" vs "Stones on Square", and "the chosen space's column" all look alike in long dropdown menus; I picked the wrong comparator once (the dropdown opened on the wrong row).
3. **Warnings are the only guide, and they are terse.** "needs compared with", "needs what to test", "needs a property" and "needs which ones" name the missing slot but not what to put there; "needs a property" appears before any property exists, with no link to create one from that line.
4. **Jargon in the place settings.** "Who has one: everyone shares one / each player has their own", "Spaces: none (a pile) / none (side by side) / none (a hand) / square grid that grows", and "Who sees the pieces" need explaining; I only understood them from the Try-it panel.
5. **Method ending is easy to miss.** A new method says "Turn stays" and does nothing (warning "Place does nothing yet") until the designer adds "+ End the turn"; the stage "Play" has no obvious place for an end-of-game rule, and the header "Saved" disappears while any line is incomplete, so it is unclear whether work is saved.

## What was easy

- Creating the game, naming it, and setting 2 players was quick (one dialog).
- The place setup with live preview: "a row or grid of squares" showed the grid immediately and the rows/columns boxes updated the preview at once.
- Stone "Starts in: Hand" with "How many: 6 each" showed each player's hand in Try it straight away, with the owner's colour applied automatically.
- The method builder's sentences ("choose a Stone from Hand", "choose a space on Square", "A space where there is no Stone on the chosen space", "Move this Stone to the chosen space") read like plain English once built.
- The Try it panel updated after each change, and warnings named the exact line ("Stone · Place, line 2").

## Scripting mistakes (not app problems)

- Clicked the wrong button first time (ADD at the wrong x) for the Place method; retried at the visible ADD.
- Coordinate-based dropdown helper picked the nearest select, which was sometimes a neighbouring row's dropdown (three times); fixed by selecting by option text.
- One "+ where" click via a locator timed out; retried by coordinates.
- One "For each" line was inserted above "End the turn" as line 2 (I wanted it after the move); left in place since I was exploring.
- A selector that matched two selects failed silently (its error was swallowed); the result was checked by screenshot.
- Mixed up which dropdown was the "+ line in Place" select after the layout shifted; re-listed the visible dropdowns before each change.
