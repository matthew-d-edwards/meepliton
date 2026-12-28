# Walkthrough: "Team Tricks" from empty

- Tester: cw88 (subagent, first-time designer, no coding; browser only via Playwright)
- Account: rick@dev.local
- Game: "Team Tricks 4", id `e4c69fae-00db-4f88-9fe1-98ac9ca0d0be`
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw88/keep/` (numbered, 01–115)
- Scripts: `/tmp/claude-0/s/893675177782/scratchpad/cw88/`

## Outcome

Not finished: stuck at completing the trick (the fourth card played in Try it). Playing the fourth card shows "Rule error: max() needs a number, not nothing." and the game does not advance. Caveats: trick winner, winner-leads-next, team totals and the end-of-game result were built but never verified, because the fourth card fails. Rules were not dropped on purpose.

## Effort

- Clicks: not counted exactly. Most work was scripted Playwright clicks plus many screenshot checks.
- Scripting mistakes: about 12 (see the last section).
- Minutes: not measured.

## Stumbles, in order

1. **Starting a new game.** Doing: opened /designer, clicked the design link. Saw: the button did not match a role lookup. Expected: a plain "DESIGN A GAME" button. Tries: 2 (text match worked). Scripting, not app.
2. **Setting players and teams.** Doing: chose 4 players and "partners sit opposite". Saw: "Players: 4" and "partners sit opposite". Expected: two teams of two opposite. Result: Team A = seats 1 and 3, Team B = seats 2 and 4, as shown in the Try it panel ("● Team A", "■ Team B"). Works.
3. **Adding the Led suit property.** Doing: set type, then typed a name. Saw: the name reset after the type change. Expected: name kept. Tries: 2 (set type first, then name). Starts at defaulted to "sun"; I added "none" and set it.
4. **Creating the 24 cards.** Doing: Piece kind "Card" with Kind list and Rank 1–8, "+ 24 pieces". Saw: "24 blank" then pieces created. Works. A stray kind named "Piece" was created by a double click (scripting). Deleted.
5. **Renaming the kind.** Doing: an XPath aimed at a property input typed "Rank" into the wrong box and renamed the kind "Card" to "Rank". Tries: 2 to undo by typing back. Scripting.
6. **"+ method on Card" from the Play stage.** Doing: clicked the Play stage's method button. Saw: it opened the Card editor, not a stage-level method. Expected: a method on the stage. Tries: 1. App stumble.
7. **Accidental delete of the whole "Card" kind.** Doing: a selector reached the kind's Delete button. Saw: the toast "Deleted Card Undo OK". After a reload, the toast Undo was gone and the header Undo was disabled. Expected: undo survives a reload. Tries: rebuilt the kind by hand (pieces, Rank property, face). Scripting mistake, but the app finding is real: delete is immediate and undo does not persist.
8. **Face settings.** Doing: clicked the wrong × and removed the Rank badge row instead of "The same on every one". Saw: the face changed. Fixed with "Back to the usual face". Tries: 2.
9. **Follow-suit refusal line.** Doing: built "Refuse when…" with and/or. Saw: the second clause defaulted to "is" (not "is not"). Expected: "is not". Tries: 2 (changed the operator). Once verified it read "If the game's Led suit is not none and a Card in my Hand is the Led suit → Refuse … 'You must follow the led suit if you can.'". Works.
10. **Count check.** Doing: set "the number of Cards in Trick is 4". Saw: a coordinate click hit "×" and "+ and", adding an unwanted "What is tested" clause. Fixed by deleting line 4 and rebuilding. Tries: 2.
11. **Trick resolution (line 4).** Doing: then-branch Add 1 to "who played the highest Rank Card in Trick where Kind is the game's Led suit's Tricks won", End the turn to that player, Move everything in Trick to Discard, Set Led suit to "none". Saw: all four lines show in the sentence readout. Works as built.
12. **Otherwise branch.** Doing: "+ otherwise". Saw: it became a separate numbered line 5 "Otherwise →" with "then…", not an else inside line 4. Set to "End the turn, next: the next player". Works, but the layout is confusing.
13. **End of game.** Doing: "End the game, who wins" with a check "If there is no Card in anyone's Hand". Saw: "the team with the most Tricks won (tie: nobody)". Works in the editor.
14. **Try it: deal.** Saw: Deck, Trick and Discard placeholders, hands of 6 for each seat. Works. Each reload reshuffles to the same deal.
15. **Try it: first card.** Doing: Player 1 plays star. Saw log: "Player 1: star Card → Trick; Led suit none → star; Hand 6 → 5; Player 2's turn". Works.
16. **Try it: follow-suit refusal.** Doing: Player 2 (holding star) plays moon. Saw: "Play card: You must follow the led suit if you can." and the turn stayed with Player 2. Works, as the rule says.
17. **Try it: Players 2 and 3 play star.** Saw: log lines "Player 2: star Card → Trick; Hand 6 → 5; Player 3's turn" and "Player 3: star … Player 4's turn". Works.
18. **Try it: fourth card (Player 4 plays star).** Doing: 4 tries (star at hand index 0, a second run at index 0, index 1, index 2). Saw each time: "Rule error: max() needs a number, not nothing." The toast appears after Player 3's play, and the turn stays on Player 4. Expected: the trick resolves (4 cards), a point goes to the winner's team, the winner leads. Tries: 4, stopped.

## The 5 worst problems

1. **Trick completion fails with a rule error.** The fourth card gives "Rule error: max() needs a number, not nothing." and nothing says what to fix. The game is stuck on Player 4. (Stumble 18.)
2. **Deleting a kind is immediate and its undo does not survive reload.** A mis-clicked Delete removed the whole "Card" kind; after a reload the Undo was gone and I had to rebuild it. (Stumble 7.)
3. **Rank is not readable in Try it.** The hand cards show the Kind word and a small "i" marker; the rank badge is too small to read at panel size. A player cannot see ranks to play. (Screenshots 104, 112, 114.)
4. **"+ otherwise" makes a separate numbered line.** It does not read as an else under the if, so the structure is hard to follow. (Stumble 12.)
5. **Tiny, adjacent controls cause misclicks.** "×", "+ and", "+ or" and the operator selects sit close together; coordinate clicks hit the wrong one. (Stumbles 8 and 10.)

Also: the Try it run resets on every reload, so every test replays from the start.

## What was easy

- Shuffling and dealing 6 per player to hands.
- The follow-suit refusal, once the "is not" operator was set.
- Setting the Led suit from the first card played.
- Reading each rule back as a sentence under the line.
- The team setting "partners sit opposite".
- The end-of-game choice "the team with the most Tricks won (tie: nobody)".

## Scripting mistakes (not app problems)

1. Clicking "+ Piece kind" twice in separate scripts made a stray kind named "Piece". Deleted.
2. An XPath matched the wrong input, typing "Rank" into the New method box and renaming "Card" to "Rank" (fixed by renaming back).
3. A selector reached the Delete button of the whole "Card" kind (see problem 2).
4. A probe run added a duplicate refuse line; deleted later.
5. A coordinate click hit "×" and "+ and" in the count box.
6. A selector clicked the wrong × and removed the Rank badge row.
7. A `button:has-text("i")` selector clicked the card itself, playing it (played star, not inspected).
8. `nth(0)` on the text "star" matched the card already in the Trick pile, not the hand card; the play silently did not happen.
9. `.last()` on the text "star" matched the preview bar at the bottom, not the hand card.
10. Several scripts were run before the state reset was understood, so the game was partly replayed from an earlier run.
11. Fixed by replaying from a fresh page each time and matching `button[class*=_selectable_]` for hand cards.
12. Earlier scripts assumed the seat select was the first on the page; it is the last select in the Try it panel.
