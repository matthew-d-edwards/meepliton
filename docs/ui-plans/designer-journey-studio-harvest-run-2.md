# Harvest in Studio, first-time designer (run 2)

- Tester: first-time designer, non-coder, Studio only (subagent run, no source or docs read)
- Account: jan@dev.local
- Game: Harvest J2, id `586e8d18-158c-4610-a0a3-9594d54ff5be`, Blank start, 2 players
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw52/keep/` (numbered 001–125)
- Step log: `/tmp/claude-0/s/893675177782/scratchpad/cw52/steps.md`

## Outcome

Finished with a winner: "Game over. Winner: Player 2" (Player 2 Score 19, Player 1 Score 4). The game-level Pick method stalled in Try it, so I deleted it and rebuilt Pick as a Crop-level method.

- 1. Crop piece kind with Worth: built and working
- 2. Sack place (Crops start there, shuffled, hidden): built and working
- 3. Basket place (one per player, visible): built and working
- 4. Garden board 4×4 with Rich squares: built and working
- 5. Growing (number of Crops on Garden): built and working; updates each turn
- 6. Score (total Worth of Crops in my Basket): built and working; updates after each pick
- 7. Bonus (+2 when a Rich square's Crop is picked): built and working; kept separate from Score
- 8. Plant and Pick: Plant built and working (its refusal lines not exercised); game-level Pick built but broken (stall), replaced by a working Crop-level Pick. The Pick refusal ("Let it grow") was never exercised in play.
- 9. Play to Game over: built and working; the ending rule fired after the last Crop was picked and named the winner.

Total steps: about 118 logged (S1–S118b, clicks plus observations). Wrong turns: 3 failed game-level Pick tries, 3 scripting mistakes, 1 delete-and-rebuild of Pick.

## Steps, in the order I did them

1. Opened /designer; redirected to sign-in. Signed in as jan@dev.local.
2. Designer list: clicked "NEW GAME". Dialog "New game": Name, "Start from" (Blank default), "Players" 2–4 (default). Set both boxes to 2.
3. Typed "Harvest J2", clicked CREATE. Studio opened: "← Games", name, "Saved", Undo, Redo, Hide Try it, SAVE. Left column: Game / Player tabs, PIECES "+ Piece kind", PLACES "+ Place".
4. Clicked "+ Piece kind", typed Crop, clicked ADD. Crop editor appeared. Error in Try it: "Crop has no starting place — choose one under Crop".
5. Clicked "+ Place", set Name Sack, "nobody" for who sees pieces, "Starts with" Crop, ADD. Try it then showed "Sack (1)".
6. Crop editor: "New property" Name (text), then Worth (number). Set Worth range from 1 to 4.
7. Clicked "+ Row" ten times and typed Name and Worth for Beans 1, Squash 2, Carrot 3, Melon 4, Corn 2, Pea 1, Pumpkin 4, Onion 3, Leek 1, Kale 2. "10 pieces" shown. Saved.
8. "+ Place": Name Garden, "a board of squares", 4 rows × 4 columns, ADD.
9. Garden: "New property" Rich, type yes/no, "painted on squares". Clicked three grid squares (row 1 col 1, row 2 col 3, row 4 col 2) to paint Rich. Saved.
10. Player tab: "New property" Bonus (number, changes in play, starts 0).
11. "+ Place": Name Basket, "one for each player", everyone sees, starts with nothing.
12. Player tab: "New property" Score, filled in "worked out". Formula: "the total of" / "Worth" / "Crop in this player's Basket". Saved.
13. Game tab: "New property" Growing, "worked out". Formula: "the number of" / "Crop on Garden". Saved.
14. Game tab, Methods: "New method" Plant. Choose "a space on Garden". Lines: Refuse (no Crops in Sack, reason "Sack is empty"); Refuse (any Crops on the chosen space, reason "That square already has a Crop"); Move "the top of Sack" × 1 to "the chosen space"; End the turn. Saved.
15. Game tab, Methods: "New method" Pick. Choose "a space on Garden". Lines: Refuse if "the game's Growing" < 3 and any Crops in Sack, reason "Let it grow"; Move "the top of the chosen space" × 1 to "my Basket"; End the turn. Saved. (Later found broken, see below.)
16. Game tab, Events: "+ a piece leaves a space" on Garden → If "this space's Rich" is "yes" → Add number 2 to "the current player's Bonus". Saved.
17. Game tab, Events: "+ a turn starts" → If no Crops in Sack and no Crops on Garden → End the game; winner "the player with the most Score". Saved.
18. Game tab, Events: "▸ Game starts" → "+ line" → Shuffle "Sack". Saved.
19. Restart in Try it. Player 1 PLANT on row 1 col 2 → Pea (Worth 1). Sack 9, Growing 1. Turn to Player 2.
20. Player 2 PLANT row 2 col 1 → Onion. Sack 8, Growing 2. Player 1 PLANT row 3 col 1 → Pumpkin. Sack 7, Growing 3.
21. Player 2 PICK (game-level): clicked the Pumpkin square. Panel stuck at "Pick: row 3, column 1, choose a space". No further squares. CANCEL then PICK again on the Onion: same stall. Third try on the Pea: same stall. Three tries, three stalls.
22. Plan: rebuild Pick as a Crop-level method. Crop editor → Methods → "New method" Pick → "players do this with a Crop from" Garden. Lines: Refuse if the game's Growing < 3 and any Crops in Sack, reason "Let it grow"; Move "this Crop" to "my Basket"; End the turn. Saved.
23. Deleted the game-level Pick with the × on its row. Saved. Restart.
24. Round 2 (Crop-level Pick): P1 PLANT row 1 col 2 (Pea); P2 PLANT row 2 col 1 (Onion); P1 PLANT row 3 col 1 (Pumpkin, Growing 3). P2 clicked the Pumpkin on the Garden and it picked in one click: Basket 1, Score 4, Growing 2, turn to Player 1.
25. Round 3: P1 PLANT row 1 col 1 (Rich, Beans). P2 clicked Beans: Bonus 2, Score 5 (Pumpkin 4 + Beans 1). Bonus did not add to Score.
26. Round 4: P1 PLANT row 2 col 3 (Rich, Melon). P2 clicked Melon: Bonus 4, Score 9.
27. Round 5: P1 PLANT row 4 col 2 (Rich, Kale). P2 PLANT row 3 col 3 (Squash). P1 clicked Kale: Bonus 2, Score 2.
28. P2 clicked Pea (Score 10). P1 PLANT row 2 col 2 (Leek). P2 clicked Onion (Score 13). P1 PLANT row 1 col 3 (Carrot). P2 clicked Squash (Score 15). P1 PLANT row 3 col 2 (Corn). Sack now empty.
29. P2 clicked Carrot with Sack empty: Score 18. P1 tried the greyed "PLANT — Sack is empty": it is disabled and clicking did nothing. P1 clicked Corn: Score 4.
30. P2 clicked Leek (row 2 col 2). Panel showed "Game over", "Growing 0", "Sack: empty". Scores: Player 2 19, Player 1 4. Try it text: "Game over. Winner: Player 2".

## Where I got stuck or guessed

- The Pick button is absent on a turn when Growing < 3 and Sack is not empty. The refusal text ("Let it grow") is never shown to the player. I could not tell whether the rule was working, because the button disappears instead of explaining.
- The game-level Pick (choose a space) stalled three times. After the first click the panel stays at "Pick: <square>, choose a space", with no further squares and no error. I first assumed I had missed a step, then confirmed it was not my clicks: the same squares picked fine from the Crop-level method.
- I did not know where a Crop-level method lived. I found it only by trying "Crop" in the PIECES list and looking for a Methods section.
- The Crop-level Pick needed a clicked Crop on the Garden to act; no button appeared. I had to guess that clicking a Crop would run it.
- I could not tell whether "Sack is empty" meant the Sack or the square on the greyed PLANT option.
- For Plant, I was unsure whether an occupied square would be offered. It was not offered, so the refusal line was never exercised.
- I did not test the Pick refusal (Growing < 3 with Sack non-empty) in play, because the button is hidden in that state.

## Dropdowns: what was offered vs what I needed

- Plant/Pick "choose" (method level): "— nothing more", "a space on Garden". I needed "a Crop on Garden". Not offered at method level.
- Crop-level method "players do this with a Crop from": "Garden" (a place). This was the path that worked, but it is hidden under Crop.
- Refuse left side: about 16 entries (chosen space's row/column/Rich, distance, my Bonus/Score, Growing, Crops in Sack, Crops on Garden, etc.). Needed "the game's Growing" and "Crops in Sack". Both present, but the list is long and not grouped.
- Quantifier after a Crop count: any / no / how many. Needed "any" and "no". Present.
- Move source (Crop-level): "this Crop", "the top of my Basket", "the top of Sack", "everything in my Basket", "everything in Sack", "New place…". Needed "this Crop" and "my Basket". Both present.
- Move destination: "my Basket", "Sack", "the bottom of my Basket", "the bottom of Sack", "New place…". Needed "my Basket". Present.
- Score formula "the total of": "Worth". Needed "Worth". Present.
- Winner: "the player with the most Score", "the current player", "nobody", and others. Needed "most Score". Present.
- Pick at the game level: all 16 squares offered, including empty squares. A Pick should only offer Crops.

## What Try it showed

- Growing: updated correctly 0 → 1 → 2 → 3 on each Plant and back down on each Pick.
- Sack counter: "Sack (10)" → … → "Sack: empty" at 0.
- Score: followed the Basket (Pumpkin 4 → Score 4; Pea added → 10; Carrot added → 18; Leek added → 19).
- Bonus: +2 on a Rich pick (confirmed for Beans, Melon, Kale), not added to Score.
- Turn order: alternated correctly.
- Plant on an empty square: worked; the Crop went to the chosen square.
- Greyed "PLANT — Sack is empty": disabled while Sack had Crops (wrong reason shown on occupied squares and turns with Sack non-empty), accurate when Sack was empty.
- Greyed reason on occupied squares read "Sack is empty", not "That square already has a Crop". Wrong reason.
- Game over: fired when the last Crop was picked; "Game over. Winner: Player 2".
- Not tested: Plant refusal on an occupied square (never offered), Pick refusal "Let it grow" (button hidden), Plant refusal "Sack is empty" as a click result (disabled instead).

## Words I had to work out

- "Refuse (checked first)": a line type that stops the action. Needed to figure out it is the first line type in "+ line".
- "+ where" / "+ and" / "+ or": extra conditions on the same line. "+ and" is a text link, not a button.
- "painted on squares": the setting that makes a yes/no property a square paint.
- "worked out" vs "changes in play" vs "typed for each piece": when a value is computed, changed by play, or typed.
- "Starts in" (on a piece kind): the place where pieces start. Auto-set when there is one place.
- "Made of a pile / a board of squares": what a place looks like.
- "Choose" tag on the board: means the panel is waiting for a click on a square or Crop.
- "Unfinished line" / "Not finished": a dropdown still needs a value.
- "the top of my Basket" vs "the bottom of …": which end of a pile.
- "Pick: choose a card, piece or space": what the panel is asking for.

## The 5 things that would have helped most

1. The Pick (choose a space) stall: after one click, finish the pick or show an error. This cost three tries and the rebuild.
2. Show why a button is missing. A player should see "Growing must be 3 or more" instead of the Pick button quietly disappearing.
3. Put "a Crop on Garden" in the method's "choose" dropdown. The Crop-level method was the only working route, and it was hard to find.
4. Make the greyed reason correct. "Sack is empty" appeared on occupied squares and while the Sack had Crops.
5. Only offer Crops in Pick, not empty squares, and show which refusal line fired.

## Scripting mistakes (not app problems)

- Scripting mistake 1: an index-based text fill renamed the Crop kind to "Name". Fixed by setting it back to "Crop".
- Scripting mistake 2: an index-based text fill renamed the Crop kind to "Garden". Fixed by setting it back to "Crop".
- Scripting mistake 3: a dropdown filter overwrote the first condition of the Pick refusal with "Crops in Sack". Fixed by setting the first condition again ("the game's Growing < number 3") using position-based selection.
- Scripting mistake 4 (minor): a stray `.catch` on a locator broke one step; re-ran only the working part.
- These mistakes are mine. The Pick stall was checked against the Crop-level method (same squares, worked), so it is not my scripting.
