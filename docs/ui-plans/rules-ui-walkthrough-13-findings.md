# Walkthrough 13: "First to Twenty" from Blank

Tester: Claude (Haiku 5.5), playing the first-time designer who cannot code. Browser: headless Chromium via Playwright, viewport 1400x900, no source or docs read.
Account: matt@dev.local
Game id: ffd89378-78d3-46e9-b02c-a2d6bdd869fe (URL: http://localhost:5173/designer/ffd89378-78d3-46e9-b02c-a2d6bdd869fe)
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw13/keep/ (numbered 01 to about 64)
Scripts folder: /tmp/claude-0/s/893675177782/scratchpad/cw13/

## Outcome

Finished with a winner, with a wrong result. In Try it the game ended when Player 2 reached 20 (15 then 20 on the 10th roll, Player 1 at 16), which is the right moment. But the end screen said "Game over. Winners: Player 1, Player 2", and the game log said "Player 1 reaches 10 score." Caveats: the rule text still said 10 in several places. The first attempt to type 20 into the summary card did not survive a reload; I re-entered it in the condition itself, and that one persisted (checked after reload). Whether my first input was lost to timing (I navigated about 1 second after typing) or to the app is not certain.

## Effort

- Builder clicks and typed inputs, excluding failed script actions: about 40.
- Try it: 1 scripted reload plus about 27 Roll clicks across three runs (run 1 mixed up by a header click; run 3 was the full game).
- Scripting mistakes: about 9 (see that section).
- Time: about 10 minutes of wall clock (11:23 to about 11:33 UTC).

## Stumbles, in order

1. **Adding a score.** Did: clicked "Value" in Board and pieces. Saw: a value named "Round" added, with "Whose: Game". Expected: a per-player score that starts at 0. Tries: renamed to "Score" (worked) and set Whose to "Each player" (worked). The chip on the table reads "Whose: Mine" and Starts as 0.
2. **Stray value chips.** Did: looked at the table in Board and pieces after step 1. Saw: a "Score: 0" chip at the lower left, outside any player panel. Expected: one score per player, shown on each player. Tries: none; I did not find how to remove or relocate it. In Try it it stays at the lower left and changes to the last roll's total, so it is unclear which player it belongs to.
3. **Adding the die.** Did: clicked "Dice". Saw: a piece named "die1" with "Shows: face", sides 6, "Each player Count 1". Expected: a plain die. Tries: none; this worked. The top bar then said "1 to fix" after I added it.
4. **Starting a move.** Did: Rules, then "+ Move". Saw: "What can players do?" with "Die · Roll Die". Expected: a roll move. Worked on first try.
5. **Adding the score step.** Did: "+ Step", then "Score", then "Add". Saw: "Then Add 1 to your Score" with a "1" box. Expected: the amount set to the roll. Tries: changed the amount dropdown to "Dice · face". Saw: "Add the roll of the die to your score". Worked.
6. **Passing the turn.** Did: clicked the header button "Pass after each move". Saw: "Added 'pass the turn' to Roll Die" and the top bar changed to "Game end · No way to win yet". Expected: a turn pass attached to the move. Worked, but the header button label is not obvious as a turn-passing control.
7. **Game end.** Did: "+" beside GAME END. Saw: "Score · Score reaches 10" as the only score option. Expected: a choice of 20. Tries: added the rule, then changed "At least" from 10 to 20 in the summary card. Saw after reload: 10 again, and the rule header "Reaches target — Write '… reaches 10 score.'" Tries: retyped 20 into the condition ("is at least" box). Saw after reload: 20 in the condition, but the header and the Winner line still said 10.
8. **Stale text.** Did: read the rule header and the Winner line after changing to 20. Saw: "Winner: the player who reaches 10 score" and "Write '… reaches 10 score.' in the game log". Expected: the text follows the number. Tries: none beyond the reload check above.
9. **Stray toast.** Did: reloaded Rules after edits. Saw: a toast "Keep my edits  Undo" at the bottom. Expected: no prompt, or an explanation. Tries: ignored it. I do not know what it was keeping.
10. **Try it, first roll.** Did: "Try it", then Roll Die. Saw: the score panel "Player 2  Score: 0" with "Score: 6" for Player 1 after one roll. Expected: Player 1's score on Player 1's panel. Worked: 6 added, Player 2's turn.
11. **Your own panel has no score.** Did: played several rolls. Saw: "You (Player 2)" panel empty while "Player 1 / Score: 16" shows on the other panel. Expected: your own score visible. Tries: none; the current player's score only shows as the loose chip.
12. **Try it resets on reload.** Did: reopened Try it between runs. Saw: "What happened 0", scores back to 0. Expected: unclear; probably fine for a test sandbox, but it is not stated anywhere. Tries: played each game in one page session.
13. **Game over with two winners.** Did: rolled until the score reached 20. Saw at roll 10: Player 2 went 15 to 20, and "Game over. Winners: Player 1, Player 2". Game log: "Player 1 reaches 10 score." Expected: "Winners: Player 2" and a log about Player 2 reaching 20. Tries: none. The game did end at the right point: Player 2 went from 15 to 20 and Player 1 was at 16, so no earlier end.

Rolls and scores checked in Try it (run 3): every roll increased the rolling player's score by exactly the die face shown (for example 15 + 5 = 20). The game ended at 20 or more and not before: at roll 9 nobody was at 20, and at roll 10 Player 2 reached exactly 20.

## The 5 worst problems

1. **Game over names two winners.** The end screen said "Winners: Player 1, Player 2" when only Player 2 reached 20. Whoever ends the game should be the only winner.
2. **Stale threshold text.** The Winner line, the rule header and the game log all still say 10 after the threshold was set to 20. The condition itself uses 20.
3. **Score is not on your own panel.** The current player's panel ("You (Player 2)") shows no score, while the other player's panel does. A first-time designer would not expect the score to be missing from the player's own area.
4. **Stray "Score" chip on the table.** A loose "Score" value sits outside the player panels and mirrors the last roll's total. It is not clear which player it belongs to, and I could not find a way to remove or relocate it from the Board and pieces screen.
5. **Typed value that does not stick.** Typing 20 into the summary card's "At least" box and navigating away within about a second left 10 after reload, while the top bar still said "Saved". (Possibly my timing; the same input typed into the condition and given 3 seconds persisted.)

## What was easy

- Creating a game from Blank and seeing the Board and pieces screen with the default panels.
- Adding a score as a value, and switching it to "Each player" with one click.
- Adding the Roll Die move from the menu, then "Add the roll of the die to your score" by choosing "Dice · face" in the amount dropdown. The sentence on the move header updates as you go.
- "Pass after each move" added the turn pass in one click.
- "Reaches a number" as a game-end rule, with the score choice and the "is at least" field.
- Try it: "Roll Die" button clearly shown, dice face updates, scores and turn change every roll.

## Scripting mistakes (not app problems)

- First Name fill: the script opened a blank page with no navigation to the Workshop, so every action timed out. Fixed by starting each run with a goto.
- Filled the value's Name before the value panel was open (timeout). Fixed by clicking the chip first.
- "Each player" searched as a role=button; it is not a button element. Fixed by matching the text.
- Clicked the "Round:" chip by text; its text is split into two elements. Fixed by clicking by screen position.
- Clicked "+ Step" before expanding the Roll Die move (timeout). Fixed by expanding first.
- Clicked "Roll Die" by text in Try it, which matched the page heading first (nth 0), so no roll happened. Fixed by clicking the button by screen position.
- One click on "Show steps" landed on the wrong element and collapsed the game-end rule. Not an app problem; I went back to the rule and re-expanded it.
- A few coordinate clicks after a layout change went to empty space. Fixed by re-reading the screenshot before each coordinate click.
