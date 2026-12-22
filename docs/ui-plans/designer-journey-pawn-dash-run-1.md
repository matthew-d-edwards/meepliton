# Pawn-race designer journey, run 1 (build steps)

- Tester: first-time designer, cannot code (agent-driven, headless Chromium, viewport 1400x900).
- Account: matt@dev.local (signed in via the sign-in page).
- Game: "Two Pawn Dash M" (new, from "Blank"). Game id is in the URL: `/designer/662b9164-58f4-4f6f-a472-08c6946086f2`.
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw28/keep/ (001 to 037). Step log: /tmp/claude-0/s/893675177782/scratchpad/cw28/notes.md

## Outcome

| Item | Status |
|---|---|
| 2–4 players | Done (New game dialog: Players 2 — 4; Game tab shows Min 2, Max 4) |
| Track of 20 spaces, one line | Done, with a detour (see steps 5–8) |
| 2 pawns per player, off track | Done (Each player gets 2, "Supply (each player)") |
| One six-sided die | Done (Dice: "die1", sides 6) |
| Choose one of two pawns, move by roll, pass turn | Partly. Move exists (roll, move, pass) but the pawn choice is not wired yet ("Pawn" choice has From = "Choose") |
| Capture sends pawn back to start | Skipped (not built) |
| Stop at last space ("home") | Skipped (not built) |
| Win when both pawns home | Skipped (not built). Game end still "No way to win yet" |
| Show whose turn and last roll | Partly. Turn part and "Player 1's turn" are on the table by default; last roll shown by die face. Not verified in play |
| Play one whole game in Try it | NOT DONE. I did not open Try it (build time ran out). Nothing was played, so no announcements to report |

Total build steps (clicks + typed fields): about 45. Wrong turns: 5 (Track Paint "+" route, Set up tab, Ready-made dialog, a separate "Roll Die" move that had to be deleted, and an auto-filled duplicate roll in the pawn move). Header to-do count: "2 to do" (Play: No moves yet; Game end: No way to win yet) at first, later "1 to fix" and "Game end · No way to win yet".

What the played game announced at the end: N/A (not played).

## Steps, in the order I did them

Track item (approx. 17 steps, wasted about 8):
1. Signed in: typed "Email" matt@dev.local, "Password" MattPass1, clicked "Sign in". Why: needed the login. Result: redirect to /designer after a wait. Right route.
2. Clicked "New game" (header). Dialog "New game": Name, Start from (Blank), Players 2 — 4. Right route.
3. Typed Name "Two Pawn Dash M", kept "Start from" = "Blank", clicked "Create". Right route.
4. Header showed "2 to do": opened it. Panel "RULES": Play · No moves yet (Show, Add a move); Game end · No way to win yet (Show, Add an end rule). Closed it.
5. Clicked "Board & pieces" (left nav). Clicked palette "Track" (Game things). Why: a track is the natural board for a race. Result: Board > Track added, settings opened on the right. Right route.
6. Paint tab: clicked Spaces "+" 10 times to 20. Why: I thought Spaces was the length. Result: track wrapped into two rows (U shape). WRONG TURN (the count is not the layout).
7. Clicked "Set up" tab (wrong: "No pieces yet / Take off", placing pieces only). Look tab: only "Picture". Details tab: Who sees (Shared, Everyone, All), Values "+ Add a value". All WRONG TURNS, 3 steps.
8. Details > "Advanced" (collapsed; expanded). Scrolled panel. Found "Starting layout": "Fill the board for me with" = "A track of steps"; "Steps on the track" = 20; "Loops back to the start" left off. Right route.
9. "Board shape (width divided by height)": empty field with placeholder 5; typed 20. Result: track became one straight line of 20 spaces (Spaces: 20 of 400). Right route, but only found by guessing what the field meant.

Pieces item (approx. 4 steps, wasted 0):
10. Palette "Pieces". Auto piece "piece" in "Table (1)". Right route.
11. Ticked "Each player", typed Count 2, Shape → "Disc". Selects auto-set Colour → "Player's colour" and "in" → "Supply (each player)". Right route. Unrequested: a "text" chip appeared under "Shows".

Die item (2 steps, wasted 0):
12. Scrolled palette, clicked "Dice". Created "die1", sides 6. Right route.

Rules item (approx. 15 steps, wasted 5):
13. Left nav "Rules". Turn section shows "+ Move" and a group "On your turn" (Who: "One at a time" selected; Clock: "Off" selected; buttons "Ready-made", "Step after").
14. Clicked "Ready-made" (text locator failed; clicked by position). Dialog "Ready-made parts" (Turns / Cards / Score; Draw up to, When everyone has played, Secret pick, Take turns, Bid, Keep drawing). None fits. WRONG TURN; closed with Escape.
15. Clicked "+ Move" in the Turn section; menu "What can players do?". Picked "Die · Roll Die". Created "Roll Die — Roll the die" (Does: "Do Roll the die"). Header then showed "1 to fix" and "Play · Turn never passes". Right route, but it became a separate alternative (see 17).
16. "+ Move" again, picked "Piece · Move your piece forward by the roll along Track". The tool auto-filled three steps: "Do Roll the die", "Then Move each of [your pieces on] [Track] forward by [the roll of the die]", "Then Pass the turn to [the next player]". Right route for the pawn move, but the roll is duplicated (WRONG TURN as a result of step 15).
17. Scrolled to the top. The Turn section now reads "On your turn, one of:" with two alternatives: "Roll Die" and the pawn move. Wrong structure. Expanded "Roll Die", clicked its trash icon. Toast "Delete Roll Die  Undo". No confirm dialog. WRONG TURN (wasted 2 steps).
18. Clicked "Add a choice" under "Player chooses" on the pawn move. Result: "Choice: one thing" with Name, "What does the player give?" (One thing / Several things / Things in an order / A number / Amounts / Some text), From = "Choose". Right route.
19. Typed Name "Pawn". Clicked From "Choose": list: all players / the other players / the players in turn order / Supply · piece ×2 each / the current player's supply · piece ×2 each / Dice · die ×1 / a list… / Work it out › / New place… No "your pawns on the Track" entry.
20. Clicked "Work it out ›": only those that… / sorted by a value… / a value for each one… / the first few… / all but the first few… / in the opposite order… / without one thing… / every space of a board / every piece on a board … I stopped here (time budget).

Subtotals: right-route steps about 33; wasted about 12 (Track Paint route 1, Set up/Look/Details 3, Ready-made 2, Roll Die duplicate 2, auto-filled roll duplicate 1, Delete step 2, plus the extra clicks).

Still open for the pawn item: choose the From (for example "every piece on a board" → "only those that…" your pieces on Track), then the "Does" step must use "Pawn"; capture and home rules; end rule "Game end"; then Try it.

## Prompts the tool showed me

- New game dialog: "Name", "Start from" (Blank), "Players" 2 — 4, buttons "CANCEL", "CREATE". I answered Name, Blank, 2–4. Nothing unclear.
- Turn to-do panel: "Play · No moves yet" / "Game end · No way to win yet" / "Fix problems first". Expected a clearer "what do I do next" but it is just a list.
- Track "Starting layout": "Fill the board for me with" (Nothing, I will place spaces myself / A grid of squares / A honeycomb of hexagons / A track of steps), "Steps on the track", "Loops back to the start". I chose "A track of steps". Not clear whether "Steps" and the Paint "Spaces" count are the same value (they agreed at 20).
- Board shape: "Board shape (width divided by height)" with the text "Spaces: 20 of 400 ... Links: 38 of 800". Not clear what 5 meant or that a shape of 20 gives a line.
- Who/Clock (On your turn): "One at a time" default, "Off" default. Fine.
- Choice: "What does the player give?" "Needs a choice" under From. I expected a question like "which pawn?" and did not get one.

No dialog asked me a question I had expected but was not asked, except that the pawn-move creation did not ask which pieces to move: it filled "your pieces on Track" by default, which was not what I wanted.

## Where I had to write a rule myself

- The pawn rule: I wanted "The player picks one of their pawns; move that pawn forward by the roll; pass the turn". The tool offered a template move "Piece · Move your piece forward by the roll along Track" which moved ALL "your pieces on Track" and did its own roll. I could not find a direct "the pawn I picked" link without a From filter. Stuck at From → Work it out.
- Did not reach capture, home, win or end-of-game rules (Add an end rule was never used).

## Words and ideas I had to work out

- "Steps on the track" vs "Spaces" (Paint tab) vs "Board shape". Only "Board shape" gives a line.
- "Supply" (off track) vs "Table" vs "Track, first space" for starting pieces.
- "Each player gets 2 in Supply". "Supply" meant pieces not yet on the table.
- "Move" vs "Ready-made" vs "Step after" vs a "Choice".
- "Work it out" = filter/sort the list of things.
- "Turns: one of:" — several moves become alternatives, not a sequence. Not obvious.

## Things the tool did that I did not ask for

- Added a "text" chip under "Shows" on the pawn piece.
- When I ticked "Each player", it changed Colour to "Player's colour" and "in" to "Supply (each player)" by itself. Helpful, but not asked.
- Choosing "Piece · Move your piece forward…" auto-filled three steps (roll, move, pass turn), including a roll that duplicated the separate Roll Die move.
- The Dice piece appeared in a "Dice (1)" area on the board and the die face shows 0.
- The "Player 1's turn" line and "Waiting for Player 1..." were placed by default.

## Things I wanted that I could not find

- A way to say "the pawn the player chose" in a move (I found only "Choose" with a From list).
- A plain "sequence" for turn steps: I had to fight the "one of:" alternative.
- A visible "last roll" value: the die face works only if I knew to use it.
- A guided path from "Track" to "Pawn on the track". I had to read dropdowns and guess.
- A clear "home" (stop at last space) rule: not yet found.

## The 5 worst problems for building

1. The "Pieces" / "Track" pawn move has no obvious way to choose one pawn. "Choose" leads to a From list that does not include "my pawns on the track". Filter layers ("Work it out") are deep and unclear.
2. Adding a move from "+ Move" creates alternatives ("one of:") rather than a sequence, and a template move auto-fills steps (including a second roll). Easy to create a wrong turn without knowing.
3. Track size is set in three places (Paint "Spaces", "Steps on the track", "Board shape") with unclear meaning. Board shape is empty with a placeholder 5, which is easy to miss.
4. Ready-made parts list is card-game oriented; no roll-and-move pattern.
5. Several sections are collapsed by default (Advanced, Rules under On your turn, Take-backs and end turn), so the needed controls are hidden until you open them.

## Scripting mistakes (not app problems)

- Text locator "Set up", "Look", "Details", "Ready-made" timed out (CSS uppercase/hidden labels). Clicked by coordinates instead.
- Sign-in click returned before the redirect; had to wait for the URL.
- Clicked (900,260) on the board while trying to close a panel; it only selected the Players frame (nothing changed).
- A fill-then-press with a stale locator timed out once; re-located the field.
