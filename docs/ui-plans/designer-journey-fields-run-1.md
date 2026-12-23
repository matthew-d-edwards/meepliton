# Worker-placement designer journey, run 1 (build steps)

Tester: AI agent playing a first-time designer who cannot code (cw34). Ran the Workshop through a headless browser.
Account: matt@dev.local. Game name: "Three Fields M". Start from: "Blank".
Game id: 7cf571ea-d24a-441d-ae20-8df50d2e968d (URL /designer/7cf571ea-d24a-441d-ae20-8df50d2e968d)
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw34/keep/ (001 to 046, in order)
Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw34/steps.log
Driver: /tmp/claude-0/s/893675177782/scratchpad/cw34/driver.mjs

Counting note: "build steps" below are my own count of the clicks and typed fields that touched the designer after sign-in and the first open of /designer. Counts are approximate (within about 5).

## Outcome

| Item | Status |
|---|---|
| 1. 2 or 3 players | Done. Min 2 and Max 3 set in the New game dialog, Game tab shows Min 2 / Max 3. |
| 2. Three spots, one worker each | Done with a snag. Forest, Quarry, Market are Areas, Nobody — shared, Limit 1. Forest lost its limit once (see Steps 25–36). |
| 3. Wood, Stone, Score per player, start at 0 | Done. Three Values, Each player, starts 0. Stone and Score needed their accidental 0-10 cap removed. |
| 2 workers per player, starting in front of them | Partly. Pieces "Worker", each player gets 2. Start options offer only "off the table", so they begin in Supply inside each player's panel ("Supply (2)"), not as a visible spot in front. |
| 4. Place a worker, reward (Forest +2 Wood, Quarry +2 Stone, Market trade) | NOT built. The move form cannot express "from their Supply to Forest". No reward rules written. |
| 5. Skip turn; round ends when no one can place; workers return; new round | NOT built. |
| 6. 4 rounds, round counter, highest Score wins | NOT built. GAME END has no rule ("No way to win yet" still open). |
| 7. Play one whole game to "Game over" | NOT done. Try it shows "No moves yet" with Player 1 "Your turn". Nothing was announced. The game was not playable because no move exists. |

Total build steps: about 75 (clicks and typed fields), of which about 22 were wrong turns or repair work. Breakdown in the Steps section.
What the played game announced: nothing (no game was played). Try it only showed "No moves yet".

## Steps, in the order I did them

Setup, not counted: sign-in page, typed Email and Password (MattPass1), SIGN IN, then opened /designer.

### Item 1 and game creation
1. Designer list: clicked "NEW GAME". Why: the obvious primary button. Result: dialog "New game" with Name, Start from (Blank), Players 2–4, CANCEL / CREATE. Right route.
2. Typed Name "Three Fields M". Right route.
3. Players field: changed the second box from 4 to 3 (2 – 3). Why: the spec says 2 or 3 players. Right route.
4. Left "Start from" on Blank. Right route (the default).
5. Clicked "CREATE". Result: editor opened on the Game section (Name, Min players 2, Max players 3, Description, Teams "No teams" / "By seat (1, 3 vs 2, 4)"). Right route.
- Subtotal item 1 and creation: 5 build steps, 0 wrong turns.

### Header "2 to sort out"
6. Clicked "○ 2 to sort out". Why: the spec said to open it when it shows something. Result: RULES list: "Play · No moves yet" (Show, Add a move) and "Game end · No way to win yet" (Show, Add an end rule). Right route, read-only.

### Item 2: spots (Areas)
7. Left nav "Board & pieces". Result: palette TABLE PARTS (Title, Turn, Players, You, Log, Actions already on; Clock, Scoreboard, Button, Text, Picture, Tabs) and GAME THINGS (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value). Why: Area sounded like a spot. Right route.
8. Clicked palette "Area". Dialog "Area": Whose [Each player (default) | Nobody — shared], Seen by [Everyone (default) | Only them], Cancel, Add. I chose Nobody — shared, then Add. Right route. Note: my first attempt used role=dialog and failed. That was a scripting error, not counted as a step.
9. Right panel opened on "Player area" (Whose: Nobody — shared; Layout: Pile / Row / Fan). Typed Label "Forest". Right route.
10. In HOLDS, clicked the text "Limit" first (wrong turn: the text does not toggle; only the switch does). Wasted 1.
11. Clicked the Limit switch at the right: On. Fits showed 5. Right route.
12. Clicked "−" four times: Fits 1. Right route.
- Forest subtotal: 6 steps, 1 wrong turn.

13. Palette "Area" -> Nobody — shared -> Add. Renamed Label "Quarry". Limit On, "−" x4 -> 1. Right route, 8 steps. (The new area overlaps the Forest on the table; I did not tidy the layout.)
14. Palette "Area" -> Nobody — shared -> Add. Renamed "Market". Limit On, "−" x4 -> 1. Right route, 8 steps.
- Spots initially complete: 22 steps, 1 wrong turn. At this point the editor header shows "Saved", no problems.

### Item 3: numbers (Values)
15. Palette "Value". Dialog "Value": Name, Whose [Each player | Nobody — shared], Starts at 0, Cancel, Add. Typed Name "Wood", chose Each player, Add. Right route (a click on the text "Each player" timed out; the radio button worked. Scripting error).
16. Right panel for Wood: "+ Add a value" under EACH PLAYER. Clicked it: menu "Add a value" with Find, One of some choices, Yes or no, A number with limits, Text, A player, A piece. Why: I needed a second number. I picked "A number with limits" thinking it meant a plain number. Result: a new value named "Level" appeared on You with "Level: 0". Wrong turn (this kind carries a 0–10 cap with "Stop at the limits").
17. Renamed "Level" to "Stone" (Name box). Right route after the wrong turn.
18. "+ Add a value" -> "A number with limits" -> renamed to "Score". Result: Score had Smallest 0, Largest 10. Wrong turn (cap).
19. Cleared the Largest box on Stone and on Score (set to "No limit"). Repair, 2 steps. Also 2 wrong turns in total for Values (16, 18).
- Values subtotal: about 9 steps, 2 wrong turns (the cap) + 2 repairs.

### Item 2 (workers): Pieces
20. Palette "Pieces". Dialog "Pieces": Name, Whose [Each player (selected) | Nobody — shared], How many (1), Start [select: only "off the table"], "✓ 1 piece for each player, off the table, in Supply", Cancel, Add. Typed Name "Worker", set How many to 2 (text updated to "2 Workers for each player, off the table, in Supply"), clicked Add. Result: toast "Added Worker. · Also: 2 Workers for each player, off the table, in Supply". Then the header showed "▲ 3 to sort out" and a banner "▲ Showing the last working version. Uses “area”, which no longer exists · Area limit". Right route for the piece itself; the breakage came with it.
- Workers subtotal: 4 steps, 0 wrong turns on purpose; the breakage below.

### The break and my repair (wrong turns)
21. Clicked "▲ 3 to sort out". Result: RULES "✖ Problem: Area limit · Uses “area”, which no longer exists" (Show), plus the two "to do" items.
22. Clicked "Show" on that problem. Result: Rules page, card "▾ Area limit — Says no: Forest is full." with If: how many are in [the area] is at least 1 (only those that match a test) and "a list I write out ... includes the move that was done", Refuse with "Forest is full." This card was created automatically by my Forest Limit switch, not by me.
23. Clicked the "the area" dropdown. Title "First thing to compare: list". Options: all players, the other players, the players in turn order, Quarry, Market, Supply · Worker ×2 each, the current player's supply · Worker ×2 each, a list…, Work it out ›, New place…. FOREST IS NOT IN THE LIST. Pressed Escape.
24. Went back to Board & pieces. The banner "Showing the last working version" stayed and the table would not select Forest (click at Forest did nothing). Wrong turn; the board looked read-only.
25. Rules page: clicked the trash icon on the "Area limit" card. Why: it referenced a missing area and was the only broken rule. Result: banner gone, header "○ 2 to sort out", "✓ Saved". The new card "Area2 limit — Says no: Quarry is full." and "Area3 limit — Says no: Market is full." remained. Forest had no limit any more. Repair (1 step, but it removed my Forest limit).
26. Back to Board & pieces. Result: Forest was no longer drawn on the table. I did not find out why; the 400 error had come with the piece add. Wrong turn.
27. Palette "Area" -> Nobody — shared -> Add -> Label "Forest" (re-created). Right route, 4 steps. Limit On, "−" x4 -> 1. Right route, 5 steps. Rules now show "▾ Area limit — Says no: Forest is full." again.
- Break and repair subtotal: about 16 steps, 5 wrong turns or repairs.

### Item 4: the move
28. Rules: "+ Move" button (Playwright's regex failed; I clicked it by its text). Menu "What can players do?" with Find and presets: Draw from Quarry · draw, hit, take, deal, top, move; Move a piece from Quarry to…; Draw from Market; Move a piece from Market to…; Draw from Forest; Move a piece from Forest to…; groups "Game ›" (8, 7, 8). Why: I wanted a placing action. No entry says "place". Wrong turn (no clear item).
29. Find "supply" -> "Nothing found". Wrong turn (I searched my own word).
30. Find "move a piece" -> three Forest/Market/Quarry "Move a piece from…" presets. Picked "Move a piece from Forest to…" to see the form.
31. The dialog "Add a move": "Let players move a worker?" Move a worker from [Forest ▾] to [their Supply ▾]; Which card [the top one | one they choose | all]; Name [field]; then their turn [ends | goes on]; [Yes] [No]. Dropdown check: "from" options [Quarry, Market, Forest]; "to" options [their Supply, Quarry, Market]. So the form cannot take a worker FROM supply TO a spot, which is the placement I need. Wrong route, no move saved.
32. Pressed Escape, then Cancel. No move saved. Wrong turns: 3 (steps 28, 29, 31).
- Move subtotal: about 6 steps, 3 wrong turns, 0 moves kept.

### Not done (time)
- Forest/Quarry/Market rewards (+2 Wood, +2 Stone, trade).
- Round skip, round end, workers returned, round counter.
- Game end at 4 rounds with highest Score winning. GAME END list still open.
- Did not play to "Game over".

### Try it
33. Clicked "Try it" in the header. Result: "No moves yet". Seat Player 1, Players 2, "Your turn" on the Play tile. Supply (2) for each player shows c1 c2 and c3 c4. Right, but nothing to play.

Subtotals:
- Right-route build steps (spots, values, workers, creation, sort-out read): about 52.
- Wasted or repair steps (wrong turns, Forest break, move attempts): about 23.
- Items with no result (moves, rounds, end): 0 steps kept.

## Prompts the tool showed me

1. "New game" dialog: Name (textbox), Start from (Blank), Players [2] – [4], buttons CANCEL / CREATE. I set Name "Three Fields M" and max 3. Not unclear. I did not get asked about rounds, turns or win conditions.
2. "Area" dialog: Whose [Each player | Nobody — shared], Seen by [Everyone | Only them], Cancel, Add. I chose Nobody — shared (spots are shared), Everyone (default). Not unclear; no question asked about how many fit (I set Limit later).
3. Area panel: Whose [Nobody — shared | Each player], "… is seen by" [Everyone | Top only | Nobody], "Who sees how many" [Everyone | Nobody], Layout [Pile | Row | Fan], HOLDS: Limit [Off/On], Fits. Limit: "Limit how many fit" toast. Unclear: no word on what "Fits" means beyond a number.
4. "Value" dialog: Name, Whose [Each player | Nobody — shared], Starts at 0, Cancel, Add. I chose Each player and 0.
5. "Add a value" menu: Find, One of some choices, Yes or no, A number with limits, Text, A player, A piece. Unclear: "A number" is not listed, and "A number with limits" sets a 0–10 cap I did not ask for.
6. "Pieces" dialog: Name, Whose [Each player | Nobody — shared], How many, Start [off the table], "✓ 1 piece for each player, off the table, in Supply". I set Worker, 2. Unclear: no option to start on a spot or in front of a player.
7. "What can players do?" menu and "Add a move" dialog: "Let players move a worker?" Move a worker from [Forest] to [their Supply]; Which card [the top one | one they choose | all]; Name; then their turn [ends | goes on]; [Yes] [No]. I did not answer it for a placement (no suitable source). Expected a question such as "Place a worker from supply onto a spot?" Not asked.

Question I expected but was not asked: how many rounds; how the round ends; what a Score is worth at the end; who wins.

## The played game

Not played. Try it (step 33) shows "No moves yet", Player 1 "Your turn", Players 2, Supply (2) for each player. No game-over, no winner, no round counter. Nothing was announced (no moves). First round: not played, so workers-back and round-number checks could not be done.

## Where I had to write a rule myself

- Forest / Quarry / Market spot limits: set with the Limit switch and Fits. The tool wrote the refusal rules itself ("Says no: X is full.").
- Forest rewards and Market trade: not written. The rules editor offers "+ Move" and "Add a move"; the form I found only moves a worker from a spot to supply or another spot.
- Round end, round counter, Game end: not written. GAME END still has "+ Add an end rule" open.
- The rule I wanted (their Supply -> Forest, then "their turn ends") is not in the form. "to" options: their Supply, Quarry, Market. "from" options: Quarry, Market, Forest.

Stuck at: the move form. Nothing I could pick expressed "place a worker from my supply onto a spot".

## Words and ideas I had to work out

- "Area" vs "Value" vs "Pieces": Area = a spot on the table; Value = a number; Pieces = a token (worker). I guessed from the palette labels.
- "Whose: Nobody — shared" vs "Each player": shared spot vs per-player number/piece.
- "Limit" / "Fits": how many pieces a spot holds.
- "Supply": where pieces wait off the table (I did not know it was a place the form uses).
- "Stop at the limits" and "Steps of": not needed, but they appeared on the value cards.
- "Changes in play" for a piece, "Take-backs and end turn" rule: appeared automatically; I did not know what they do.
- "▲ 3 to sort out": a list of problems and to-dos. It is the main status signal.

## Things the tool did that I did not ask for

1. The Limit switch on each Area created a refusal rule ("Area limit / Area2 limit / Area3 limit — Says no: X is full.") in Rules, with an If block I did not write.
2. Adding the Pieces made the editor show "Showing the last working version" with a broken rule. The Forest had been removed from the rule place list, and the board stopped responding to clicks on Forest.
3. "A number with limits" set Smallest 0 and Largest 10 (with "Stop at the limits" unchecked) on Stone and Score.
4. A "Take-backs and end turn" rule appeared in Rules without me adding it.
5. The Value palette item put Wood on "You (Player 1)" immediately. The Value's right panel header says "Wood" even while I was editing Score.
6. Pieces: "Each player gets 2 in Supply (each player)" was set automatically; the workers show inside each player's panel as "Supply (2)".
7. The header switched from "Saved" to "Unsaved" and back during value edits; sometimes a Save button appeared.

## Things I wanted that I could not find

1. A "place a worker from my supply onto a spot" move. The move form has no such source.
2. A way to start pieces "in front of" a player or on a spot. Start only offered "off the table".
3. A plain number value with no cap, named from the Value dialog's own kind list. Only "A number with limits" and "A number" (which was the default for Wood).
4. A way to tidy the table so the spots do not overlap. I used Tidy only in my head; Quarry overlapped Forest in the first build.
5. A clear "round" concept: round counter, round-end trigger, workers returned. I could not find these in the list of presets.
6. A visible explanation of what "Fits", "Steps of", "Changes in play" and "Take-backs" mean.

## The 5 worst problems for building

1. No placement move. The "Add a move" form moves a worker from a spot to supply or another spot, never from supply to a spot. Blocks items 4–7. Source: move dialog select options.
2. A Limit switch silently creates a rule, and deleting it breaks the Forest. After adding the Pieces, the editor showed "Showing the last working version", Forest vanished from the rule's place list and from the table, and I could not select Forest. I recovered by deleting the broken rule and re-adding the Area. I could not find out why the save returned 400.
3. "A number with limits" quietly caps values at 0–10 (with "Stop at the limits" off). I only found out by reading the card.
4. Pieces can only start "off the table" (in Supply). The spec asks for "in front of them". Nothing in the Pieces dialog offers a spot.
5. No round concept in the presets; GAME END and round/turn flow cannot be written without a placement move, so the game cannot be finished or played. Item 7 is blocked by 1.

Smaller: the right panel header shows the first value's name ("Wood") while editing another value; the "Limit" text does not toggle, only the switch does.

## Scripting mistakes (not app problems)

- Used getByRole('dialog') on the Area dialog and the Add button; it found radios as buttons and timed out (twice).
- getByText('Nobody — shared') matched two elements (panel and dialog) — fixed with the dialog scope.
- getByRole('button', {name: /\+ Move/}) timed out; used a DOM click by text instead.
- getByRole('button', {name:'Each player'}) failed: these are radio buttons.
- A page.evaluate referenced an undefined variable once; fixed.
- A Board click on "Board" failed because the sidebar item is a link "Board & pieces"; used the text.
- Not counted as steps: the sign-in and the first /designer load.
