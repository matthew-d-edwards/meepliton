# Relay in Studio, first-time designer (run 2)

Tester: newcomer agent (cw46), cannot code, Studio only, Playwright driver. No source, docs or other games opened.
Account: jan@dev.local
Game: "Relay J", id 02a04be1-1038-4f51-ac17-22eb211d0a9f, Studio at /designer/02a04be1-1038-4f51-ac17-22eb211d0a9f/studio
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw46/keep/ (01 to 57, in order)

## Outcome
"Could not finish: the game was not played to Game over." Built most of the set-up (pieces, places, player and game properties, deal at start, arrival scoring and streak, a Place-in-Row method with refill and End the turn). Not built: the Streak +5 bonus rule, the Row-full refusal, the "Clear row" button, the End-the-game check at turn start, and the Row-to-Scored move. Try it was opened but I did not get a turn played through.

Per item:
1. Token, 15 of them, Name / Value 1-5 / Colour Red-Blue-Green, 5 each: BUILT (via "Paste rows", 15 tab-separated rows).
2. Bag (nobody sees, shared), Rack (each player, only its player), Row (shared, everyone), Scored (each player, everyone). Bag shuffled at start: BUILT (Shuffle line, target Bag). Rack deal of 4 per player: BUILT (For each player, 4 x Move "the top of Bag" to "that player's Rack"; Try it showed Bag 7, Rack (4) each).
3. Score (0) and Streak (0) on Player, shown on table: BUILT. Last colour on Game, Red/Blue/Green/None: BUILT, but starts at Red until "Starts at" is changed to None (done late, see Steps).
4a. Arrival in Row: same-colour streak +1 else 0, Last colour set, Value to the placing player's Score: BUILT as four lines on "this Token arrives at Row". Not run in Try it.
4b. Streak 3+ gives +5 and resets: NOT BUILT (I did not find where to put it in time; "Streak changes" exists on Player properties).
4c. Refill Bag to Rack and pass the turn: refill BUILT and "End the turn" BUILT, but both are inside the Place-in-Row method, not on the arrival event. Not run.
4d. Row max 6, "Row is full" refusal: NOT BUILT (the Place row has "refuse a piece here when…" but I did not reach it). "Clear row" button: NOT BUILT.
4e. Turn start with empty Rack ends the game, most Score wins: NOT BUILT.
5. Try it to Game over: NOT COMPLETED.

Total steps: about 150 clicks/keys plus about 15 wrong turns. Scripting mistakes are listed separately.

## Steps, in the order I did them
1. Opened /designer. Redirected to Sign in. Typed email and password, clicked "SIGN IN".
2. On My games, clicked "NEW GAME". Dialog "New game": Name, "Start from" (Blank), Players (2 to 4), CANCEL / CREATE.
3. Typed "Relay J" in Name. Left "Start from" Blank. Set the second Players box to 2. Clicked "CREATE".
4. Opened straight in Studio. Left column: Game / Player, PIECES +, PLACES +. Centre: Game page (Properties, Methods Players can, Events When, RULESETS, WHAT RUNS WHEN). Right: Try it.
5. Clicked the PIECES "+" (only the small "+", the word PIECES was not clickable). Typed "Token" in "Name", clicked "ADD". Token page opened with a red "Error Token has no starting place".
6. Clicked PLACES "+". Form: Name, How many ("one, shared" / "one for each player"), Who sees the pieces ("everyone" / "only its player" / "nobody"), Starts with ("nothing" / "Token"), ADD. Created "Bag": nobody sees, Starts with Token.
7. Back on Token: "Starts in" dropdown -> Bag.
8. Token properties: "New property" + "Type" (number/text/yes-no/list) + ADD. Added Name (text), Value (number). Properties turned into a table with "# | Name | Value | Colour", "+ Row", "Paste rows", "0 pieces".
9. Added Colour as type "list": a "Values, one per line" box appeared; typed Red, Blue, Green, ADD.
10. Clicked "Paste rows", pasted 15 tab-separated rows (Name, Value, Colour), clicked "ADD ROWS". Table showed 15 pieces, Bag (15) in Try it.
11. Clicked SAVE. Went to Game page: New property "Last colour", type list, values Red, Blue, Green, None, ADD.
12. Player page: Score (number, starts 0, "On the table" ticked, "when it changes" link), Streak (same).
13. PLACES "+": Row (one, shared, everyone). Rack (one for each player, only its player). Scored (one for each player, everyone).
14. Token "this Token arrives at…" -> Row. Built the line "If the arrived piece's Colour is the game's Last colour -> Add 1 to the current player's Streak", then "If … is not … -> Set the current player's Streak to 0", then "Set the game's Last colour to the arrived piece's Colour", then "Add the arrived piece's Value to the current player's Score". Saved.
15. Game page: "Last colour" Starts at -> None (the list's "Starts at" was hidden until I looked again). Opened "▸ Game starts". "+ line" -> Shuffle -> Bag. "+ line" -> For each -> player -> Move (the top of Bag -> that player's Rack), repeated 4 times. Saved.
16. Token page: New method "Place in Row", from Rack, added Move this Token -> Row, Move the top of Bag x 1 -> my Rack, End the turn. Saved.
17. Try it: Bag 15 -> 7, each Rack (4), Last colour None, "Your turn" for Player 1. Clicked the T6 card; the Try it panel toggled and I could not reliably get it back. Stopped.

## Where I got stuck or guessed
- Expected "Starts with" on Bag to be a count of 15; it said "Starts with: Token (0, no properties)". I guessed the count came from the Token's "Starts in", which worked.
- "Token has no starting place" error came before I had any place: the error is correct but the order (piece before place) is not explained.
- The PIECES word is not a button; only the small "+" next to it works. Clicking the word did nothing.
- Last colour list: "Starts at" disappears for list properties, so "None" (listed last) silently starts as Red. I expected to pick the start value.
- Places are named "place"; the menu says "Starts with" but the Bag card then says "Built in: count, top piece" (no explanation).
- Deal of 4 needed a For each -> player -> Move nesting; I had to add four identical Move lines by hand.
- Refusing a 7th piece: I did not find this in time.

## Events: how I found "when something happens", what was offered on each object, what each gave me to use
- Game: "+ a turn starts", "+ a named event…", "Game starts" (expandable). Methods: "a button players can press".
- Player property: "when it changes" link under each property; "+ Score changes", "+ Streak changes", "+ this player's turn starts" on the Player page.
- Token: "+ this Token arrives at…" / "leaves…" (choose a place), "+ this Token moves (anywhere)". Methods: "players do this with a Token from" (choose a place).
- Place: "+ a piece arrives here", "+ a piece leaves here", "+ refuse a piece here when…".
- Action line dropdown ("+ line"): If…, Refuse, Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, For each.
- Conditions offered: the arrived piece's Name / Value / Colour, where it came from, the current player, the current player's Score / Streak / Rack's count / Scored's count, Bag's count, Row's count, any…, no…, how many…, plus "New player/game property…".
- Good: once a line was complete, the event turned into plain text ("If the arrived piece's Colour is…"). This was the best help in the whole session.

## Dropdowns: what was offered vs what I needed
- Action line "+ line" (12 options): fine, but "Refuse" only appears on methods, not on arrival events. I needed a "Refuse" on the Row place and could not find its label.
- Move target lists were long: "the top of my Rack / my Scored / Bag / Row / the bottom of ..." (10 items), and the same list with "that player's" in For each.
- Add/Set lines have three dropdowns in a row (action, amount, target); the amount dropdown only shows "number…" plus pieces, and its real order (amount before target) is not obvious. Once I chose "number…" a number box appeared.
- Starts with (places): only "nothing" or "Token"; no count.
- Type dropdown (number/text/yes-no/list) on the property row, plus a separate "Type" on the paste-rows table.

## What Try it showed
- Bag 15 at start, shuffled Bag by the Shuffle line: Bag 7 after dealing 4 to each Rack (2 players x 4 = 8). Rack (4) for each player: deal worked.
- Last colour showed Red before I changed its start; None after. Score and Streak showed 0 on each player.
- Place in Row: "Place in Row: choose a card" was offered on the player's cards: placing works as a method, but I did not run it to the Row.
- Could not confirm: Row-full refusal (not built), +5 bonus (not built), arrival scoring (not run), turn passing (not run), Clear row (not built), the ending (not built).
- Try it panel: clicking "Try it" a second time collapsed the side panel to a full-page editor view and I could not reliably get it back.

## Words I had to work out
- "Starts in" (piece -> place) vs "Starts with" (place -> piece count).
- "one, shared" vs "one for each player" (how many).
- "Who sees the pieces" (everyone / only its player / nobody).
- "On the table" (show a player property on the table).
- "+ line" vs "+ also" (new line vs extra action in the same line).
- "this Token" vs "the arrived piece" vs "that player's" (which piece or player an action means).
- "Paste rows" (spreadsheet cells, tab-separated).
- "Built in: count, top piece" (what a place can report).

## The 5 things that would have helped most
1. Make "Starts with" on a place take a count (for example Bag: 15 Token), and say when a piece has no start place before it errors.
2. Keep the "Starts at" choice visible for list properties and let me pick None (or any value) as the start, not the first value.
3. Put "Refuse a piece" on the place page with the same wording as the Row rule ("Row is full" message box), and show a message field.
4. Make the "+ line" list group actions by type (Set/Add/Move/Refuse/Turn) so I can find End the turn and Refuse without reading 12 items.
5. Keep "Try it" open when you click it, and show the Game-over line (who won and why) in the Try it panel.

## Scripting mistakes (not app problems)
- Chose a dropdown by its position in the list; the first match was a Name column type, which I changed to "list" by mistake; I put it back to "text".
- Typed "Place in Row" into a token row's Name box (input index 24) instead of the New method box; restored T9.
- Clicked a "+" button by its box position first, which missed; retried at its visible position.
- A "Rack" name was typed into the wrong place once while the PLACES "+" had moved; nothing was saved from it.
- Wrote one malformed scratch file that I never ran (discarded).
