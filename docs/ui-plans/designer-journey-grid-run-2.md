# Grid tile game designer journey, run 2 (build steps)

- Tester: first-time designer persona, cannot code. No source, docs, specs or earlier findings were read.
- Account: rick@dev.local (Workshop, http://localhost:5173/designer).
- Game id: cec64cd4-ce86-4b22-bca5-b81810993933 ("Neighbours R2", started from Blank, players 2 to 3).
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw39/keep/ (001 to 070, in order).
- Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw39/steps.txt

## Outcome

- Items done: 2, 3, 4, 5, 6, 7 (full). Item 1 partly: the board is 5 by 5 and is horizontally centred, but it sits BELOW the player areas, not in the middle of the table. I did not try to drag it.
- Items skipped: none.
- Total build steps (clicks plus typed fields, excluding sign-in and the playtest): 36. Of these, wrong turns in the app: 0. Looks that led nowhere: 2 (opening "2 to sort out" and pressing Escape). Item breakdown is below.
- Playtest: 25 placements in Try it with 2 players, played to "Game over" (about 50 clicks: tile, then space, each time).
- What the played game announced: "Game over. Winner: Player 2", with a scoreboard "1. Player 2 3 (Winner)" and "2. Player 1 2". My own count agrees: Player 1 = 2, Player 2 = 3 (see "The played game").

## Steps, in the order I did them

Sign-in and game creation (not counted as build steps)
- S-a. Typed "Email" rick@dev.local, "Password" RickPass1, clicked "SIGN IN". Lobby opened.
- S-b. Opened /designer. Read the list (did not open any existing game).

Setup and sort-out (build steps 1 to 7)
1. Clicked "NEW GAME". Why: the only create button. Right route. Dialog: "New game", "Name", "Start from" (default "Blank"), "Players" 2 to 4, "CANCEL", "CREATE".
2. Typed "Name": Neighbours R2. Right route.
3. "Start from" left as "Blank" (already selected). No click.
4. Typed the second "Players" box as 3 (min stays 2). Right route, because the task says 2 or 3 players.
5. Clicked "CREATE". Right route. Game tab opened, header "✓ Saved", "○ 2 to sort out".
6. Clicked "○ 2 to sort out" to see what was open. Panel "RULES": "Play · No moves yet" (Show, Add a move) and "Game end · No way to win yet" (Show, Add an end rule). Look only.
7. Pressed Escape to close it. Look only.

Item 1: 5 by 5 board in the middle (build steps 8 to 15, 8 steps)
8. Clicked left nav "Board & pieces". Right route.
9. Clicked palette "Board" (GAME THINGS). Why: the board piece. Result: an 8 by 8 Grid with a settings panel (Paint, Set up, Details, Look; Rows 8, Columns 8).
10. Clicked Rows "−" (1 of 3).
11. Clicked Rows "−" (2 of 3).
12. Clicked Rows "−" (3 of 3). Rows now 5.
13. Clicked Columns "−" (1 of 3).
14. Clicked Columns "−" (2 of 3).
15. Clicked Columns "−" (3 of 3). Columns now 5. Toast "Resized the board". Board sits bottom-left of the table under the player areas. Not centred vertically. Not fixed (see the worst problems).

Item 2: 13 tiles per player, in front of them, own colour (build steps 16 to 23, 7 steps)
16. Clicked palette "Pieces". Dialog "Pieces": "Name", "Whose" ("Each player" selected by default, alt "Nobody — shared"), "How many" (default 1), "Start" (default "off the table"; alt "in front of each player", "on Board, first space"), summary line, "Cancel", "Add". Right route so far.
17. Typed Name "Tile".
18. "Whose" left at "Each player" (default, no click). Right route.
19. Opened "Start" and chose "in front of each player". Right route.
20. Typed "How many" = 13. Summary: "✓ 13 Tiles for each player, in front of them, in Tiles". Right route. (First typing went to the wrong box; see scripting mistakes.)
21. Clicked the dialog's "Add". Toast "Added Tile. · Also: 13 Tiles for each player, in front of them, in Tiles". Table shows "Tiles (13)" for each player.
22. Clicked the piece chip "13 Tile" (bottom "NOT ON THE TABLE") to open the piece settings. Right panel: "Shows" Tile, "Colour" "—", "Shape" Card, "Picture", "Each player gets 13 in Tiles (each player)".
23. Chose Colour "Player's colour" (options: "—", "Player's colour"). Right route. Tiles turned red for Player 1 and cyan for Player 2.

Item 3: Score per player, starting at 0, shown on the table (build steps 24 to 27, 4 steps)
24. Clicked palette "Value" (GAME THINGS). Dialog "Value": "Name", "Whose" (default "Nobody — shared"), "Starts at" 0, "Cancel", "Add".
25. Typed Name "Score".
26. Clicked "Each player" in "Whose". Why: "Nobody — shared" was the default and would be one score for the table. Changed default. Right route.
27. "Starts at" left as 0 (default). No click.
28. Clicked "Add". Toast "Added Score." Table shows "Score: 0" under "You (Player 1)" and "Player 2". Right route. (Steps 24, 25, 26, 28 = 4 build steps.)

Item 4: place one tile on an empty space, one per space, turn ends (build steps 29 to 34, 5 steps)
29. Clicked left nav "Rules". Sections: GAME START, TURN ("+ Move", "On your turn"), DURING THE GAME, GAME END, VALUES ("Score — each player", created automatically).
30. Clicked "+ Move" under TURN. A list "What can players do?" opened.
31. Chose "Move a tile from their Tiles to…". Dialog "Add a move": "Move a tile from [their Tiles] to [Board] on [any empty space]", "Only one fits on a space" (checked), "When it arrives", "then their turn [ends] [goes on] [is finished for this round]", "Add this move", "Not now". Right route; defaults already match item 4.
32. Typed "Name" = Place a tile.
33. Checked the defaults: "their Tiles", "Board", "any empty space", "Only one fits on a space" ticked, "ends" selected. No clicks.
34. (Shared with item 5) clicked "Add this move" at the end of item 5.

Item 5: +1 Score per own adjacent tile (build steps 35 to 37, 3 steps; the "Add this move" click is counted under 34)
35. Clicked "+ add" under "When it arrives / On Board". A row appeared: [Score] [choose…] [×].
36. Changed "choose…" to "add" (options: "add", "set to", "add Score"). A number box "1" and a "for each" checkbox appeared.
37. Ticked "for each". A second row appeared: [their own | any | another player's] [tile | piece] [next to it | around it (all 8) | in their Tiles]. Defaults "their own", "tile", "next to it" were already right. Summary: "On Board: Score +1 for each tile of their own next to it".
- Then I clicked "Add this move" (the step 34 click). Toast "Added Place a tile. Also: On any empty space of Board · On Board: Score +1 for each tile of their own next to it." Rules now show "Place a tile" with tags "Tiles", "Board", "Score".

Item 6: game ends when the board is full, highest Score wins (build steps 38 to 40, 3 steps)
38. Clicked the "+" beside GAME END. A list: "Tiles · A player's Tiles is empty", "Tiles · Every Tiles is empty", "Board · Someone gets 3 in a row on Board", "Board · Board is full", "Score · Score reaches 10", "Game · Nobody can do anything", "Game · A new round starts — the game ends after N rounds", "Game · After 20 turns".
39. Chose "Board · Board is full". A banner appeared: "The check found that this game can get stuck. It is counted at the top." (It cleared after step 40.) Dialog "Who wins?": "Most Score", "No winner", "✓ a tie shares the win", "Choose the winner later".
40. Clicked "Most Score". Result: "Is full" card (Board: [Board]) and "Winner: Most Score". Header "No way to win" cleared.

Board and pieces check (not counted): clicked "Fit" on Board and pieces.

Totals of build steps: setup and sort-out 7 (incl. 2 looks), item 1: 8, item 2: 7, item 3: 4, item 4: 5 (incl. the shared "Add this move"), item 5: 3, item 6: 3. Sum 36 (with the Add this move click counted once, under item 4). Wrong turns in the app: 0. Looks: 2.

Playtest (item 7), Try it (not counted as build steps)
- Clicked "Try it" (header). Seat "Player 1", Players "2", Edit (off, never turned on), "Same cards again", "New shuffle", "Step back", "Play it out", −/Fit/+, "What happened 0", "More tools".
- Clicked "Fit" (no effect on the clipped bottom row). Tried "−" (already at "Smallest"). Scrolled inside the table box to reveal row 5.
- Placements (each = click a tile in the hand, prompt "Place a tile: Tile, choose a space", click the space):
  1. Player 1, row 1 col 1. Own neighbours 0. Score P1 = 0 (by hand 0). Right.
  2. Player 2, row 1 col 2. Own neighbours 0 (left is P1). Score P2 = 0 (by hand 0). Right.
  3. Player 1, row 2 col 1. Own neighbours 1 (above). Score P1 = 1 (by hand 1). Right.
  4. Player 2, row 2 col 2. Own neighbours 1 (above). Score P2 = 1 (by hand 1). Right.
  5. Player 1, row 3 col 1. Own neighbours 1 (above at row 2). Score P1 = 2 (by hand 2). Right.
  6. Player 2, row 3 col 2. Own neighbours 1 (above; left is P1). Score P2 = 2 (by hand 2). Right. Screenshot 062 shows "You (Player 1) Score: 2" and "Player 2 Score: 2".
- Placements 7 to 15: a loop picked the next empty space in reading order (row 1 col 3 onward). Screenshot 064 after 15: "You (Player 2) Score: 3 Tiles (6)" and "Player 1 Score: 2 Tiles (5)". Matches my count (P2 3, P1 2).
- Placements 16 to 20: row 4, cols 1 to 5. Screenshot 067 after 20.
- Placements 21 to 25: row 5, cols 1 to 5. Board full after 25. Screenshot 069.

## Prompts the tool showed me

1. Sign-in: "SIGN IN", "SIGN IN WITH GOOGLE", "Forgot password?", "Create one". Answered with the given account.
2. "New game" dialog: "Name" (text), "Start from" (dropdown: "Blank", then 21 example games such as "Hedgerows", "Brownout", "Reversi", "Checkers"), "Players" (two number boxes, default 2 and 4), "CANCEL" / "CREATE". I left "Blank", set max 3, named it. Unclear: nothing. I did not need the examples.
3. Sort-out panel "RULES": "Play · No moves yet" (Show, Add a move) and "Game end · No way to win yet" (Show, Add an end rule), footer "Fix problems first". I read it, used the same actions later.
4. Pieces dialog: "Name"; "Whose" with "Each player" / "Nobody — shared"; "How many" (1); "Start" with "off the table" / "in front of each player" / "on Board, first space"; summary "✓ 1 piece for each player, off the table, in Supply"; "Cancel" / "Add". Answered: Each player, 13, in front of each player, Tile. Clear enough, except that the piece's colour is NOT asked here.
5. Value dialog: "Name"; "Whose" "Each player" / "Nobody — shared"; "Starts at" 0; "Cancel" / "Add". Answered Score, Each player, 0.
6. "What can players do?" list (Find box; "Move a tile from their Tiles to… · draw, hit, take, deal, top, move, place, put"; "Score · Add"; "Score · Take away"; "Score · Set to…"; "A button · bank, stand, pass, skip, fold"; "Roll — needs a die"; "Draw or deal — needs a deck"; "Shuffle — needs a pile"). Chose the first. Clear.
7. Add a move dialog: "Let players move a tile?", "Move a tile from [their Tiles] to [Board] on [any empty space | next to one of their own | next to any piece]", "✓ Only one fits on a space", "When it arrives / On Board / + add", "Name", "then their turn [ends | goes on | is finished for this round]", "✓ On any empty space of Board", "Add this move" / "Not now". Answered as in item 4 and 5. Unclear: what "ends" means versus "goes on" (I took "ends" as the turn passing to the next player; the play confirms it).
8. Effect row: "Score" / "choose…" (add, set to, add Score) / "×"; after "add": "change", "1", "for each"; after the tick: "their own | any | another player's", "tile | piece", "next to it | around it (all 8) | in their Tiles". Answered: add 1, for each, their own, tile, next to it. Unclear: "next to it" is not defined, so I took it as the four sides (up, down, left, right). The game agreed with my four-side count.
9. Game end list: "Tiles · A player's Tiles is empty"; "Tiles · Every Tiles is empty"; "Board · Someone gets 3 in a row on Board"; "Board · Board is full"; "Score · Score reaches 10"; "Game · Nobody can do anything"; "Game · A new round starts — the game ends after N rounds"; "Game · After 20 turns". Chose "Board is full".
10. Banner after choosing game end: "The check found that this game can get stuck. It is counted at the top." It did not say what was stuck. It cleared once I picked a winner.
11. "Who wins?": "Most Score", "No winner", "✓ a tie shares the win", "Choose the winner later". Answered "Most Score" and kept the tie rule ticked.
12. Try it banner: "Now showing Player 2, whose turn it is. Stay on one seat" (a link). It appeared after each change of turn. I never clicked it.
13. End: "Game over. Winner: Player 2", "Same cards again", "New shuffle", "Step back". Plus a scoreboard "1. Player 2 3 Winner", "2. Player 1 2".

Questions I expected but was not asked:
- Whether tiles start on the board or in hand (I expected a question; it was a dropdown in the Pieces dialog).
- Whether the tile colour should be per player (I expected it in the Pieces dialog; it was a separate "Colour" dropdown on the piece afterwards, default "—").
- Whether the board should be placed in the centre of the table (no question).
- Which spaces count as "next to" (no explicit question; the option was hidden behind a tick box).

## The played game

- Placements, first six (by hand):
  1. P1, (1,1), Score after 0. Own neighbours 0. Right.
  2. P2, (1,2), Score after 0. Own neighbours 0. Right.
  3. P1, (2,1), Score after 1. Own neighbours 1 (above). Right.
  4. P2, (2,2), Score after 1. Own neighbours 1 (above). Right.
  5. P1, (3,1), Score after 2. Own neighbours 1 (above). Right. (Score in hand: 2.)
  6. P2, (3,2), Score after 2. Own neighbours 1 (above; left is P1). Right. Screenshot 062 shows "You (Player 1) Score: 2" and "Player 2 Score: 2".
- Final board (25 placements; P1 placed 13, P2 placed 12, P2 has 1 tile left):
  Row 1: P1 P2 P1 P2 P1
  Row 2: P1 P2 P2 P1 P2
  Row 3: P1 P2 P1 P2 P1
  Row 4: P2 P1 P2 P1 P2
  Row 5: P1 P2 P1 P2 P1
- Final Scores: Player 1 = 2 (vertical pairs at column 1, rows 1 to 3). Player 2 = 3 (vertical pairs at column 2, rows 1 to 3, plus the horizontal pair (2,2)-(2,3)). Confirmed by the labels "Player 1 Score: 2" and "You (Player 2) Score: 3" in screenshot 064, and "Player 2 3 / Player 1 2" on the scoreboard at the end.
- Announced: "Game over. Winner: Player 2". Correct.

## Where I had to write a rule myself

- The placement scoring: the "+ add" then "add" then "for each" composition ("Score +1 for each tile of their own next to it"). Nothing offered it ready-made; I composed it.
- The name of the placement move ("Place a tile"), typed.
- The meaning of "next to it" (four sides) versus "around it (all 8)". I picked "next to it", and the game's Score matched a four-side count.
- The game end and winner: "Board is full" then "Most Score" (plus the default tie rule).
- "Player's colour" for the tiles (so each player's tiles are their colour).

## Words and ideas I had to work out

- "Pieces" vs "Tokens" vs "Pile": I chose Pieces (one "Tile" per player, starting in their hand).
- "Whose" (Each player vs Nobody — shared): decides one score per player or one for the table.
- "Starts at" 0 for the value; "Starts as" on the Score panel.
- "Move a tile from their Tiles to…": this is the placement action.
- "Only one fits on a space": the one-per-space rule (default ticked).
- "then their turn [ends | goes on | is finished for this round]": "ends" passes the turn.
- "Shows" / "Colour: Player's colour": the piece's colour follows the player's seat colour.
- "Each player gets 13 in Tiles (each player)": the starting count and where they sit.
- "Board is full", "Most Score", "a tie shares the win": game end and winner.
- "Take-backs and end turn": a default section under GAME END that I did not read.

## Things the tool did that I did not ask for

- Created the default table parts (Title, Turn, Players, You, Log, Actions) as ticked items, and the default "On your turn" section under TURN.
- Created "Score — each player" under VALUES when I added the Score value.
- Created the "Tiles" and "Board" entries in the "Place a tile" summary, plus "Take-backs and end turn" under GAME END.
- Created "CALCULATIONS AND ROUTINES": "Game winners" and "Player score" once I picked a winner.
- Set the board to 8 by 8 by default; the Tile piece to a "Card" shape by default.
- Showed "Stay on one seat" banners during play, and a "Step back" and "Play it out" set of tools.
- Showed a banner "The check found that this game can get stuck" after I picked game end, before the winner was set.
- Showed "No problems found" / a problem counter in the header, and "Saved" after each change.
- Created the Tile pieces in the "NOT ON THE TABLE" tray automatically, with "13 Tile" as a chip.

## Things I wanted that I could not find

- Centring the board in the table: there is no obvious "centre" control; "Tidy" reflows all the parts, and I did not try dragging the board (I did not test whether dragging works).
- A visible way to set the tile colour when I create the piece. It is a separate "Colour" dropdown after creation, default "—".
- A way to zoom the Try it table so the whole board fits in the frame. "−" was already at "Smallest"; "Fit" still clipped the bottom row; I had to scroll the hidden box.
- An explanation of "next to it" (four sides or eight) on the screen.
- A plain-English summary of the finished rules (the Rules page lists headings, not the full rule text).
- Why the stuck warning was raised, or what was stuck.

## The 5 worst problems for building

1. Per-placement scoring is hidden: "+ add" → "add" → tick "for each" → then a second row of three dropdowns. The tick box is the only sign it exists, and "next to it" is not defined on screen.
2. Board placement and the Try it frame: the board stayed under the player areas and cannot be centred easily; the Try it table clips the bottom row at the smallest zoom, and "Fit" does not fix it. I had to scroll the hidden box.
3. Defaults that are wrong for "each player" games: Value "Whose" defaults to "Nobody — shared"; tile Colour defaults to "—" and is set on the piece, not in the Pieces dialog. Both are easy to miss, and tiles show no player colour until I found it.
4. The stuck banner ("The check found that this game can get stuck. It is counted at the top.") appears after picking the game end, does not say what is stuck, and then goes away on its own once the winner is chosen.
5. The turn banners in Try it ("Now showing Player 2, whose turn it is. Stay on one seat") move the whole table down after each placement, so the board jumps on screen, which makes repeated clicking fragile (a user would also see this).

## Scripting mistakes (not app problems)

- Typed 13 for the Pieces "How many" into the first number box on the page, which was the Board's Rows box (Rows became 13). Fixed by selecting the board and clicking Rows "−" eight times back to 5, and typing 13 in the correct box. The fix took 9 extra clicks; not counted as build steps.
- Strict-mode error: getByRole('button', {name: /^add$/i}) matched the palette "Add" and the dialog "Add". Used the dialog-scoped button.
- The "Whose: Each player" button in the Value dialog is a plain button (not matched by exact role name). Used a text match instead. The "+ Move" button and the header "Try it" button failed for the same kind of reason.
- The Try it "−" zoom button was already "Smallest" (disabled), so I could not zoom out.
- Mouse wheel over the Try it table did not scroll it; I scrolled the element's scrollTop in code instead.
- After a banner moved the table, my first pick-a-tile call had no tile in the visible hand; fixed by scrolling to top for the pick and to bottom for the space.
