# Coin trail designer journey, run 2 (build steps)

- Tester: AI agent playing a first-time designer who cannot code. Used the browser only (Playwright driver), no source, docs or JSON view.
- Account: matt@dev.local, "Blank" start.
- Game name: "Coin Trail M2". Game id: f1295c74-8b40-4840-b545-d12e7822b984.
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw41/keep/ (numbered 001 to 061).
- Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw41/steps.log
- Played games (raw): /tmp/claude-0/s/893675177782/scratchpad/cw41/game1.txt and game2.txt
- Clock: first command 13:56 UTC, last build step about 14:01 UTC, played games until about 14:04 UTC (wall clock; the 35-minute build target was not tight).

## Outcome

| Item | Status | Notes |
|---|---|---|
| 1. 2 to 4 players, track of 20 in a row, one six-sided die | Done | Game section Min 2 / Max 4 (defaults). Track 20 "One line". Dice 1 die, 6 sides (defaults). |
| 2. One pawn per player on space 1, Coins starting 0 on the table | Done | "Pawn" piece, "Each player gets 1 piece on space 1", Colour "Player's colour". Value "Coins", Whose "Each player", Starts at 0. |
| 3. Roll then move; turn ends; pawns may share a space | Done | Two moves: "Roll" (goes on) and "Move" (ends). Sharing a space worked in play. |
| 4. Landing on 5, 10, 15 gives 3 Coins; rolling a 6 gives 1 Coin | Done | Coin spaces: "+ on some spaces…" with "5, 10, 15", "add", amount 3. Six: Roll move, "+ if the roll is…" 6, "add", amount 1. Both verified in play. |
| 5. Game ends when a pawn reaches the last space; +2 bonus; most Coins wins | Done (bonus placed in an unexpected spot) | "Reaching the last space" → "Ends the game". Bonus 2 Coins came from a second "+ on some spaces…" block set to "on the last space" → "add" 2. Winner "Most Coins". Tie default ("a tie shares the win") left on. |
| 6. Play whole games to "Game over", until a coin landing is seen (max 3) | Done | 2 games played to "Game over". Coin landings seen in game 2. Both results were right. |

Total build steps (clicks and typed fields, after sign-in and game creation): 38 (the item subtotals below add to 38). Wasted or unrequested steps: 2 (one "Set up" look, one "Rolls it first" toggle I chose myself). One default trap (Value "Whose" defaulted to "Nobody — shared") cost a click to correct, not a wasted step. One failed script attempt on my side is not counted.

What the played game announced and whether it is right:
- Game 1 (2 players): "Game over. Winner: Player 2", standings Player 2 = 3 (Winner), Player 1 = 1. Right (P2: 1 from a six + 2 bonus; P1: 1 from a six).
- Game 2 (2 players): "Game over. Winner: Player 1", standings Player 1 = 9, Player 2 = 7. Right (P1: 3 + 3 for spaces 10 and 15, +1 six, +2 bonus = 9; P2: 3 + 3 for spaces 5 and 15, +1 six = 7).
- The game log does not announce Coins gained. It only says "moves a pawn to space N". Coins change only in the Coins panel. That is a gap for a first-time designer or player.

## Steps, in the order I did them

Setup steps (not part of the 39): signed in (typed Email, typed Password, clicked "SIGN IN"); clicked "NEW GAME" on the designer list; typed Name "Coin Trail M2", kept Start from "Blank" and Players 2 to 4, clicked "CREATE".

### Item 1: board and die (subtotal: 5 steps, 1 wasted)

1. Clicked "⚠ / ○ 2 to sort out" in the header to read the list (required by brief). Showed RULES: "Play · No moves yet" (Show, Add a move) and "Game end · No way to win yet" (Show, Add an end rule). Not a build step, read only. Right.
2. Escape, then clicked the side tab "Board & pieces". Need a board. Right. (step 1 of build)
3. Clicked "Track" in GAME THINGS. Dialog "Track": spaces 20, Drawn as "One line" (default), buttons Cancel / Add. Right, defaults fit. (build step 2)
4. Clicked "Add" in the Track dialog. Track placed and its Board settings opened. Right. (build step 3)
5. WASTED: clicked "Set up" tab on the Track to look for where pawns start. It says "No pieces yet". Nothing changed. Why: I expected pawn starts here. (build step 4, wasted)
6. Clicked "Dice" in GAME THINGS. Dialog: "dice ·" 1, "sides" 6, Cancel / Add. Right. (build step 5)
7. Clicked "Add". "Dice (1)" placed on the table. Right. (build step 6)

Item 1 subtotal: 6 build steps (counting 1 navigation), right-route 5, wasted 1.

### Item 2: pawn and Coins (subtotal: 9 steps, 0 wasted)

8. Clicked "Pieces" in GAME THINGS. Dialog: Name, Whose ("Each player" / "Nobody — shared"), How many 1, Start (select: "off the table", "in front of each player", "on Track, first space"). Right. (build step 7)
9. Typed Name "Pawn" (placeholder "Name"). Right. (build step 8)
10. Kept Whose "Each player", How many 1. Chose Start "on Track, first space" from the select. Preview: "1 Pawn for each player, on Track, first space". Right. (build step 9)
11. Clicked "Add". "Added Pawn." Piece panel: AT START "Each player gets 1 piece on space 1". Right. (build step 10)
12. In the piece panel, Look/Details: Colour select was "—". Options "—" and "Player's colour". Chose "Player's colour". Pawns show red and blue on the track. Right. (build step 11)
13. Clicked "Value" in GAME THINGS. Dialog: Name, Whose (highlighted default "Nobody — shared"), Starts at 0. Right to proceed, but the default was the wrong owner. (build step 12, a required fix, not wasted)
14. Typed Name "Coins". Right. (build step 13)
15. Clicked "Each player" in Whose (not a role=button; I clicked by text). Right. (build step 14)
16. Clicked "Add". "Added Coins." Panel: Whose "Each player", Kind "A number", Starts as 0. Right. (build step 15)

Item 2 subtotal: 9 steps (counting the Pieces and Value setup), right-route 9, wasted 0. (Items 2 counts: steps 8 to 16 in the list, i.e. 9 steps.)

### Item 3: the Roll move (subtotal: 5 steps, 0 wasted)

17. Clicked "+ Move" under TURN (first attempt my script failed; retried by text). Opened "What can players do?": "Move a pawn from their Supply to…", "Move a pawn along Track", "Supply ›", "Die ›", "Track ›", "Coins ›", "A button", "Draw or deal — needs a deck", "Shuffle — needs a pile". Chose "Die ›" because a roll comes first. Right. (build step 16)
18. Clicked "Die ›". Submenu: "Roll Die" only. Right. (build step 17)
19. Clicked "Roll Die". Dialog "Let players roll Die?": Name, What it does ("+ add", "+ if the roll is…"), "then their turn": ends / goes on (default highlighted) / ends, finished for this round. Kept "goes on" so the same turn continues to the move. Right. (build step 18)
20. Typed Name "Roll". Right. (build step 19)
21. Clicked "Add this roll". "Added Roll." Turn shows "Roll — Roll the die (Dice)". Header now "Turn never passes · Play" and a "△ 2 to sort out" warning. Right, expected because no move ends the turn yet. (build step 20, but the step count above includes it)

Item 3 subtotal: 5 steps (build steps 16 to 20), right-route 5, wasted 0.

### Item 4 and 5: the Move and the coin spaces (subtotal: 16 steps, 1 unrequested)

22. Clicked "+ Move" again. Chose "Move a pawn along Track". Dialog: Which ("One of theirs, they choose" / "Their only one"), How far ("The roll of the die" / "Exactly a number" / "Up to a number" / "Anywhere"), "Rolls it first" (checked), Past the end ("Stops on the last space" / "Must land exactly"), Landing on another player's piece ("Nothing" / "Sends it back..." / "Takes it out..." / "Not allowed"), When it arrives ("+ add", "+ on some spaces…"), Reaching the last space ("Nothing more" / "Ends the game"), Name, then their turn (ends / goes on / ends, finished). Defaults fit items 3 and 5 except the end and coins. Right. (build step 21)
23. Clicked "Ends the game" under "Reaching the last space". Preview: "The game ends when a pawn reaches the last space". Right. (build step 22)
24. Clicked "+ on some spaces…" under "When it arrives". Block: select "on space(s)" / "on the last space", "Space numbers" (placeholder "1 to 20"), then row: "Coins", verb select ("choose…", "add", "set to", "add Coins"), amount. Right. (build step 23)
25. Typed "5, 10, 15" in Space numbers. Right. (build step 24)
26. Chose verb "add". Amount field appeared with default 1; preview "On space 5, 10, 15: Coins +1". Right so far. (build step 25)
27. Typed amount "3". Preview "On space 5, 10, 15: Coins +3". Right. (build step 26)
28. Clicked "+ on some spaces…" again, for the bonus. Set its first select to "on the last space", verb "add", amount "2". Preview "On the last space: Coins +2". Right. (build steps 27 to 30, 4 steps counted: 27 click, 28 select, 29 verb, 30 amount)
29. UNREQUESTED: unchecked "Rolls it first" on the move. My reason: a Roll move already exists, so a move that also rolls could mean two rolls. The "When rolled" section then disappeared and the roll lines left the preview. I did not confirm this against the brief; it is my judgement. (build step 31, wasted or extra)
30. Clicked "ends" under "then their turn". Right. (build step 32)
31. Typed Name "Move". Right. (build step 33)
32. Clicked "Add this move". Toast "Added Move…". The tool also added GAME END rule "A pawn reaches the last space of Track" (Pawn, "the last space of Track", "One is enough") without my asking, and opened "Who wins?". (build step 34, plus automatic extras)
33. "Who wins?": clicked "Most Coins" (other options: "Highest total", "The player who gets there", "No winner", "a tie shares the win" ticked, "Choose the winner later"). Result "Winner: Most Coins." Right. (build step 35)

Item 4 and 5 subtotal: 14 build steps (22 to 33, plus the extra "Who wins" answer), right-route 13, wasted or unrequested 1 (step 29).

### Item 4: six roll bonus (subtotal: 4 steps, 0 wasted)

34. Clicked the Roll move's name row "▸ Roll — Roll the die" to expand it. Right. (build step 36)
35. Clicked "+ if the roll is…". Shows "If the roll is [1] [exactly]" and a Coins row ("choose…"), with "and their turn ends" checkbox. Right. (build step 37)
36. Changed the roll number 1 to 6 (number field). Right. (build step 38)
37. Changed the row's verb "choose…" to "add" (amount stayed 1). Summary: "Roll — Roll the die · If the roll of the die is 6, add 1 to your coins". Right. (build step 39)

Build step count: 38 by item subtotal (items 1 to 5, counting clicks and typed fields after sign-in and creation; step numbers in the list run past this because some steps are described in more than one line). Right-route: 36. Wasted or unrequested: 2 (step 5 "Set up" look, step 29 "Rolls it first" off).

Final steps (play): Try it, Players 2, Roll and Move buttons per turn. See "The played game".

## Prompts the tool showed me

1. Sign-in page: "Email", "Password", "SIGN IN". Answered: matt@dev.local, MattPass1.
2. "New game" dialog: "Name", "Start from: Blank", "Players 2 — 4", "CANCEL", "CREATE". Answered: name "Coin Trail M2", Blank, 2 to 4. Clear, nothing to decide.
3. Header popup "RULES" (sort out): "Play · No moves yet" (Show, Add a move), "Game end · No way to win yet" (Show, Add an end rule). Not answered (read only). It helped by naming the two missing pieces, but "Game end" text was the only hint I had for "end rule" and I did not use it.
4. "Track" dialog: "spaces" = 20; "Drawn as" One line / Rows of / A loop; "Cancel", "Add". Answered: defaults. Clear.
5. "Dice" dialog: "dice ·" 1, "sides" 6, "Cancel", "Add". Answered: defaults.
6. "Pieces" dialog: "Name"; "Whose": "Each player" / "Nobody — shared"; "How many" 1; "Start": "off the table" / "in front of each player" / "on Track, first space"; check line "1 piece for each player, off the table, in Supply". Answered: Pawn, Each player, 1, on Track, first space. Clear.
7. "Value" dialog: "Name"; "Whose": "Each player" / "Nobody — shared" (default highlighted); "Starts at" 0; "Cancel", "Add". Answered: Coins, Each player, 0. Unclear default (I had to fix).
8. "What can players do?" menu (for a move): "Move a pawn from their Supply to…", "Move a pawn along Track", "Supply ›", "Die ›", "Track ›", "Coins ›", "A button", "Draw or deal — needs a deck", "Shuffle — needs a pile". Answered: Die ›, Roll Die, then a move.
9. "Add a move — Let players roll Die?": "Name"; "What it does": "+ add" / "+ if the roll is…"; "then their turn": "ends" / "goes on" (default) / "ends, finished for this round"; check "Roll: their turn goes on"; "Add this roll" / "Not now". Answered: Roll, goes on.
10. "Add a move — Let players move a pawn along Track?": Which, How far, Rolls it first (checked), Past the end, Landing on another player's piece, When it arrives, Reaching the last space ("Nothing more" default / "Ends the game"), Name, then their turn, previews, "Add this move" / "Not now". Answered as in steps 22 to 32. The text is long; I scrolled inside the dialog to reach "Name" and "then their turn".
11. "+ on some spaces…" block: "on space(s)" / "on the last space"; "Space numbers" ("1 to 20"); "Coins"; verb "choose…" / "add" / "set to" / "add Coins"; "amount"; "for each" checkbox; "+ add". Answered: "5, 10, 15", add, 3; and "on the last space", add, 2. The "for each" checkbox stayed off (not needed).
12. "Who wins?": "Most Coins" / "Highest total" / "The player who gets there" / "No winner" / "a tie shares the win" (checked) / "Choose the winner later". Answered: Most Coins. Expected question, asked after the first move; I did not expect it at that point.
13. "If the roll is" (on the Roll move): "If the roll is" [1] [exactly / at least / at most], Coins row "choose…" / "add" / "set to" / "add Coins" / "add the roll", "and their turn ends" checkbox. Answered: 6, exactly, add, 1.

Questions I expected but was not asked: 
- Whether the bonus is for "reaching the last space" (I expected a field there); it is only in "on some spaces…".
- Whether the 6-roll Coin should count once per roll or per turn. Not asked.
- Who starts, or which player moves first. Not asked.
- Whether the Coins should show on the Log. Not asked.

## The played game

Game 1 (2 players, Player 1 first, Try it, Players 2), 10 turns:
- T1 P1 roll 6, 1→7, P1 1 (six). Right.
- T2 P2 roll 2, 1→3, P2 0. Right.
- T3 P1 roll 1, 7→8, P1 1. Right.
- T4 P2 roll 6, 3→9, P2 1 (six). Right.
- T5 P1 roll 4, 8→12, P1 1. Right.
- T6 P2 roll 3, 9→12, P2 1. Right (shared space with P1).
- T7 P1 roll 4, 12→16, P1 1. Right (passed 15, no coin).
- T8 P2 roll 4, 12→16, P2 1. Right.
- T9 P1 roll 1, 16→17, P1 1. Right.
- T10 P2 roll 5, 16→20 last space, P2 1+2 = 3. Right, game ends.
- Final: P2 3, P1 1. Announced "Game over. Winner: Player 2" with standings. Right. No coin space was landed on in this game.

Game 2 (2 players, "New shuffle", P1 first), 11 turns:
- T1 P1 roll 5, 1→6, P1 0. Right.
- T2 P2 roll 3, 1→4, P2 0. Right.
- T3 P1 roll 4, 6→10 (coin space), P1 3. Right. Game log only says "moves a pawn to space 10".
- T4 P2 roll 1, 4→5 (coin space), P2 3. Right.
- T5 P1 roll 2, 10→12, P1 3. Right.
- T6 P2 roll 4, 5→9, P2 3. Right.
- T7 P1 roll 3, 12→15 (coin space), P1 6. Right.
- T8 P2 roll 6, 9→15 (coin space, shares with P1), P2 3+1+3 = 7. Right.
- T9 P1 roll 4, 15→19, P1 6. Right.
- T10 P2 roll 3, 15→18, P2 7. Right.
- T11 P1 roll 6, 19→20 last space, P1 6+1+2 = 9. Right. Game ends.
- Final: P1 9, P2 7. Announced "Game over. Winner: Player 1" with standings. Right.

Things I noticed in play:
- The Coins are only visible in the Coins panel of each player, not in the log.
- "Same cards again", "New shuffle", "Step back" appear at game over, and "Play it out" is greyed out at game over.
- The seat selector follows whoever's turn it is ("Now showing Player 2, whose turn it is. Stay on one seat"), so the "You (Player N)" label moves each turn.
- The tie rule was not tested.
- The finisher did not lose in game 2 (P1 finished and won); in game 1 the finisher (P2) also won. I did not see the case where the finisher is not the most-Coins player.

## Where I had to write a rule myself

- The 3 Coins for landing on 5, 10 and 15: entered as the "amount" in the "+ on some spaces…" block (I typed 5, 10, 15 and changed the amount from 1 to 3).
- The 2 bonus Coins for the last space: I had to invent the route. "Reaching the last space" only offers "Nothing more" and "Ends the game". The bonus went into a second "+ on some spaces…" block with "on the last space".
- The 1 Coin for a roll of 6: put on the Roll move ("+ if the roll is…" 6, "add", amount 1). Not on the Move.
- "Rolls it first" unchecked on the Move, so that the Roll move does the rolling. My own decision.
- "Ends the game" on "Reaching the last space" (the brief's game end).
- "Winner: Most Coins" (the brief's win rule). I left the default "a tie shares the win" in place without deciding; the brief does not say.
- "then their turn" = ends (Move), goes on (Roll).

## Words and ideas I had to work out

- "Pieces" in the palette = the pawns. "Start: on Track, first space" = space 1.
- "Value" = a number. "Whose: Each player" = one number per player (Coins). Default was "Nobody — shared".
- "Colour: Player's colour" (not "Colour: red" or a colour list).
- "Track", "Drawn as One line" / "Rows of" / "A loop". A loop would be wrong for this game; I chose one line.
- "Roll Die" under "Die ›"; "Button or roll" on the Roll move.
- "goes on" vs "ends": I had to think about what "goes on" means for a roll (the same turn carries on) and "ends" for the move.
- "Rolls it first" (a checkbox on the Track move) vs a separate Roll move: I did not know whether a move can roll the die itself. I checked by unchecking; the "When rolled" section disappeared.
- "Space numbers" with placeholder "1 to 20", and the "on space(s)" / "on the last space" choice.
- "amount" and "for each" (checkbox, left off).
- "Who wins?": "Most Coins", "a tie shares the win".
- "Take-backs and end turn" (a default GAME END item; I did not change it).

## Things the tool did that I did not ask for

- Adding the Move added GAME END rule "A pawn reaches the last space of Track" (Pawn, "One is enough") automatically.
- "Who wins?" dialog opened automatically after adding the Move.
- "Each player gets 1 piece on space 1" appeared in GAME START from the pawn setup.
- "Take-backs and end turn" was already in GAME END.
- "Roll" was added with "Button or roll" and "goes on" as defaults.
- Header warnings: "Turn never passes · Play" and "△ 2 to sort out" after the Roll; the count fell to "1 to sort out" after the Move and to none after "Most Coins".
- The Dice piece was placed on the table automatically as "Dice (1)" when added.
- Players default 2 to 4 in New game.
- The Try it table reused the Board & pieces layout and placed Track, Dice and the buttons automatically.

## Things I wanted that I could not find

- A place in "Reaching the last space" to add Coins (I needed the arrival block).
- A way for the log to say "Player 1 gets 3 Coins" (the log only shows moves).
- A simple way to name spaces 5, 10, 15 as "coin spaces" (I used the arrival block; the Track "Paint" tab with "+ Kind" was not used).
- An explanation of "Rolls it first" on a move, and whether a separate Roll move plus that checkbox would roll twice.
- A default for Value's "Whose" that is "Each player" (I expected per-player Coins).
- In "What can players do?" I expected a "Move a pawn... by the roll" shortcut; I found "Move a pawn along Track" instead.

## The 5 worst problems for building

1. The last-space bonus is hidden. "Reaching the last space" only offers "Nothing more" / "Ends the game". The bonus needed "+ on some spaces…" with "on the last space" inside "When it arrives". I found it only by reading the dropdown options.
2. Adding a move silently adds a GAME END rule ("A pawn reaches the last space of Track") and opens "Who wins?" without asking. A newcomer can lose the thread here.
3. Value defaults "Whose" to "Nobody — shared", which makes one shared counter. It is easy to create the wrong Coins.
4. "Rolls it first" is on by default on a move, next to a separate Roll move. The preview wording ("Roll: this move rolls, so that button goes") does not say that there would be two rolls. I unchecked it by guess.
5. The game log does not say Coins were gained, only moved pawns. In a played game the only evidence of a coin landing is the number in the Coins panel.

Smaller issues: the "+ Move" button in the Rules section and "Add a move" in the header both add moves (two entry points, same name); the Set up tab for a Track says "No pieces yet" with no hint about the palette Pieces item; "Each player" in Whose is not a button role (fine for a mouse, but I had to click by text).

## Scripting mistakes (not app problems)

- getByRole('button', {name: /^Set up$/}) timed out (tab is not a button role). Retried by text.
- getByRole('button', {name: /\+ Move/}) timed out (the "+ Move" control is not a button role). Retried by text. Counted in the build-step total as the same click.
- "Each player" in the Value dialog: getByRole('button') timed out. Retried by text.
- Two earlier driver commands failed because of a wrong selector; none changed the game.
- My first Track-type check used document.body text, not the dialog. No effect on the app.
- The Escape press before "Board & pieces" was my own choice, not a bug.
