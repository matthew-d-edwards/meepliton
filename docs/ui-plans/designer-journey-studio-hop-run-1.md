# Hop in Studio, first-time designer (run 1)

Tester: AI agent playing a first-time designer who cannot code. Studio only (no Workshop, no other game). Account rick@dev.local.
Game: Hop R, id d8f0f25c-e0a7-47ef-acb2-8862fdbe8d23, URL /designer/d8f0f25c-e0a7-47ef-acb2-8862fdbe8d23/studio
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw54/keep/ (01–110). Step log: /tmp/claude-0/s/893675177782/scratchpad/cw54/steps.log

## Outcome

The game was built and played to "Game over" in Try it with 2 players. The end came with a tie: "Game over. Winners: Player 1, Player 2" with "Player 1 — Stones left 3" and "Player 2 — Stones left 3". The brief's rule was "the player with the most Stones left wins"; a tie gives no single winner, and Studio shows both players as winners.

The rule I built for the end: "If the current player's Stones left = 0 or the current player can do nothing → End the game, the player with the most Stones left wins". I did not check which clause fired at the end.

Per part of the brief (the brief's own numbering was not in my notes, so I label each part by what it does):

1. Board of squares (6 × 6, forward up for player 1, down for player 2): BUILT.
2. Shared Box for captured Stones (one pile, everyone sees it): BUILT.
3. Stones: two sets, one per player, placed on the Mat at the start: BUILT, but placement needed 12 clicks on a grid and a table of 12 rows.
4. Slide one square diagonally forward onto an empty square: BUILT after 5 rewrites of the test (see "Saying where a Stone may go").
5. Jump two squares diagonally over an enemy Stone, landing empty, and send the jumped Stone to Box: BUILT, verified in Try it (Box counts rose 1 → 2 → 3 → 5 → 6).
6. Crowned when a Stone reaches the far edge, and a Crowned Stone may move backward: BUILT and verified (label "Player 1's Stone Crowned"; the Crowned Stone then moved from row 1 to row 2, backward for player 1).
7. "Stones left" counts per player, computed from the board: BUILT and verified (6/6, then 5/5 after the first capture, then 3/3 at the end).
8. Game ends when the player to move has no Stones left or cannot move; winner is the player with the most Stones left: BUILT, but the tie case shows both players as winners and no tie-break is available.

Not buildable as briefed: nothing was impossible, but "a winner with the most Stones left" needs a separate check for ties, and I found no option for tie-breaking.

## Total steps and wrong turns

- Logged steps: S1–S87 (each Try it click is listed in the log).
- Wrong turns (all mine, scripting errors, not app bugs): 6 (S7, S11, S12, S24, S40, S64), plus one wrong plan (S72), plus one rule tried and rejected (S20).
- Real app confusions: 4 places where I did not know what to do next (see below).

## Steps, in the order I did them

1. Signed in at /sign-in with rick@dev.local / RickPass1 (email field, password field, SIGN IN). Landed on /designer.
2. NEW GAME → dialog: Name, Start from (Blank), Players (two number boxes, 2 and 4), CANCEL / CREATE.
3. Typed "Hop R" in Name, changed the second Players box from 4 to 2, CREATE. Studio opened on the Game tab.
4. Studio left bar: Game, Player; PIECES "+ Piece kind"; PLACES "+ Place". Game Properties: Players from 2 to 2.
5. "+ Piece kind", typed Stone, ADD. Message: "1 problem: Stone has no starting place — choose one under Stone".
6. "+ Place" → Name, Made of (a pile / a row / a fan / a board of squares), How many (one, shared / one for each player), Who sees the pieces (everyone / only its player / nobody), Starts with (nothing / Stone). Choosing "a board of squares" hid How many and Who sees and showed Rows / Columns.
7. Named it "Mat", board of squares, Rows 6, Columns 6. Mat then showed "Forward is [up] for player 1 [down] for player 2". (Wrong turn S7: typed "6" into the piece name box and renamed Stone to "6"; renamed it back.)
8. SAVE → "Saved".
9. Stone → "Starts in" (choose a place / New place… / Mat) → Mat. The piece table appeared with "#", "1 ×", "2 ×", "+ Row", "Paste rows".
10. Ticked "one set for each player"; the table doubled to 12 rows; "+ Row" clicked 4 more times to get 6 rows per player.
11. Placed each Stone on the grid by clicking squares (labels Sto1·P1 ... Sto6·P2). The first pass clicked fixed coordinates and missed after the table grew (wrong turn S11); redone by square position.
12. Stone → New property: Crowned, Type yes/no, Filled in changes in play, Starts at (unticked), ADD. (Wrong turn S12: first try renamed the piece to "Crowned".)
13. Player → New property: Stones left, Type number, Filled in worked out, ADD. Formula row "1 [number… ▾] [0]" then "+ If".
14. Formula: number… → the number of → Needs which pieces (choose…, player, Stone on Mat, Stone anywhere) → Stone on Mat → "+ where" (a button) → [choose…] [= ] → its owner → this player. Summary: "the number of Stones on Mat where owner is this player". Try it showed "Stones left: 6" for player 1.
15. Place "Box": Name Box, Made of a pile, How many one shared, Who sees everyone, Starts with nothing. Try it showed "Box: empty".
16. Stone → Methods → New method "Slide", "players do this with a Stone from" Mat, ADD. Method card: "choose [a Stone from Mat ▾]", "to [— nothing ▾]", "+ line" menu (If…, Refuse…, Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, For each).
17. "to" → a space on Mat. Hint: "Nothing moves here". Then "Any space + test" and "Any space".
18. "+ test" → subject list. Built the Slide rule in order (details under "Saying where a Stone may go").
19. Move line: what moves = this Stone; to = the chosen space → "Move this Stone to the chosen space". Then "+ line" → End the turn.
20. Save. Try it: P1 Stone row 5 col 2 offered row 4 col 1 and row 4 col 3, plus row 3 col 4 (two squares away; the rule was too loose, fixed by adding "next to (8 around)" in the test, see the Stone-movement section).
21. Moved to row 4 col 1; seat switched to Player 2 automatically.
22. Stone → New method "Jump", from Mat (ADD). Test: where the chosen space is "exactly 2 away from" this Stone, AND diagonal, AND has no Stone, AND the space between this Stone's space and the chosen space has another player's Stone, AND (forward for this Stone's owner OR this Stone's Crowned is yes).
23. Jump lines: "Move the Stone on the space between this Stone's space and the chosen space to Box"; "Move this Stone to the chosen space"; "End the turn".
24. Stone → "+ this Stone arrives at…" → Mat → "If [this space] is [on the far edge] for [the arrived piece's owner] → Set [the arrived piece's Crowned] to [yes]". Saved.
25. Game tab → "+ a turn starts" → If [the current player's Stones left] [=] [0] → End the game, who wins [the player with the most Stones left], "+ or" [the current player can do nothing]. Saved.
26. Played in Try it. P1 Jump row 4 col 1 → row 2 col 3 (captured P2 Stone at row 3 col 2; Box 1). P2 Slide, P2 Jump (Box 2, 3), etc. P1's Stone reached row 1 col 2 → "Player 1's Stone Crowned".
27. Played on with the first offered move each turn (M1–M16, logged). Game over after M16.

Try it: the by-hand moves are in steps S39–S85 of the log (Box went to 6 captured Stones in total). Then 16 greedy moves (M1–M16) to Game over.

## Where I got stuck or guessed

- S19: after "to → a space on Mat", the test subject list had no diagonal or adjacency choice; I had to go through "where the chosen space is" to reach space relations.
- S20: picked "the distance from this Stone to the chosen space" as a number; the summary read "the chosen space's row = the distance…", which is not a valid rule. Rejected.
- S22: "the space … steps from…" has direction and relation selects; it took two passes to see that "steps from" + "diagonal" is a valid choice.
- S35: diagonal accepts any distance along the diagonal (a Slide to two squares away was offered). Fixed by adding "next to (8 around)" (default was "next to (4 sides)" — 8 around is the one I needed).
- S47: "the space between…" only appears when I opened the "where" subject; it needs two ends (this Stone's space and the chosen space) before it works.
- S49: Move's "what moves" has no option for the Stone on a space between two squares. I needed "the top Stone of…" with the space between, and the wording changed to "the Stone on…".
- S54, S61, S68: a top-bar message ("Needs where it goes", "Needs a value", "Needs what to test") remained after I saved. I could not tell which line caused it; the saved rules still worked in Try it.
- S63: the "+ a turn starts" card's "+ line" menu also has End the game; choosing it adds an unconditional line. I had to delete it and use the If's "do…" select.

## Saying where a Stone may go (Slide and Jump): what I tried in order

1. Chose "a space on Mat" for "to": hint "Nothing moves here", then "Any space + test".
2. Test subject list (after "+ test"): this Stone's Crowned, owner, the chosen space's row, column; no adjacency or diagonal option.
3. Tried "the chosen space's row = the distance from this Stone" → rejected, not a valid rule.
4. "where the chosen space is" → "the space … steps from…" → direction (up, down, left, right, diagonals, forward, back, of) and relation (next to, exactly N away, in a straight line, diagonal from, forward of, has no Stone, has another player's Stone, edges). Used "is diagonal from this Stone's space" (accepted any distance).
5. Added "has no Stone" (AND), "forward of this Stone's space for this Stone's owner" (AND), then "or this Stone's Crowned is yes" (OR; the app added parentheses itself).
6. Tested in Try it: two-square targets appeared, so added "next to (8 around) this Stone's space". Fixed.
7. Jump: "exactly 2 away from" (accepts straight lines too), AND "diagonal from", AND "has no Stone", AND "the space between this Stone's space and the chosen space has another player's Stone", AND the forward/Crowned OR clause.

## Dropdowns: offered vs needed

- Game "Filled in": changes in play / worked out. Needed: worked out for "Stones left" (not offered first). Worked.
- Player / Stone "Who sees": everyone / only its player / nobody. Needed: everyone (default).
- "Starts in": choose a place / New place… / Mat. Needed Mat.
- Method "choose": — nothing / a Stone from Box / a Stone from Mat. Needed a Stone from Mat.
- Method "to": — nothing / a space on Mat. Needed a space on Mat.
- "+ line": If…, Refuse…, Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, For each. Needed: If, Move, End the turn, Set, End the game.
- Test subject (a Stone's space): this Stone's Crowned, owner; the chosen space's row/column; my Stones left; the current player; a Stone's Crowned/owner; where the chosen space is; where this Stone's space is; players; Stones on the chosen space; Stones in Box/on Mat/anywhere; New player/game property. Needed: where the chosen space is (for space relations).
- Relation list (after "steps from"): next to (4 sides) / (8 around), exactly … away from, in a straight line from, diagonal from, forward of, in a clear line from, a painted step from, a number of steps from, on each edge (top, bottom, left, right, far), has no Stone, has a Stone, has another player's Stone, has … of Stone, row …, column…. Needed: diagonal from, next to (8 around), forward of, has no Stone, has another player's Stone, on the far edge.
- Move "what moves": choose…, this Stone, a Stone you point to…, the top of the chosen space, the top of Box, everything in the chosen space, everything in Box, New place…; after "the top Stone of…": the Stone on…. Needed: this Stone; the Stone on the space between (via "the top Stone of…").
- Move "to": the chosen space, Box, the bottom of Box, this Stone's space, the space between…, the space … steps from…, a Stone's space…, New place…. Needed: Box; the chosen space; this Stone's space.
- Winner: choose…, the current player, the player with the most Stones left, the player with the fewest Stones left, nobody, New player property…. Needed: the player with the most Stones left.
- Condition for end: the current player, the current player's Stones left, a Stone's Crowned/owner, players, the current player can do nothing, Stones in Box/on Mat/anywhere, New player/game property. Needed: the current player's Stones left, the current player can do nothing.

## What Try it showed

- Board squares are named "row R, column C" (1 = top). A movable Stone reads "row R, column C, Player N's Stone, Slide, or drag it"; a legal target reads "row R, column C, empty, Slide" or "…, Jump".
- Only Stones with a legal move are highlighted and offered. A Stone with both forward squares blocked was not offered (correct).
- Captures: Jumped Stones go to Box ("Box (n)"), and their owner's Stones-left count drops.
- Seat switches to the other player after each move; the top label reads "Your turn" or "Game over".
- Stones-left counts were correct throughout (6/6 start, 5/5 after the first capture, 3/3 at the end).
- Crowned: the far-edge Stone's label reads "Player 1's Stone Crowned" and can move backward.
- End: "Game over. Winners: Player 1, Player 2" and "Player 1 — Stones left 3", "Player 2 — Stones left 3". A tie is shown as two winners.
- Unknown: whether the game ended by "Stones left = 0" or by "cannot do anything" (the player to move had movable Stones on the board when it ended).

## Words I had to work out

- "Methods" = buttons a player can press. My Slide and Jump are methods on Stone.
- "Place" = where pieces can be (Box, Mat). "Piece kind" = Stone.
- "Test" = a condition on a chosen space. "+ where" = filter a set of pieces.
- "Filled in: changes in play" vs "worked out" (formula).
- "the chosen space" = the square the player points at.
- "Box" is a place, not a Stone; the captured Stones go there.
- "Crowned" is a Stone property (yes/no), not a method.
- "8 around" vs "4 sides" = adjacency including diagonals or not.

## The 5 things that would have helped most

1. Make "diagonal from" mean one step by default, or show a distance field next to it. I added "next to (8 around)" to get one step.
2. Offer "the Stone on the space between" directly in Move's "what moves", not via "the top Stone of…".
3. Show which line the top bar's "Needs …" message refers to; it stayed after saves.
4. Tie-break option for "the player with the most Stones left" (or a clear tie result, not two winners).
5. Remove or explain the "+ line" End the game entry in the Events card, which adds an unconditional line and is easy to hit by accident.

## Scripting mistakes (mine, not the app)

- Typed numbers and names into the piece-name header (renamed Stone three times). Fix: use the form with aria-label "New property" / "New method".
- Clicked fixed coordinates after the piece table grew. Fix: click by square label.
- Two Move lines added by accident on Jump; deleted the empty one.
- Chose a Stone at row 3 column 2 after it had been captured (wrong plan, S72).
- Chose "End the game" from the "+ line" menu instead of the If's "do…" (S64); deleted the stray line.
