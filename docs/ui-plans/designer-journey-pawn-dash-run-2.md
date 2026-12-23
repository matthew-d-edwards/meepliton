# Pawn-race designer journey, run 2 (build steps)

- Tester: first-time designer persona (cannot code), driven by a Playwright agent (Haiku 5.5).
- Account: jan@dev.local (designer test account). Start: Blank.
- Game name / id: "Two Pawn Dash J2" / dcf6482e-1505-47ee-bb16-c17469edbf40
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw29/keep/ (001–038)
- Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw29/steps.md

## Outcome

| Item | Status | Build steps (clicks + typed) | Wrong turns |
|---|---|---|---|
| 1. 2–4 players | Done (defaults) | 0 extra (Name typed in New-game dialog) | 0 |
| 2. Track, 20 spaces in a line | Done (defaults) | 2 | 0 |
| 3. 2 pawns per player, own colour, start on first space | Partly: colour, shape, start on track, per-player done. **Count of 2 did not stick** (still 1 per player per AT START and Supply (1)) | ~8 | 3 (count typed 2x, a duplicate piece created and undone) |
| 4. One six-sided die | Done (defaults, sides 6) | 1 | 0 |
| 5. Roll, then choose one pawn, move by roll, turn passes | Done, but tool also auto-added a second Roll in the Then stage (see below) | ~5 | 1 (Find typed, "Nothing found") |
| 6. Capture sends pawn back to start | Done (one dropdown) | 1 | 0 |
| 7. Pawn past last space stops on last space | Done (default "Stops on the last space") | 0 | 0 |
| 8. First player with both pawns home wins | Done (game-end rule: "Track · All of a player's pieces are on the last space of Track") | 2 | 0 |
| 9. Show turn and last roll | NOT checked (time ran out) | 0 | - |
| 10. Play one whole game in Try it (2 players) | **NOT DONE**: time budget exceeded; the header warnings say no test game finished | 0 | - |

Total build steps (clicks + typed fields, approx.): ~36, of which ~6 wrong turns or wasted steps (plus 3 scripting mistakes not counted).

**What the played game announced at the end:** not played. The only evidence is the designer's own checker, which warns:
"30 of 30 test games with 2 players hit a limit and never finished. They may go on for ever." and the same for 4 players. So the game as built is likely unfinishable (suspect: the Roll is in both the Play and Then stages, and/or pawns on the last space can still be chosen). I did not confirm the cause.

## Steps, in the order I did them

Group: Setup
1. Opened the app; landed on /sign-in. Typed Email `jan@dev.local`, Password, clicked "SIGN IN". Right route.
2. On the Workshop list, clicked "New game" (the label shows as "New game"; CSS uppercases it). Right route.
3. Dialog "New game": typed Name "Two Pawn Dash J2"; "Start from" left at Blank (I also selected Blank explicitly); Players 2 – 4 already set; clicked "CREATE". Right route. Subtotal: right 3, wasted 0.
4. Header "○ 2 to do" opened: RULES: "Play · No moves yet" and "Game end · No way to win yet". Read only.

Group: Item 1 (players)
5. Game tab already shows Min players 2, Max players 4. Right, nothing to do.

Group: Item 2 (track)
6. "Board & pieces" (left nav). Clicked "Track" tile under GAME THINGS. Dialog "Track": spaces "20", "Drawn as: One line" (both default). Clicked "Add". Right route, 20 spaces in one row.

Group: Item 3 (pawns)
7. Clicked "Pieces" tile. No dialog: created a piece "piece" with a Table area; right panel "Piece" opened. Right route (start point).
8. Piece panel: Shape "Card" -> "Disc" (options Card, Disc). Right.
9. Ticked "Each player" checkbox (at the checkbox, not the label). Result: "Each player gets 1 in Supply (each player)"; Colour auto-changed to "Player's colour". Right, one step covers "own colour".
10. Typed "2" into the "gets" field, pressed Tab; selected "Where the pieces start" = "Track, first space" (other option "Supply (each player)"). I chose Track first space because pawns are always on the track: no entry rule. Result: AT START still says "Each player gets 1 piece on space 1"; the track shows one red and one blue pawn on space 1.
    - WRONG (count): the number field shows 2, but the rule says 1 and Supply shows "(1)". 
11. Re-typed "2" (Ctrl+A, type, Enter). Still "Each player gets 1 piece on space 1". Wrong turn (no effect).
12. Pressed Escape and clicked a "More" position: that closed the piece panel. Could not reopen the piece panel: clicks on pawns select "Track" or "Row Supply". The header's "Details" button reopens the selection only.
13. Clicked "Pieces" tile again: created "piece2" (Disc, Player's colour, Table). WRONG turn. Clicked the toast "Undo": piece2 removed.
Subtotal item 3: right-route steps ~5 (tile, shape, each-player, start place, count typing); wasted ~6 (count x2, panel reopen attempts, piece2 + undo).

Group: Item 4 (die)
14. Clicked "Dice" tile. No dialog: created "die1" (sides 6 default, Shows face/sides, in Dice). Right, 1 click.

Group: Item 5 (roll and move)
15. Header "Add a move" -> menu "What can players do?". Clicked "Roll — needs a die". The page switched to RULES: "1. Play" with "Roll Die — Roll the die" (Player chooses: "Nothing: just a button"). Right.
16. Rules: clicked "+ Move" under TURN (menu: "Another thing they can do, instead of Roll Die" / "The next thing they do, after Roll Die"). Typed "move a piece" in Find: "Nothing found" (WRONG, wasted).
17. Cleared Find, clicked "The next thing they do, after Roll Die". Result: the tool created a second stage "2. Then" (roll, then move). I accepted the two-stage turn. Right-ish, not what I expected.
18. Second menu (for "Then"): clicked "Move a piece along Track". Dialog "Add a move": 
    - Which: "One of theirs, they choose" (default, right)
    - How far: "The roll of the die" (default, right)
    - Rolls it first: checked (default)
    - Past the end: "Stops on the last space" (default, right, = home)
    - Landing on another player's piece: "Nothing" -> changed to "Sends it back to where it started" (capture, right)
    - Name: typed "Move a pawn"
    - then their turn: "ends" (default, right)
    - Clicked "Yes". Right.
19. Tool then auto-added "Roll — Roll the die · Set Has rolled to yes · Only if not Has rolled" inside "2. Then" (before my move). Not asked for. Suspect: the Play-stage "Roll Die" and this roll may roll twice in one turn (not verified).

Group: Item 8 (win)
20. Clicked "No end yet — +" under GAME END. Menu "Game end" options: "Supply · A player's Supply is empty"; "Supply · Every Supply is empty"; "Track · A piece reaches the last space of Track"; "Track · All of a player's pieces are on the last space of Track"; "Game · After 20 turns". Chose "Track · All of a player's pieces are on the last space of Track". Right. Result: "All pieces there — All of a player's piece are on the last space of Track"; "Winner: the player whose pieces are all on the last space of Track".

Stop point
21. Header then showed "△ 2 to fix" with: "Warning: 30 of 30 test games with 2 players hit a limit and never finished. They may go on for ever." and the same for 4 players. I did not open the Try it page (time budget reached).

Totals: right-route steps ~30; wasted/wrong ~6 (count x2, piece2+undo, reopen attempts, Find typing).

## Prompts the tool showed me

- New game dialog: fields "Name", "Start from" (Blank, Hedgerows, Brownout, ... Checkers), "Players" 2 – 4; buttons CANCEL / CREATE. I answered Name, Blank, kept 2–4. Nothing unclear.
- Track dialog: "Track", "spaces" (20), "Drawn as" (One line / Rows of / A loop), button "Add". Answered defaults.
- Add a move dialog (the main prompt):
  "Let players move a piece along Track?" Which / How far / Rolls it first / Past the end / Landing on another player's piece / Name / then their turn ends | goes on / summary checkboxes / Yes | No. Answered as above. Clear. Expected question not asked: "How many pawns each player starts with" (this is where count belongs; I did not find a question for it).
- Game end menu: as listed above.
- Toasts: "Add Pieces / Undo", "Add Dice / Undo", "Add Roll Die / Undo", "Add a move / Undo", "Add a step to the turn / Undo".

## Where I had to write a rule myself

- The "Roll Die" move in Play (Player chooses "Nothing: just a button"). The tool did not ask whether the roll is a stage of its own.
- The move name "Move a pawn" (free text).
- Which stage the move belongs to: I picked "The next thing they do, after Roll Die", which made a separate "Then" stage. Then I had to accept or undo it. I could not tell from the menu wording that this makes a new stage.
- Pawn count: I could not write it (see below).

## Words and ideas I had to work out

- "Each player gets 1 piece on space 1" — "Each player" tick + "gets N" count + "in" = where the pieces start.
- "Supply" and "Track, first space" vs. "Supply (each player)" — I could not tell which is off-track; the summary line said "A piece off the track starts just before space 1" only after the move was added.
- "Shows: face / sides" for the die.
- "Stops on the last space" (= home), "Sends it back to where it started" (= capture).
- "Has rolled" — a value the tool added for the auto Roll.
- "Only if not Has rolled".

## Things the tool did that I did not ask for

- Added a Table area when I added the Pieces tile; then moved it to "Supply (each player)" once I ticked Each player.
- Auto-set Colour to "Player's colour" when I ticked Each player (good).
- Created a Roll inside the "Then" stage when I added the move (duplicate roll risk).
- Created a "Then" stage when I picked "The next thing they do, after Roll Die".
- Auto-created the "Has rolled" value.
- Added "Each player gets 1 piece on space 1" as a read-only AT START rule that does not reflect the count field.
- Changed the piece "Shows" to contain a "text" chip after I set Shape to Disc (unclear why).

## Things I wanted that I could not find

- A count of pawns per player that sticks (count field shows 2; rule and supply show 1).
- A way to reopen the piece settings on the board without re-adding it. Clicking the pawn on the track selects "Track"; clicking in the tray does nothing.
- An explanation of the "Track, first space" vs "Supply" choice.
- A way to say "a pawn already home cannot be chosen again" in the move dialog (I suspect this is needed for the game to finish).
- A place to see why "30 of 30 test games ... never finished" happens. The warning does not say which rule.
- A question asking how many pawns each player starts with (could not find one).

## The 5 worst problems for building

1. The count of pawns per player did not stick: field shows 2, rule and supply show 1. Could not fix it from the piece panel.
2. Reopening a piece's settings on the board is hard: pawns are tiny, clicks select Track or Row instead; the header "Details" only reopens what is selected.
3. The move dialog creates a second "Then" stage and a second Roll when I only wanted a move. The result is a double-roll risk, and the header now says "2 to fix" with "30 of 30 test games ... never finished".
4. No way to tell a pawn "already at home" should not move again (the move menu offers only "Stops on the last space" / "Must land exactly"). Likely the cause of the unfinished test games, but not verified.
5. Find box in the menus: typing a phrase that is not a label (e.g. "move a piece") gives "Nothing found" with no hint of the real label "Move a piece along Track".

## Scripting mistakes (not app problems)

- Used getByRole with exact "NEW GAME"; the button label is "New game" (CSS uppercase). Several retries.
- Used getByRole with "Move" / "+ Move" / "to do" / "to fix" and "2 piece" text locators; none matched the real labels. Used coordinates instead.
- A checkbox click that hit a hidden checkbox (side effect "text" chip under Shows).
- Clicked a page-level "More" instead of the piece-level one.
- Read a stale screenshot path once (file name off by one).
- Not counted as build steps.
