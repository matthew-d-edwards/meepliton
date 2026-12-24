# Coin-or-Power in Studio, first-time designer (run 1)

- Tester: an AI agent (Haiku 5.5) acting as a first-time designer who cannot code. Not a human.
- Account: jan@dev.local
- Game: "Coin or Power J", id `075083e8-0d5d-43db-b2c0-63f84917d8bb`, opened at `/designer/075083e8-0d5d-43db-b2c0-63f84917d8bb/studio`
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw43/keep/` (numbered 001 to 076, in order)
- Step log: `/tmp/claude-0/s/893675177782/scratchpad/cw43/steps.log`

## Outcome

**Playable but wrong:** Spending, the refused Play, the Play of Gain 2 points and of Draw a card all worked. End turn draws a card but does not pass the turn, and I could not build the game-end rule, so the game never reached Game over.

- 1. Item cards: **built**. 12 rows (Name, Cost, Coins, Power list) with 4 of each Power. Pasted as rows.
- 2. Piles, hands, counters: **built**. Draw pile (shared), Hand (one per player, "only its player"), Discard (shared), Points and Coins this turn per player. The deal on Game starts works (3 each). **Shuffle not built**: there is no shuffle action in the rules; I did not test the "New shuffle" button.
- 3. Spend and Play: **built and verified**. Spend adds the card's Coins. Play with too few coins shows "Needs more coins" on a disabled button. Play subtracts the Cost, moves the card to Discard, then applies Power. Gain 2 points and Draw a card both verified.
- 4. End turn: **built wrong**. Coins reset to 0 and a card is drawn. The turn does not pass (still "Your turn" for Player 1 after End turn, before and after I added a "Set the game's current player to next player" row to End turn). The "if anyone has 6+ Points" and "draw pile empty" end checks: **not buildable** (no end-the-game or winner action found in any dropdown).
- 5. Try it run: partly done. Game over not reached. Player 2's turn never reached.

Totals: about 86 logged actions. Wrong turns: 9 (listed under "Where I got stuck or guessed"; 6 were my own script mistakes, see the last section).

## Steps, in the order I did them

1. Signed in at `/sign-in` ("Sign in"). Lands on `/designer`.
2. Clicked "New game" (dialog: Name textbox, "Start from" select, Players, Cancel/Create).
3. Typed the name "Coin or Power J", kept "Start from" = "Blank", clicked "Create". Landed on the editor's Edit view (`?section=start`), not Studio.
4. Went back to the list and clicked "Open in Studio" on that game. Studio opened with a red error: "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game."
5. Studio left column: Game, Player, PIECES +, PLACES +. Right column: Players (2), Seat, Restart, New shuffle, Step back.
6. PIECES + -> a Name box and ADD. Typed "Item", ADD. Piece page: "Starts in" = "add a place first"; "New column" + Type; "New method" + From; Events When "—". Error: "Choose where it starts (Starts in)".
7. PLACES + -> Name, "How many" (one, shared / one for each player), "Who sees the pieces" (everyone / nobody), "Starts with" (nothing / Item), ADD. Created "Draw pile": one, shared; nobody; Starts with Item.
8. Piece "Item" -> Starts in = Draw pile.
9. New column: name "Name", Type text, ADD. Then "Cost" (number), "Coins" (number). A table appeared with "+ Row", "Paste rows", "0 pieces".
10. New column "Power", Type list: a "Values, one per line" box appeared. Typed "Gain 2 points / Draw a card / None" and ADD.
11. "+ Row" once to check: the Power cell is a dropdown with those three values.
12. "Paste rows" -> "Cells from a spreadsheet" box + "ADD ROWS". Deleted the blank row (×). Pasted 12 tab-separated rows. "12 pieces"; Draw pile shows (12).
13. PLACES +: "Hand": How many = one for each player; Who sees = only its player; Starts with = nothing; ADD.
14. PLACES +: "Discard": one, shared; everyone; nothing; ADD.
15. Player tab: "New property" + Type + "Starts at" + ADD. Made "Points" (number, 0) and "Coins this turn" (number, 0). Both show on the table as "Points: 0", "Coins this turn: 0".
16. Game tab -> Events "Game starts" expanded: "+ If", "+ Do", "+ For each". Chose "+ For each" = player; then "+ Do" = "the top of Draw pile": a row "Move [the top of Draw pile] × [1] to [the current player's Hand]".
17. Set × to 3. Destination was wrong (see wrong turns); changed to "their Hand". Now Hand (3) each, Draw pile (6).
18. Game tab Methods "Players can": "New method" "Spend card" + ADD. Built a Game-level method first (wrong place, see wrong turns), then deleted it.
19. Item piece -> Methods "New method" "Spend", From = Hand, ADD. Board now shows "Choose" on the player's hand and "Spend: choose a card".
20. Spend rule: "+ Do" = my Coins this turn; set How = Add, Value = this Item's Coins. Then "+ Do" = this Item; destination = Discard.
21. Item piece -> Methods "New method" "Play", From = Hand, ADD.
22. Play row 1: "+ If" = my Coins this turn; Compare "<"; Value this Item's Cost; outcome dropdown "carry on" -> "Refuse"; Reason "Needs more coins".
23. Play row 2: "+ Do" = Subtract this Item's Cost from my Coins this turn.
24. Play row 3: "+ Do" = this Item; destination Discard.
25. Play row 4: "+ If" = this Item's Power is Gain 2 points; then… = my Points; Set -> Add; number 2.
26. Play row 5: "+ If" = this Item's Power is Draw a card; then… = the top of Draw pile; × 1; to my Hand.
27. Game tab Methods: "New method" "End turn" + ADD (no From on this block).
28. End turn row 1: "+ Do" = my Coins this turn (Set to 0 by default). Row 2: "+ Do" = the top of Draw pile -> my Hand. (A duplicate of row 1 was added by mistake and deleted.)
29. End turn row 3: "+ If" = any player… where their Points ≥ 6, then… carry on. (Built the test; no end action to put in it.)
30. RULESETS: "New ruleset" "Turns" + ADD. Row: "Set [the game's current player] to [next player]". Added an If on Draw pile's count = 0 as a test, then removed it. Saved ("Saved").
31. Try area (right side): Restart. Hand (3): Throne, Herald, Banner.
32. Clicked Herald -> "Spend" / "Play" / "Cancel". Clicked Spend: Coins this turn 2, Discard (1), Hand (2).
33. Clicked Throne (cost 3) -> "Play — Needs more coins" (disabled). Cancel.
34. Clicked Banner (cost 2, coins 2) -> Play: Points 2, Coins 0, Discard (2), Hand (1).
35. END TURN: Draw pile 6 -> 5, Hand (2) with Trader drawn. Still "◆ Your turn" for Player 1.
36. Added "Set the game's current player to next player" inside End turn; saved; Restart; END TURN: draw happened (Hand 4), turn still Player 1.
37. Spend Herald (coins 2), Play Trader (cost 1, Draw a card): Coins 1, Discard (2), Hand (3) with Scout drawn.
38. Stopped here (time). Killed the driver and browser.

## Where I got stuck or guessed

- **Step 4, the first error on an empty game.** Expected: a plain "add a piece" hint. Got: "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game." I did not know what a phase or an entered rule was. It went away once I added Play.
- **Step 6, Item needed a place first.** Expected to name the piece and add columns. The "Starts in" dropdown said "add a place first", so I had to go and make Places before the piece could be finished.
- **Step 9, columns vs properties.** The piece page calls them "columns" ("New column"), the game and player pages call them "properties" ("New property"). Same idea, two words.
- **Step 17, "the current player's Hand" inside "For each player".** Expected: each player gets 3. Got: Player 1 got all 6. Only "their Hand" gives each player their own. The wording looks identical, and nothing warns about it.
- **Step 18, first attempt at Spend on the Game tab.** Expected: "Spend" would ask me to pick a card. Got: a For each over "Item in my Hand", which sums every card in my hand (Each Item's Coins). No way to act on one clicked card at Game level. Fix was to put the method on the Item piece with From = Hand.
- **Step 25, the Refuse reason.** "carry on / Stop / Refuse" is the outcome dropdown, and only "Refuse" gave a "Reason" box. It took two tries to see that Refuse is the way to show a message.
- **Step 27, End turn passing.** Expected: End turn passes the turn. Got: the turn stayed with Player 1. Putting "Set the game's current player to next player" in a separate ruleset ("Turns") did nothing, since nothing runs that ruleset. Putting the same row into End turn also did not pass the turn. I could not tell why. Possibly a Seat/turn setting, or the way the table reads the current player; not investigated.
- **Shuffle.** Expected: the 12 cards shuffled at the start (the brief says so). Found: no shuffle action in any dropdown. The first three cards dealt were Throne, Herald, Banner (the last three rows in the table), so the deck is in table order. I did not try the "New shuffle" button.
- **End of game.** Expected: an action like "end the game" and "winner". Found: none in the Do list, the then… list, or the outcome dropdown (carry on / Stop / Refuse). "the player with the most Points" exists only as a choosable target. I could not build either end check.
- **Try area.** Expected: a "Try it" section. In Studio the table on the right is the play area; there is no "Try it" item in the left column.
- **Playable cards show no label.** Herald and Banner did not show "Needs more coins" or any label until clicked; only Throne showed "NEEDS MORE COINS" on its button. It is not obvious that a card with no label is playable.
- **Stale prompt.** After Play Banner the prompt read "Spend: choose a throne" with Throne still in hand. Wording looked wrong, not an action problem.

## Dropdowns: what was offered vs what I needed

- **Game starts / End turn "+ Do".** Offers about 19 items, mixing sources, destinations and targets: "the game's current player", "my Points", "the top of my Hand", "Draw pile", "the player with the most Points", "nobody". Needed: "move the top card of A to B" and "end the game". Only the first is there, and the move is built as a row with a count and a destination dropdown.
- **"+ If" (same list).** About 20 items: "me", "my Points", "each Item's Cost", "any player…", "how many Item in my Hand…". Needed: "a card's Power is X". This is there ("this Item's Power"), but only inside a method, not in Game starts.
- **"Then… / carry on / Stop / Refuse / also… / Then".** Four different "what happens next" controls in one row, and none of them is "end the game" or "next player".
- **Set / Add / Subtract, What changes, Value.** Worked well once found. Value offers "a number…", then cell names; the number box appears only after "a number…" is picked.
- **Set the game's current player → next player / previous player.** The only turn-passing item I found, and it did not pass the turn in End turn.
- **Starts in / From / Starts with.** "add a place first" until a place exists. Then "Draw pile / Hand / Discard". Fine once places exist.
- **Who sees the pieces: everyone / only its player / nobody.** "only its player" was the only way to hide a hand from others. Good.
- **"Values, one per line" for list columns.** Clear, and the Power dropdown in each row picks up the values. Good.

## What Try it showed

- Restart: Draw pile (6), Hand (3) each; Player 1 Hand: Throne, Herald, Banner; Player 2 Hand (3) face-down.
- Spend Herald (cost 0, coins 2): Coins this turn 2, card to Discard, Hand (2). **Worked.**
- Play Throne with 2 coins (cost 3): button reads "Play — Needs more coins", disabled. The reason is shown on the button; no message appears in a log. **Worked**, reason visible but only on the disabled button.
- Play Banner (cost 2, coins 2): Points 2, Coins 0, Discard (2), Hand (1). **Worked.**
- Play Trader (cost 1, coins 2, Draw a card): Coins 1, Discard (2), Hand (3) with Scout drawn. **Worked.**
- END TURN (Player 1): Coins 0, drew one card. **Worked** for the draw; **did not pass the turn** (still "◆ Your turn" for Player 1, and Player 2's hand did not change).
- Game log stayed at "Game log (0)" after several moves.
- Game over: **not reached**.
- Player 2's turn: **not reached**.

## Words I had to work out

- **Piece vs place vs player.** A piece ("Item") is a kind of thing with columns; a place holds pieces ("Draw pile", "Hand", "Discard"); a player has properties ("Points").
- **Column vs property.** Same idea, two names.
- **Starts in / Starts with.** The place a piece begins in, vs the pieces a place begins with.
- **Methods "Players can" / From.** A method is an action the player can click. "From" is the place the card must be in for the click to work.
- **Events "When".** Where automatic rules live ("Game starts").
- **Rulesets, phases, "entered" rule.** Not explained anywhere I saw; the error that mentioned them appeared before I had built anything.
- **"their" vs "the current player's" vs "my" vs "me" vs "that player".** Same person in different scopes. Picking the wrong one silently gives the wrong result.
- **Refuse / Stop / carry on.** Three outcomes of a test; only Refuse takes a Reason.
- **Each / For each / "where".** Loops over players or cards; "where" filters players.

## The 5 things that would have helped most

1. **Turn passing and end of game as first-class choices.** An "End turn → next player" option and an "End the game (winner: the player with the most Points)" option, both selectable in the Do list. Without them the game cannot be finished. Right now the turn did not pass even with the row set.
2. **Shuffle as a rule.** "Shuffle Draw pile" in Game starts. The brief needs a shuffled deck and I had no way to ask for it.
3. **Plain words in the first error.** Replace "Phase 'play' has no actions, so its 'entered' rule must move on…" with something like "Add an action (Players can) or a rule that happens when the game starts." Explain phases once, when they are needed.
4. **Warn about "the current player's Hand" inside a For each player loop.** It gave all the cards to one player. Either hide it, or say "this player's Hand (as the loop runs)".
5. **Make the Try area obvious and show the reason.** Show a log line for every action ("Player 1 spent Herald: +2 coins") and for every refusal ("Needs more coins"), and say where the Try area is. The log stayed at 0 throughout.

## Scripting mistakes (not app problems)

1. Used `getByLabel('Name')` for the place name; it matched the piece's name box and renamed "Item" to "Draw pile" (fixed by hand).
2. Used `input:nth(...)` indexes that included hidden inputs; typed "Name" into New method, typed "Spend" into the Name column header, typed "3" into the New property "Starts at" box instead of the move count. Each fixed.
3. Typed "Points" into the Player table name field instead of New property, which renamed it; later renamed to "Points" and added "Coins this turn" correctly.
4. Repeated a `selectOption` on "+ Do" which added a duplicate "Set my Coins this turn to 0" row (deleted).
5. A `selectOption` on a Spend "Value" select hit the wrong select and added a stray "If this Item's Cost = 0" row (deleted).
6. Used `getByRole('button', {name: 'SPEND'})` and `getByText('END TURN')`; the app shows "Spend" and "End turn" (CSS uppercases them). Used the right text afterward.
7. A stray `mcp__` tool name typo once; no effect.
