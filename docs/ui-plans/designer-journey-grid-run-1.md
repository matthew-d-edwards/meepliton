# Grid tile game designer journey, run 1 (build steps)

Tester: AI agent (Haiku 5.5), acting as a first-time designer who cannot code.
Account: matt@dev.local (signed in at http://localhost:5173/sign-in, then /designer).
Game: "Neighbours M", game id 3fdd9afb-e8a1-4ad0-972c-c4f3c2751bbb (start from "Blank").
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw38/keep/ (001 to 048, numbered in order).
Step log: /tmp/claude-0/s/893675177782/scratchpad/cw38/steps.txt
Driver: /tmp/claude-0/s/893675177782/scratchpad/cw38/driver.mjs (Playwright, one page, port 7711).

## Outcome
- Done: item 1 (5 by 5 board), item 2 (2 to 3 players), item 3 (12 tiles per player, own colour, in front of them), item 4 (Score per player, starting 0).
- Partly: item 5 (place one tile, turn ends): a "Board > Move" rule exists, but it moves a tile that is already on the board ("from tiles in tile mine for you ..."). There is no way I found to take the top tile of my own Tiles and put it on an empty space. The game is stuck in Try it.
- Partly: item 7 (game over and highest score wins): "Board is full" end rule with winner "Most Score" set. Not exercised, because the game cannot be played.
- Skipped: item 6 (+1 per own neighbour). I could not express "count my tiles next to the space just placed". I built "Add 1 to your score" as the nearest thing.
- Item 8 (play one whole game to Game over, 25 placements): NOT DONE. 0 placements made. Try it says the game is stuck.
- Total build steps (clicks + typed fields): about 62. Wrong turns: about 9 (listed in the steps below). Steps that were on the right route: about 53.
- What the played game announced: in Try it with 2 players, the table showed "◆ Your turn" for Player 1, Score: 0 for both, Tiles (12) each, an empty 5x5 board, and the message "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." Winner line: "Winner: Most Score". This is NOT right: a player should be able to place a tile on an empty space.
- Pace: about 75 minutes total, over the 70-minute limit and the 40-minute build target.

## Steps, in the order I did them
Abbreviations: R = right route, W = wrong turn.

### Sign in and create the game
1. Opened http://localhost:5173/designer, got the sign-in page. Typed Email "matt@dev.local", Password "MattPass1", clicked "SIGN IN". Landed on "Game designer" with "My games" and "NEW GAME". R.
2. Clicked "NEW GAME". Dialog "New game": Name (text), "Start from" (select, "Blank" default; list also has Hedgerows, Brownout, Pig..., Checkers), "Players" Fewest 2, Most 4, buttons CANCEL / CREATE. R.
3. Typed Name "Neighbours M". Set "Most players" 4 to 3 (kept Fewest 2). Clicked "CREATE". R. Result: game page, header "Neighbours M ✓ Saved", "No moves yet · Play", "○ 2 to sort out". Game settings tab shows Min players 2, Max players 3, Teams "No teams" (default).
4. Opened "○ 2 to sort out" (the task asked for this). Panel "RULES": "○ Play · No moves yet" (buttons Show, Add a move) and "○ Game end · No way to win yet" (Show, Add an end rule). "Fix problems first". R (reading it was useful).

### Item 1: 5 by 5 board (subtotal: 7 steps, 0 wrong)
5. Clicked "Board & pieces" in the left nav. Palette: TABLE PARTS (Title, Turn, Players, You, Log, Actions, Clock, Scoreboard, Button, Text, Picture, Tabs); GAME THINGS (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value). R.
6. Clicked "Board" in GAME THINGS. An 8 by 8 "Grid" board appeared, with a side panel (Paint / Set up / Details / Look), Rows and Columns steppers. R (the default size was 8, so I had to shrink it).
7. Clicked Rows "−" three times and Columns "−" three times (by screen coordinates, the steppers have no labels I could find by role). Result: 5 by 5, toast "Resized the board". R.

### Item 2: 2 to 3 players (in step 3, 0 extra steps)
- Set "Most players" to 3 in the New game dialog (step 3). R. Shown later as Min 2, Max 3 in the Game tab.

### Item 3: 12 tiles per player, own colour, in front of them (subtotal: 7 steps, 1 wrong)
8. Clicked "Pieces" in GAME THINGS. Dialog "Pieces": Name (text, placeholder "Name"), "Whose" ("Each player" selected by default, "Nobody — shared"), "How many" (1), "Start" (select: "off the table", "in front of each player", "on Board, first space"), summary "✓ 1 piece for each player, off the table, in Supply", CANCEL / ADD. R.
9. Typed Name "Tile". Set How many to 12. Chose Start "in front of each player". Summary read "✓ 12 Tiles for each player, in front of them, in Tiles". Clicked "Add". Toast "Added Tile. · Also: 12 Tiles for each player, in front of them, in Tiles". R.
10. The piece panel opened on the right ("Piece / Tile"): tabs Details / Look; "Shows: Tile"; "Colour" select ("—" or "Player's colour"); "Shape" (Card / Disc); "Picture"; "Each player gets 12 in Tiles (each player)". R.
11. WRONG TURN: I clicked "More ▾" in the piece panel by mistake, which opened the top-right header menu (History…, Find or do anything, Make an add-on…, Show rule text, View or edit the JSON…, Switch to the dark theme, Keyboard shortcuts, Account settings). I pressed Escape and did NOT open the JSON.
12. Set Colour select to "Player's colour". R. The Tile pieces now show in red for me and cyan for Player 2 in Try it.

### Item 4: Score per player, starting at 0 (subtotal: 4 steps, 1 wrong)
13. Clicked "Value" in GAME THINGS. Dialog "Value": Name (text, placeholder "Name"), "Whose" ("Each player" / "Nobody — shared", default shared), "Starts at" (0), CANCEL / ADD. R.
14. Typed Name "Score". Clicked "Each player": first try (getByRole) timed out, so I used the visible text, which worked (WRONG as a scripting step only, not an app problem). Kept "Starts at 0". Clicked "Add". Toast "Added Score.". R. Result: a "Score: 0" box inside each player's panel, and "Score — each player" under VALUES in Rules. R.

### Item 5: place one tile on an empty space (subtotal: about 14 steps, 3 wrong)
15. Clicked "Rules" in the left nav. Sections: GAME START (+), TURN ("+ Move"; an existing block "On your turn"), DURING THE GAME (+), GAME END (+, with "Take-backs and end turn"), VALUES ("Score — each player"). R.
16. Expanded "On your turn": "Who" = "One at a time" (already on), "Clock" = "Off" (already on), buttons "Ready-made parts", "Step after", "▶ Rules". R.
17. WRONG TURN: clicked "Ready-made parts": tabs Turns / Cards / Score; cards "When everyone has played", "Secret pick", "Take turns", "Bid", "Keep drawing". None places a tile on a space. Escape.
18. Clicked "+ Move" in TURN (getByRole failed, getByText worked). Menu "What can players do?" with Find box and: "Move a tile from their Tiles to… · draw, hit, take, deal, top, move, place, put", "Tiles ›", "Tile ›", "Board ›", "Score ›", "A button · bank, stand, pass, skip, fold", "Roll — needs a die", "Draw or deal — needs a deck", "Shuffle — needs a pile". R (looked right).
19. Picked "Move a tile from their Tiles to…". Dialog "Add a move": "Let players move a tile?"; "Move a tile from [their Tiles ▾] to [None ▾]" (the to-list had only "None"); "Name of the new row" [Played]; "Name" [ ]; "then their turn [ends] [goes on] [is finished for this round]"; summary "✓ Played: a new shared row everyone sees"; buttons "Add this move" / "Not now". WRONG: no board or place to put a tile on.
20. Clicked "Not now". Re-opened "+ Move" > "Board ›" > submenu "← Board": "Move — Put the top tile of Tiles on a space". Clicked "Move". WRONG-ish: it added the move at once with no dialog, and the rule text became "Move — Move Tile to Move to · End their turn · from tiles in tile mine for you where that tile has tile steps" (tag "Board"). The header went to "○ 1 to sort out". The description says "Put the top tile of Tiles on a space", but the card reads like "move a tile that is already on the board".
21. Expanded the move row (its arrow). Editor: "Name" [Move]; card "Move": "Piece" [Tile], "To" [Board], "Onto" [Empty | Empty or opponent (takes it)], "Capture" [None | Jump over], "Flip for seat 2" (checked by default, unexplained), "Then their turn" [ends] [goes on] [is finished for this round], a 5 by 5 direction grid (centre cell and a dot), range [1] [Up to] [Any], an arrow "↑", and "Add “only if”". I set Onto = Empty (default), kept "ends", and clicked "Any" (getByText worked; getByRole failed). R for "Empty" and "ends"; the grid is a direction picker, not a "from my Tiles" picker.
22. I could not find where the move takes the tile from my Tiles. The "Tiles ›" submenu offered only the same "Move a tile from their Tiles to…" with no board destination (see step 19). WRONG, not fixed. The move is stuck (see Try it result).

### Item 6: +1 per own neighbour (subtotal: about 9 steps, 3 wrong)
23. Tried "+ Move" > "Score ›" submenu: "Add", "Take away", "Set to…". Did not click (it would make a top-level move). Escape. W (looked).
24. My click landed on a different menu, "What can players do?" with "Another thing they can do, instead of Move" and "The next thing they do, after Move". Chose "The next thing they do, after Move". R. Result: a new block "2. Then — no way on" with "Add — Add 1 to your score": Player chooses "Nothing: just a button"; "Does": "Do Add [−] [1] [+] [▾] to [your ▾] [Score ▾]", "+ Step". R.
25. Opened the amount "▾" next to "1". Menu "Amount to add": "the number of players", "Score", "a number", "Work it out ›", "Make… ›". Chose "Work it out ›": "by player count", "plus", "minus", "times", "divided by", "what is left after dividing by", "the smaller of", "the larger of", "how many are in…", "the total of…". Chose "how many are in…". Step now reads "Add the number of tiles in your tiles to your score" (Do Add [how many are in ▾] [your ▾] [Tiles ▾] [only those that match a test] to [your ▾] [Score ▾]).
26. Clicked "your ▾": "Amount to add: list: whose": "your", "the next player’s", "the previous player’s". Kept "your". Escape.
27. Clicked "Tiles ▾": "Amount to add: list": "Tiles · Tile ×12 each", "a list…", "Work it out ›", "New place…". WRONG: "New place…" opens a name box ("Pile"), which is a new pile, not the spaces next to the placed tile. Escape. There was NO "neighbours of the space" option that I could find.
28. Reverted the amount: clicked the "how many are in ▾" menu, chose "a number", value 1. Step now reads "Add — Add 1 to your score". This is the nearest thing I could build (+1 per placement, not per neighbour). Right amount, wrong rule.

### Item 7: game end and winner (subtotal: 4 steps, 1 wrong)
29. Header "Add an end rule" (the "Game end" to-sort-out item). The list "Game end": "Tiles · A player's Tiles is empty", "Tiles · Every Tiles is empty", "Board · Someone gets 3 in a row on Board", "Board · Board is full — nobody wins", "Score · Score reaches 10", "Game · Nobody can do anything", "Game · A new round starts — the game ends after N rounds", "Game · After 20 turns". Chose "Board · Board is full — nobody wins". R for the condition.
30. The rule read "▦ Is full · Board" with "Winner: whoever ends it" (default). WRONG (default): the winner should be the highest score. Opened "Winner: whoever ends it": buttons "Most Score", "No winner", "Whoever ends it" (checked), "Add final score". Clicked "Most Score". Toast "Added Most Score.". R.

### Item 8: play one whole game (0 placements)
31. Clicked "Try it" (left nav). Controls: "Seat" [Player 1], "Players" [2], "Edit", "Same cards again", "New shuffle", "Step back", "Play it out", "−", "Fit", "+", "What happened 0", "More tools ▾", "Add a move". The table shows "◆ Your turn", "You (Player 1) Score: 0, Tiles (12)", "Player 2 Score: 0, Tiles (12)", the empty 5 by 5 board, "Game log (0)", and "Winner: Most Score". The message: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it."
32. I did not click any board space. I stopped because the time limit was passed (about 75 minutes).

Subtotals (approximate): item 1: 7 steps, 0 wrong. item 2: in step 3. item 3: 7 steps, 1 wrong (More). item 4: 4 steps, 1 wrong (scripting). item 5: about 14 steps, 4 wrong (Ready-made parts, the no-destination dialog, Board > Move added without a dialog, and the default Winner for the end rule is in item 7). item 6: about 9 steps, 3 wrong (Score submenu look, New place, the Score menu confusion). item 7: 4 steps, 1 wrong (default Winner). Item 8: 1 step (Try it), 0 placements.

## Prompts the tool showed me
- "New game" dialog: Name; Start from [Blank ...]; Players Fewest 2 / Most 4; CANCEL / CREATE. I answered Name "Neighbours M", Most 3, CREATE.
- "Pieces" dialog: Name; Whose [Each player | Nobody — shared]; How many [1]; Start [off the table | in front of each player | on Board, first space]; the summary "✓ 1 piece for each player, off the table, in Supply" (it changes as you choose: "✓ 12 Tiles for each player, in front of them, in Tiles"); CANCEL / ADD. I answered Tile, Each player, 12, in front of each player. Clear.
- "Value" dialog: Name; Whose [Each player | Nobody — shared]; Starts at [0]; CANCEL / ADD. I answered Score, Each player, 0. Clear, though it does not say it makes a per-player score.
- "Add a move" dialog (from "Move a tile from their Tiles to…"): "Let players move a tile?"; Move a tile from [their Tiles] to [None]; Name of the new row [Played]; Name; then their turn [ends | goes on | is finished for this round]; "✓ Played: a new shared row everyone sees"; "Add this move" / "Not now". I chose "Not now" because the "to" list had no board. I expected a board or space destination here, and did not get one.
- "Board > Move" (no dialog): it added a move at once. I expected a dialog to pick the destination and the source.
- "What can players do?" menu, "Work it out" menu, "Amount to add" menu, "Game end" list: read all of each; I answered as described in steps 25 to 30.
- Game end "Is full · Board" with "Winner: [Most Score | No winner | Whoever ends it]" and "Add final score": I expected the winner to default to the highest score. It defaults to "Whoever ends it".
- Expected but NOT asked: any question about which pieces move from my Tiles onto the board (the source), and any "per neighbour" count question.

## The played game
- Try it, 2 players, Seat Player 1. Start state: Score 0 for both players, Tiles (12) each, empty 5 by 5 board, "◆ Your turn" for Player 1.
- Message: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it."
- Placements made: 0 of 25. Scores after placements: not measured. Final Scores: 0 and 0 (not a game). Game over: not reached.
- The game announced "Winner: Most Score" (that is the rule I set). The stuck message is not right: a player should be able to place a tile.

## Where I had to write a rule myself
- Placing a tile from my Tiles onto an empty space. What I wanted: "on your turn, place one of MY Tiles on an EMPTY space, then the turn ends." What the editor offered: "Move a tile from their Tiles to…" (no board target), and "Board > Move" (moves a tile already on the board, with "Onto: Empty"). I got stuck: the board move has no "from my Tiles" control, so nothing can be moved in play.
- Scoring 1 per own neighbour. What I wanted: after placing, add the number of my own tiles next to the placed space. What I found: "Add the number of … to your score" with "how many are in", a list (Tiles, a list…, Work it out, New place…), and "only those that match a test". No list of "the spaces next to the space I placed" was offered, so I used "Add 1 to your score".
- Game end: "Board is full" + "Most Score". Easy, once I found it (the Winner default needed one click).

## Words and ideas I had to work out
- "to sort out" (the header count): a checklist of rules still missing. Clicking it lists what is missing.
- "Tiles": the pile that belongs to a player (shown as "Tiles (12)" in front of them). I first thought it was the board.
- "Move" vs "Place": the tool has no word "place". The board action is called "Move" and its description says "Put the top tile of Tiles on a space". It did not do that in play.
- "Work it out": the maths submenu ("how many are in…", "plus", "the total of…").
- "Whoever ends it" (the default winner).
- "Flip for seat 2" (checked by default on the Board move): unexplained.
- "Ready-made parts": prebuilt turn patterns (Turns / Cards / Score), none for placing a tile.
- "Then — no way on" and "Play — no way on": warnings in the rule list, not explained.

## Things the tool did that I did not ask for
- A Board size of 8 by 8 by default (I shrank it to 5 by 5).
- A default turn rule "On your turn" with "One at a time" and "Clock Off" already in place.
- A default "Take-backs and end turn" under GAME END, and the default "Score — each player" under VALUES (I did not create this one; it appeared when I created Score).
- "Board > Move" added a move with no dialog, and filled in generic text ("Move Tile to Move to ... from tiles in tile mine for you ...").
- "The next thing they do, after Move" added a new block "2. Then" with "Add 1 to your score" and the "Nothing: just a button" choice.
- The Game end rule added "Winner: whoever ends it" by default.
- In Try it: "Winner: Most Score" appeared in the toast right after I changed the rule.

## Things I wanted that I could not find
1. A "Place a tile on an empty space from my Tiles" action (the main move of the game).
2. A neighbour option: "the spaces next to the space just placed", or "my tiles that touch it".
3. A way to see which piece is the "top" of my Tiles.
4. A way to say "the turn ends after one placement" that is clearly connected to the board (I found "End their turn" only as text).
5. A plain-language summary of what a move does (the rule text stayed generic).

## The 5 worst problems for building
1. The Board > Move is labelled "Put the top tile of Tiles on a space" but its card says "from tiles in tile mine for you where that tile has tile steps" (a move of a tile already on the board). The game is stuck in Try it: "This game looks stuck: nobody can move."
2. "Move a tile from their Tiles to…" has a "to" list with only "None". No board destination, so it cannot place a tile on the board.
3. No neighbour counting for a placed tile. "how many are in…" only offers lists such as Tiles, a list, or a new pile. "New place…" creates a pile named by you, which is confusing.
4. The Game end rule "Board is full" defaults to "Winner: whoever ends it", not the highest score. It needs one extra click to say "Most Score".
5. Rules and dialogs are full of unexplained words and tabs ("Flip for seat 2", "Then — no way on", "Play — no way on", "Ready-made parts", "Work it out"). A first-time designer cannot tell which choice is the right one, and the "to sort out" count shows warnings with no hint of which step fixes them.

## Scripting mistakes (not app problems)
- getByRole('button') failed for "+ Move", "Each player", "Any", "Not now", "Board" (the Board palette button was off screen). getByText worked in these cases.
- My first "More" click in the piece panel hit the top-right header "More" menu, not the piece's "More ▾".
- A "Value" dialog click on "Each player" timed out once (role match), then worked with a text match.
- Some screenshots I tried to read had the wrong file number (the screenshot counter is shared between calls). I re-read the files from the folder listing.
- My click on (940,544) hit a different menu than I expected (the "What can players do?" menu had changed), which led to the "The next thing they do, after Move" step.
