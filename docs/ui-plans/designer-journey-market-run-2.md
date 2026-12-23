# Market-row designer journey, run 2 (build steps)

- **Tester:** first-time designer, cannot code (subagent cw33, model Haiku 5.5). Did not read source, docs or earlier findings.
- **Account:** rick@dev.local, starting from "Blank". Other games not opened.
- **Game:** "Market Row R2", id `0552f795-a34f-4d1e-8aee-e7f526834dee`, URL `/designer/0552f795-a34f-4d1e-8aee-e7f526834dee`.
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw33/keep/` (numbered 001 to 059). My step log: `/tmp/claude-0/s/893675177782/scratchpad/cw33/steps.log`.
- **Timing:** started 04:18, build finished about 04:25, one whole 2-player game played by 04:28.

## Outcome

| Item | Result |
|---|---|
| 1. 2–4 players, 30 cards (1–10 × 3) | **Done** (4 steps, 0 wasted) |
| 2. Shuffle, 4 face-up at start, market max 4 | **Done** (8 steps, 1 wasted). Market limit is "Fits 4"; "Row is full" rule added automatically |
| 3. Take one card, refill from deck, pass turn | **Done** (8 steps, 2 wasted). Refill is automatic via the "Yes" line in the move dialog |
| 4. Per-player score on the table | **Done** with one caveat (7 steps, 3 wasted). Score is a "Value" per player. A stray "Best total not over: 21" cap appeared and I had to clear it |
| 5. Game ends when market empty; highest score wins | **Done** (3 steps, 0 wasted). End rule "Market is empty", winner "Highest total" |
| 6. Play one whole 2-player game to "Game over" | **Done**: 30 takes, "Game over. Winner: Player 2" |

- **Total build steps (clicks + typed fields, items 1–5):** 36, of which **6 wrong turns**. Setup (name, NEW GAME, CREATE) added 3 more.
- **What the played game announced:** "Game over. Winner: Player 2". Scoreboard: 1. Player 2 **83** (Winner), 2. Player 1 **82**. Log ends with "Market is empty." and "Draw pile: empty", "Market: empty". **Correct**: I added both collections by hand and got 83 and 82 (see "The played game").
- Header "to sort out" count: 2 at start, then 3 (after Deck), 2 (after Deal 4), 1 (after Take move), 2 (after Total of), 1 (after end rule), and none at the end. I opened it at the start (it listed "Play · No moves yet" and "Game end · No way to win yet").

## Steps, in the order I did them

Setup (not counted in items):
- S1. Signed in: typed Email and Password, clicked the single button. (My first try used exact name "SIGN IN", which failed; scripting.)
- S2. /designer: clicked **NEW GAME**. Why: the only obvious way to start.
- S3. Dialog "New game": typed Name "Market Row R2". Left **Start from: Blank** and **Players 2 – 4** as defaults. Clicked **CREATE**. Right route.
- S4. Header "2 to sort out" opened. Read-only.

### Item 1: deck of 30 number cards
1. Board & pieces → palette **Deck** (GAME THINGS). Why: a deck is what holds the cards. Result: dialog "Deck". Right.
2. Dialog: clicked **Numbers** under "The cards". Why: the other options are Standard 52 or own list. Result: shows "1 to 10" and "1 of each". Right.
3. Typed **of each = 3** (the spinbox next to "of each"). Why: 10 × 3 = 30. Right.
4. Left "Shuffled at the start" checked. Clicked **Add**. Result: toast "Added 30 cards. · Also: Shuffled at the start", "Draw pile (30)" on the table. Right.
- Subtotal: 4 right-route steps, 0 wasted. Players 2–4 needed no action (Game page already shows Min 2, Max 4).

### Item 2: market of 4 face up, max 4
5. Palette **Row** (no dialog; added straight to table, "Row: empty"). Right.
6. Clicked the words "Limit" in HOLDS. Why: I expected the label to toggle it. Result: nothing changed. **Wrong turn.**
7. Clicked the **Limit** switch. Result: On, with a "Fits" stepper at 5. Right.
8. Clicked **−** on "Fits" once. Result: 4 ("Change the limit"). Right.
9. Changed Label to **Market** (typed, Tab). Why: the brief calls it the market. Right, optional.
10. AT START **+** → menu "At start…" → **Deal 1 face up from Draw pile**. Right.
11. Prompt (see below): answered **No**. Right.
12. In the deal panel, typed **Deal = 4** in the count field. Result: "Market (4)", "Draw pile (26)". Right.
- Subtotal: 8 right-route steps, **1 wasted** (step 6).

### Item 3: take one card, refill, pass the turn
13. Palette **Row** again (second row). Result: "Row: empty" at bottom-left. Right (needed for a player collection).
14. Panel Whose → **Each player**. Result: "Row now belongs to each player"; "Collection: empty" in each player's box. Right.
15. Typed label **Collection**. Right, optional.
16. Clicked **PLAYERS CAN… +** on the Collection row. Why: I thought the take belonged to the row the card goes into. Result: menu had "Play a card from Collection", "Draw from Draw pile", "Move a card from Draw pile to…", "A button · Ends your turn", "A button · You are finished for this round". No take from Market. **Wrong turn.** Pressed Escape.
17. Clicked an empty part of the Market frame to select it. Right.
18. Market → **PLAYERS CAN… +** → **Move a card from Market to…**. Result: "Add a move" dialog (see prompts). Right.
19. Dialog: typed Name **Take a card**. Defaults kept: "one they choose", "ends", refill checked. Clicked **Yes** on "When a card leaves Market: filled back to 4 from Draw pile". Result: "Take a card — Move Card to your collection · Pass the turn to the next player". Right.
- Subtotal: 8 right-route steps (13–15, 17–19 plus the Market selection), **2 wasted** (16, and its Escape).

### Item 4: per-player score
20. Palette **Values** (TABLE PARTS). Why: I thought "Values" meant the score display. Result: an empty box at the bottom of the table. **Wrong turn.** Clicked the toast's **Undo**. (2 clicks wasted.)
21. Palette **Value** (GAME THINGS, "#"). Result: dialog "Value": Name / Whose (Each player | Nobody — shared) / Starts at 0. Right.
22. Typed Name **Score**. Right.
23. Whose → **Each player**. My first click used the role "button" and failed (scripting). Then clicked it. Right.
24. Clicked **Add**. Result: "Score: 0" in each player's box. Right.
25. Panel "Kind of value" → **A total of pieces in a place** (from the 10 options). Right.
26. Panel "Total of" → **value** (other choice: "How many pieces"). Why: the card numbers are the value. Right. In: Collection (set automatically).
27. Side effect: **"Best total not over" appeared with 21**. I did not type it. I cleared it later (step 33 below).
28. Clicked the "Score: 0" chip on the table. Result: it selected the "You" player area instead. **Wrong turn.**
29. Rules → VALUES → "Score — each player" expanded; cleared "Best total not over" (fill blank, Tab). Right (fix). After a reload it was still blank.
- Subtotal: 7 right-route steps (20 is wasted, not counted here), **3 wasted** (20 + Undo, 28), plus the 21 cap (step 27) which I had to fix.

### Item 5: game end and winner
30. Header **Add an end rule** → menu "Game end". Right.
31. Chose **Market · Market is empty**. Result: the page jumped to the **Rules** section with "GAME END: Market is empty, Place: Market". Right, but unexpected.
32. Rules → "Winner: pick who wins" → **Highest total** (first tried text match, failed; scripting). Result: "Winner: Highest total", with Total of "value", In "Collection", If tied "Share the win". Right.
- Subtotal: 3 right-route steps, 0 wasted.

### Item 6: play one whole 2-player game
33. Left nav **Try it**. Right.
34. Turned **Edit** on and off several times (see "Words and ideas"). The first click on a market card opened the "cards" piece settings instead of taking it. **Wrong turn** (1 click + 2 toggles).
35. Closed the panel, clicked the 7 in the market (629,735). Result: Player 1 score 7, Collection [7], market 2,8,8,10, Draw pile 25, turn passed. Right.
36. Player 2 clicked the 10. Result: P2 score 10, market 2,8,8,8, Draw pile 24. Right.
37. Player 1 clicked an 8. Result: P1 score 15 [7,8], market 2,8,8,10, Draw pile 23. Right.
38. Player 2 clicked the 2. Result: P2 score 12 [10,2], market 8,8,10,5, Draw pile 22. Right.
39. Took the first market card 26 more times (scripted loop). Result: "Game over. Winner: Player 2".
- Subtotal: 4 manual takes + 26 scripted takes, all right route. Edit toggling caused the one wrong turn.

## The played game

Four turns in detail (market before, card taken, refill, score after, right?):

| Turn | Player | Market before | Card taken | Refill from Draw pile | Draw pile | Score after | Right? |
|---|---|---|---|---|---|---|---|
| 1 | Player 1 | 2, 8, 8, 7 | 7 | 10 | 26 → 25 | P1 = 7 | Yes |
| 2 | Player 2 | 2, 8, 8, 10 | 10 | 8 | 25 → 24 | P2 = 10 | Yes |
| 3 | Player 1 | 2, 8, 8, 8 | 8 | 10 | 24 → 23 | P1 = 15 | Yes |
| 4 | Player 2 | 2, 8, 8, 10 | 2 | 5 | 23 → 22 | P2 = 12 | Yes |

Turn passed each time ("Now showing Player 2, whose turn it is" etc.). Market never held more than 4.

Final scores added by hand:
- Player 2 collection: 10, 2, 8, 5, 2, 9, 4, 10, 1, 6, 2, 9, 7, 4, 4 (15 cards). Sum = **83**. The game said 83.
- Player 1 collection: 7, 8, 8, 10, 1, 6, 1, 3, 5, 7, 3, 9, 6, 5, 3 (15 cards). Sum = **82**. The game said 82.
- Total 165 = 3 × (1+…+10). Counts per number check out (three of each). Both players ran out at 30 cards.

What the game announced: "Game over. Winner: Player 2"; "Market is empty."; "Draw pile: empty"; "Market: empty". All correct under "Highest total wins".

## Prompts the tool showed me

1. **New game dialog**: "New game · Name · Start from [Blank | Hedgerows | … | Checkers] · Players [2] – [4] · CANCEL · CREATE". Answered: name, Blank, 2–4 default. Clear.
2. **Deck dialog**: "The cards [Standard 52 | Numbers | Your own list] · [1] deck · Give cards a number [None | Number cards count their number | High card: 2 low … Ace high] · ✓ Shuffled at the start · Cancel / Add". Answered Numbers, 1 to 10, of each 3, shuffled. Unclear: "1 deck" vs "of each"; I assumed "of each" is copies of each number.
3. **Prompt after "Deal 1 face up from Draw pile"** (unexpected): "You added something that puts cards into Market — When everyone is finished for this round. Does Market play by itself after the players are finished? If yes: turn its cards face up, then keep drawing until its total is at least 17. [Cancel] [Yes] [No]". Answered **No** (a market is not a player). Unclear: why it asked a question about a row; I did not expect it at all, and the "17" is a rule I did not want.
4. **Add a move dialog** (after Move a card from Market to…): "Let players move a card? Move a card from [Market] to [their Collection] · Which card: [the top one] [one they choose] [all] · ☑ refill Market from Draw pile after each take · Name · then their turn [ends] [goes on] · ✓ When a card leaves Market: filled back to 4 from Draw pile [Yes] [No]". Answered: "one they choose", "ends", Name "Take a card", **Yes** to the refill line. Unclear: the bottom Yes/No asks to confirm a rule the checkbox above already sets; I was not sure whether No would remove the refill.
5. **Value dialog**: Name / Whose [Each player | Nobody — shared] / Starts at 0. Answered Score, Each player. Clear.
6. **Add an end rule** menu: "Game end: Draw pile · Draw pile is empty | Market · Market is empty | Collection · A player's Collection is empty | Collection · Every Collection is empty | Score · Score reaches 10 | Game · Nobody can do anything | Game · After 20 turns". Chose Market is empty. Expected a "which winner" question here and got it in Rules, not in the dialog.
7. **Winner block (Rules)**: buttons [Most] [Fewest] [Highest total] [Beats a total] [Whoever ends it] [No winner]; block shows "If tied: [Share the win]". I did not get asked about ties; I left the default.
8. **Toast after the move**: "Added Draw. Also: When a card leaves Market: filled back to 4 from Draw pile." Informative.

Expected questions I was not asked: how many cards to deal to a player at start (I wanted to say "none"); whether the market should refill only while the deck has cards (it does automatically); whether a tie should share the win (I got a default).

## The played game

See the table above. Game log had 31 entries (30 takes plus "Market is empty"). "What happened" count went 2 → 4 during play. The seat switched to the other player after each take with a banner "Now showing …, whose turn it is. Stay on one seat".

## Where I had to write a rule myself

- **Take a card** move: name typed; "one they choose" chosen from the defaults; "ends" chosen.
- **Refill** rule: answered Yes to the refill line.
- **Market plays by itself?** answered No (prompt in step 11).
- **Score**: "A total of pieces in a place", Total of "value", In Collection. I had to guess that "value" means the sum of card numbers.
- **End rule**: chose "Market · Market is empty" over "Draw pile is empty" (I reasoned the market empties only after the deck runs out).
- **Winner**: Highest total (kept the tie default).
- **Deal count**: set the deal to 4 by typing.

## Words and ideas I had to work out

- **Row / Pile / Deck / Hand**: a Row shows cards in a line; my market and collection are Rows. A Deck becomes "Draw pile" after you add it.
- **Limit / Fits**: "Limit" on a Row turns on a "Fits" number. It means the market size.
- **Whose / Each player**: each player gets their own copy of a Row or Value.
- **Players can… / When… / At start…**: "Players can…" is the action a player takes; I first looked for "take" on the wrong row.
- **Value vs Values**: "Value" (#) is one number per player (the score); "Values" is a display box that made an empty block.
- **Total of: value vs how many pieces**: "value" means the card numbers, "how many pieces" means a count. Not labelled.
- **Edit toggle**: a yellow outline means Edit is ON, and then a click on a table item opens its settings instead of playing. The outline is easy to miss.
- **Refill**: the word for "keep the market at 4 from the draw pile".
- **Share the win / Highest total / Most**: winner options.

## Things the tool did that I did not ask for

- Added "Shuffle Draw pile" at game start when I ticked "Shuffled at the start".
- Added a "Row limit: Says no: Market is full." rule when I set the limit.
- Added "When a card leaves Market — Move the top 4 minus the number of cards in Market of Draw pile" automatically (the refill).
- Put a "Best total not over: 21" cap on the Score value after I chose "value". Had to clear it by hand (it reappeared in the Try it panel once, but after a reload it was blank and the 83-point game was not capped).
- Jumped from the Add an end rule menu to the **Rules** section.
- Auto-added "Take-backs and end turn", "Game winners", "Player score" entries.
- Seat auto-switched to the next player after each take.
- Added an empty Values box when I clicked "Values" (undone).

## Things I wanted that I could not find

- A way to write a move from the place I put a card *into* (the Collection) — the take had to be on the Market row.
- A clear Edit on/off indicator.
- A way to open a Value's settings by clicking its chip on the table (the chip selects the player's area); I had to go through Rules → VALUES.
- A label or tooltip for "Total of: value" (what it sums).
- A question about ties in the winner step.
- A single "Score = sum of card numbers in Collection" option.

## The 5 worst problems for building

1. **Silent 21 cap on the Score.** Choosing "value" under Total of quietly adds "Best total not over: 21". It is in a section I had no reason to open. It persisted until I cleared it and reappeared in the Try it panel. For a sum game this would silently cap scores.
2. **Edit state is hard to read.** Clicking a market card while Edit was on opened "Piece cards" settings instead of taking the card. A wrong turn that cost several clicks. The on state is a yellow outline.
3. **Where "take a card" goes.** "Players can…" on the Collection row only offers Play/Draw/Button actions; the take is only on the Market row. Nothing points me to the right row.
4. **End rule jumps to Rules.** Picking "Market is empty" from the header menu switched me to the Rules section with no message, and the winner choice lives there.
5. **Values vs Value.** Two palette items with near-identical names: "Values" makes an empty box; "Value" makes the score. Easy to pick the wrong one.

## Scripting mistakes (not app problems)

- Sign-in: button matched by exact name "SIGN IN" (CSS uppercase). Retried with a plain button locator.
- NEW GAME, "2 to sort out", "Each player", "Highest total": exact-name or exact-text locators failed because of CSS uppercase or an icon glyph (Σ). Retried with role-regex.
- Clicking the "Score: 0" chip with the mouse hit the "You" frame (an app-level selection issue, not a script error, but I first tried a locator click that was blocked by the selection overlay).
- Dropdown "Total of" changed to "value" with selectOption, which may have caused the 21 cap; unclear.
- Took 26 market clicks with a loop; screenshots every 6 takes. The loop stopped when "Game over" appeared.
- Two steps counted as wrong turns were my reading of the Edit highlight, not real app bugs.
