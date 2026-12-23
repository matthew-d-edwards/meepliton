# Coin Trail designer journey, run 1

Tester: AI agent acting as a first-time designer (cannot code), starting from Blank in the Workshop. Account: jan@dev.local. Game: "Coin Trail J" (id ce628c3e-71a2-4517-8fdd-26b33ca64d59), 2–4 players. Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw40/keep/ (001–130). Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw40/.

Clock: build began about 12:51 UTC; the game was played to Game over by about 13:11 UTC. One clock time I wrote in an earlier step ("13:14") was wrong; the real time at that point was 13:08.

## Outcome

- The game was built from Blank to close to the brief, in about 20 minutes of build time, and a full 2-player game was played in Try it to "Game over".
- The game ran without errors, but the game announced the wrong winner (see "The played game").
- Two things in the brief could not be built as written: the coin spaces (5, 10, 15) cannot be targeted, and "most Coins wins" cannot be expressed cleanly. Both are approximations and are listed below.
- The 6-roll coin bonus works. The landing-on-coin-space bonus is untested (no player landed on 5, 10 or 15 in the game played).
- Only the 2-player game was played. The "4 players" error that appeared earlier was cleared, but no 4-player game was played.

## Steps, in the order I did them

Counts are my own action counts from the step log, so they can be off by one. "Right" = a click that went toward the goal; "wasted" = a search, a wrong click, an undo, or a re-do.

| # | Item | Steps (numbers from the log) | Right | Wasted |
|---|---|---|---|---|
| A | Sign in and create the game | 1–2 | 2 | 0 |
| B | Track (20 spaces) | 3–4 | 2 | 1 |
| C | Pawn piece (name, colour, shape) | 5–6 | 3 | 0 |
| D | Coins value | 7 | 2 | 1 |
| E | Dice | 8 | 1 | 0 |
| F | Turn move, first look (Rules page, "On your turn", Add rule, +Step, Roll the die, Track move) | 9–13 | 8 | 3 |
| G | Searching for a "lands on a Coin space" test (no match found) | 14–17, 20–22, 24 | 0 | 9 |
| H | Paint coin spaces (Coin kind, spaces 5/10/15) | 18–19 | 3 | 0 |
| I | Landing rule on Track ("A piece lands on a space with shade", Coins +3) | 25–29 | 5 | 2 |
| J | 6-roll bonus (first try) | 30–33 | 5 | 1 |
| K | End of game (reaches last space, +2, end the game, Most Coins) | 34–44 | 9 | 7 |
| L | Clean up stray rules ("Remove it" on pawn-moves; "Play · No moves yet" message) | 44–45 | 2 | 0 |
| M | Player moves: "Roll" and "Roll and move" (Add a move dialog) | 46–51 | 5 | 3 |
| N | Re-add 6-roll bonus inside "Roll and move" | 52–54 | 6 | 0 |
| O | Try it checks: sort-out errors, winner fix | 55–58 | 4 | 3 |
| P | Playtest, turns 1–10 | 59–69 | 20 | 2 |

Approximate totals: about 84 actions, of which about 24 were wasted. Most waste came from searching for the landing test (G) and from the end-of-game winner (K, O).

Item notes:
- A. Sign in, then NEW GAME: Name, Start from Blank, Players 2–4, CREATE. Right route.
- B. Track: "Track" tile, spaces 20, "One line", Add. Opening "Set up" by role failed; text click worked.
- C. Pieces: "Pawn", Whose Each player, How many 1, Start "on Track, first space". Colour "Player's colour", Shape Card → Disc. Changing the shape also changed the "Shows" chip from "Pawn" to "text".
- D. Value: "Coins", Whose "Each player" (a toggle, not a button), Starts 0. Role click failed on the toggle; text click worked.
- E. Dice: count 1, sides 6 (defaults right).
- F. Rules page: the "On your turn" move opens to Who "One at a time", Clock "Off". Its inner "Rules" row had a hidden label (clicked by position). "+ Step" by role failed (label is "+\nStep"). Added "Roll the die" (Die >) and "Move each of the current player's pieces on Track forward by the roll" (Track >). Turn ends automatically.
- G. Landing search: the If > Track menu offered "Track is full", "3 in a row", "Another player's piece lies between two spaces". Typing "space", "land", "coin", "piece" found no "lands on Coin space" test. The pawn piece's WHEN menu had "pawn moves" and "A piece reaches the last space of Track". Repeat for each > Piece loops over pieces, not spaces. Several Escape presses closed the wrong level.
- H. Track > Paint > "+ Kind": name Coin, gold swatch, Add kind. Clicked the preview dots for spaces 5, 10, 15. Toast "Painted Coin a space".
- I. Track WHEN menu offered "A piece lands on Track", "A piece lands on a space with shade", "A piece lands on 4", "… on 9", "… on 14", "A piece reaches the last space of Track". Chose "A piece lands on a space with shade" (no picker for the Coin kind, and no 5/10/15). Added Coins +1, changed to 3. Two misses: a When menu stayed open after one click; Escape closed it without changing the trigger.
- J. 6-roll bonus (first try, later removed with the old automatic rule): "Only if the roll of the die is 6", then Coins +1 under "then". Wrong turn: "Coins" text click opened the VALUES "Coins — each player" editor (nothing changed; closed).
- K. End of game: Rules > Add ▾ > When… > "A piece reaches the last space of Track". It was auto-created with End the game: "its owner wins". Set the winner to Most Coins from GAME END "Winner: whoever ends it" (options: Most Coins, Highest total, No winner, Whoever ends it). Its tie default is "Share the win". Changing the end step to "the players who match win" offered only "players where that player's supply is empty" (wrong test); reverted. Deleting a step moved the rule from GAME END to DURING THE GAME. Final: Coins +2 to the current player, then End the game: one player wins · the current player (the dropdown reads "you" by default).
- L. Header "2 to sort out": (a) "Play · No moves yet" (the play phase has no actions); (b) "When pawn moves · Does nothing yet" → "Remove it" (my stray rule).
- M. TURN "+ Move" > "What can players do?" > "Move a pawn along Track" > dialog "Add a move": Which "Their only one", How far "The roll of the die", Rolls it first (checked), Past the end "Stops on the last space", Landing on another player's piece "Nothing", Name "Roll and move", then their turn "ends". Result: "Roll" + "Roll and move" as two player steps, but the old automatic "At start" rule stayed in the same move and would have moved the pawn twice. Removed it with "Remove this rule" (first click missed, second worked).
- N. "Roll and move" > Move card > "When rolled" > "+ if the roll is…" > "If the roll is 6 (exactly)" > coin row: Coins, "choose…" → "add", amount 1. Result works in Try it (see playtest).
- O. Try it sort-out list: "✖ Problem: A rule failed with 2 players: Rule error: end game(): every winner must be a player." and the same for 4 players. Fix: end step "you ▾" → "the current player" (options: you, its owner, the current player, the next player, the previous player, the first player, a random position). Header then showed a check.
- P. Playtest (Try it, 2 players): see "The played game".

## Prompts the tool showed me

- "Phase 'play' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game." (Sort-out list)
- "Problem: A rule failed with 2 players: Rule error: end game(): every winner must be a player." (and the 4-player version)
- "Add a move — Let players move a pawn along Track?" with Which, How far, Rolls it first, Past the end, Landing on another player's piece, Name, then their turn, and the summary "Move their pawn along Track by the roll · stops on the last space; Roll: a button to press before moving; If no pawn can move, the turn passes." Buttons "Add this move" / "Not now".
- "Add a step" menu (Die >, Track >, Coins >, Players >, Game >, Draw or deal (needs a deck), Shuffle (needs a pile), If…, Repeat for each…, Remember…).
- "What can players do?" menu.
- "▲ Showing the last working version." banner on the Board tab, with "No moves yet · Play" (after an unfinished edit).
- "Unsaved" / "Save" in the header while editing (otherwise it autosaves as "Saved").
- In Try it: "Now showing Player 2, whose turn it is. Stay on one seat" banner that appears between turns and pushes the buttons down.
- "Game over. Winner: Player 1" with "Same cards again / New shuffle / Step back".
- Toasts: "Deleted When pawn moves. Undo", "Change Move. Undo", "Painted Coin a space", "Added Move…".

## The played game

Seat changed between players ("Now showing…"). Pawns start on space 1. Coins start at 0.

| Turn | Player | Roll | From → To | Coins after (P1 / P2) | Right? |
|---|---|---|---|---|---|
| 1 | Player 1 | 6 | 1 → 7 | 1 / 0 (6-roll bonus) | Right |
| 2 | Player 2 | 2 | 1 → 3 | 1 / 0 | Right (no coin space) |
| 3 | Player 1 | 1 | 7 → 8 | 1 / 0 | Right |
| 4 | Player 2 | 6 | 3 → 9 | 1 / 1 (6-roll bonus) | Right |
| 5 | Player 1 | 4 | 8 → 12 | 1 / 1 | Right (no coin space) |

Turns 6–10 (played in a loop): Player 2 rolled 3 (9 → 12), Player 1 rolled 4 (12 → 16), Player 2 rolled 4 (12 → 16), Player 1 rolled 1 (16 → 17), Player 2 rolled 5 (16 → 20, the last space).

- Final coins: Player 1 = 3, Player 2 = 1.
- Announced: "Game over. Winner: Player 1". Scoreboard: "1. Player 1, 3, Winner; 2. Player 2, 1".
- Right or wrong: WRONG. Player 2 reached space 20, so Player 2 should get the 2 bonus coins: Player 2 = 3, Player 1 = 1, and Player 2 wins. The +2 went to Player 1 instead (the "current player" in the end step resolved to the other player). I could not verify the exact cause from the UI.
- No player landed on 5, 10 or 15, so the coin-space bonus (+3 from "lands on a space with shade") never ran and is untested.
- Turn-by-turn log is in the Game log panel (20 lines at the end).

## Where I had to write a rule myself

- Landing on the Coin spaces (5, 10, 15): no test for "lands on a Coin space". I used "A piece lands on a space with shade" with Coins +3. "Shade" is not the Coin kind; I could not pick it. Untested.
- The 6-roll coin bonus: built as a condition on the roll inside the move ("If the roll is 6 exactly → Coins add 1"), not as its own rule.
- Turn order: I put "Roll" and "Roll and move" as two player steps in the turn move, and deleted the automatic "At start" rule myself.
- End of game: I wrote "reaches the last space → +2 to the current player → end the game: the current player wins", because the Most Coins winner card and the end step do not connect (see below).
- Player score / "Game winners" calculation: the tool created these; I did not write them, and I did not get them to drive the end step.

## Words and ideas I had to work out

- Track, Pieces, Supply, Dice, Value (Whose, Starts, Kind), Pile, Deck, Hand.
- "Whose" (Each player / Nobody — shared), "Shows" chip, "Colour: Player's colour".
- "Rules" vs "Move" vs "Step" vs "Calculation" vs "Routine" vs "Extra rules" (Add ▾ menu).
- "When / If / Do", "Step after", "+ Step if so", "Then", "Only if".
- "Clock", "Who: One at a time", "How a turn ends here: Automatically".
- "Phase", "stage", "phase 'play'", "entered".
- "Rolls it first", "Move first", "Stops on the last space", "Must land exactly".
- "Landing on another player's piece: Nothing / Sends it back / Takes it out of the game / Not allowed".
- "Has rolled" (auto-created shared value).
- "Winner: Most Coins" with Wins Most / Fewest, Of Coins, If tied: Share the win.
- "Sort out" list and what "Remove it" means.

## Things the tool did that I did not ask for

- Merged the new player move into the existing automatic "On your turn" move; the old "At start" rule stayed and would have moved the pawn twice.
- Auto-created "Has rolled — shared" value, "Game winners" and "Player score" calculations, and "Winner: whoever ends it" (default) when I added the end rule.
- Auto-moved the end rule to GAME END, and moved it to DURING THE GAME when its steps were deleted.
- Changing the piece's shape changed the "Shows" chip from "Pawn" to "text".
- Showed "Showing the last working version" on the Board tab after an unfinished edit.
- Set the tie default to "Share the win" for Most Coins (not in the brief).
- Created the "Play · No moves yet" sort-out item for the play phase.
- Try it: "Now showing Player 2…" banner appeared between turns and moved the buttons.
- Try it: "Game over" panel with Same cards again / New shuffle / Step back.

## Things I wanted that I could not find

- A test for "a piece lands on space N" with N = 5, 10, 15 (or "a Coin space"). The Track trigger offers 4/9/14 only.
- A picker for the Coin kind in the landing trigger.
- A simple "most Coins wins" end-of-game choice that the end step uses directly.
- A clear link between the Winner card (Most Coins) and the "End the game" step.
- A preview of who the game will name as winner before I play.
- Per-piece landing on a space (only Track-level triggers).

## The 5 worst problems for building

1. No way to target the coin spaces. The landing trigger is fixed to 4, 9, 14 or "shade" with no Coin-kind picker, so the brief's "5, 10, 15 = 3 Coins" cannot be built as written. I used an approximation I could not test.
2. The end of game names the wrong winner. The most-Coins winner card and the end step are separate. The end step names "the current player" (or "one player wins"), the +2 bonus went to Player 1 when Player 2 finished, and the game announced "Player 1 wins" with 3 vs 1 (wrong).
3. Errors appear late. "A rule failed with 2 players: … every winner must be a player" showed up only in the sort-out list after I had already built the end rule, and the 4-player copy appeared too.
4. Automatic and player steps mixed in one move. Adding a player move merged into the existing automatic move, which left the old pawn move in place. Without spotting it, the pawn would have moved twice each turn.
5. Deleting or changing a step moves rules between sections (GAME END ↔ DURING THE GAME) with no warning, and some dropdowns (players who match, place) offer only supply or place tests, so the wrong choices look valid.

## Scripting mistakes (not app problems)

- Role-based button lookups failed for several labels ("Board & pieces" tab, "Set up", "Each player" toggle, the hidden "Rules" label, "+\nStep"). Fixed by text or coordinates.
- Escape sometimes closed a whole menu level instead of one; this caused two lost clicks (steps 23–24).
- A click on the text "Coins" matched the VALUES entry and opened the value editor (step 32). Nothing changed.
- A click on "+ Step" opened the When menu by mistake (step 11); closed with Escape.
- Clicked at y=477 in Try it, which hit the new "Now showing Player 2" banner, so the roll did not happen (step 62).
- Clicked the "Roll and move" button before rolling (step 65); it is disabled until the roll, so nothing happened.
- A stray wrong click on "Remove this rule" missed (step 51).
- I wrote the wrong clock time ("13:14") in step 54; the real time was 13:08.
- Used the mouse wheel once to scroll the rule panel (step 33) at a position that I did not record; the mouse wheel was not used over a number field.
- The end-of-game check text "winner" matched the rules panel earlier; for the final read I checked the Try it panel directly.
