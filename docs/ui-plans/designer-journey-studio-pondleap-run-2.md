# Walkthrough: "Pond Leap" from empty

- Tester: AI walkthrough agent, playing as a first-time designer with no coding (Playwright, headless Chromium, 1400x900)
- Account: rick@dev.local
- Game id: bff259e2-6e8f-4a6d-b827-281ea0f86235 (named "Pond Leap 2")
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw79/keep/ (numbered 01 to 99; key ones listed under Stumbles)

## Outcome

Not finished: stuck at the end-game check. After the last blue frog was jumped, Try it showed "Nobody can move." with no winner, and it stayed Player 2's turn.

Caveats:
- The end-game check was tried once in this state. The step limit was four tries, so this is not a full four-try stuck result. Replaying the game to try again would need about 60 more actions, because Try it resets on reload.
- The removal itself worked. The game log reads "Player 2's Frog left row 3, column 4; Player 2's turn". The "this Frog leaves Pond" event fired, but the "If there is no Frog where owner is the leaving piece's owner → End the game, the next player after the leaving piece's owner wins" line did not end the game.
- Movement rules were played and verified (see below). The win condition was not verified.

## Effort

- Clicks: roughly 90 in the Studio and Try it (estimate; the driver was not instrumented to count exactly).
- Scripting mistakes: about 8 (see the last section).
- Minutes: not measured precisely. Estimated at about 90 minutes including the Try it replays.

## Stumbles, in order

1. Doing: adding the "+ Place" board from the sidebar. Saw: the ADD button not found by its role. Expected: a plain button. Tries: 2, then clicked by position inside the sidebar.
2. Doing: selecting the "Red frog" piece chip to rename it. Saw: two matches for the text (the button and the page heading). Expected: one. Tries: 2, then selected by button role.
3. Doing: adding a method to Frog. Saw: the ADD button missed by a filter on x position. Expected: found. Tries: 2, then clicked at its seen coordinates.
4. Doing: adding the "+ and" condition. Saw: it was not matched by role; one run timed out, but a later run added one AND row. Expected: one row per click. Tries: 2.
5. Doing: writing the Jump test. Saw: the default test "next to" which does not allow jumps. Expected: a jump test. Tries: 1, changed to "in a line from ... exactly 2 away over anything". An extra step row was added automatically and had to be deleted with its × button.
6. Doing: setting the "End the game" line. Saw: "Who wins" defaulted to "the current player". Expected: the leaving piece's owner's next player. Tries: 2, changed the sub-choice to "the next player after the leaving piece's owner".
7. Doing: clicking frogs in Try it. Saw: the board shifted when a piece was selected, so fixed coordinates missed. Expected: stable board. Tries: 4, then used the labelled chips (for example "ROW 3, COLUMN 2") with coordinates read from each screenshot.
8. Doing: reloading to restart Try it. Saw: every reload resets the Try it game. Expected: the game to persist. Tries: this forced a long-lived driver process.
9. Doing: a far move (row 5 col 5 for Player 2). Saw: "Step: only a space where the chosen space is next to this Frog ...". Expected: refused. Result: correctly refused, so this rule works.
10. Doing: clicking an opponent's frog. Saw: "Not a choice for Step". Expected: refused. Result: correct.
11. Doing: the final jump by Player 1 (row 4 col 3 over row 3 col 4 to row 2 col 4). Saw: the chip "ROW 2, COLUMN 4" offered and the removal logged. Then "Nobody can move." and no winner. Expected: "End the game" with the winner. Tries: 1. Stuck.

## The 5 worst problems

1. The win condition does not end the game. When the last frog is removed, the event "this Frog leaves Pond" is logged, but the "End the game, the next player after the leaving piece's owner wins" line does not fire. Try it shows "Nobody can move." with no winner. A designer cannot tell why, and the Studio gives no warning.
2. Adding a condition or line is hard to find by role. Several ADD and + buttons only work by position or coordinates, which a designer would not know to do.
3. "Who wins" defaults to "the current player", which is the wrong player for this game. The sub-choice "the next player after..." is hidden behind it.
4. The Jump test is not the default. The default "next to" test blocks jumps, so a designer who does not know to change it will build a game with no jumps.
5. Try it resets on every reload, so a designer cannot keep a game in progress while fixing rules.

## What was easy

- Placing the 5 by 5 hex pond and the frogs on their starting rows was straightforward.
- The "one set for each player" checkbox and "How many 4 each" were clear.
- The Step rule worked as written. A far move was refused with a readable message ("Step: only a space where the chosen space is next to this Frog ...").
- The jump removal worked: each jumped frog was removed and the log recorded "Player 2's Frog left ...".
- The Try it chips named each choice ("ROW 2, COLUMN 4"), so choices were easy to read.
- The Studio's plain-English summary of each line made the rules readable.

## Rules dropped or changed

- None of the movement rules were dropped. Step (one empty neighbour) and Jump (over one neighbouring enemy frog, landing in the empty space beyond) both work as written.
- The "player with no frogs left loses" rule did not work. The game did not end, so it is not verified.

## Scripting mistakes (not app problems)

- getByRole used for the chips and the ADD buttons, which were not reliable.
- A getByText lookup for "Red frog" matched two elements.
- A click on the method ADD button was filtered out by a position check (x > 700).
- Clicks at fixed coordinates in the wrong board layout did nothing; the board shifts when a piece is selected.
- One run timed out on the "+ and" click, which had actually succeeded later.
- The OK click timed out after the refusal message had already cleared.
- Early runs used reloads, which reset Try it; a long-lived driver was needed.
