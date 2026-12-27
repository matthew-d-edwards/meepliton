# Walkthrough: "Snap Pairs" from empty

Tester: Claude (Haiku 5.5), playing a first-time designer who cannot code. Browser only, Playwright headless Chromium, 1400x900.
Account: jan@dev.local
Game id: c73d31a9-1d12-486a-a616-02777001b756 (named "Snap Pairs 4")
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw78/ (kept copies, numbered 01–20, in .../cw78/keep/)

## Outcome

Finished with a winner. Caveats below: the first end-of-game rule I wrote never fired, so I added a second one.

Rules as played: 12 cards (six symbols, two each) in a 4×3 grid; shuffled at start and shown face down; a player turns one card up, then a second; a match is removed, counted for that player and the same player goes on; a mismatch turns both back down and passes the turn; the game ends when the grid is empty and the player with most cards wins. The game log confirms each of these.

Caveats (rules dropped or changed to finish):
- My first end rule ("this Card leaves Grid" → "there is no Cards on Grid" → "End the game, whoever has the most Cards taken") never fired. The last match left the grid empty and the Try it panel showed "Nobody can move." with no winner (screenshot 18).
- To finish, I added a second rule on the Game page: "nobody can do anything" → "End the game, whoever has the most Cards taken (ties share) wins". This is the rule that produced "Game over. Winner: Player 3 (Cards taken 2 / 4 / 6)". I left the first rule in place.
- I turned mismatched cards face down immediately (the brief allowed either).
- No other rule was dropped.

## Effort

- Browser actions: roughly 120, each followed by a screenshot I read. About 25 of these were scripting mistakes (listed below), so roughly 95 were real designer clicks/typing.
- Time: about 75 minutes wall time (estimate; not timed precisely).
- Try it was played by random clicks on face-down cards: about 100 clicks across two runs (the first run ended stuck at "Nobody can move."; the second reached "Game over").

## Stumbles, in order

1. New game dialog → opened with "2 — 4" players. Needed 2–3 for the brief. Saw "Players 2 — 4"; expected to set max; did it by typing in the box. Minor.
2. Place form (Laid out) → chose "square grid of spaces" → defaults "Rows 5 / Columns 5" under the form, far down the left column. Changed to 3 × 4. Saw the ADD button only after scrolling. Expected the grid size near the top. Minor.
3. Piece kind form → "Starts in: choose a place / add a place first" then "or comes in kinds apple, bread, … × 1 each → Make pieces". Found the kinds route by accident; it made six "Kind" words and 12 pieces. Good find, but the "How many 12" field above it is now redundant and unexplained.
4. After "Make pieces", the Try it grid (and the piece preview) showed all 12 cards stacked on space 1 ("Card 12"). Restart did not fix it. It was fine after I clicked the "One on each space, in order" control. Saw: pile on space 1. Expected: one per space. Tries: 3 (restart, scroll, click the placement control).
5. Methods: "New method" box is on the Game page. I first looked for it on the Player page (wrong). Then I added "Flip a card" on the Game page; after I chose "a Card from Grid" in the method, the method vanished from the Game page and reappeared on the Card piece page, with a second "New method … players do this with a Card from" row. Nothing said it moved. Expected: one place for the method.
6. "Refuse" line: first If-line condition list has ~25 options ("this Card's space's row", "Cards on …'s space", …). I used "this Card is face up or down…" → "is face up" → typed reason. Worked, but the list is long and needs reading each time.
7. Set / Add lines: the number "Value" is a select whose option is "number…"; a number box appears to its right without a label. Typing into it needed a click. Saw "Needs a value". Expected a number box. Tries: 3.
8. Game properties: added "Flipped this turn" (number) and "First card" (type "a Card"). Easy. Compare dropdowns then read "the game's Flipped this turn" etc. Clear.
9. Nested If with "+ otherwise" and "+ otherwise if" buttons sit side by side. I clicked "+ otherwise if" by mistake and got an empty "Otherwise if" line; deleted it. Hard to tell the two buttons apart.
10. Event "this Card leaves Grid" appears in the header as "this Card leaves Grid" but as the top bar "Grid · a piece leaves a space". Two names for one thing.
11. The end rule (see Outcome): "There is no Cards on Grid → End the game" never fired. The Try it game went to "Nobody can move." with 12 cards taken. No warning in the editor. Expected the game to end. Tries: 2 (I re-checked the rule text and the Try it state, then added "nobody can do anything").
12. Try it after a successful flip: "FLIP A CARD — That card is already face up" appeared under the turn prompt, with Flipped this turn 1. The flip had worked. Looks like an error and was not one. Seen after the first flip of each turn.
13. Game log: a card turned face down is written as "Sun Card left row 1, column 1 … First card Sun Card → a hidden piece". The second card's flip is not logged on its own. Hard to follow for a newcomer.
14. Try it "Restart" after an editor change shows "Try it restarted: the rules changed" — good. It is the reason the board looked fresh each time.

## The 5 worst problems

1. Grid-empty end rule fails silently: the game stops at "Nobody can move." with 12 cards taken and no winner (stumble 11). A designer following the obvious rule is left stuck; the editor gives no sign.
2. A method silently moves from the Game page to the Card piece page once it takes a card choice (stumble 5). Two "New method" boxes appear, and the Game page loses the method.
3. Placement: after "Make pieces" the board shows all 12 cards on space 1 until a placement control is touched; Restart does not clear it (stumble 4).
4. "That card is already face up" appears after a successful flip, which reads as an error (stumble 12).
5. The Game log says "left row 1, column 2" when a card is turned down, and does not log the second flip on its own (stumble 13). Hard to check a turn by reading it.

## What was easy

- Making the game and naming it; "Saved" appeared after each edit.
- Shuffle / face-down checkboxes and the "Make pieces" kinds route once found.
- Adding a property ("Cards taken", number starts 0) and seeing it on the table at once.
- The method line text reads back in plain English ("If this Card is face up → Refuse "That card is already face up"", "Otherwise → … End the turn"). This made the logic checkable by reading.
- Try it: seats, turns, the game log and "Game over. Winner: Player 3" were clear.

## Scripting mistakes (not app problems)

- Wrong selectors: "Place name" fill timed out; EDIT button (case) didn't match; "ADD" buttons clicked by position once, nothing happened.
- Clicked "← Games" by mistake (text match on "Game"), which left the editor; reopened the game.
- Wrong number input: typed "2", "1", "0" into the wrong box several times until I matched by position.
- Clicked "+ otherwise if" instead of "+ otherwise" (deleted).
- Chose the wrong "End the game" select; the "there is no" label needed its value "1".
- Win-check regex matched the rule text "End the game, who wins", ending one run too early; fixed.
- `| head` on output caused EPIPE errors (harmless).
