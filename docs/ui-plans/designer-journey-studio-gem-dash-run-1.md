# Designer journey: Studio, "Gem Dash" (run 1)

Walkthrough by a first-time designer who cannot code, building one game in the Studio only. Account rick@dev.local. Game: "Gem Dash R" (Blank start, id 9bdfea58-eb32-45d6-acc5-0cd5d99c6cee). Browser: headless Chromium at 1400x900, driven by Playwright. Screenshots are in /tmp/claude-0/s/893675177782/scratchpad/cw48/keep/ (01–158). Step log: /tmp/claude-0/s/893675177782/scratchpad/cw48/steps.log.

## Outcome

Not finished. The game was built and played through two full turn-cycles with both players, and gem collection, Mud, Steps, and turn passing all worked in Try it. **Game over was never reached.** The end-game rule ("Steps is 0 and no Gems on the Field → game ends, most Score wins") does not fire, and I could not get a Studio test that expresses "no Gems on the Field" without leaving the line marked "Not finished". The Field clearing check counts both Pawns, so it is never 0.

Also not as briefed: the Step test "the chosen space is empty" blocks every Gem square (a Gem counts as a thing in the space), which made the arrival rule unreachable. I dropped that test on Step so Gems could be collected. Leap still has the "empty" test, so Leap cannot land on a Gem.

The final state of the game: Steps 0, Player 1 to move, P1 Score 4 (Gem values 1 and 3 in Pouch), P2 Score 5 (Gem values 2 and 3). The Field holds only the two Pawns.

## Steps in order

1. Logged in as rick@dev.local at /designer. Created Blank game "Gem Dash R".
2. Game tab: added property **Steps** (number, starts at 0, on the table, "when it changes").
3. Methods: **Roll** (line 1 "If the game's Steps > 0 → Refuse 'Finish your move'"; line 2 "Set the game's Steps to a random number from 1 to 3"). **Stop** (line 1 "If the game's Steps = 0 → Refuse 'Steps is already 0'"; line 2 "Set the game's Steps to 0"). The Stop refusal text was my own; the brief gave none.
4. Player tab: added property **Score** (number, starts at 0, on the table).
5. Places: **Field** as a 5x5 board, Mud painted on r2c3, r3c2, r3c4, r4c3. **Pouch**, one per player, everyone sees it.
6. Pieces: **Pawn**, one set for each player, starts on Field (P1 r1c1, P2 r5c5). Methods **Step** from Field to "a space on Field" and **Leap** from Field.
7. Pieces: **Gem**, starts on Field, property **Value** (number, typed per piece). Six Gems: Gem1 r2c5 = 1, Gem2 r3c1 = 1, Gem3 r3c5 = 2, Gem4 r5c3 = 2, Gem5 r4c1 = 3, Gem6 r4c5 = 3.
8. Pawn "this Pawn arrives on Field" event: For each Gem in this space → Move each Gem to the current player's Pouch, Add each Gem's Value to the current player's Score. Then If this space's Mud is yes → Set the game's Steps to 0.
9. Step test: "steps from this Pawn to the chosen space = 1 and the chosen space is empty"; line 1 "If Steps = 0 → Refuse 'Roll first'"; line 2 "Subtract 1 from Steps"; line 3 "Move this Pawn to the chosen space" (the Move line was missing at first, see Where I got stuck).
10. Leap test: "where the chosen space is in a straight line from this Pawn and the steps from this Pawn to the chosen space = 2 and the chosen space is empty"; line 1 "If Steps < 2 → Refuse 'Needs 2 steps'"; line 2 "Subtract 2 from Steps"; line 3 "Move this Pawn to the chosen space".
11. Game tab, event **Steps changes**: line 1 "If the game's Steps = 0 and Field's count = 0 → End the game, the player with the most Score wins"; line 2 "If the game's Steps = 0 → End the turn".
12. Try it, 2 players: Roll 3 (P1); Step r1c1→r1c2 (Steps 2); Step r2c2 (Steps 1); Step onto Mud r3c2 (Steps 0, turn passed to P2). P2 Roll 2; Step r5c5→r5c4 (Steps 1); Step onto Gem4 r5c3 refused at first (Gem blocked the "empty" test); after the Step fix, P1 Roll 3 and got Gem2 (value 1), then Gem5 (value 3), with P1 ending on Steps 0 each time. P2 Gem4 (value 2), Gem6 (value 3), Gem3 (value 2), Gem1 (value 1). The turn passed correctly each time Steps hit 0. With the Field's gems gone and Steps 0, the turn passed but the game did not end.

## Where I got stuck

- **Move line missing from Step and Leap.** The Step and Leap tiles moved nothing: the Pawn stayed where it was while Steps went down. Nothing in the editor said so. I only found it by watching the board. The fix is one more line, "Move this Pawn to the chosen space" (see step 9 and 10).
- **Gems blocked by "the chosen space is empty".** In Studio a Gem is a thing in the space, so the empty test refuses Gem squares. The brief's wording "empty square" meant "no Pawn", and I could not express that. Tries (see below) all failed, so I removed the empty test from Step.
- **Field's count counts Pawns.** The end-game test "Field's count = 0" never becomes true because both Pawns stay on the Field. The game did not end when the last Gem was collected, and the turn passed as if nothing was wrong.
- **"Where at all" makes a line "Not finished".** Adding a piece kind to a count (Gem in Field) brings a "where" filter that defaults to "at all". That line stays "Not finished" and the banner says "Unfinished line: Game · Steps changes". Clicking the × on the "where" filter deletes the whole test, not just the filter.
- **Clicking the "+ line" dropdown adds a line immediately.** Choosing Subtract in Leap's "+ line" dropdown added a line I did not want. I had to delete it.
- **Refuse line inserted above.** "+ line → Refuse" inserted the new line above an existing unfinished line.

Tries on the Gem-blocking "empty" test (Step):
1. "where the chosen space is" → offers next to (4 sides), next to (8 around), in a straight line, diagonal, painted step. A different test; reverted.
2. "the chosen space's count = number" → counts Gems too, still blocks Gems. Reverted.
3. "no … Pawn in the chosen space" → line stays "Not finished" because of "where at all". Reverted.
4. Same with the where clause re-added → still "Not finished". Reverted to steps-only.

Tries on the end-game test (Steps changes line 1):
a. "Field's count = number 0" → finishes, but counts Pawns, so it never fires. Game does not end (observed at P2's last turn).
b. "no … Gem in Field where at all" → "Not finished".
c. "how many … Gem in Field where at all = number 0" → "Not finished".
d. "no … Gem in Field where one Gem's Value = choose…" → "Not finished".

## The board

- The Field is 5x5 with rows and columns labelled "row N, column M" in the tiles. Pieces show truncated names ("P… 1…", "G…"), so the Pawn and Gem names are hard to read on the board.
- Mud squares are shown as brown; a Mud square with a Pawn on it shows "Mud" plus the Pawn name.
- The Step/Leap tiles in Try it show the landing squares as "ROW 1, COLUMN 2" etc., with a refusal reason when illegal ("Roll first", "Needs 2 steps", "Steps is already 0").
- In Try it, clicking the pawn selects it. The move options appear in the Try it panel below the board. Clicking an empty highlighted square on the board also moves the selected pawn, which is the way I moved most of the time.
- The panel is taller than the screen, so the move tiles can be off-screen after a scroll. The board itself stays put.

## Dropdowns

Every option list I read. "Left" means the first dropdown in the row.

- **+ line** (rule lines): If…, Refuse, Set, Add, Subtract, Move, Shuffle, Run, Raise, End the turn, End the game, For each.
- **Left side of a test (a "what is tested" value):** the steps from this Pawn to the chosen space | the chosen space's row | the chosen space's column | the chosen space's Mud | the chosen space is empty | where the chosen space is | my Score | the game's current player | the game's Steps | the chosen space's count | my Pouch's count | Field's count | any … | no … | how many …
- **Test shape after "where the chosen space is":** next to (4 sides) | next to (8 around) | in a straight line from | diagonal from | a painted step from.
- **Compare:** = | ≠ | < | ≤ | > | ≥.
- **Which piece (after no … / how many …):** which? | player | Pawn in the chosen space | Gem in the chosen space | Pawn in my Pouch | Gem in my Pouch | Pawn in Field | Gem in Field | Pawn anywhere | Gem anywhere.
- **Where filter:** at all | one Pawn's owner (Pawn) | one Gem's Value (Gem).
- **Move, piece:** choose… | this Pawn | the top of the chosen space | the top of my Pouch | everything in the chosen space | everything in my Pouch | New place….
- **Move, to:** choose… | the chosen space | my Pouch | the bottom of my Pouch | New place….
- **End the game, winner:** the current player | the player with the most Score | the player with the fewest Score | nobody | New player property….
- **Operand values:** number… | the old value | the new value | the current player's Score | the game's Steps | a random number…, plus a from/to box pair.

## What Try it showed

- **Roll:** Steps became a random number from 1 to 3 (I saw 3, 2, 1, 2, 3). Roll is refused with "Finish your move" while Steps > 0; the disabled tile says "— Finish your move".
- **Step and Leap:** the tiles listed legal squares only, with the refusal reasons shown on illegal tiles. Leap offered straight-line squares two away, e.g., ROW 1, COLUMN 4 and ROW 3, COLUMN 2 from r1c2.
- **Gems:** arrival worked. Gem2 and Gem5 went into P1's Pouch ("Pouch (2)": Gem Value 1, Gem Value 3) and P1's Score went to 4. P2 got Gem4 (value 2) and Gem6 (value 3), and then Gem3 and Gem1, reaching Score 5.
- **Mud:** Step onto Mud set Steps to 0 and passed the turn at once.
- **Stop:** the Stop tile was present but I did not use it. It showed "STOP — Steps is already 0" when Steps was 0.
- **Turn passing:** when Steps reached 0 the turn passed to the other player each time, as the Steps-changes rule says.
- **End of game:** never reached. With no Gems on the Field and Steps 0, the turn passed to P1 and "Your turn" stayed on the board.
- **Refusal with no message:** when I tried to Step P2 onto Gem4 before the fix, nothing happened: Steps stayed at 1 and the pawn stayed put. There was no refusal message in Try it.
- **Surprise move:** once, clicking P2's pawn moved it one square (r5c5 → r5c4) and Steps dropped 2 → 1. I could not tell whether the first click selected and the second moved, or one click moved. Record it as a possible double-action.

## Words I had to work out

- **Refuse** (what it does: stops the move and shows a message).
- **Steps changes** (an event: it runs whenever the game's Steps property changes).
- **Field's count** (counts every piece on Field, Pawns included).
- **the chosen space is empty** (no piece of any kind, Gems included).
- **where … at all** (a filter that must be finished or the line stays "Not finished").
- **For each … in this space** (loops over pieces in one space).
- **the current player's Pouch** (per-player Pouch place; I had to add one per player).
- **Seat** (in Try it, which player you are playing as; separate from the Players count).
- **Restart** (resets the game to its start; it does not clear the rules).

## The 5 things that would have helped most

1. **Say when a move does nothing.** A Step with no Move line changes Steps and leaves the piece where it was, with no message. A line that changes a counter but not the piece should be flagged.
2. **A piece-count test that is clearly per piece.** "Field's count" counts Pawns and Gems together. Offer "Gems on Field" or "Pawns on Field" directly, so "no Gems left" is a plain sentence.
3. **"Empty" should be explicit.** Let me choose "no Pawn here" or "no Gem here" instead of "empty". Right now "empty" means "nothing at all", so Gems block Pawns.
4. **Do not leave a filter unfinished by default.** "where at all" makes the line "Not finished" with no way to clear it except deleting the whole test. Let the filter be removed on its own.
5. **Keep the "+ line" menu from adding a line before I've chosen what I want.** My Subtract click in Leap added a line I did not intend. A confirm step, or adding the line only when a full option is picked, would help.

## Scripting mistakes

These were my mistakes, not app bugs:
- First fill('0') went into the Steps "Starts at" box, not the rule number box. Fixed by targeting by index.
- Clicking "Roll" by text hit the editor's "▸ Roll" header, not the Try it tile.
- A probe selected Subtract in Leap's "+ line" dropdown by accident (step 69 in the log).
- I selected the wrong dropdown by index more than once after the rows reflowed. Fixed by re-reading the selects.
- Text locators for the Try it tiles failed because the tile text has a line break ("ROW 1,\nCOLUMN 2"); I used screenshot coordinates instead.

## Environment notes

- Login worked; gravatar.com returned 403 through the agent proxy (harmless).
- The Save button is disabled when nothing has changed, as expected.
- The status banner "Unfinished line: …" was the only signal that a rule was broken, and it names the method or event but not the line.
