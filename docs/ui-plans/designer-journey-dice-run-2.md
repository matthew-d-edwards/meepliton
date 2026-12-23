# Dice game designer journey, run 2 (build steps)

- Tester: an AI agent playing a first-time designer who cannot code (Haiku 5.5 sub-agent, driven through Playwright, viewport 1400x900, headless Chromium).
- Account: jan@dev.local
- Game: "Risky Dice J2", started from "Blank", players 2 to 4 (defaults kept).
- Game id: b75d9f7e-a4de-40e1-934c-ebdc9bc21969
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw37/keep/ (numbered 001 to 054)
- Driver script: /tmp/claude-0/s/893675177782/scratchpad/cw37/driver.mjs (one page, HTTP command port 9333)

## Outcome

| Item | Result |
|---|---|
| 1. 2–4 players, one shared six-sided die | Done (defaults: 2 to 4 players, "Dice" = 1 die, 6 sides) |
| 2. Score per player (0) and shared Turn total (0), shown on table | Done ("Score: 0" on each player card, "Turn total: 0" on table) |
| 3. Roll: 2–6 adds to Turn total and turn goes on; 1 sets Turn total to 0 and ends turn | Done, one move "Roll" |
| 4. Bank: Turn total added to Score, Turn total to 0, turn ends | Done, one button move "Bank" |
| 5. First to Score 30 or more wins, game ends | Done, Game end rule "Score reaches 30" (changed from default 10) |
| 6. Extra: whenever the die shows 6, the roller also gains 1 Score | Done, but as a separate "During the game" rule (not on the Roll move) |
| 7. One full 2-player game in Try it to "Game over" | Done. Game over, winner Player 2, final Scores 38 / 12 |

Partly done: none. Skipped: none.

Total build steps (clicks and typed fields, excluding sign-in, excluding Play-through and scripting mistakes): about 50.
Wrong turns: 3 (one detour to the Rules tab after the header "Add a move" button disappeared; two steps into the "Dice ›" submenu under "During the game", which offered no die-result option).

Per item (build steps, of which wrong turns):
- Setup and item 1–2: 15 steps, 0 wrong turns (includes NEW GAME, name, CREATE, opening "2 to sort out" and closing it, Board & pieces, Dice, two Values).
- Item 3 Roll: 10 steps (incl. the Rules detour), 1 wrong turn (the detour).
- Item 4 Bank: 11 steps, 0 wrong turns (one row corrected from the default "Turn total add 1" to "Score add Turn total").
- Item 5 end rule: 3 steps, 0 wrong turns.
- Item 6 extra: 11 steps, 2 wrong turns (Dice submenu, then back).

Game result: "Game over. Winner: Player 2" and log line "Player 2 reaches 38." Scores: Player 2 = 38, Player 1 = 12. Checked by hand against the log; both are right.

## Steps, in the order I did them

Signing in is not counted. Format: step number, what I clicked or typed (on-screen label quoted), why, what happened (quoted), right or wrong turn.

### Setup, items 1–2
1. Clicked "NEW GAME" (header). Why: start a game. Happened: dialog with Name, Start from = "Blank" (default), Players 2 to 4 (default). Right.
2. Typed Name "Risky Dice J2". Why: the name asked for. Right.
3. Clicked "CREATE". Happened: opened the game on the Game tab; Min players 2, Max players 4 already set. Right.
4. Read the header: "2 to sort out". Clicked it. Happened: panel RULES with "Play · No moves yet" (Show / Add a move) and "Game end · No way to win yet" (Show / Add an end rule), "Fix problems first". Right (read first, as asked).
5. Pressed Escape to close it. Right.
6. Clicked "Board & pieces" (left nav). Why: the die and counters live there. Happened: palette "TABLE PARTS" and "GAME THINGS". Right.
7. Clicked "Dice" under GAME THINGS. Happened: dialog "Dice", "1 dice · 6 sides", buttons "Cancel" / "Add". Right (matches item 1 with defaults).
8. Clicked "Add". Happened: "Dice (1)" on table showing 0. Right.
9. Clicked "Value" under GAME THINGS. Why: the Turn total is one shared number. Happened: dialog "Value" with Name, "Whose" = "Each player" / "Nobody — shared" (Nobody — shared highlighted), "Starts at" 0. Right.
10. Typed Name "Turn total"; left "Nobody — shared". Right.
11. Clicked "Add". Happened: "Added Turn total." and "Turn total: 0" on table. Right.
12. Clicked "Value" again. Why: Score is per player. Right.
13. Clicked "Each player" in the Whose choice. Happened: "Each player" highlighted. Right. (First try looked for it as a button: scripting error, not counted.)
14. Typed Name "Score". Right.
15. Clicked "Add". Happened: "Added Score."; each player card shows "Score: 0". Right.

### Item 3: Roll
16. Clicked "Add a move" (header). Happened: menu "What can players do?" with Die ›, Turn total ›, Score ›, "A button · bank, stand, pass, skip, fold", and grey "Move — needs a track" etc. Right.
17. Clicked "Die ›". Happened: submenu with one item "Roll Die". Right.
18. Clicked "Roll Die". Happened: dialog "Add a move" with "Let players roll Die?", Name, "What it does" (+ add), "If it shows" (default 1), "Then also" (+ add), checkbox "and their turn ends", "then their turn ends / goes on" (default goes on), "Add this roll" / "Not now". Right.
19. Typed Name "Roll". Right.
20. Clicked "+ add" under "What it does". Happened: row "Turn total" / "add the roll" / ×. Preview "Roll: Turn total + the roll". Right (this is the 2–6 case).
21. Clicked "+ add" under "Then also". Happened: row "Turn total" / "add" / "change 1". Preview "If it shows 1: Turn total +1". Wrong default for this row (adds), corrected next step.
22. Changed the verb in that row to "set to". Happened: label "to", value 0. Preview "If it shows 1: Turn total = 0". Right.
23. Ticked "and their turn ends". Happened: preview "If it shows 1: Turn total = 0, their turn ends"; "Roll: their turn goes on" for other values. Right.
24. Clicked "Add this roll". Happened: "Added Roll."; header "No way to win yet · Game end", "1 to sort out". Right.

### Item 4: Bank
25. Header "Add a move" was gone. Clicked "Rules" (left nav). Why: look for another way to add a move. Happened: Rules page with "TURN" "+ Move", "DURING THE GAME", "GAME END". Wrong turn (detour), the answer was the "+ Move" button here.
26. Clicked "+ Move" (text, after one scripting error). Happened: menu "What can players do?" with "Another thing they can do, instead of Roll" and "The next thing they do, after Roll". Right.
27. Clicked "A button · bank, stand, pass, skip, fold". Happened: menu options as above. Right.
28. Clicked "Another thing they can do, instead of Roll". Why: Bank replaces Roll. Happened: dialog "Button" with Name, "Pressing it" (+ add), "then their turn ends / goes on" (ends highlighted), "is finished for this round" (extra), preview "End turn: their turn ends". Right.
29. Typed Name "Bank". Right.
30. Clicked "+ add" under "Pressing it". Happened: row "Turn total" / "add" / "1". Wrong default (target), corrected next.
31. Changed row target to "Score". Happened: verbs now "add", "set to", "add Turn total". Right.
32. Changed verb to "add Turn total". Right.
33. Clicked "+ add". Happened: second row "Turn total" / "add" / "1" (also added a number field "1" by default).
34. Kept target "Turn total", changed verb to "set to". Happened: label "to", value 0. Preview: "Bank: Score + Turn total, Turn total = 0", "Bank: their turn ends". Right.
35. Clicked "Add this button". Happened: "Added Bank."; rules list shows "Bank — Add Turn total to your score · Set Turn total to 0 · End their turn". Right.

### Item 5: game end
36. Clicked header "Add an end rule". Happened: menu "Game end" with "Score · Score reaches 10", "Game · Nobody can do anything", "Game · A new round starts — the game ends after N rounds", "Game · After 20 turns". Right.
37. Clicked "Score · Score reaches 10". Happened: "Reaches a number", Value "Score", "At least" 10. Right.
38. Changed "At least" from 10 to 30. Happened: "Winner: the player who reaches 30 score". Right.

### Item 6: extra rule (each step counted)
39. Clicked the "DURING THE GAME" area (+). Why: a rule that happens on every roll. Happened: menu "During the game" with Dice ›, Turn total ›, Score ›, Any move ›, Roll ›, Bank ›, Players ›, Game ›. Right.
40. Clicked "Dice ›". Happened: "A piece arrives at Dice", "A piece leaves Dice", "Dice becomes empty". No die-result choice. Wrong turn.
41. Clicked "←" (back). Wrong turn undone.
42. Clicked "Roll ›". Happened: "Roll is done", "A player tries Roll". Right.
43. Clicked "Roll is done". Happened: a rule card "When roll is done — Does nothing yet", with When (Roll is done), If ("No condition: always."), Do ("No steps."), and an "Add a step" menu opened on its own. Right.
44. Pressed Escape to close the step menu. Right.
45. Clicked "Add condition". Happened: list including "Die · Die shows…", "Die · Die is at least…", "Die · Die is at most…", "Turn total · …", "Score · Your score is at least…". Right.
46. Clicked "Die · Die shows…". Happened: condition "the roll of the die" / "is" / 1. Right.
47. Typed 6 in place of 1. Happened: "the roll of the die is 6". Right.
48. Clicked "+ Step" under Do. Happened: menu "Add a step" (Here: Roll Die; Turn total ›, Score ›, Players ›, Game ›, Repeat for each…, Remember…, If… ›, Make… ›). Right.
49. Clicked "Score ›". Happened: "Add", "Take away", "Set to…". Right.
50. Clicked "Add". Happened: "Add 1 to your score" with fields Add [1] to [your] [Score]. Right. Preview: "When roll is done — Add 1 to your score". Value 1 kept as default.

### Item 7: play
51. Clicked "Try it" (header). Happened: table with Seat "Player 1", Players "2", buttons "Roll" and "Bank"; "Score: 0" on each card; "Dice (1) 0"; "Turn total: 0".
52. Played the game (see "The played game" below). About 35 clicks total; the first 5 turns were by hand, the rest by a loop that rolled and banked at Turn total 8 or more.

## Prompts the tool showed me

- Sign-in: "Email", "Password", "SIGN IN". Answered: jan@dev.local / JanPass1. Clear.
- "New game": fields "Name", "Start from" (Blank, default), "Players" 2 – 4. Answered: Name only. Clear.
- "Dice": "1 dice · 6 sides", "Cancel" / "Add". Answered: defaults. Clear.
- "Value": "Name", "Whose" ("Each player" / "Nobody — shared"), "Starts at" 0. Answered: Turn total = Nobody — shared, Score = Each player. Clear once understood; "Whose" is not explained.
- "Add a move" (Roll): "Let players roll Die?", "Name", "What it does", "If it shows" (1), "Then also", "and their turn ends", "then their turn ends / goes on", "Add this roll" / "Not now". Answered as in steps 19 to 24. Unclear: "If it shows" takes one number, so a second condition cannot go on the same move.
- "Button": "Name", "Pressing it", "then their turn ends / goes on", "is finished for this round", "Add this button" / "Not now". Answered as in steps 29 to 35. Unclear: "is finished for this round" (not used).
- Move picker: "What can players do?" with "Another thing they can do, instead of Roll" / "The next thing they do, after Roll". Answered: instead of Roll.
- Game end menu: "Game end" with four choices. Answered: "Score reaches 10", then changed to 30.
- Rule card (Roll is done): "When", "If", "Do", "No steps.", "Add a step", "Add condition". Answered as in steps 43 to 50.
- Score step: "Add", "Take away", "Set to…". Answered: Add.
- Sort-out panel: "Fix problems first". Read and acted on at step 4.
- Undo toasts: "Add a move Undo ✕", "Add Value Undo ✕", "Roll is done Undo ✕" (I did not press Undo).

Questions I expected but was not asked: who may roll (the Roll move did not ask "Players can…" or "whose roll"); whose turn the Turn total belongs to (no choice); what happens to a Score tie at 30 (no question; the first to reach 30 ends the game); whether Bank should also be "once per turn".

## The played game

Two players, Try it, seat "Player 1" at start.

| Turn | Roll | Die | Turn total after | What happened | Right? |
|---|---|---|---|---|---|
| 1 (P1) | 1st | 6 | 6 | Score P1 became 1 from the six bonus | Right |
| 1 (P1) | 2nd | 2 | 8 | Turn went on | Right |
| 1 (P1) | 3rd | 1 | 0 | Turn ended, view switched to "Player 2" | Right |
| 2 (P2) | 1st | 6 | 6 | Score P2 became 1 from the six bonus | Right |
| 2 (P2) | 2nd | 4 | 10 | Turn went on | Right |
| 2 (P2) | Bank | | 0 | Score P2 = 11 (1 + 10), turn ended | Right |
| 3 (P1) | 1st | 3 | 3 | Turn went on | Right |
| 3 (P1) | Bank | | 0 | Score P1 = 4 (1 + 3), turn ended | Right |

The rest of the game (13 more actions) was automated: roll, and bank at Turn total 8 or more. Log: P2 banks 8, 9, 8, 10 across later turns; P1 has one roll of 1 that ended its turn with 0; P2 reached 38 by banking 10.

Final Scores: Player 2 = 38, Player 1 = 12. Hand check: P1 = 1 (bonus on the first 6) + 3 (Bank) + 8 (Bank 5+3) = 12. P2 = 1 (bonus) + 10 + 8 + 9 + 10 = 38. Both match.

What the game announced: "Game over. Winner: Player 2" (header and table), with log line "Player 2 reaches 38." The game stopped at the first Bank that reached 30 or more. This is right.

## Where I had to write a rule myself

- Roll move, the 1 case: set Turn total to 0 and end the turn, using "Then also" ("set to", 0) and the tick "and their turn ends". The default "Roll: Turn total + the roll" already covers 2–6 and the 1 is zeroed after adding. The preview made this clear. Got stuck only on which verb to pick in "Then also".
- Bank: Score "add Turn total" plus Turn total "set to" 0. Got stuck because the verb "add Turn total" appears only after the target is switched to Score; the default target (Turn total) shows "add", "set to", "add the roll", "add Score" for a different meaning.
- Extra 6 bonus: could not be written onto the Roll move (its "If it shows" takes a single value and that is already used for 1). Wrote a separate rule: When "Roll is done", If "the roll of the die is 6", Do "Add 1 to your score". Got stuck in the "During the game" menu (Dice › had no die-result choice).

## Words and ideas I had to work out

- "Whose": "Each player" (one value per player, e.g. Score) vs "Nobody — shared" (one value for the table, e.g. Turn total).
- "What it does" (always) vs "If it shows" (a single value) vs "Then also" (extra steps when the condition holds) vs "and their turn ends".
- "instead of Roll" vs "after Roll" when adding a button.
- "your score" in a step means the player who rolled / pressed.
- "Starts as" / "Starts at" (0 default).
- "Is finished for this round" (button option; not used).
- "Take-backs and end turn" (a game-end default section I left alone).
- "Score reaches 10" as a default end rule; the threshold is a plain number field.

## Things the tool did that I did not ask for

- Every "Add" put a row with default values that were wrong for my design (Turn total "add 1", "Then also" "add 1"); I had to change them.
- The "Roll is done" rule card opened its "Add a step" menu by itself.
- After my rule was added, the header button "Add a move" disappeared (no move button left at the top); the next move had to be added from the Rules tab.
- Try it switched the seat to "Player 2" on each turn change ("Now showing Player 2, whose turn it is. Stay on one seat").
- Auto-save: header shows "✓ Saved" after each change; the Save button stayed grey.
- The page loads a gravatar.com avatar; the proxy refused it (403). Not an app problem as far as I can tell; no effect on the build.

## Things I wanted that I could not find

- A die-result condition under "During the game" ("Dice · shows…"). The Dice submenu there only had piece arrive / leave / empty.
- A second "If it shows" on the Roll move (e.g. for 6 as well as 1).
- A way to see all moves and rules in one list on the Board & pieces page; the sort-out panel shows only problems.
- A "Players can roll" / "whose roll" setting on the Roll move (I did not need it, but I looked).
- A plain-language label for "Whose". I guessed.

## The 5 worst problems for building

1. The header "Add a move" button disappears once a player has a move, and nothing says where moves are added next. Found "+ Move" only on the Rules tab.
2. A roll can only test one number in "If it shows". To give a bonus on a 6 as well as a special case on a 1, I had to write a separate "During the game" rule, and "Die shows" is only found after "Roll ›" → "Roll is done" → "Add condition".
3. "During the game › Dice ›" offers "A piece arrives at Dice", "A piece leaves Dice", "Dice becomes empty" — nothing about the die's face. Dead end for a dice game.
4. Verb choices change with the target: "add Turn total" only appears after the target is switched to Score. Default rows add 1, so a new row looks right but is not.
5. "Whose" (Each player / Nobody — shared) decides everything about a value and is not explained where it is picked.

## Scripting mistakes (not app problems)

- Treated "Each player" in the Value dialog as a button; it is not one (timeout). Retried.
- Used getByRole button for "+ add" and "+ Move"; both are plain text (timeouts). Retried with text.
- "Add an end rule" matched two elements (strict mode). Used .first().
- Clicked a hidden <option> "Score" in the step menu (timeout); used a mouse click at the on-screen position.
- Typed value for the die condition by searching for input value "1" (works, but fragile).
- The gravatar 403 is a proxy notice, not a scripting error.
