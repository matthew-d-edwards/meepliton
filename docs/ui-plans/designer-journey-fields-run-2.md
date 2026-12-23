# Worker-placement designer journey, run 2 (build steps)

- **Tester:** an AI agent (Claude Haiku 5.5) playing a first-time designer who cannot code. Driven with Playwright, headless Chromium, viewport 1400x900, one page kept open. No source code, docs, JSON view, typed formulas or "Rule text" were opened.
- **Account:** jan@dev.local (test account on localhost).
- **Game:** "Three Fields J2", started from Blank. Game id `963b358f-ba46-4419-afc2-e41b81cb2b24`. Players set to min 2, max 3 (the New game dialog defaulted to 2–4).
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw35/keep/` (numbered 001 to 071). My step log is `/tmp/claude-0/s/893675177782/scratchpad/cw35/steps.log`.

## Outcome

| Item | Result |
|---|---|
| 1. 2–3 players | Done. Min 2 / Max 3 in the Game tab. |
| 2. Two workers each, in front of each player | Done in one step (Pieces: How many 2, Start "in front of each player"). |
| 3. Three shared spots, one worker each | Done. Forest, Quarry, Market are each "Nobody — shared" areas with Limit On, Fits 1. |
| 4. Wood, Stone, Score per player, start 0 | Done. Four Value items (Wood, Stone, Score per player; Round for the whole game). |
| 5. Place one worker, reward, turn passes | Done. Forest +2 Wood, Quarry +2 Stone, Market −2 Wood, −2 Stone, +3 Score with an automatic "only with at least 2" gate per resource. |
| 6. No placement → skipped; nobody can place → round ends, workers back, new round | Done via "Nobody can do anything" → "A new round starts" (Pieces go back to Workers ✓, Round goes up by 1 ✓). The skip itself is only visible as the automatic round end. |
| 7. Game ends after 4 rounds, round number shown | Done with "Ends after round 4". The round number is shown, but as two Round displays that disagree (see problems). |
| 8. Highest Score wins | Done: "Winner: Most" (Most Score wins). |
| 9. Play one whole game, 2 players, to Game over | Done. Game over after round 4. |

Parts only: round number display (duplicated, top one stays at "Round: 1"); the Market gate is invisible (Market just disappears); no explicit turn-skip message.
Skipped: nothing.

**Build totals (clicks + typed fields, excluding sign-in and play): 83 steps, of which 5 were wrong turns or rework.** (Sign-in: 3 steps. Play: 17 steps.) My own scripting slips are not counted; they are listed at the end.

**What the played game announced:** "Game over. Winner: Player 1", with the score list "1. Player 1 6 Winner / 2. Player 2 3". The final numbers match the rules (Player 1 Wood 0 / Stone 0 / Score 6; Player 2 Wood 2 / Stone 2 / Score 3), so the announcement is right.

## Steps, in the order I did them

Numbering is my own; "right" means on the route to the design. Wrong turns are marked ✗.

### Sign-in and game creation (not counted as build)
1. Typed Email `jan@dev.local`, Password `JanPass1`; clicked "SIGN IN". Right.
2. Designer list: clicked "NEW GAME" (did not open any existing game). Right.
3. New game dialog: typed Name "Three Fields J2"; "Start from" left at "Blank"; last Players field changed from 4 to 3. Right.
4. Clicked "CREATE". Landed in the editor, "✓ Saved", header "○ 2 to sort out". Right.

### Opening the sort-out list (1 step)
5. Clicked "○ 2 to sort out": panel "RULES" lists "Play · No moves yet" (Show / Add a move) and "Game end · No way to win yet" (Show / Add an end rule), footer "Fix problems first". Right.

### Board & pieces: spots (Forest, Quarry, Market): 9 + 9 + 9 = 27 steps, 0 wrong turns
6. Clicked "Board & pieces" in the left nav. Right.
7. Clicked palette "Area". Dialog: Whose [Each player (default) | Nobody — shared]; Seen by [Everyone | Only them]. Right.
8. Forest: picked "Nobody — shared". Right. Dialog grew a "Name" field.
9. Forest: clicked dialog "Add". Area appeared as "Player area", Row layout, side panel open (Label, HOLDS Limit Off).
10. Forest: side panel Label → "Forest". Right.
11. Forest: HOLDS > Limit → On (default "Fits" 5). Right.
12. Forest: "−" four times → "Fits 1". Right. (Minus is not a button element; I clicked its position.)
13. Quarry: palette "Area" again. Dialog reset to "Each player" (it does not remember "Nobody — shared"). Friction, not a wrong turn.
14. Quarry: picked "Nobody — shared". The dialog then showed a Name field.
15. Quarry: typed Name "Quarry" in the dialog; clicked "Add". Right.
16. Quarry: Limit → On; "−" four times → "Fits 1". Right.
17. Market: palette "Area"; picked "Nobody — shared"; typed Name "Market" in the dialog; "Add". Right.
18. Market: Limit → On; "−" four times → "Fits 1". Right.
Subtotal Spots: 27 steps (9+9+9), wrong turns 0.

### Pieces (Workers): 5 steps, 0 wrong turns
19. Palette "Pieces". Dialog: Name; Whose [Each player | Nobody — shared]; How many 1; Start [off the table | in front of each player]; summary "✓ 1 piece for each player, off the table, in Supply". Right.
20. Name "Worker". Right.
21. How many → 2. Right.
22. Start → "in front of each player" (select). Summary "✓ 2 Workers for each player, in front of them, in Workers". Right.
23. Clicked "Add". Toast: "Added Worker. · Also: 2 Workers for each player, in front of them, in Workers". The side panel opened with "Each player gets 2 in Workers". Right.

### Values (Wood, Stone, Score, Round): 17 steps, 0 wrong turns
24. Palette "Value" → dialog: Name; Whose [Each player | Nobody — shared], "Nobody — shared" looked pre-highlighted (unclear why). Right.
25. Whose → "Each player"; Name "Wood"; left "Starts at" 0; "Add". Right. "Wood: 0" now shows on Player 1's card.
26–28. Same for "Stone" and "Score" (palette, Each player, Name, Add). Right. Player 1's card: "Wood: 0 · Stone: 0 · Score: 0".
29–33. "Round": palette "Value"; Whose "Nobody — shared"; Name "Round"; "Starts at" changed 0 → 1; "Add". Right. Side panel reads Whose "Game".

### Rules: the move ("Place worker"): 21 steps, 3 corrections
34. Left nav "Rules". The page already had auto-created rules: "Area limit — Says no: Forest is full." (and Quarry, Market), "Take-backs and end turn", "Wood/Stone/Score — each player", "Round — whole game". Right.
35. Clicked "+ Move" under TURN. Popup "What can players do?" with templates. Right.
36. Chose "Move a worker from their Workers to… · draw, hit, take, deal, top, move, place, put". Right.
37. Dialog "Add a move": "Move a worker from [their Workers] to [Forest]". Right.
38. Ticked "or" checkbox "Quarry". Right. (A second click on the label toggled it on.)
39. Ticked "Market". Right. Dialog then showed "When it arrives: On Forest / On Quarry / On Market", each with "+ add".
40. "On Forest" "+ add" → row Wood "1". Right.
41. Forest amount → 2 (select all, type, Tab). Summary "✓ On Forest: Wood +2". Right.
42. "On Quarry" "+ add" → row defaults to Wood 1. ✗ Wrong default: needed Stone.
43. Quarry row dropdown → Stone. ✗ Rework.
44. Quarry amount → 2. Summary "✓ On Quarry: Stone +2". Right.
45. "On Market" "+ add" → row Wood 1. Right (default fine here).
46. Market Wood amount → −2. The app added a checkbox "only with at least 2 Wood" (ticked). Right.
47. Market second "+ add" → row defaults to Wood 1. ✗ Rework.
48. Second row dropdown → Stone; amount −2. App added "only with at least 2 Stone" (ticked). Right.
49. Market third "+ add" → row defaults to Wood 1 ✗ (needs scroll inside dialog; the wheel did not scroll it, so I scrolled the button into view). I count the default as the rework.
50. Third row dropdown → Score; amount 3. Summary: "On Market: Score +3". Right.
51. Name → "Place worker". Right.
52. Clicked "Yes" (unlabelled button; "Yes" highlighted). Toast: "Added Place worker. Also: On Forest: Wood +2 · On Quarry: Stone +2 · On Market: Wood -2, only with at least 2 Wood · On Market: Stone -2, only with at least 2 Stone · On Market: Score +3." Right.

### End rule: 6 steps, 2 wrong turns
53. Clicked "+" beside GAME END. Picker "Game end": Forest›, Quarry›, Market›, Workers›, Wood›, Stone›, Score›, Game›. Right.
54. Clicked "Game ›" → "Nobody can do anything", "After 20 turns". ✗ Exploring; "After 20 turns" is the wrong rule (turns vary with player count). Not chosen.
55. Typed "round" in Find → "Nothing found". ✗ Exploring.
56. Clicked "A new round starts" in the "When nobody can do anything" dialog (it appears in the Game end rule card). Options appeared: ✓ "Pieces go back to Workers", ✓ "Round goes up by 1", "Ends after round" [3], "Who wins at the end?" [Everyone who beats the game's total | Most Score | No winner], ✓ "a tie shares the win", "Choose the winner later". Right.
57. "Ends after round": changed 3 → 4. Right. (Default 3 would have ended after round 3.)
58. Clicked "Most Score". Rule card: "Nobody can do anything: a new round, ends after round 4", "Winner: Most". Right.
(An accidental rule came first: a click meant to close the picker landed on "Nobody can do anything" and created the rule above. That was a click-coordinate slip on my side, not counted; the rule I got was the one I needed.)

### Try it (play): 17 steps
59. Clicked "Try it". Seat "Player 1", Players 2.
60. Clicked a Worker card → prompt "Place worker: Worker" with [Forest] [Quarry] [Cancel]. Market hidden (Player 1 had 0 Wood and 0 Stone). Right.
61. Chose "Forest" → log "Player 1 moves a worker to Forest."; Player 1 Wood 2; view switched to Player 2.
62. Round 1, Player 2: I clicked a Worker card expecting a prompt. ✗ My expectation: the app auto-placed it on Quarry (only legal spot) with no prompt. Log "Player 2 moves a worker to Quarry. Round 2." Nobody could place, so the round ended: workers returned (2 each), counter 2.
63. Round 2, Player 1: clicked worker → [Forest] [Quarry] [Cancel]. Chose "Quarry" → Stone 2.
64. Round 2, Player 2: clicked worker → auto-placed on Forest (only option). Wood 2.
65. Round 2, Player 1: clicked worker → auto-placed on Market (now legal: Wood 2 + Stone 2). Log "Player 1 moves a worker to Market. Round 3." Numbers: Player 1 Wood 0 / Stone 0 / Score 3; Player 2 Wood 2 / Stone 2 / Score 0.
66. Round 3, Player 2: clicked worker → [Forest] [Quarry] [Market] [Cancel]. Chose "Market" → Player 2 Score 3, Wood 0, Stone 0.
67. Round 3, Player 1: clicked worker → [Forest] [Quarry] [Cancel]. Chose "Forest" → Wood 2.
68. Round 3, Player 2: clicked worker → auto-placed on Quarry. "Round 4." (Stone 2.)
69. Round 4, Player 1: clicked worker → [Forest] [Quarry] [Cancel]. Chose "Quarry" → Stone 2.
70. Round 4, Player 2: clicked worker → auto-placed on Forest (Wood 2).
71. Round 4, Player 1: clicked worker → auto-placed on Market. Log "Player 1 moves a worker to Market. / Nobody can do anything." → "Game over. Winner: Player 1".

Subtotals: Build steps 83 (right route 78; wrong or rework 5). Play 17.

Route by item (build only):
- Spots (Forest, Quarry, Market): 27 steps, 0 wrong.
- Pieces: 5 steps, 0 wrong.
- Values (Wood, Stone, Score, Round): 17 steps, 0 wrong.
- Rules move: 21 steps, 3 wrong (default corrections).
- End rule: 6 steps, 2 wrong (explorations).
- Navigation and setup (Create 4, sort-out 1, Board nav 1, Rules nav 1, Try it 1): 8 steps, 0 wrong.
- Total: 27 + 5 + 17 + 21 + 6 + 8 = 84? → Recount: Spots 27, Pieces 5, Values 17, Rules 21 (incl. nav), End rule 6, navigation/create 8 minus the Rules nav I included in 21 gives 7 → 27+5+17+21+6+7 = 83. ✓ 83 total, 5 wrong.

## Prompts the tool showed me

- **New game:** "New game / Name / Start from [Blank, Hedgerows, Brownout, … Checkers] / Players [2] – [4] / CANCEL / CREATE". I set Name, kept Blank, changed max to 3. Nothing unclear.
- **Sort-out list:** "RULES · ○ Play · No moves yet [Show] [Add a move] · ○ Game end · No way to win yet [Show] [Add an end rule] · Fix problems first". Clear enough.
- **Area:** "Area / Whose: Each player (default) | Nobody — shared / Seen by: Everyone | Only them / Cancel | Add". After "Nobody — shared" the dialog grew a "Name" field and "Seen by" became "Everyone | Nobody" (a change in the layout that moved the buttons). Unclear: why "Each player" is the default and why it resets every time.
- **Pieces:** "Pieces / Name / Whose: Each player | Nobody — shared / How many [1] / Start: off the table | in front of each player / ✓ 1 piece for each player, off the table, in Supply". Clear, and the summary line explains the result well.
- **Value:** "Value / Name / Whose: Each player | Nobody — shared / Starts at [0]". "Nobody — shared" looked pre-highlighted. Unclear whether that means "shared" (game-wide) or the default.
- **Add a move:** "Let players move a worker? / Move a worker from [Forest | Quarry | Market | their Workers] to [A new shared row | Forest | Quarry | Market] / or [Quarry] [Market] / When it arrives: On Forest [+ add] … / Name / then their turn [ends | goes on] / [Yes] [No]". The bottom "Yes / No" has no label, so it is not clear what it confirms. The summary lines ("✓ On Forest: Wood +2") are the most useful part.
- **When nobody can do anything** (opened from "Choose who wins" / the Game end rule): "Then [The game ends | A new round starts] / Who wins at the end? [Fewest Score wins | Most Score wins | No winner] / ✓ a tie shares the win / Choose the winner later". Note: the first time I saw it, "Fewest Score wins" looked selected (highlighted by default). Risky.
- **Round options (after "A new round starts"):** "✓ Pieces go back to Workers / ✓ Round goes up by 1 / Ends after round [3] / Who wins at the end? [Everyone who beats the game's total | Most Score | No winner] / ✓ a tie shares the win / Choose the winner later". This is the only place a round-based end is set. I was not asked for a number of rounds; the default 3 would have been wrong.
- **Try it:** "Place worker: choose a card" → "Place worker: Worker [Forest] [Quarry] [Cancel]". Market is simply not listed when a player lacks resources; there is no message.
- **Game over:** "Game over. Winner: Player 1 [Same cards again] [New shuffle] [Step back]".
- **Expected but not asked:** whether a player can pass voluntarily; how the two round displays relate; what the unlabelled Yes/No does; whether the game should say why Market is missing.

## The played game

Full game, Player 1 seat first, 2 players.

| Round | Turn | Who placed | Where | Numbers after (P1 W/S/Score · P2 W/S/Score) | Correct? |
|---|---|---|---|---|---|
| 1 | 1 | Player 1 | Forest | 2/0/0 · 0/0/0 | Yes |
| 1 | 2 | Player 2 (auto) | Quarry | 2/0/0 · 0/2/0 | Yes. Nobody could place → round ends |
| 2 (workers back, counter 2) | 3 | Player 1 | Quarry | 2/2/0 · 0/2/0 | Yes |
| 2 | 4 | Player 2 (auto) | Forest | 2/2/0 · 2/2/0 | Yes |
| 2 | 5 | Player 1 (auto) | Market | 0/0/3 · 2/2/0 | Yes. Round ends (Market full, nobody can place) |
| 3 (workers back, counter 3) | 6 | Player 2 | Market | 0/0/3 · 0/0/3 | Yes |
| 3 | 7 | Player 1 | Forest | 2/0/3 · 0/0/3 | Yes |
| 3 | 8 | Player 2 (auto) | Quarry | 2/0/3 · 0/2/3 | Yes. Round ends |
| 4 (workers back, counter 4) | 9 | Player 1 | Quarry | 2/2/3 · 0/2/3 | Yes |
| 4 | 10 | Player 2 (auto) | Forest | 2/2/3 · 2/2/3 | Yes |
| 4 | 11 | Player 1 (auto) | Market | 0/0/6 · 2/2/3 | Yes. "Nobody can do anything." → Game over |

- Workers came back and the round number went up at each round end (1→2→3→4). ✓
- Market without enough resources: Market was not offered to Player 1 at Round 1 (0 Wood, 0 Stone) or in Round 3 (0 Wood, 0 Stone). The options were only Forest, Quarry, Cancel. **I could not make a "not enough resources" attempt, because the option is hidden. The game says nothing.**
- Final: Player 1 Wood 0 / Stone 0 / Score 6 (winner). Player 2 Wood 2 / Stone 2 / Score 3.
- Announced: "Game over. Winner: Player 1" and "1. Player 1 6 Winner, 2. Player 2 3". Correct.

## Where I had to write a rule myself

- Each spot's reward (Forest, Quarry, Market) and the Market cost. Two rows of the Market cost each needed a dropdown and an amount.
- The round-end and game-end behaviour: I set "Ends after round" to 4 and "Most Score". No other rule text was needed, but I had to find this dialog myself, and it sits under "Nobody can do anything".
- The move name "Place worker" and the "ends" choice for the turn (I left "ends", the default).
- I did not write any condition by hand: the Market gate came from the app.

## Words and ideas I had to work out

- "Area" = a spot on the table. Not obvious that it means a space pieces sit on.
- "Whose": "Each player" vs "Nobody — shared" vs "Game" (in the side panel). Three names for two ideas.
- "Limit" / "Fits": one worker per spot.
- "Start: in front of each player" for pieces.
- "Starts at" for values.
- "Nobody can do anything" is the round end (and game end). I did not expect the round end to live under a game-end rule card.
- "Ends after round" (not "rounds" or "game length").
- "Yes / No" with no label.
- "then their turn ends / goes on".
- "Winner: Most" and "Choose who wins".
- "A tie shares the win".
- "Take-backs and end turn" (auto-created; I did not change it).

## Things the tool did that I did not ask for

- Auto-created rules on entering Rules: Area limits for Forest, Quarry and Market; "Take-backs and end turn"; "Winner: pick who wins"; value summaries.
- Each Area's "Nobody — shared" default reset to "Each player" every time.
- Pieces created a second thing: a "Worker" piece type plus a "Workers" area per player ("Also: 2 Workers…").
- The Market cost automatically got "only with at least 2 Wood" and "only with at least 2 Stone" checkboxes, ticked.
- "+ add" rows default to Wood 1 (every time), not to the last-used resource.
- "Round goes up by 1" and "Pieces go back to Workers" are pre-ticked.
- "Ends after round" defaults to 3.
- "a tie shares the win" is pre-ticked.
- Auto-placement when only one spot is legal: clicking a worker placed it with no prompt (four times).
- The seat switched automatically to the other player after each placement.
- The round-end and game-end happened without any button press.
- Board: a "Round: 1" display appeared next to the Quarry area and a second one lower down. These are the two Round displays that later disagreed.

## Things I wanted that I could not find

- A way to end the game after N rounds without the "Nobody can do anything" card (the Game end picker has no round option; "round" → "Nothing found"; the nearest option, "After 20 turns", is the wrong rule).
- A message in play when an option is missing ("Market needs 2 Wood and 2 Stone") or a greyed-out Market button.
- A label for the bottom Yes/No.
- A readable summary of the Market gate: the rule summary shows "…, and 4 more" and hides the detail.
- One Round display. I could not tell which one was real.
- A default that remembers "Nobody — shared" in the Area and Value dialogs.
- A way to avoid automatic placement when only one spot is legal, or at least a confirmation.
- A dialog that scrolls with the mouse wheel (the move dialog did not scroll on wheel; I scrolled a button into view).
- A "Rounds" choice in the "Game end" picker.

## The 5 worst problems for building

1. **The round-based end is hidden inside the "Nobody can do anything" dialog.** The Game end picker has no round option ("round" → "Nothing found"), and the nearest choice ("After 20 turns") is the wrong rule. I found the right one only by accident (a stray click created it).
2. **Dialog defaults that are wrong or risky.** "Ends after round" defaults to 3; "Fewest Score wins" looked selected in the first winner dialog; "+ add" rows default to Wood 1; the Area and Value dialogs reset to "Each player". Each of these needed a correction.
3. **Market is silently missing in play.** With too few resources the option just vanishes. There is no message, and the Market gate is not explained in the rule summary ("…and 4 more").
4. **The round counter disagrees with itself.** Two "Round" displays on the table: the top one stays at "Round: 1" while the bottom one goes 2, 3, 4. A designer cannot tell which one is the real round.
5. **Long, scrolling, unlabelled dialogs.** The "Add a move" dialog grows past the screen, the mouse wheel does not scroll it, and its bottom "Yes / No" has no label. Players placed automatically (no choice shown) also made the flow hard to predict.

## Scripting mistakes (not app problems; not counted as steps)

- Dialogs were not `role=dialog`: three timeouts before I used the `radio` role and the dialog's own Add button.
- "+ Move" is text, not a button role; one failed lookup.
- The "−" stepper is not a button; I clicked its screen position.
- Strict-mode error on "Add" (two buttons); fixed by scoping to the dialog.
- The Quarry "Add" click went to a wrong coordinate (no effect on the game).
- A stray click at (1050,700) after Escape landed on "Nobody can do anything" and created the end rule (kept and used).
- One script returned nothing, so a screenshot was lost; re-taken.
- The gravatar.com proxy block on sign-in is an avatar image, not an app problem.
