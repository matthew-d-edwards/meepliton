# Walkthrough: "Stepping Stones 3" from Blank

- **Tester:** Claude Haiku 5.5, playing a first-time designer who cannot code. Did not read source, docs, specs or earlier findings.
- **Account:** jan@dev.local (the Studio's "Game designer" list showed six existing games of this account, none deleted).
- **Game id:** `c3b981e5-d467-49f4-9806-939d52617e71` (URL `http://localhost:5173/designer/c3b981e5-d467-49f4-9806-939d52617e71`), name "Stepping Stones 3", players set to 2 to 2.
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw109/keep/` (numbered 01 to 65). Driver scripts are in `/tmp/claude-0/s/893675177782/scratchpad/cw109/`.

## Outcome

Finished with a winner. The Try it panel reached "Game over." in two separate test games: first "Game over. Winner: Player 2." (Player 2 moved "Track row 1, column 9" to "column 10"), then "Game over. Winner: Player 1." (after "Player 1: Runner, row 1, column 9 → row 1, column 10; Roll 2 → 1").

**Caveats (rules bent or left out):**

1. **Stop-at-10 rule is NOT built.** The rule is "stopping at square 10 if the roll would go past it". The app does nothing on an overshoot: in the second test game Player 2 stood on column 9, rolled 2 and then 3, and the log showed only "Player 2: Roll 2 → 3; Player 1's turn" and "Player 2: Roll 1 → 2; Player 1's turn" with the runner still on column 9. I tried to fix this with an If line and the "the lowest" value option. "the lowest" needs a number property on Runner, and an If line needs a test, a comparison and then-lines. I did not finish that, and removed the half-made If line so the method is clean ("No problems"). The stop rule is the only rule missing.
2. **Track is one row of 10.** I used "right" for forward and "left" for back (not "up"/"down", which do nothing on a single row). Dice: 1 to 3 via "a random roll from … to …" under a Set line, with the max changed from the default 6 to 3.
3. **Mud:** a yes/no property "Mud" with "painted on spaces", painted on columns 4 and 7. Rule: "this Runner arrives on a Track space where Mud is yes" → "Move the piece that arrived to the space 2 back for the arrived piece's owner from this space". Checked in play: from 1 rolling 3 (column 4, mud) the runner ended on column 2; from 3 rolling 1 it ended on 2; from 2 rolling 2 it ended on 2; from 5 rolling 2 it ended on 5. Every landing on 4 or 7 went back 2. The Try it log does not show the bounce as its own line, only the net move ("Runner, row 1, column 3 → row 1, column 2"), so I confirmed it from the cells.
4. **Win:** "this Runner arrives on row 1, column 10 of Track" → "End the game, the arrived piece's owner wins".
5. **Two players were played by me**, one turn at a time in Try it. I did not test a second human.

## Effort

- **Clicks and typed actions:** about 120 through my driver, of which about 45 were real clicks and typing that the app saw, plus roughly 35 Try it rolls across three test games. About 8 were scripting mistakes (listed below).
- **Minutes:** roughly 75 (estimate, I did not log timestamps). Most of that was the Try it debugging, because of the direction problem in Stumble 9.

## Stumbles, in order

1. **Log in, then DESIGN A GAME → NEW GAME.** Dialog "New game" with "Name", and "Players" 2 — 4. Set the second box to 2. Worked first time.
2. **Blank game screen.** Left column: "Game", "Player", "STAGES + Stage / Play", "PIECES + Piece kind", "PLACES + Place". Expected a "Track" to exist by default. None existed; "+ Place" first.
3. **+ Place → "Place" → "Who has one / Spaces".** Default "none (a pile)". Clicking "a row or grid of squares" set a 5×5 grid. Had to type rows 1 and columns 10. Worked after that.
4. **Clicking a square of the track did nothing** (expected: a way to mark it as mud). Saw: nothing. Tried a property. Adding a property "Mud" with "Type: yes/no" and "Value: painted on spaces" made a "Paint [Mud] ☑" control appear. It was not obvious that the paint control would appear only after a property was added. Two tries.
5. **Piece kind "Piece"** got renamed to "Runner" and "one set for each player" ticked. Default "Each player's start on: their nearest row" put both runners on "Run·P1 Run·P2" in square 1. This was right, but no label said so.
6. **Method on Runner** in the Play stage: "+ method on Runner" → text box, "players do this with a Runner from [choose a place]". Chose Track. The result said "1 problem: Roll and move does nothing yet. Turn stays". Needed "+ line in Roll and move" to add steps. Expected: some hint of how to roll.
7. **Die roll.** No "roll a die" word anywhere. Found it under the Set line's value: "a random roll from … to …" (default 1 to 6). Changing 6 to 3 worked. Good discovery, but only by reading every dropdown.
8. **Set → "what to change…" → "New game property…"** creates a game property inline on the Set line. The control "Add game property" was then a button. Expected a clear "Add" with a name. Confusing but worked (Roll appeared as a "Roll: 0" chip in Try it).
9. **Move line direction ("up" default).** Pieces did not move at all: the log showed "Player 1: Roll and move Runner" and "Roll 0 → 3; Player 2's turn", no move, and the designer still said "No problems". Saw: no movement with no warning. Expected: a warning or a direction list that fits a row. Tries: 3 (checked the cells, then the direction list, which had "right"/"left"/"forward"/"back"). Switched to "right" and it moved.
10. **Move line target "what moves…".** In the Play method "this Runner" was offered; in the mud event "this Runner" was not offered. Mud event needed "the piece that arrived". Wording "2 back for the arrived piece's owner" is odd: the "for …" suffix changed after I picked "back".
11. **Events at the bottom of the Runner page.** "+ this Runner arrives at…" is a dropdown at the bottom of a long page. Found "a Track space where Mud is yes" after scrolling. Expected the events to live near the method. Fine once found.
12. **Win event.** "+ line in a piece arrives on row 1, column 10 of Track" → "End the game" → "who wins…" with "the arrived piece's owner" (not "this Runner's owner", which lives in another dropdown). One try.
13. **Try it play.** The Try it track stacks runners; both players can sit on one square. I clicked the stack to roll, and the roll worked. The "Choose" badge shows on the track but the other player's runner is hidden under the top one, so I could not tell which runner I was choosing. When Player 2's runner was buried, my first click on the stack did nothing, and I had to click a different cell. One click in Try it also changed the designer's left panel to "Piece kind Runner". Unexplained.
14. **Restart keeps the same dice.** The "Restart" button repeated the same roll sequence; "New shuffle" changed it. Not labelled.
15. **Stop-at-10 (see Caveat 1).** Overshoot silently wastes the turn. No warning, no "stop at end" option in the Move line. This is the largest gap between the rule and what the designer lets me say.

## The 5 worst problems

1. A Move line with the default "up" on a one-row track does nothing, with no warning. The designer still says "No problems".
2. An overshoot past square 10 silently loses the turn; there is no "stop at the end" choice on the Move line, so the rule "stop at 10" could not be expressed simply.
3. The die is hidden as "a random roll from … to …" under a Set line's value dropdown with a default of 1 to 6; a first-time designer would not look there for dice.
4. Painting a square is not discoverable: clicking a square does nothing, and the "Paint" control appears only after you add a "painted on spaces" property.
5. Try it hides the other player's runner under the top one in a stack, and the log shows only the net move, not the mud bounce, so you cannot see why a runner ended where it did.

## What was easy

- Creating a game and naming it from the "New game" dialog.
- The "Track" place editor: a 1×10 row was one radio button plus two numbers.
- Adding a yes/no property and painting it on squares once found.
- The "Roll and move" method: name, place, add lines. The "+ End the turn" button on the method header added the turn-ending line in one click.
- The Set line's "a random roll from … to …" once found, and changing 6 to 3 was clear.
- The Try it panel: the log line "Player 2: Roll 2 → 3; Player 1's turn" told me exactly what happened each turn.
- The "End the game, … wins" line.
- The designer's "No problems" / warning text links took me to the offending line (e.g. "Runner · Roll and move, line 1: needs what to change").

## Scripting mistakes (not app problems)

1. **Wrong select, no effect.** I used `select >> nth=3` to set "Mud" to yes/no; it hit "Their words go" and failed silently (the value stayed "below").
2. **Wrong direction changed.** One handle lookup changed the Roll and move "up" to "down" (the Roll line, not the mud line). Caught in the next screenshot and reverted.
3. **Wrong index for "this Runner".** An `nth=7` select lookup did nothing; repeated with a label lookup.
4. **Two identical "What moves" selects** on the page; the first one was not the one I wanted. Scoped by option text instead.
5. **Win detection too loose.** My loop stopped at once because the word "wins" appears in the designer's own text. Fixed by checking the Try it panel only.
6. **Position parser read the designer's track.** At first I read "Run·P1 Run·P2" from the designer's blank track, not the live Try it board. Scoped to the Try it panel (x > 1090).
7. **Restart replayed the same dice.** I took it as a bug at first; it is the "New shuffle" button that changes the roll sequence.
8. **Clicking a buried runner.** My first roll helper clicked the top runner. Fixed to read the log for whose turn it is and click that player's cell.
