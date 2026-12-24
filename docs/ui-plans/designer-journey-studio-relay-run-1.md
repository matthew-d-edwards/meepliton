# Relay in Studio, first-time designer (run 1)

Tester: first-time designer persona (Haiku 5.5 subagent, cw45), headless Chromium via Playwright, one page kept open, viewport 1400x900. Only Studio was used. No other game was opened or copied.
Account: rick@dev.local
Game: "Relay R", id 74d39600-7bd8-4f07-a343-74beee67824d, Studio at /designer/74d39600-7bd8-4f07-a343-74beee67824d/studio
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw45/keep/ (001 to 051, in order)

## Outcome

Playable but wrong: the first build is partly in. One move works end to end, but the game is not finished and the scoring goes to the wrong player. I did not reach Game over. Time ran out at about 60 minutes of the 75.

Per item:
- 1. Token piece (Name text, Value number, Colour list Red/Blue/Green), 15 tokens, 5 of each colour: BUILT (15 rows entered with Paste rows). Value limited to 1 to 5: NOT BUILT (no range setting found; I only typed values 1 to 5).
- 2. Places: Bag (one, shared, nobody sees, starts with Token), Row (one, shared, everyone), Rack (one for each player, only its player), Scored (one for each player, everyone): BUILT. Shuffle Bag and deal 4 to each Rack at Game starts: BUILT.
- 3. Player Score and Streak (number, start 0, on the table): BUILT. Game property "Last colour" (list None, Red, Blue, Green; starts None): BUILT, shows on the table.
- 4. Turn action "Place" (method from Rack): BUILT. Its body is Move this Token to Row, Move top of Bag x1 to my Rack, End the turn. I put the refill and turn pass in the same place as the placing (option c, my choice).
- 4a. Streak and Last colour logic: NOT BUILT. Only "If where it went is Row, Add this Token's Value to the current player's Score" exists, and it misfires (see Try it).
- 4b. +5 bonus when Streak reaches 3: NOT BUILT.
- 4d. "Row is full" refusal and "Clear row" button: NOT BUILT.
- 4e. Game end when a turn starts with an empty Rack: NOT BUILT.
- 5. Try it, 2 players: one move played (Fern placed to Row, Bag 7 to 6, Player 1 Rack refilled to 4, turn passed). Score went to Player 2 (see Try it). Game over not reached.
- Total steps: about 110 actions. Wrong turns: 6 (listed in Steps).

## Steps, in the order I did them

1. Opened http://localhost:5173/designer. It sent me to sign-in.
2. Typed Email `rick@dev.local`, Password `RickPass1`, clicked SIGN IN.
3. My games list: clicked NEW GAME.
4. Dialog "New game": typed Name `Relay R`. "Start from" left at Blank. Players 2 to 4 left as the default (I did not narrow it to 2). Clicked CREATE.
5. Opened straight into Studio. Left column: Game, Player, PIECES +, PLACES +. Centre: Properties, Methods Players can, Events When, RULESETS, WHAT RUNS WHEN. Right: Try it.
6. PIECES +: a "Name" box with ADD appeared. Typed `Token`, Enter. Token now in the left list.
7. Token: "Starts in" showed "choose a place" (error: "Token has no starting place"). Left it for now.
8. Token > New property: typed `Name`, Type "text" (set in the table row after ADD). Clicked ADD.
9. New property `Value`, Type "number", ADD.
10. New property `Colour`, Type "list", ADD. A "Values, one per line" box did NOT appear for pieces; instead the new column had "list (1)" with a default value "Value 1".
11. Expanded "▸ list (1)" under Colour. Renamed "Value 1" to `Red`, then typed `Blue` and `Green` in "New value" and pressed Enter after each.
12. Clicked SAVE.
13. PLACES +: "Name" `Bag`, "How many": one, shared (default). "Who sees the pieces": nobody. "Starts with": Token. ADD. (Token count showed "Starts with: Token (0)" until I added rows.)
14. PLACES +: `Row`, one, shared, everyone (defaults). ADD.
15. PLACES +: `Rack`, one for each player, only its player. ADD.
16. PLACES +: `Scored`, one for each player, everyone. ADD.
17. Player: New property `Score`, Type number, Starts at 0. ADD. Then `Streak`, number, 0. ADD. Both show "On the table" ticked.
18. Game: New property `Last colour`, Type list, "Values, one per line": `None`, `Red`, `Blue`, `Green` (None first, so it starts at None). ADD.
19. Saved. Token: "Starts in" changed from "choose a place" to Bag.
20. Token: "Paste rows" > "Cells from a spreadsheet" > pasted 15 tab-separated lines (Name, Value, Colour), ADD ROWS. Bag then showed 15.
21. Game starts (under Events When, Game): clicked "▸ Game starts" (first click missed; second click opened it). "+ line" > Shuffle; target "Bag". "+ line" > For each > "player". Inside: "+ line" > Move > source "the top of Bag", count (set to 4), destination "that player's Rack".
22. Saved. Token: "+ event" > "this Token moves". Inside: "+ line" > If… > condition "where it went" "is" "Row" > action Add > amount "this Token's Value" > to "the current player's Score".
23. Token: "New method" `Place`, "from" Rack, ADD. Inside: "+ line" > Move > "this Token" to "Row"; "+ line" > Move > "the top of Bag" x 1 to "my Rack"; "+ line" > End the turn.
24. Saved. Try it: clicked Fern in the hand. Fern moved to Row. Bag 6, turn passed.
25. Stopped here (time).

Wrong turns, in order:
- Wrong turn A: I first selected a dropdown by page index. It was the Name column's type dropdown, not the New property one. Name became "list" and Colour became "number". I put them back (Name text, Colour list). This was my own scripting mistake, but the two type dropdowns look the same and sit in one table.
- Wrong turn B: a Move line picked the wrong source/destination when two lines had the same options. Fixed by setting them by index. Also my scripting mistake.
- Wrong turn C: the first click on "Game starts" did nothing visible (it moved after the Properties table appeared). Second click worked.
- Wrong turn D: I expected a Bag count of 15 right after adding Token; the place showed "Starts with: Token (0)" until rows existed.
- Wrong turn E: I expected Last colour to change when a token arrives; the event "Last colour changes" exists in the event list but I did not get to build it.

## Where I got stuck or guessed

- Piece Colour list: I expected a box to type Red/Blue/Green. It appeared only after the column was made, as a collapsed "list (1)" with a default "Value 1". I guessed to rename it.
- Places form: "How many" and "Who sees the pieces" were clear. I did not know how to make a Bag count of 15, so I guessed that Token rows are the pieces. It worked, but I had to find "Paste rows" myself.
- Events: "Game starts" uses "+ line" dropdowns with Shuffle, For each, Move. I expected an "Add a rule" button, not a list of verbs. Working out "For each > player" then "Move" inside took a few tries.
- "this Token moves" is the only Token event. I expected a "moves to Row" choice. I had to build "If where it went is Row".
- Amount slots (e.g. "Add ... to"): the slot is a combo box that shows "choose…" and I did not know to type to pick "this Token's Value". I found it by typing.
- "and/or" dropdown next to the If condition: it appears even with one condition, and I did not know what it does.
- I did not find where to set a 1 to 5 range on Value.
- I did not find where a "Row is full" message goes. Probably an If with a stop, but I did not build it.
- Turn order: "this Token moves" seems to run after "End the turn" in the same method. I did not know whether the event runs in order.

## Events: how I found "when something happens", what was offered on each object, what each gave me to use

- Game: Events When > "+ event" offered: "a turn starts", "Last colour changes", "a named event…". Game starts is a fixed row above it.
- Player: "+ event" offered: "this player's turn starts".
- Token: "+ event" offered: "this Token moves".
- Each event then gets "+ line", offering: If…, Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, For each. These were the verbs I used.
- The If condition offered: this Token's Name / Value / Colour, where it came from, where it went, the current player, the current player's Score / Streak, the game's Last colour, counts of places, "any/no/how many Token in <place>…", "any player…", "any Token anywhere…", new player/game property. Connector and/or. Each condition was is / is not.
- Move offered sources like "the top of Bag", "the top of my Rack", "everything in Bag"; destinations like "my Rack", "Row", "the bottom of Bag".
- Methods (Token) gave a "from" place, and the method body had the same verbs as events. Methods were the way a player takes a turn.
- Good: the Player "Score" and "Streak" could be used in Add directly.
- Missing for me: "Row is full" refusal; a Last colour change event (listed but not built); how a turn-start event checks "Rack is empty"; a Clear-row button.

## Dropdowns: what was offered vs what I needed

- Game > Events "+ event": "+ event | a turn starts | Last colour changes | a named event…". I needed "a token arrives in the Row". It is not offered as a Game event; it is under Token as "this Token moves" + If where it went is Row.
- Token > Events "+ event": "+ event | this Token moves". Only one option; I needed a Row arrival.
- Shuffle target: "choose… | the current player's Rack | the current player's Scored | Bag | Row | New place…". Fine.
- For each: "choose… | player | Token in the current player's Rack | Token in the current player's Scored | Token in Bag | Token in Row | Token | New place…". Fine, but I had to pick "player" and then nest Move.
- Move source (Game): "choose… | the top of that player's Rack | … | the top of Bag | the top of Row | everything in … | New place…". Long list, but easy to read.
- Move source (Token method): "choose… | this Token | the top of my Rack | the top of my Scored | the top of Bag | the top of Row | everything in my Rack | … | New place…". "this Token" is only here, not in Game lines.
- Move destination (Token method): "choose… | my Rack | my Scored | Bag | Row | the bottom of my Rack | … | New place…".
- If condition 1: this Token's Name | Value | Colour | where it came from | where it went | the current player | … | any Token in where it went… | no … | how many … (about 40 entries). Too long to scan; I needed "where it went".
- Place "from" dropdown on the method: "choose a place | Bag | Row | Rack | Scored | New place…".

## What Try it showed

- Start: "Bag (1)" with a "1" tile and "Row: empty" before the Token rows existed. After the 15 rows, "Bag (15)". The "1" was a placeholder, not a real count.
- After Game starts: Last colour None, Bag 15 to 7 (2 players x 4), each Rack shows 4 cards with names and values.
- "Last colour: None" stayed None after the first move. The Set Last colour step was not built.
- I clicked Fern in my hand: Fern moved to Row (Row (1)), Bag 7 to 6, my Rack refilled to 4, and the turn passed to Player 2.
- Scoring: "You (Player 2)" showed Score 1; "Player 1" showed Score 0. The token was placed by Player 1, so the point should go to Player 1. The point went to the player whose turn it became. My guess: "this Token moves" runs after End the turn, or it reads "the current player" after the turn advanced. This needs a fix or a check.
- The Seat dropdown jumped to Player 2 after the move (it follows the turn).
- The Place card label in Try it reads "Place: choose a card". Clear enough.
- Not tested: Streak, the +5 bonus, Row full, Clear row, game end, and the winner.

## Words I had to work out

- "Starts in" (piece): the place where the piece starts. I expected "Starts with" (place).
- "Starts with: Token (0)" (place): the count of pieces at the start. The 0 is the number of rows.
- "one, shared" / "one for each player": how many of a place.
- "Who sees the pieces: everyone / only its player / nobody": visibility.
- "Built in: count, top piece": I did not know what this meant.
- "Methods Players can" / "from": a move a player makes, from a place.
- "where it went" / "where it came from": the place a token moved to or from.
- "Move ... x count to ...": count is the number of pieces.
- "kind of piece", "place": the small labels at the top of each object.
- "Unfinished line: ..." (red/blue link at the top): a line with a missing choice. Good hint, but I had to click it to find the line.
- "Not finished" (under a line): the same, shown on the line.
- "and/or": a connector for a second condition; shown even with one condition.
- "stop" (checkbox on an If line): not tested.
- "Values, one per line" (list): the list values.

## The 5 things that would have helped most

1. Scoring and turn order: make sure "this Token moves" and "the current player" are resolved before End the turn, or show which player an event is for. The point went to Player 2 in my first move.
2. A "moves to Row" choice on the Token event, instead of "this Token moves" + If where it went is Row. Shorter and more like the words I wrote.
3. A Value range (1 to 5) on a number property, and a visible range.
4. A clear "Row is full" refusal: a "refuse with message" line, and a "Clear row" button template. I could not find either.
5. Shorter dropdowns: the If condition list (about 40 entries) and the Move source list. Group them, or show only the ones that match the object.

## Scripting mistakes (not app problems)

- Selected dropdowns by page index, so the Name column's type dropdown was changed by mistake (Name became list, Colour number). Fixed.
- A Move source was overwritten by a second select that had the same option text. Fixed by setting indices.
- Button and selector guesses: "ADD" was not matched by a case-sensitive regex (labels are "Add"). Fixed.
- A "Game starts" click was missed because the layout shifted.
- The Name field has no placeholder, so placeholder selectors timed out.
- Driver: one long-running Playwright page; no crashes.
- The driver was stopped at the end with kill -9; `pgrep -af driver` returned nothing afterwards.
