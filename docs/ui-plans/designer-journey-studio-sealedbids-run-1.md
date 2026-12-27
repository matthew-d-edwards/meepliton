# Walkthrough: "Sealed Bids 1" from Blank

- **Tester:** Claude subagent playing a first-time designer who cannot code (no source, docs, specs, JSON view, typed formulas, Advanced or API used)
- **Account:** rick@dev.local
- **Game id:** c33c216f-c5aa-4805-817c-f1eb51b142dd (http://localhost:5173/designer/c33c216f-c5aa-4805-817c-f1eb51b142dd)
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw67/keep/ (numbered 01 to 146)

## Outcome

Finished with a winner, but the winner is wrong. Try it shows "Game over. Winner: Player 1" with Player 1 at Coins 1, Points 21, and Players 2 and 3 at Points 0. Caveats:

- Player 1 won all six prizes in every round, whatever the bids. Round 1 shows Player 1 bidding 3 and winning while Player 2 bid 5. Rounds 2 to 6 follow the same pattern.
- The round ended only after two stage-flow lines were added by hand (see Stumbles 2 and 3).
- The game ends after the sixth round's bids, with six prizes in Won. The round count is right; the scoring is not.

## Effort

- **Clicks and typed values:** roughly 150 browser actions (clicks, selects, typed names and values, bid dialog steps). Estimate, not a count.
- **Scripting mistakes:** about 12 (listed at the end). None counted as app problems.
- **Time:** roughly 60 to 75 minutes of session time, including the diagnosis of the round-1 stall. Estimate.
- **Rebuild effort:** the first round stalled and the fix (adding "Go to stage" lines) took about 10 minutes of investigation.

## Stumbles, in order

1. **Starting the game.** Doing: created the game with the "New game" dialog and set 3 players. Saw: the dialog was submitted before I had looked at the player-count screenshot. Expected: a look before creating. Tries: n/a. This was my process error, not an app problem.
2. **Building the setup.** Doing: added Player properties Coins (starts 10), Points (starts 0), Bid (changes in play). Saw: the properties and Bid appear under "Player" with the start value fields. Expected: easy to find. Result: fine. Stumble: the "+ method on Game" button took me to the Game tab instead of adding a method inline.
3. **Piece kind "Prize".** Doing: "+ Piece kind", then Starts face down, How many 6, and per-piece Points 1 to 6. Saw: a "Needs a value" warning that stayed until I left the field (Tab). Expected: the warning clears when I type. Also the "New place" control inside the piece form is an unlabelled empty input in a narrow column, so the text wraps badly.
4. **Two "Add" buttons.** Doing: adding a place and a piece kind. Saw: a place "Add" and a piece-kind "ADD" that look almost the same. Expected: clearer names. This made scripted clicks easy to get wrong.
5. **Places.** Doing: Deck (one shared, stacked), Reveal (one shared), Won (one for each player, overlapping), Discard (one shared, stacked). Saw: the four places listed under PLACES with the shape options. Result: easy.
6. **The Bid method.** Doing: added a Game method "Bid" that chooses a number from 0 to my Coins, then "Set my Bid to the chosen number". Saw: "choose a number from" with a select for "number…" and "my Coins". Expected: clear that the bid is secret. Stumble: the bid is hidden until everyone has chosen, but the Player property "Bid" is shown to everyone; I kept it visible on purpose.
7. **Stage "Play".** Doing: set Who acts to "everyone at once" and added the Bid method. Saw: "Choices stay hidden until everyone has chosen." Expected: that the stage holds the choices. Good.
8. **Play start events.** Doing: "this stage starts": Move everything in Reveal to Discard; If there is no Prize in Deck, End the game; Move the top Prize of Deck to Reveal; For each player, Set their Bid to 0. Saw: each line reads as plain English. Stumble: Try it re-ran these live while I edited, and the "Problem in Play" warning stayed until the events were complete.
9. **Stage "Award".** Doing: added the stage with Who acts "the only player with the most Bid". Saw: the stage Who acts select. Stumble: the Bid method was ticked on the new stage automatically (I unticked it). The phrase "the only player with the most Bid" did not select the highest bidder (see Problem 1).
10. **Round 1 bids.** Doing: Player 1 bid 3, Player 2 bid 5, Player 3 bid 2 through the Seat selector and BID button. Saw: "You chose 3 — waiting for 2 others. Pick a different move to replace it." then "2 of 3 chosen, 1 still choosing." Expected: works. The bids locked in fine.
11. **Round 1 result (stall).** Doing: after the third bid. Saw: back to Play with "0 of 3 chosen, 3 still choosing.", Coins 10/10/10, Points 0/0/0, Reveal still 6, Bids still stored. Game log: "Everyone chose: Player 1's Bid 0 → 3; Player 2's Bid 0 → 5; Player 3's Bid 0 → 2". Expected: Award scores the round. Tries: (1) read the log and the stage events; (2) stepped back and checked the stage order, which showed Play then Award; (3) added "Go to stage Award" to Play's "everyone has chosen" event (the event did not exist by default); (4) after that the round resolved, but to Player 1 (Problem 1). The Award stage did not end with a stage change, so I added "Go to stage Play" to the end of Award's "this stage starts". Result: the cycle ran from round 2 onward.
12. **Seat selector.** Doing: every bid. Saw: after each bid the Seat selector returns to Player 1. Expected: stay on the player who just bid, or a clear hand-off. Each bid needed a re-select.
13. **Bid dialog.** Doing: the BID button opens a Number stepper "From 0 to 10" with BID and CANCEL. Saw: the range label changes with the player's Coins ("From 0 to 7", "From 0 to 6"). Good. Stumble: the BID button label is uppercase in CSS, so text matching failed, so I used coordinates.
14. **Rounds 2 to 6.** Doing: repeated the bids. Saw: each round's Deck count went down by one (5, 4, 3, 2, 1, then empty) and Won went up by one. Expected: the end rule fires when the Deck is empty. Stumble: at the start of round 6 the Deck was empty and the game had not ended; it ended only after the round-6 bids. The Reveal still showed a 1 at that point, so it is unclear when the end check ran.
15. **Game over.** Doing: after round 6. Saw: "Game over. Winner: Player 1 / Player 1 — Coins 1, Points 21, Bid 0 / Player 2 — Coins 10, Points 0, Bid 2 / Player 3 — Coins 10, Points 0, Bid 1". The winner is wrong (Problem 1).
16. **Theme.** Doing: Game tab, Look, Parchment. Saw: the whole table changed to parchment with a Weave back pattern and Classic typeface. Easy. The prize face keeps its points as a badge (6, 5, 4 and so on).
17. **Table view.** Doing: opened Table and dragged the Discard part about 150 px right. Saw: each part in a dashed box with "Drag or press a part to move it; drag its corner or use the arrow keys." and a toolbar (←, ↑, ↓, →, Narrower, Wider, Shorter, Taller, Done) when a part is selected. Easy. Done closed the toolbar and the move held.

## The 5 worst problems

1. **The Award stage pays Player 1 every round.** "the only player with the most Bid" does not pick the highest bidder, so the game finishes with a wrong winner and Players 2 and 3 scoring nothing. There is no way I found to say "the player with the highest Bid" in these conditions, so the core rule of the game cannot be built by hand.
2. **Stages do not advance by themselves.** After everyone has chosen, the game silently returns to Play with the bids still showing and no scoring. Nothing in the UI says that a "Go to stage" line is needed, and the "everyone has chosen" event is not created by default.
3. **The Seat selector resets to Player 1 after every bid.** For a three-player game where each player acts in turn, every bid needs a manual re-select, which is easy to get wrong.
4. **The end-of-game check is hard to follow.** The Deck was empty at the start of round 6 and the game did not end there; it ended only after round 6's bids. Nothing says when the check runs.
5. **Small labels fight the form.** "Needs a value" clears only after leaving the field; the piece form's "New place" input is unlabelled and wraps badly; two similar "Add" and "ADD" buttons look the same; "+ method on Game" jumps to the Game tab.

## What was easy

- Setting the theme (Parchment) and seeing the whole table change at once.
- The prize card face showing its points as a badge with no extra work.
- Places: Deck, Reveal, Won and Discard, with the one-shared and one-per-player choices.
- The bid dialog and its "From 0 to N" range, which follows each player's Coins.
- The Table view: parts are clearly boxed and movable, and Done closes the mode cleanly.
- Plain-English event lines ("Move the top Prize of Deck to Reveal", "For each player, Set their Bid to 0") make the rules easy to read.

## Scripting mistakes (not app problems)

1. Filled the wrong input once with a placeholder selector; fixed by filling by position and label.
2. A text match for "Player" also matched "Player 1" and the Player tab; fixed with an exact match.
3. Some clicks timed out on controls that had been renamed or were hidden; retried with the current labels.
4. Edits to a helper file were not picked up because Node caches modules in the driver; fixed by giving the helper a new file name.
5. A select helper matched the first select, not the intended one; switched to picking the last matching select.
6. selectOption timed out on "my Bid" in a For-each context, where the option was "their Bid"; fixed by reading the real option list.
7. Bounding boxes of selects came back null; used the element index instead.
8. The BID button's text matched nothing because of uppercase CSS; used coordinates.
9. Processing error on my side: created the game before viewing the players-3 screenshot (see Stumbles 1).
10. Stopped my own two driver processes by checking their working folder first, so no other server was touched.
