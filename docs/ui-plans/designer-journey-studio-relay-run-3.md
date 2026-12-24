# Relay in Studio, first-time designer (run 3)

- Tester: AI agent acting as a first-time designer who cannot code (subagent cw47, Haiku 5.5)
- Account: matt@dev.local
- Game: "Relay M3", Blank, id 20317a74-b1da-4360-9792-0c3b715b8d64, Studio at /designer/20317a74-b1da-4360-9792-0c3b715b8d64/studio
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw47/keep/ (001–127)
- Raw step log: /tmp/claude-0/s/893675177782/scratchpad/cw47/steps.txt (94 logged steps)

## Outcome

Played to "Game over" in Try it with 2 players. Winner: Player 1, 26 to 24. Finished by route (a); no unbuilt parts.

- 1. Token piece, 15 pieces (Red/Blue/Green × 1–5): built.
- 2. Bag (shared, shuffled), Rack (per player, 4 from Bag at start), Row (shared), Scored (per player): built.
- 3. Score and Streak per player (start 0), Last colour (starts None): built.
- 4a. Arrival scoring (a token arriving in Row adds its Value to the player's Score): built, verified in play.
- 4b. Streak ≥ 3 → +5 Score and Streak reset to 0: built, verified (P1 Streak 2 → 3 gave Score 6 + 3 + 5 = 14 and Streak 0).
- 4c. Turn: place one token from Rack to Row, draw from Bag, pass the turn: built, verified each turn.
- 4d. Row max 6, "Row is full" refusal, "Clear row" button moves Row to my Scored without ending the turn: built, verified (refusal shown on the disabled button; CLEAR ROW moved 6 tokens; turn stayed with P1).
- 4e. Turn start with empty Rack → game ends, most Score wins: built, verified ("Game over. Winner: Player 1").
- 5. Played with the Seat dropdown (Player 1 / Player 2) to Game over: done.

Wrong turns: 3 failed attempts to deal Player 2 a hand before the working version (see below). Logged steps: 94. Scripted calls (c001–c162) are about 160; most are my driver's calls, not Studio actions.

## Steps, in order (summary; full list in steps.txt)

1. Signed in (email, password, "Sign in").
2. /designer: "NEW GAME" → "New game" dialog (Name, Start from, Players, CANCEL / CREATE). Name "Relay M3", Start from Blank, 2 players, CREATE.
3. "+ Piece kind" → "Token".
4. Token showed "no starting place" until a place existed. Made Bag first.
5. "+ Place" (Name; How many: one, shared / one for each player; Who sees the pieces: everyone / only its player / nobody; Starts with: nothing / Token; ADD). Made Bag, Row, Scored, Rack.
6. Token "New property": Name (text), Value (number), Colour (list, "Values, one per line": Red, Blue, Green).
7. Token table: "+ Row" per piece; each row has Name, Value, Colour. 15 rows.
8. Game tab: Last colour (list: Red, Blue, Green, None; starts None). Player tab: Score and Streak (number, starts 0).
9. Game starts: Shuffle Bag (Try 1 and 2 changed this; see below).
10. Token method "Place" (from Rack): Move this Token → Row; Move top of Bag → my Rack; End the turn.
11. Token event "this Token arrives at Row": Add arrived Value to current Score; If arrived Colour is game Last colour → Add 1 to current Streak, stop; Set current Streak 0; Set game Last colour to arrived Colour.
12. Player "Streak changes": If current Streak ≥ 3 → Add 5 to this player's Score; also Set this player's Streak 0.
13. Row: "refuse a piece here when…" → If Row's count ≥ 6 → Refuse "Row is full".
14. Game method "Clear row" (a button players press): Move everything in Row → my Scored.
15. Player "this player's turn starts": If current Rack's count = 0 → End the game, winner the player with the most Score.
16. Player property Dealt (yes/no, starts no). Turn-start line 1: If current player's Dealt is no → Run Deal, Set current player's Dealt to yes (stop). Moved to position 1 with ↑.
17. Saved, Restart, then played: P1 Blue 1; P2 Blue 4 (Streak 1); P1 Blue 3 (Streak 1); P2 Red 1 (Streak reset); P1 Red 2 (Streak 2); P2 Red 5 (Row 6); P1 Green 2 → refused ("Row is full"); CLEAR ROW; P1 Red 3 (Streak 3 → +5); P2 Green 5; P1 Green 2; P2 Green 3; P1 Green 4; P2 Green 1; CLEAR ROW (Row 6); P1 Red 4; P2 Blue 5; P1 Blue 2 → P2 Rack empty at turn start → "Game over".

## Player 2 starting hand: the tries

- Try 1: Game starts "Move the top 4 of Bag → the current player's Rack". Result: Player 1 got 4; Player 2 got none. After P1's first placement the turn passed to P2, whose Rack was empty, so "Game over. Winner: Player 1" appeared at once.
- Try 2: Ruleset "Deal" (Move the top of Bag × 4 → the current player's Rack), run from Game starts. Result: still only the current player was dealt. P2 Rack empty.
- Try 3 (worked): Player property Dealt (yes/no) and a turn-start check (Dealt is no → Run Deal, Set Dealt yes). P1 and P2 each got 4 on their first turn. P2's first hand: Blue 4, Red 1, Green 5, Green 3.
- Try 4: not needed.

## Where I got stuck or guessed

- Dealing to Player 2: Game starts "For each" loops over places only, with no "for each player". I guessed a per-player flag checked at turn start would work, and it did.
- Refusal: a refused move showed "— Row is full" on the disabled move button. No message box or toast.
- "Clear row" did not end the turn, matching the spec. I did not have to guess.
- "×" next to a Streak count in an If line: unclear what it removes (I used the line's own × instead).
- "my Rack" (Token method) vs "the current player's Rack" (game events): both mean the acting player, but the words differ.
- "Starts with: 0 Token" on Bag before rows existed: read as a count, not a setting.
- Value 1–5 range: "number" has no min/max field. I did not enforce the range; the values are 1–5 because I typed them.
- Try it kept the old "Game over" until I edited again; Restart was needed to see a new start.

## Dropdowns: what was offered vs what I needed

- Subject of an If line: choose…, the player whose turn it is, the current player's Score / Streak / Dealt / Rack's count / Scored's count, the game's Last colour, Bag's count, Row's count, any…, no…, how many…, New player property…, New game property…. Needed: current player's Dealt and Rack's count (both present). Missing: "each player" (needed for dealing).
- Value on an If line: choose…, yes, no (yes/no property); number or text entry otherwise. Needed: yes/no and numbers. OK.
- Comparison: =, ≠, <, ≤, >, ≥ for numbers; is / is not / is one of for yes/no or lists. OK.
- Action (do…): Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, Refuse. Needed: Run, Set, Add, Move, End the game, Refuse. All present.
- Run target: choose…, Deal, New ruleset…. Only one ruleset existed. OK.
- Winner for End the game: the player with the most Score (plus other choices). Needed: most Score. OK.
- Seat (Try it): Player 1, Player 2. Switches to the player whose turn it is. Needed: to view each hand. OK.

## What Try it showed

- Table state: Bag count, Row tokens, Last colour, turn label ("Your turn"), each player's panel (Score, Streak, Dealt, Scored, Rack). The other player's Rack shows as a count only.
- Rack cards are buttons; clicking a legal card places it. An illegal move shows its reason on the button ("— Row is full") and is disabled.
- CLEAR ROW button when the method exists.
- "Game over. Winner: Player 1" with each player's Score, Streak and Dealt.
- Restart resets to the setup; Step back exists.

## Words I had to work out

- Rack (hand) vs Scored (cleared pile) vs Row (shared table).
- "this player" vs "the current player" vs "my" (the acting player) in methods vs events.
- "Starts at" on a list property (starting value from the list).
- "Refuse" (blocks a placement and gives a reason).
- "Run" (runs a ruleset; I understood this only after Try 2).
- "stop" checkbox on an If line (ends the rule after that line if the condition held).

## The 5 things that would have helped most

1. A "for each player" loop in Game starts (deal a hand to every player). I had to make a per-player Dealt flag instead.
2. Number properties with min and max, so "Value 1–5" can be enforced.
3. A visible reason when a move is refused, near the card (not only on the disabled button).
4. One word for the acting player everywhere (my Rack vs the current player's Rack).
5. A clear label for the × on an If line's count, and a warning when a Starts-with count is 0.

## Scripting mistakes (not app problems)

- The first Name-property attempt typed "Name" into the piece-name box (renamed back to Token).
- The Deal ruleset name was typed into the Last colour property name box (renamed back to Last colour).
- Form and select lookups matched the wrong container several times; fixed by scoping to the form or the aria-label.
- An auto-play loop picked a card from the Scored pile instead of the Rack, so it did nothing for a few tries.
- The card-picking loop missed cards when the panel scrolled, and one helper reported "no enabled button" after a placement that had already happened. Each step was checked against the table text and screenshots.
