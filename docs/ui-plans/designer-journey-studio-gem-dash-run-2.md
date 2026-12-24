# Gem Dash in Studio, first-time designer (run 2)

Tester: first-time designer persona (cannot code), driven by a Playwright script (headless Chromium, 1400x900). Used Studio only.
Account: jan@dev.local
Game: "Gem Dash J2", id d10dc173-19c6-454f-8f1d-5f8dace41509, Studio at /designer/d10dc173-19c6-454f-8f1d-5f8dace41509/studio
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw49/keep/ (numbered; the last ones are 117 to 132)

## Outcome

Game played to "Game over" in Try it (2 players). Final banner: "Game over. Winner: Player 2 / Player 1 — Score 5 / Player 2 — Score 7". Scores matched the Pouches.

Per item (1 to 11 of the brief):

1. Field, 5x5, four Mud squares (not corners): **built**. Mud is a yes/no property painted on squares.
2. Pawn per player, P1 top-left, P2 bottom-right: **built wrong**. "one set for each player" made 4 Pawns (P1 to P4) at all four corners, although the game is 2 players. Try it only used P1 and P2 for 2 players. I found no player-count setting in Game or Player.
3. Six Gems, Value 1/2/3 (two each), placed on non-corner, non-Mud squares: **built**. Gems auto-placed on Mud squares when rows were added; I moved them by hand.
4. Score per player, Pouch per player, Steps number: **built**.
5. Roll refused while Steps > 0 ("Finish your move"), sets Steps 1 to 3: **built**. Refusal confirmed in Try it (button shows "ROLL — Finish your move" and the message appears).
6. Step, refused at 0 ("Roll first"), uses 1 Step: **built**. Refusal text is in the editor; I could not click it in Try it, see Where I got stuck.
7. Leap, exactly 2 squares in a straight line, needs 2 Steps ("Needs 2 steps"): **built wrong at first, then fixed**. The first version had no straight-line test, so diagonal squares were offered and accepted (confirmed: Leap from (1,1) to (2,2) worked and Steps went 3 to 1). I added "where the chosen space is / in a straight line from / this Pawn" to the To-line. Try it then offered only (1,3) and (3,1) from (1,1). Saved.
8. Stop, sets Steps to 0, refused at 0 ("Nothing to stop"): **built**. Confirmed: at Steps 0, "Nothing to stop" shows; at Steps 1, Stop ended the turn.
9. Arriving: Gems go to the mover's Pouch and score, Mud sets Steps 0: **built**. Confirmed with Mud (P1 to (1,3): Steps 0, turn passed) and Gem pickups (scores went up by Value).
10. Steps 0: if no Gems on Field, game ends; else turn passes: **built**. Turn passing confirmed many times. Game end confirmed on the last Gem.
11. Play to Game over with both seats: **done**.

## Steps, in the order I did them

Setup
1. Signed in as jan@dev.local. Designer list, "New game", name "Gem Dash J2", Start from Blank (default), CREATE.
2. Field: added place "Field"; property "Mud" (yes/no); painted Mud on (1,3), (3,2), (3,4), (5,3) with Paint [Mud] and clicks.
3. Pouch: added place "Pouch"; How many = one for each player (radio); Who sees = everyone (default).
4. Player: property "Score" (number, Starts at 0, On the table checked).
5. Game: property "Steps" (number, Starts at 0, On the table checked).
6. Piece kind "Pawn": Starts in Field; checked "one set for each player". Editor made Pawn 1 to 4 (P1 at (1,1), P2 at (5,5), P3 at (1,5), P4 at (5,1)).
7. Piece kind "Gem": Starts in Field; property Value (number, typed per piece). Six rows, Values 1,1,2,2,3,3. Placed: (1,2) V1, (2,3) V1, (3,3) V3, (3,5) V2, (4,4) V2, (5,2) V3.

Pawn methods
8. Step, from Field to "a space on Field": test "the steps from this Pawn to the chosen space = number 1 and no Pawn on the chosen space". Lines: 1 If the game's Steps = number 0 → Refuse "Roll first"; 2 Move this Pawn to the chosen space; 3 Subtract number 1 from the game's Steps.
9. Leap, from Field to "a space on Field": test "the steps from this Pawn to the chosen space = number 2 and no Pawn on the chosen space". Lines: 1 If the game's Steps < number 2 → Refuse "Needs 2 steps"; 2 Move this Pawn to the chosen space; 3 Subtract 2 from the game's Steps. (No straight-line test at this point.)

Pawn event
10. Event "this Pawn arrives on Field": 1 For each Gem on this space { Move each Gem → the current player's Pouch; Add each Gem's Value → the current player's Score }; 2 If this space's Mud is yes → Set the game's Steps to number 0. (I first put line 2 at event level, then removed it with × and re-added it inside the loop.)

Game methods and event
11. Method Roll (button): 1 If the game's Steps ≠ number 0 → Refuse "Finish your move"; 2 Set the game's Steps to a random number from 1 to 3 (the Random from/to inputs defaulted to 1 and 6; I changed 6 to 3).
12. Method Stop (button): 1 If the game's Steps = number 0 → Refuse "Nothing to stop"; 2 Set the game's Steps to number 0.
13. Event "Steps changes": 1 If the game's Steps = 0 and no Gem on Field → End the game, winner = player with the most Score; 2 If the game's Steps = number 0 → End the turn.

Try it, 2 players, Seat dropdown used to act for both
14. ROLL (P1): Steps 3. Step to (1,2) Gem V1: Steps 2, P1 Score 1.
15. Step to (1,3) Mud: Steps 0, P1 pawn on Mud, turn to Player 2.
16. P2 ROLL: Steps 2. Leap straight up (5,5) to (3,5) Gem V2: Steps 0, P2 Score 2, turn to P1.
17. P1 ROLL: Steps 1. Step (1,3) to (2,3) Gem V1: Steps 0, P1 Score 2, turn to P2.
18. P2 ROLL: Steps 3. P2 pawn went (3,5) → (4,5) [Steps 2] → (4,4) Gem V2 [Steps 1] → (4,3) [Steps 0], turn to P1. P2 Score 4.
19. P1 ROLL: Steps 1. Step (2,3) → (3,3) Gem V3: Steps 0, P1 Score 5, turn to P2.
20. P2 ROLL: Steps 3. P2 pawn went (4,3) → (4,2) [Steps 2] → (5,2) Gem V3 [Steps 1, P2 Score 7] → (5,1) [Steps 0].
21. Last Gem collected. Steps 0 with no Gems on Field, so the game ended: "Game over. Winner: Player 2", Player 1 score 5, Player 2 score 7.
22. Restart in Try it, then checks: ROLL refusal while Steps > 0 ("Finish your move", confirmed); a diagonal Leap from (1,1) to (2,2) (accepted, a bug, see 7); STOP at Steps 1 (Steps went to 0; I did not verify whose turn it became); STOP at Steps 0 ("Nothing to stop", confirmed).
23. Fixed Leap in the editor (straight-line test), saved, and checked the Try it targets again.

(The Pawn button is disabled at Steps 0, so the Step refusal "Roll first" was not reached in Try it.)

## Where I got stuck

- Could not make Leap straight-line from the first drop-downs. The To-line had only "steps = 2" and "no Pawn", and nothing told me Leap meant a straight line. I only found "where the chosen space is → in a straight line from" after trying "+ and" and reading the next dropdown. My first "+ and" click landed on the Refuse line, and I had to Undo it.
- Had to read "Pawn on the chosen space" as a test, not as a place. The phrase "no … Pawn on the chosen space" is hard to read.
- Did not know whether "one set for each player" meant one per seat or one per player; it made four.
- At Steps 0 the Pawn button is aria-disabled, so I could not click a Step to see "Roll first" in Try it. I could only read the refusal text in the editor.
- After selecting a pawn, Try it's panel changes to "Choose" with CANCEL. STOP is hidden until you cancel, which was not obvious.
- Once a pawn was selected, Try it showed "Step or Leap: choose a card, piece or space", and the Roll and Stop buttons changed to "Finish your move" and "Nothing to stop".

## The board (Mud, placing pieces, where a Pawn may go by rule and by painting)

- Mud is a yes/no property you paint on squares (Paint [Mud] checkbox, then click). Painted squares show a brown "Mud" tag.
- Placing pieces: click a square in the editor, or add rows with "+ Row" and set where each piece goes. Auto-placement can drop pieces on Mud; no warning.
- Where a Pawn may go by rule: Step = 1 square, offered only orthogonally in Try it (for example (1,1) offered (1,2) and (2,1)). Leap = 2 squares; after the fix, straight lines only (from (1,1): (1,3) and (3,1)). Before the fix, Leap also offered diagonals such as (2,2) from (1,1).
- Where a Pawn may go by painting: Mud squares are legal to enter; the Mud event sets Steps to 0 and ends the move (confirmed on (1,3)).
- Nothing in the editor shows the legal squares before Try it.

## Dropdowns offered vs needed

- Place "from": Field / Pouch / New place…. Needed: Field only.
- Place "to": "a space on Field", "nothing more", etc. Needed: a space on Field.
- Test left side: "the steps from this Pawn to the chosen space", "the game's Steps", "the top of the chosen space", etc. Needed: steps from this Pawn.
- Test operator: =, <, etc. Needed: = and <.
- Test "and/or/where" chain: "where the chosen space is" → "next to (4 sides)", "next to (8 around)", "in a straight line from", "diagonal from", "a painted step from". Needed: straight line; the others were not needed.
- Straight line reference: "this Pawn", "the top of the chosen space", "the top of my Pouch", "everything in the chosen space", "everything in my Pouch", "New place…". Needed: this Pawn.
- Line verbs: If / Move / Subtract / Set / Add / For each / Refuse. Needed: all used.
- Players: Try it Players 2 / 3 / 4. Needed: 2 only. Pawn sets were 4.

## What Try it showed

- Turn passes after Steps reaches 0, and the panel says "◆ Your turn" for the next player.
- The Seat dropdown changes who "You" is, so both players can be played from one browser.
- Gems go into the Pouch and the Score goes up by Value, as built.
- Mud ends the move: Steps 0, turn passes.
- "Roll: Finish your move" shows when you press ROLL with Steps > 0; the button text also changes to "Finish your move".
- "Nothing to stop" shows when you press STOP at 0.
- Diagonal Leap was offered and accepted before the fix. After the fix, Leap from (1,1) offered only (1,3) and (3,1).
- Game over banner: "Game over. Winner: Player 2", with each player's score.
- Steps ended at 0, not -1, after the Mud move.

## Words I had to work out

- "Pawn on the chosen space" (a test, not a place).
- "Subtract X from the game's Steps" (which Steps: the game's).
- "For each Gem on this space" (loop).
- "End the turn" vs "End the game" (game-level; "winner the player with the most Score").
- "one set for each player" (creates one set per player slot; 4 slots here).
- "Refuse" (shows a message and stops the line).
- "Random from/to" (a range for Roll).
- "Seat" (in Try it: which player the browser acts as).

## The 5 things that would have helped most

1. A player-count setting. "one set for each player" made four Pawns for a 2-player game with no way to say 2.
2. Leap's straight-line rule in the Leap summary and as a visible option, not hidden behind "where the chosen space is".
3. Make "steps from this Pawn" wording plain ("exactly 2 squares away") and show the target square rules in a sentence.
4. Show the Step/Leap refusal messages in Try it, not only in the editor. At Steps 0 the Pawn can't be clicked, so "Roll first" is never seen.
5. Better guard on "+ and" / "+ or" clicks: the button that was clicked landed on a different line; a clear label per line would have avoided the Undo.

## Scripting mistakes (not app problems)

- Button names: "ADD" and "Save" needed case-insensitive regexes.
- Selecting a dropdown by option text sometimes changed the wrong one (I changed "steps from this Pawn" to "the game's Steps" once; restored).
- Using last() on "Typed value" inputs set Subtract to 0 at first; corrected by position.
- Event-level Move was put outside the For loop; removed and re-added inside.
- A helper variable named `h` collided with the driver's own helper; renamed.
- Pawn aria labels changed after moves (e.g. "row 2, column 3, Player 1's Pawn"); my first attempts used the old square.
- A "+ and" click went to the Refuse line in Leap; reverted with Undo ×3, then re-added on the To-line.
