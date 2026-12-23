# Dice game designer journey, run 1 (build steps)

- **Tester:** AI agent playing a first-time designer who cannot code. It did not read code or docs; it used the browser only (Playwright driver, headless Chromium, 1400x900).
- **Account:** rick@dev.local (starting screen: sign-in, then the Game designer list).
- **Game:** "Risky Dice R", id `d93dd13a-f01a-45ea-a12d-2420454e1c65`, started from "Blank", players 2–4. Not copied from any other game.
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw36/keep/` (001 to 078, in order).
- **Raw step log:** `/tmp/claude-0/s/893675177782/scratchpad/cw36/steps.txt`.

## Outcome

| Item | Result |
|---|---|
| 1. 2–4 players, one shared six-sided die | **Done.** Players 2–4 was the default in the New game dialog. Dice from the palette, defaults 1 die × 6 sides, shared (the "Each player" box was unchecked by default). |
| 2. Score per player (0), Turn total (0) on the table | **Done.** Two Value tiles: "Turn total" (Nobody — shared, start 0) and "Score" (Each player, start 0). Both show on the table. |
| 3. Roll (2–6 adds, 1 ends turn with total 0) | **Done, but with a workaround.** "Roll Die" move. The editor has no "die equals 1" test, so the 1 branch is written as "Total of face is 1" and the 2–6 branch as "Otherwise". |
| 4. Bank (total to Score, total to 0, turn ends) | **Done.** Move renamed to "Bank" with Add Turn total to your Score, Set Turn total to 0, Pass the turn to the next player. The move was created from "Ends your turn", which had to be placed and renamed. |
| 5. First to 30 or more wins, game ends | **Done.** "Reaches a number": Value Score, At least 30. Summary: "Winner: the player who reaches 30 score". |
| 6. Play one whole game, 2 players, to Game over | **Done.** Three turns recorded in detail below. The game was then finished with a simple policy. Result: Game over, correct. |

**Build steps (clicks + typed fields, counted from the raw log, approximate):** about 105 in total, including sign-in and game creation. Of these, about 22 were wrong turns or wasted steps (listed per item below). Items 1 and 2 were the right route almost all the way. Item 3 cost the most. Item 4 cost a second move and reordering.

**What the played game announced:** At the end the banner read "Game over. Winner: Player 1", and the game log read "Player 1 reaches 37." Final scores: Player 1 = 37, Player 2 = 23. This is correct: P1 banked from 21 to 37 on a turn that took it past 30, and the game ended at once.

**Sort-out indicator:** The header showed "2 to sort out" and then "1 to sort out" during the build. I did **not** open it while it showed a count (this was a miss on my part). Later the header showed a check mark only.

## Steps, in the order I did them

Numbers are the raw log's step numbers. "Right" means it was on the route I finally used. "Wasted" means it was undone, repeated, or led to a dead end.

### Setup (sign-in, new game)
1. Typed `rick@dev.local` into the email field, `RickPass1` into the password field, clicked **SIGN IN** (right). [S1]
2. Clicked **NEW GAME** (right). [S2]
3. Typed "Risky Dice R" into **Name**. "Start from" stayed on **Blank**. Players left at 2 and 4 (right). Clicked **CREATE** (right). [S3]

Subtotal: 6 actions (3 typed), 0 wasted.

### Item 1: players and one shared die
4. Clicked the **Board & pieces** sidebar item, the one I needed (right). [S4]
5. Clicked the **Dice** palette tile under GAME THINGS. Dialog: "1 dice · 6 sides". Left at 1 and 6 (right). Clicked **Add** in the dialog (right). [S5] (A script mistake, not an app issue: an ambiguous "Add" locator; I repeated it scoped to the dialog.)

Subtotal: 3 actions, 0 wasted. The die is shared by default. The side panel for "die" opened by itself with "Shows face/sides", "Each player" (unchecked), and "Count 1". I left it.

### Item 2: Turn total and Score
6. Looked for "Value" in the palette (no click). [S7]
7. Clicked **Value**. Dialog: Name, Whose [Each player] / [Nobody — shared] (shared selected), Starts at 0. Typed Name = "Turn total", kept Nobody — shared, Starts 0, clicked **Add** (right). [S8]
8. Clicked **Value** again. Typed Name = "Score", clicked **Each player** (the first try by role button failed; I clicked it by text), Starts at 0, clicked **Add** (right). [S10, S11]

Subtotal: about 7 actions (4 typed or chosen values), 0 wasted. The table now shows "Turn total: 0" and "Score: 0" on each player's panel.

### Item 3: Roll Die (1 ends the turn, 2–6 adds)
9. Clicked **Rules** in the left sidebar (after the text locator missed). Sections seen: GAME START, TURN with "+ Move", DURING THE GAME, GAME END. The turn block "On your turn" already existed. [S12]
10. Clicked **+ Move** (right: this is the move adder). Menu: "What can players do?". Chose **Die ›** (right). [S14]
11. In the Die submenu, clicked **Roll Die** (right). A move named "Roll Die" appeared with "Does: Roll the die". [S15, S16]
12. Clicked **+ Step** under Does (right). Menu "Add a step". Chose **If… ›** (right, the only way to make a condition). [S17]
13. In the If submenu, chose **Dice ›** (right). [S18]
14. In the Dice submenu, I chose **Total of face in Dice is at least…** (wrong). The step became "If Total of face is at least 1", and the tool **also added a new value** "Total of face — whole game" to VALUES, with an Edit panel that reads "Turn total". I did not expect that. [S19, S20, S21] WRONG TURN (about 2 steps wasted, plus confusion).
15. Expanded the Roll Die row (right). The condition editor shows "Only if [Total of face ▾] [is at least ▾] [1]". [S22]
16. Changed the operator dropdown from "is at least" to **is** (right). The number stays 1. [S23, S24]
17. Under "then:" (No steps.) clicked **+ Step**, then **Turn total ›**, then **Set to…**. An inline "Set [Turn total ▾] to [0]" appeared (right). [S25, S26, S27]
18. Needed an end-turn step. Typed "end" in the Find box: only "Game · End the game" (wrong, that ends the whole game). Typed "turn" instead: **Players · Pass the turn to the next player** (right). [S28, S29, S30] WASTED: 2 steps (one typed search and one wrong hit).
19. Clicked **Add "otherwise"** (right). "Otherwise: No steps." appeared with its own **+ Step**. [S31]
20. Clicked the last **+ Step** on the page, which was the outer Does-level one, not the Otherwise one. Chose Turn total › and clicked the wrong thing: I opened the "Value to change" dropdown on Set [Turn total ▾]. I pressed Escape and nothing changed. [S32, S33, S34] WASTED: about 5 steps. The "Value to change" dropdown listed "Turn total", "your score", "New value…", which I did not expect here.
21. Clicked the **+ Step** under "Otherwise:" (the one on the "No steps." line; right). Chose **Turn total ›**, then **Add** (right). [S35, S36]
22. The amount was "1": opened the ▾ beside it, then **Dice · face** (right). The other options were: the number of players, Turn total, Score, Total of face, Total of sides in Dice, a number, Work it out ›, Make…. The line now reads "Add [the roll of the die ▾] to [Turn total ▾]". [S37, S38, S39]

Subtotal for item 3: about 28 actions. Right-route: about 20. Wasted: about 8 (the wrong Total of face pick and the operator fix; the "end" search; the outer + Step and the Set dropdown misclick).

### Item 4: Bank
23. Clicked **+ Move**, then **A button · stand, pass, skip, fold ›** (no effect: the menu closed; first a text click, then a coordinate click). [S40] WASTED: 2 steps.
24. Chose **A button › Ends your turn · stand, pass, skip, fold** (chosen as the nearest thing to "bank"). [S41]
25. A new question appeared: "What can players do?" with "Another thing they can do, instead of Roll Die" and "The next thing they do, after Roll Die". Chose **Another thing…instead of Roll Die** (right). [S42]
26. The move was created as **"End turn — Pass the turn to the next player"**, not as Bank. Renamed the Name field to "Bank" (typed) (right, but it needed a rename). [S43, S44]
27. Under Does: **+ Step**, then **Score ›** (stray click went into Score ›), then **Add** (right). Then ▾ next to 1 → **Turn total** (right). The line reads "Add [Turn total ▾] to [your ▾] [Score ▾]". [S45, S46, S47, S48] The new step landed after "Pass the turn", so:
28. Moved the "Pass the turn" row down with its ↓ (right, a reorder). [S48, S49] WASTED: 1 reorder.
29. **+ Step** again. The menu shows "Here: Values ›, Die ›, Players ›, Game ›" with no direct Turn total. Typed "set" in Find: **Turn total · Set to…** (right). Set to 0 by default. [S50, S51, S52]
30. The Set step landed after the pass, so I moved it up with ↑ (right). Final order: Add, Set, Pass. [S52, S53] WASTED: 1 reorder.

Subtotal for item 4: about 22 actions. Right-route: about 15. Wasted: about 7.

### Item 5: game end at 30
31. Clicked **+** beside GAME END. Menu "Game end": **Score · Score reaches 10** (right; the only score-based option), Game · Nobody can do anything, Game · A new round starts — the game ends after N rounds, Game · After 20 turns. Chose "Score reaches 10". [S54, S55]
32. Scrolled the rules list to reach the row (2 wheel attempts, one blocked; WASTED: 2). Row: "Reaches a number", Value [Score ▾], At least [10]; summary "Winner: the player who reaches 10 score". Clicked the 10 field, typed 30 (right). Summary: "Winner: the player who reaches 30 score". [S56, S57]

Subtotal: about 6 actions, 2 wasted (scroll).

### Item 6: play the game (2 players, Try it)
33. Clicked **Try it** (sidebar). Seat "Player 1", Players 2. Table: "Play · Your turn", Score 0 for both, buttons "Roll Die" and "Bank", Dice, Turn total 0, Total of face 0, Game log (0). [S59, S60]
34. Played the three turns in detail (below). Then the remaining turns with a simple policy (roll until turn total ≥ 12, then Bank). [S61–S72]

## Prompts the tool showed me

- **New game** dialog: "Name", "Start from" (Blank), "Players" 2 — 4, buttons CANCEL / CREATE. Nothing was unclear. I did not get a question about the game type.
- **Dice** dialog: "[1] dice · [6] sides" with Cancel / Add. Accepted the defaults.
- **Value** dialog: "Name", "Whose" [Each player] / [Nobody — shared], "Starts at 0", Cancel / Add. The dialog says "Nobody — shared", but the side panel afterwards says "Game" for the same choice. A wording mismatch.
- **"What can players do?"** (after choosing "Ends your turn"): "Another thing they can do, instead of Roll Die" / "The next thing they do, after Roll Die". I chose the first. Nothing asked me directly what I wanted. This question was not expected for a Bank button, and I had to work out the wording.
- **Game end** menu: four options (see item 5). Nothing asked for the threshold; the default was 10, and I changed it.
- **Banner in Try it** after a turn passes: "Now showing Player 2, whose turn it is. Stay on one seat" (with a link to "Stay on one seat"). I did not need it, but it appeared.
- **Sort-out header** ("2 to sort out", "1 to sort out"): not opened (miss).

Questions I expected and was not asked: none were missing that blocked me. I did expect a question about **which turn the die shows 1 on**, and there was none.

## The played game

Game over, Player 1 wins. Scores: P1 37, P2 23.

Three turns in detail (2 players):

| Turn | Player | Roll | Die | Turn total after | What happened | Score after |
|---|---|---|---|---|---|---|
| 1 | P1 | 1st | 6 | 6 | die stays on turn | 0 |
| 1 | P1 | 2nd | 2 | 8 | die stays on turn | 0 |
| 1 | P1 | 3rd | 1 | 0 | rolled a 1: total reset to 0, turn passed to P2 (banner "Now showing Player 2") | 0 |
| 2 | P2 | 1st | 6 | 6 | stays | 0 |
| 2 | P2 | 2nd | 4 | 10 | stays | 0 |
| 2 | P2 | Bank | — | 0 | total 10 added to P2 score; turn passed to P1 | P2 = 10 |
| 3 | P1 | 1st | 3 | 3 | stays | 0 |
| 3 | P1 | 2nd | 4 | 7 | stays | 0 |
| 3 | P1 | Bank | — | 0 | total 7 added; turn passed to P2 | P1 = 7 |

The rules match the spec in all three turns. The table showed "Turn total: N" and "Total of face: N" after each roll.

Game log: "Game log (0)" stayed empty for the rolls and banks (no entries for normal turns), only "Player 1 reaches 37." appeared at game over. The log is not a full record of play.

The rest of the game (auto-played, roll until turn total ≥ 12, then Bank) reached "Game over" at P1 = 37 after a bank from 21 to 37. That is correct, because the spec says a score of 30 or more ends the game. Final: "Game over. Winner: Player 1".

## Where I had to write a rule myself

- **The 1 branch.** I wanted "if the die shows 1". The If → Dice submenu had "Dice is empty", "Dice is not empty", "number of pieces … at least", "Total of sides … at least", "Total of face … at least". No "equals" or "shows 1" test. I used the Total of face value with the **is** operator and 1. This worked, but the tool **made a helper value** "Total of face — whole game" on the first pick, and its panel reads "Turn total", which confused me.
- **The 2–6 branch.** The natural phrase "otherwise" existed (Add "otherwise"). I added the die roll to Turn total in it. The amount choice "Dice · face" was a good find.
- **Ending the turn** (for the 1 and the Bank). The step "Players · Pass the turn to the next player" is in the step picker, but a search for "end" finds only "Game · End the game". I had to search "turn".
- **Bank.** No "bank" step exists; a button with a move "Ends your turn" was the nearest thing, and then the tool asked where the move goes. I had to rename it and add Score steps myself.
- **Score target.** "Score reaches 10" is the only score-based game-end option; I changed 10 to 30.

## Words and ideas I had to work out

- **"Turn total" and "Score" as values**: "Value" in the palette; Whose "Each player" means per player. The side panel's "Game" = shared.
- **"Dice · face"** vs **"Total of face"**: two ways to name the die's number. I used Dice · face for the amount and Total of face for the test.
- **"Pass the turn"**: means "end my turn". "End the game" is a different thing.
- **"Then / Otherwise / Only if"**: a step's "Then" runs only if the "Only if" test is true; "Otherwise" runs when it is not.
- **"Another thing they can do, instead of Roll Die"**: means a second button, offered as an alternative to the first.
- **"Seat"** in Try it: the seat you play as; it changes on its own when the turn passes.

## Things the tool did that I did not ask for

- Added the die to the table automatically in an area called "Dice (1)", with a side panel open for the piece.
- Added a value "Total of face — whole game" when I picked a condition (see item 3).
- Named the move created by "Ends your turn" "End turn"; I had to rename it to Bank.
- Put a "Take-backs and end turn" rule under GAME END by default.
- Set the Players field to 2–4 by default.
- In Try it, switched the Seat to Player 2 by itself at the pass (with a banner).
- Added Pass the turn as "the next player" by default.

## Things I wanted that I could not find

- An equals test for the die ("the die shows 1") in the condition list.
- A "Bank" button name or template. "Ends your turn" was the nearest, and the names are not what a player would call them.
- A clear end-turn step in the first search results: "end" found "End the game" first.
- A short way to say "add the die roll to the turn total" without going through "Otherwise" and then "Add".
- A way to see what the "2 to sort out" items were. I could not find them after they cleared.
- A game log that records each roll and bank, not only the game end.

## The 5 worst problems for building

1. **A condition test silently creates a value.** Choosing "Total of face in Dice is at least…" added "Total of face — whole game" to VALUES, and its Edit panel reads "Turn total". I could not tell which value it changed. The tool gives no warning.
2. **"Add otherwise" and "+ Step" are placed by where you click.** The last "+ Step" on the page is the outer Does-level one, not the Otherwise one. I added a wrong step, then backed out with Escape. Same-looking buttons, different places.
3. **No "die shows N" test, and no direct end-turn words.** The only way to test a face was "Total of face is at least/is". "End" finds only "End the game".
4. **A button move is created in the wrong place and renamed by hand.** "Ends your turn" made "End turn", then asked where it goes (instead of Bank), and then I had to rename and rebuild it.
5. **Steps are added at the end and need reordering with arrows.** Both the Score add and the Set-to-0 step landed after "Pass the turn", so I moved them up or down. There is no drag handle I noticed. Plus, the "2 to sort out" / "1 to sort out" count appeared during the build and I did not open it, so I cannot say what it was.

## Scripting mistakes (not app problems)

- Ambiguous "Add" locator (two buttons matched); fixed by scoping to the dialog.
- "Each player" in the Value dialog not matched by role; matched by text.
- "+ Move" and "A button" not matched by role name; matched by text, then by coordinates.
- Wrong Playwright API name (getByDisplayValue); fixed with an input selector.
- A loop variable named `log` clashed with a name the driver already used; renamed.
- A stray click on "Score ›" while opening a step menu.
- Scroll attempts on the rules list before the mouse was over the content.

Every one of these is my own scripting error. None counts as an app problem or as a build step.
