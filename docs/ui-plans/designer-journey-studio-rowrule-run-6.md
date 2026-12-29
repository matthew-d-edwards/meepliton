# Walkthrough: "Row Rule 6" from Blank

- Tester: Claude Haiku 5.5 agent, acting as a first-time designer who cannot code. No source, docs, specs, JSON view or typed formulas were opened.
- Account: matt@dev.local (the dev account given in the brief).
- Game id: 9d6c67ea-1758-4a46-8035-ced0618a4b53 (designer URL: /designer/9d6c67ea-1758-4a46-8035-ced0618a4b53). Title "Row Rule 6".
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw108/ (numbered key shots in /tmp/claude-0/s/893675177782/scratchpad/cw108/keep/).
- Account already had 4 games (Field Claim 4, Risky Rolls 3, Pair Hunt 8, Twin Find 7). Not "too many" games; nothing was deleted.

## Outcome

Finished with a winner. Try it ended with "Game over. Winner: Player 1 — Rows won 3 / Player 2 — Rows won 1".

Check against the board, row by row (red = Player 1, blue = Player 2):

| Row | Cells (left to right) | Tally | Row winner |
|---|---|---|---|
| 1 | red, red, blue | 2 to 1 | Player 1 |
| 2 | red, red, blue | 2 to 1 | Player 1 |
| 3 | red, red, blue | 2 to 1 | Player 1 |
| 4 | blue, blue, blue | 0 to 3 | Player 2 |

Player 1 won 3 rows, Player 2 won 1. The app's count matches. Tokens: 6 red and 6 blue on the board, as required.

Caveats (rules bent or left out):
- A tie was not played. The rule "a row with the same number each is won by nobody" is built as "the only player with the most Tokens in that row" (so a tied row adds nothing). I did not check it in Try it.
- Starting tokens: I did not put tokens on the board at the start. Each player's 6 tokens start in their own "Token supply" place (Token "Starts in" set to "a new place each player has"). The board starts empty.
- The "board is full" end test is built as the Game event "nobody can do anything" (it fires when the board is full and both supplies are empty). I did not check that it fires on any other occasion.
- Game ends with "whoever has the most Rows won (ties share)". Two players only (Players 2 to 2).
- Token shape was left at its default "Card"; no pictures, no colour changes beyond the defaults.
- "Players can take back their move" was left unticked.
- The Try it preview showed 12 tokens on the board before I changed the start place (see Stumbles 1). That was removed; the final game was played from an empty board.

## Effort

- Clicks and typing: about 85 deliberate actions in total. About 60 to build the game (sign in, create, board, token, one move method, a rows property, the end-of-game event and its row count) and 24 to play the 12 moves in Try it (2 each).
- Scripting mistakes: about 8 (see the last section). Not counted in the 85.
- Minutes: about 10 wall-clock (06:15 to 06:25 UTC), including reading each screen.

## Stumbles, in order

1. Doing: ticked "one set for each player" and typed How many = 6 on the Token. Saw: a grid labelled "Press a space to put — choose a piece there" filled with "Tok1-P2 / Tok2-P1 / Tok2-P2 / Tok3-P1" in the top-left square and "Tok1-P1" in row 4 column 1; Try it showed the tokens already on the board. Expected: an empty board, tokens waiting off-board. Tries: 1. Changed "Starts in" from "Board" to "a new place each player has" (the app then created "Token supply (6)" for each player). No warning was shown for the pre-filled board.
2. Doing: tried to count each player's tokens in a row, with "If the number of Tokens in that row … is … compared with …". Saw: the owner comparison offered "nobody", "the current player", "the only player with the most…", "the first player with the most Rows won", "a Token's owner". There is no fixed "Player 1" or "Player 2" choice. Expected: pick a seat. Tries: 2. Switched to "Add 1 to the only player with the most Tokens in that row's Rows won" inside "For each row of Board".
3. Doing: added the row check under "+ line in nobody can do anything" while meaning it to go inside the loop. Saw: "1 For — each row of Board — Needs a line inside" and a stray "2 If … Needs what to test" at event level. Expected: the If inside the loop. Tries: 2. Deleted the stray line (×), then used "+ line in For each". The two "+ line in …" dropdowns look the same.
4. Doing: wanted the game to end when the board is full. Saw: no "board is full" trigger. The closest was "+ nobody can do anything". Expected: an "end when board full" event. Tries: 1 (used "nobody can do anything" and read the sentence it wrote).
5. Doing: finished the "Put on a square" method without "+ End the turn". Saw: "Turn stays" in the method header and a red "Warning — Put on a square does nothing yet" in Try it. Expected: a turn passes after a move. Tries: 1 (added "+ End the turn"). The warning fixed it.
6. Doing: added "End the game" to the nobody event. Saw: "End the game, who wins…" with "whoever has the most Rows won (ties share)" in the list. Expected: a winner choice that handles ties. This worked first time.
7. Doing: played the 12 moves in Try it. Saw: "Choose" on the supply and dashed circles on empty squares; after a move the seat switched to the other player ("Player 2's turn", "You, Player 2"). Expected: hot-seat play. This was clear and easy.

## The 5 worst problems

1. Silent pre-filled board: turning on "one set for each player" with the default "spaces I pick" put 12 tokens on the board with no warning (Stumble 1).
2. No seat choice in comparisons: counting "Player 1's" tokens in a row needs a workaround ("the only player with the most Tokens in that row"); the owner comparison has no "Player 1" or "Player 2" option (Stumble 2).
3. Look-alike nested controls: "+ line in For each" and "+ line in nobody can do anything" look the same, so a line went to the wrong level and needed deleting (Stumble 3).
4. Jargon-heavy hints: "Needs "there is a", "there is no" or "the number of"", "Turn stays", "Put on a square does nothing yet", and the Try it warning link "Token · Put on a square to, line 1: needs …" say what is missing in the app's own terms, not what to do (Stumbles 3 and 5).
5. No "board is full" trigger: ending the game when the board fills meant finding "nobody can do anything" by guessing; a designer would not know it means "nobody has a legal move" (Stumble 4).

## What was easy

- Sign-in, "Design a game", "New game" (name and 2 to 2 players) and "Create" were all obvious.
- "a row or grid of squares" with rows and columns typed in gave the 4 by 3 board at once, with the grid drawn live.
- "one set for each player" plus "How many 6 each" created the tokens; "Token supply (6)" appeared for each player in Try it.
- The method builder read as an English sentence: "For each row of Board → Add 1 to the only player with the most Tokens in that row's Rows won" and "End the game, whoever has the most Rows won (ties share) wins".
- Try it: pick a token from your supply, then click a square; legal squares are shown with dashed circles and the aria labels name them ("row 2, column 1, empty").
- The final "Game over. Winner: Player 1 — Rows won 3 / Player 2 — Rows won 1" was clear.

## Scripting mistakes (not app problems)

1. The first name-field locator (first text input on the page) hit a checkbox; the rename had to be retried.
2. The max-players field fill by index did not apply; fixed by clicking the field and typing.
3. A getByRole("button", "+ where") locator timed out after 30 seconds; the control was clicked by its coordinates instead.
4. A selectOption that filtered on the "+ line in nobody can do anything" dropdown returned "OK" but changed nothing; re-done by index. I could not see from the step output why it failed.
5. Mouse wheel did not scroll the designer panel; scrolled with scrollTop instead.
6. One screenshot read failed because its step had not written the file; re-taken.
7. I picked the wrong "+ line" dropdown once (the event-level one instead of the For-each one), which put the stray If line in the wrong place. That was my error, fixed in Stumble 3.
8. The driver process (PID 15394) was started for this run and stopped at the end; no other process was touched.
