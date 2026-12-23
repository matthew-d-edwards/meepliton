# Pawn-race designer journey, run 3 (build steps)

- Tester: an AI agent playing a first-time designer who cannot code. It did not read the code or docs. Build and play were driven with Playwright through a persistent browser driver.
- Account: rick@dev.local (test account). Started from "Blank".
- Game name: "Two Pawn Dash R3". Game id: 11bc3ae9-0ed7-4c83-8579-8a7423332553 (URL /designer/11bc3ae9-…).
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw30/keep/ (numbered in order; game shots g-t10.png, g-t13-capture.png, g-t19-over.png, 40-game-over-screen.png).
- Step log (raw, timestamped by my own numbering): /tmp/claude-0/s/893675177782/scratchpad/cw30/steps.log
- Driver scripts: /tmp/claude-0/s/893675177782/scratchpad/cw30/ (driver.cjs, play.js, play2.js)

## Outcome

- Items done: 1 (2–4 players), 2 (track of 20 in a line), 3 (2 pawns per player, off track, own colour), 4 (one six-sided die), 5 (roll, choose one pawn, move by roll, turn passes), 6 (whose turn is shown), 7 (capture goes back to start), 8 (stops on last space), 9 (both pawns home wins; game ends), 10 (one full 2-player game played in Try it to "Game over").
- Partly done: "show the last roll". The die's face shows the roll on the table, but the "Last roll" value stays at 0 for the whole game, because nothing I could build sets it. Two honest tries (see Steps 33–35 and S41–S42).
- Skipped: nothing.
- Total build steps (clicks and typed fields, not counting login or play): about 30. Of these, about 21 were on the right route and 9 were wasted (8 steps building a roll move I later had to undo, plus 1 delete). Wrong turns: 1 (I built a separate "Roll Die" move before I read the "Add a move" dialog, which already has "Rolls it first"; this doubled the roll).
- What the played game announced: "Game over. Winner: Player 2" (banner), log line "Player 2 has every pawn there.", table "Game over / Winner: Player 2". Correct: Player 2's second pawn landed on space 20 with both pawns on the last space, and the game ended at that moment.

## Steps, in the order I did them

Numbered. "Right" = right route. "Wasted" = a step I had to undo or that did not contribute. Login (sign in) and the play loop are listed at the end, not counted.

### Item A — create the game (name, players, start from)
1. Home page: clicked "New game" (DOM text "New game", shown as "NEW GAME"). Why: the only create control. Result: "New game" dialog with Name, Start from (Blank), Players 2 and 4, CANCEL / CREATE. Right.
2. Dialog: typed "Two Pawn Dash R3" in Name (id dz-new-name). Why: the game name. Right.
3. Dialog: "Start from" left on "Blank" (the first option, its value is empty). Why: the brief said start from Blank. Right. (Looked at the dropdown's options: Blank, Hedgerows, Brownout, Pig: Coin Rush, … I did not open any of the other games.)
4. Dialog: players left at 2 and 4. Why: item 1 asks for 2–4. Right; this covers item 1.
5. Clicked "CREATE". Result: opened the editor on Game, with Min players 2, Max players 4 and Description/Teams. Right.
Subtotal: right 5 (incl. item 1), wasted 0.

### To-do
6. Clicked the header badge "○ 2 to do". Why: the brief said to open it when it shows something. Result: popover "RULES" with "Play · No moves yet" (Show / Add a move) and "Game end · No way to win yet" (Show / Add an end rule). Right. Pressed Escape.

### Item B — track (item 2)
7. Clicked "Board & pieces" in the left nav. Right.
8. Clicked "Track" under GAME THINGS. Result: dialog "Track": 20 spaces (default), "Drawn as" One line (default), Add. Right.
9. Clicked "Add". Result: track of 20 cells, side panel "Board > Track" opened (Paint, Set up, Details, Look). Right. (Track panel opened without asking.)
Subtotal: right 3, wasted 0.

### Item C — pawns (item 3)
10. Clicked "Pieces" under GAME THINGS, expecting a dialog. Result: NO dialog. It added "piece" (Card shape) in a new "Table (1)" box and opened the Piece panel (Details tab: Shows, Colour "—", Shape "Card"/"Disc", Picture, an "Each player" checkbox with Count 1 and an "in" dropdown). WRONG TURN (misfire, not counted as a wasted step): I expected a dialog. I kept the piece and edited it.
11. Ticked "Each player" checkbox. Why: a piece per player. Result: "Each player gets 1 in Supply (each player)". Colour auto-set to "Player's colour" (the tool did this; I did not choose it). Right.
12. Count field (labelled "gets", number): typed 2 (replacing 1). Why: 2 pawns each. Result: "gets 2". Right.
13. Renamed the piece from "piece" to "Pawn": there is no visible Name box in the Piece panel; I found the field by listing the page's inputs (id dz-f-components-0-id). Why: the brief's word is "pawn". Right, but hard to find (see worst problems).
Subtotal: right 3 (plus 1 misfire), wasted 0.

### Item D — die (item 4)
14. Clicked "Dice" under GAME THINGS. Result: "Added a die.", die "die1" with "sides 6" and "face" — correct. Right. Colour auto "Player's colour" (tool).
Subtotal: right 1, wasted 0.

### Item E — last-roll value (for item 6)
15. Clicked "Value" under GAME THINGS. Result: "value" with Name "Value", Whose "Game" (default), Kind "A number", Starts as 0. Right.
16. Renamed Name to "Last roll". Right.
Subtotal: right 2.

### Item F — turn and roll (items 5, 6)
17. Clicked "Rules" in the left nav. Result: sections GAME START, TURN ("+ Move"; "On your turn"), DURING THE GAME, GAME END ("No end yet — +"), VALUES ("Last roll — whole game"). Right.
18. Clicked "On your turn" to read it: Who "One at a time", Clock "Off", "Ready-made", "Step after", collapsed "Rules". Read only.
19. Clicked "+ Move" (menu, aria "Add a move"). Result: "What can players do?" list: "Move a pawn along Track", "Die ›", "Track ›", "Last roll ›", "A button · stand, pass, skip, fold ›", greyed "Draw or deal — needs a deck", "Shuffle — needs a pile". Read.
20. Clicked "Die ›". Result: "Roll Die" only. Why: I wanted a roll first. Right in intent.
21. Clicked "Roll Die". Result: move "Roll Die", Player chooses "Nothing: just a button", Does "Roll the die". Header then said "Turn never passes". WRONG TURN (later): see step 31.
22. Clicked "+ Step". Found by its text (plain role lookup failed). Result: "Add a step" list: Die ›, Track ›, Last roll ›, Players ›, Game ›, greyed Draw/Shuffle, If… ›, Repeat for each… ›, Remember…. Why: I wanted the roll stored as Last roll.
23. Clicked "Last roll ›" in the step list. Result: Add / Take away / Set to…. Right.
24. Clicked "Set to…". Result: step "Then Set [Last roll] to [0] − + ▾". Right.
25. Clicked the ▾ beside the 0. Result: "New value" list: the number of players; Dice · face; your supply · sides; the space your piece is on; the spaces left to the end; Values 5 ›; a number; Work it out ›; Make… ›.
26. Clicked "Dice · face". Result: "Set Last roll to the roll of the die". Right.
Subtotal (Roll Die branch): 8 build steps (21–26, plus 20 and 22–23), all later undone (see 31). Wasted: 8.

### Item G — move a pawn (items 5, 7)
27. Clicked "+ Move" then "Move a pawn along Track". Result: dialog "Add a move" — "Let players move a pawn along Track?" with Which "One of theirs, they choose" (default), How far "The roll of the die" (default), Rolls it first (ticked, default), Past the end "Stops on the last space" (default), Landing on another player's piece "Nothing", Name, then their turn ends/goes on, a checklist, Yes/No. Why: this is the move. Right.
28. Landing dropdown: chose "Sends it back to where it started" (other options: Takes it out of the game / Not allowed). Why: capture rule. Right.
29. Typed Name "Move a pawn". Right.
30. Clicked "Yes". Result: "Added Move a pawn they choose along Track by the roll · stops on the last space · lands on another's: sent back." BUT the move also created its own roll step ("Roll — Roll the die · Set Has rolled to yes · only if not Has rolled"), a "Has rolled" value and calculations (Pawn mine, Pawn at, Pawn to, Pawn can move). So my Roll Die move now duplicated the roll.
31. Deleted the standalone "Roll Die" move (trash, aria "Delete Roll Die"). Result: "Deleted Roll Die." The turn became "On your turn, in order:" — Roll (Set Has rolled to yes), then Move (Rolls it first ticked, How far "The roll of the die", Stops on the last space, Sends it back, Ends turn ticked). Right; this is the working turn.
Subtotal: right 5 (27–30 + 31's delete is a cleanup), wasted 1 (31) plus the 8 above.

### Item H — game end (item 9)
32. Clicked the header button "Add an end rule". Result: menu "Game end": Supply · A player's Supply is empty; Supply · Every Supply is empty; Track · A piece reaches the last space of Track; Track · All of a player's pawns are on the last space of Track; Game · After 20 turns. (The rules-list "+" for GAME END was off-screen; I used the header button.)
33. Chose "Track · All of a player's pawns are on the last space of Track". Result: "Added: All of a player's pawns are on the last space of Track." Right.
Subtotal: right 2.

### Item I — last roll display (item 6, partly)
34. Attempt 1 (earlier): setting Last roll in the Roll Die move worked ("Set Last roll to the roll of the die"), but the Move dialog's own roll replaced it after I deleted Roll Die, so Last roll is no longer set.
35. Attempt 2: clicked the pencil on the Roll part, hoping for a step editor. Result: it opened the same Move editor. No "+ Step" exists for the Roll part. Gave up (2 honest tries).

### Totals (build, not counting login or play)
- Right-route: about 21 steps (items A, To-do, B, C, D, E, the Move dialog (G), H).
- Wasted: 9 steps (8 steps for the Roll Die branch, 1 delete).
- Wrong turns: 1 (Roll Die built before reading "Add a move", which has "Rolls it first").

## Prompts the tool showed me

1. "New game" dialog. Fields: Name (empty), Start from (Blank, with a list of games), Players 2 – 4, buttons CANCEL / CREATE. Answered: name, Blank, 2–4, CREATE. Unclear: nothing. Did not expect: no question about the number of players to start with beyond min/max.
2. "Track" dialog: "spaces" 20, "Drawn as" One line / Rows of / A loop, "Add". Answered: 20, One line, Add. Unclear: "Rows of" and "A loop" are not described.
3. (No dialog for Pieces or Dice.) They were added immediately with a toast ("Add Pieces  Undo", "Add Dice  Undo").
4. "Add a move" dialog, full text: "Let players move a pawn along Track?"; Which: "One of theirs, they choose" / "Their only one"; How far: "The roll of the die" / "Exactly a number" / "Up to a number" / "Anywhere"; checkbox "Rolls it first"; Past the end: "Stops on the last space" / "Must land exactly"; "Landing on another player's piece": "Nothing" / "Sends it back to where it started" / "Takes it out of the game" / "Not allowed"; Name; "then their turn": "ends" / "goes on"; checklist: "☑ Move a pawn they choose along Track by the roll · stops on the last space" / "☑ Roll: a button to press before moving" / "☑ If no pawn can move, the turn passes" / "☑ They click the pawn to move" / "☑ A pawn off the track starts just before space 1"; buttons Yes / No. Answered: defaults; "Sends it back…"; Name "Move a pawn"; Yes. Unclear: "Rolls it first" — I did not realise it meant the roll step was inside this move until afterwards. Expected but not asked: whether a pawn on the last space (home) can be captured.
5. "Game end" menu (see step 32). Answered: "Track · All of a player's pawns are on the last space of Track".
6. Try it "Game over" banner: "Game over. Winner: Player 2" with "Same cards again", "New shuffle", "Step back". Did not expect: no tie or draw question.

## The played game

- Setup: 2 players, Try it, Seat "Player 1" at start, auto-switching to whoever's turn it is ("Now showing Player 2, whose turn it is. Stay on one seat").
- The log (Game log) shows every roll and move. Two lines per turn: "Player N rolls R." then "Player N moves a pawn to space S." (Some lines are the game's own wording, e.g. "Player 2 has every pawn there.")
- Three turns in detail:
  1. Turn 1, Player 1: rolled 6; chose its supply pawn; ended on space 6. Right (the pawn starts just before space 1, so 6 steps is space 6).
  2. Turn 2, Player 2: rolled 2; chose its supply pawn; ended on space 2. Right.
  3. Turn 4, Player 2: rolled 6; chose its supply pawn; it landed on space 6, where Player 1's pawn was. Right: "Player 2 sends a pawn of Player 1 back." (Player 1's pawn went back to supply.) Then "Player 2 moves a pawn to space 6." The turn ended.
- Capture detail (one capture in this game, plus one on home, see below): Turn 4 above. The second one: Player 2 rolled 6 with a pawn on space 17; it moved to space 20 ("stops on the last space") and the pawn on space 20 belonged to Player 1 and went back. Right by the rule as built, but see the problem list.
- Result: about 25 turns (the log header says 50 lines = 25 rolls + 25 moves; the first roll line scrolled out of view). Every move I checked was right (exact landing, stopping on space 20, turn passing, capture). Last-roll display: "Last roll: 0" the whole game (wrong, see below).
- The game is one whole game in Try it. Final: "Game over. Winner: Player 2" (banner) and "Player 2 has every pawn there." Right.
- My loop: the first loop (about 12 turns) had a colour-matching bug: from turn 4 it could not find my pawns on the track and clicked nothing for several turns. The game log stayed legal (no illegal moves). Then I replaced the loop with an id-based one (play2.js), which ran the rest of the game. Honest note: some early clicks in the first loop hit supply pawns when no pawn prompt was showing; they changed nothing the log doesn't show.

## Where I had to write a rule myself

- Landing on another player's pawn: "Sends it back to where it started" (the Move dialog offers it; I chose it).
- Who moves: "One of theirs, they choose" (default; I kept it).
- The Roll part: I had to decide to keep the built-in roll and delete my own Roll Die move, because the Move dialog made its own roll.
- Win rule: "Track · All of a player's pawns are on the last space of Track" (I chose it from the Game end menu).
- Last roll: I did not manage to store it (see the outcome).
- Home safety: I did not write a rule that home is safe, and the Move dialog offers no option for it, so a pawn on space 20 can be captured. I found this in play (turn 13 of the loop); the brief did not say.

## Words and ideas I had to work out

- "Each player gets" with "Supply (each player)" (off track) vs "Track, first space" (I used the supply).
- "Shape: Card / Disc" (no pawn shape; I kept Card).
- "Colour: Player's colour" (appeared when "Each player" was ticked).
- "Value" — "Whose: Game / Each player", "Kind of value: A number", "Starts as".
- "Set to…", "the roll of the die", "Dice · face", "New value".
- "Rolls it first", "Ends turn", "then their turn ends / goes on".
- "Has rolled" (added by the tool, "whole game" value).
- "Calculations and routines": Pawn mine, Pawn at, Pawn to, Pawn can move (added by the tool).
- "Ready-made", "Step after", "Clock", "Teams", "Drawn as", "Take-backs and end turn".

## Things the tool did that I did not ask for

- Pieces added a piece with no dialog; Dice and Value were also added with no dialog.
- Track and Piece panels opened by themselves.
- Piece colour and die colour set to "Player's colour" automatically.
- Piece zone set to "Supply (each player)" when I ticked "Each player".
- "+ Move" → "Add a move" with "Rolls it first" ticked by default, which added a roll step, a "Has rolled" value and calculations.
- The turn list shows "On your turn, in order:" and the move appears twice (as "Roll —" header with a "Move a pawn" name inside, and again as "Move a pawn —" below).
- The Try it screen auto-switches the seat to the player whose turn it is.
- "Game over" banner with "Same cards again / New shuffle / Step back".
- "1 problem found" then "No problems found" in the header when a step was missing.

## Things I wanted that I could not find

- A pawn shape or picture (only Card and Disc).
- A visible Name box for a piece (I found the id field by listing the page's inputs).
- A way to set "Last roll" from a roll in the Roll step (no "+ Step" for the roll part).
- A "home is safe" option for the last space in the Move dialog.
- A way to see the game's whole log without it being cut off at the top (the box shows the latest lines).
- Clear labels for the GAME END "+" (it is off-screen, and the header button "Add an end rule" is the one that worked).

## The 5 worst problems for building

1. "Last roll" is never set. The roll step built by the Move dialog ("Set Has rolled to yes") does not set it, and the Roll part has no "+ Step" to add "Set Last roll". The table shows "Last roll: 0" for the whole game. I tried twice (Steps 34–35).
2. The Move dialog silently adds a roll ("Rolls it first" is ticked by default), plus a "Has rolled" value and calculations. If you have already built a roll, you get a second one, and the rules list shows the turn twice (Roll — / Move a pawn — ). I built a duplicate (Steps 20–26) and had to undo it (Step 31).
3. "Pieces" (and "Dice", "Value") add an object immediately with no dialog. For pawns, you must then find the "Each player" tick, the count field, and the id field for the name by yourself (there is no visible Name box). It is easy to get the wrong thing ("Card" vs a pawn) and there is no pawn shape.
4. Capture on the last space: a pawn sitting on space 20 (home) can be sent back by a landing pawn, and the Move dialog has no option to make home safe. This is a design question the tool never asks.
5. Menus and buttons are unlabeled or hidden: "+ Step", "+ Move" and the rules-list "+" under GAME END are not found by normal button roles, the GAME END "+" is off-screen, and the "New value" list is not a standard menu. I had to use the header "Add an end rule" and click by position. A first-time designer will not know which "+" is which.

## Scripting mistakes (not app problems)

- Login: the submit button text is "SIGN IN" but a role lookup timed out; I used button[type=submit].
- "New game" is DOM text "New game" (shown in capitals), so an exact "NEW GAME" lookup timed out; I used "New game".
- "+ Step" and "+ Move" are not role buttons with those names; I used a partial text and an aria-label.
- The Add a move "Last roll" item was clicked inside the wrong list (the Turn list behind the popup intercepted it); I used coordinates from the popup.
- My first play loop matched pawns by colour and could not find them after turn 4, so several turns were "none" (no click). I replaced it with a loop based on piece ids (c2, c3 = Player 1; c4, c5 = Player 2; c1 = die).
- My CHUNK environment setting was not passed to the driver (it ran 20 turns, not 3). Harmless.
- The game-log parser first read the side panel's text; I then used the log box's own text.
- A snippet that used "document" in node failed once (it must run inside page.evaluate).
