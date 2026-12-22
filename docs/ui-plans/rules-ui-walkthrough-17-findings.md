# Walkthrough 17: "Big Sum" from Blank

Tester: newcomer walkthrough agent (cannot code; drove the browser with Playwright, headless chromium, viewport 1400x900, one driver page kept alive except for two driver restarts, see Scripting mistakes).
Account: jan@dev.local
Game: "Big Sum", saved in the Workshop as a private game (game id not read; it is the card shown as "Big Sum" in My games).
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw17/keep/ (file numbers restart after each driver restart, so use the name suffix to tell them apart; the Try it screens are 020 to 038 in the last run)
Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw17/driver.mjs

## Outcome

Finished with a winner: "Game over. Winner: Player 1" (Player 1 36, Player 2 27) on the 18th draw, when the Draw pile reached empty.

Caveats:
- Setup needed about 15 corrections on the way (see Stumbles). Final rules: Draw pile is 1 to 6, three of each, shuffled at start; each turn a player draws 1 card from the pile into their own Hand (shown face up to everyone) and ends the turn; game ends when the Draw pile is empty; winner is the highest "Highest total" of each Hand's "value".
- Hand totals were checked by hand against the screenshots (see Check below). The table showed "Total: N" under each player automatically.
- Ties: the Highest total winner rule was left at its default "Share the win" when tied. Not tested because no tie occurred.
- Two players only were tested (a 3-player game was not tried).
- Dead-end check: the Workshop status bar cleared from "2 to fix" to a check mark after the winner rule and the draw action were in place.

Check (done by hand from the screenshots):
- Deck: 18 cards, values 1 to 6 three of each. Draw pile counted down 18, 17, ... 1, then "Draw pile is empty" in the game log at the same time as "Game over".
- Player 1 cards: 2, 5, 6, 4, 6, 3, 3, 4, 3 = 36 (screenshot 038 shows "Total: 36").
- Player 2 cards: 1, 6, 1, 2, 1, 5, 5, 2, 4 = 27 (screenshot 038 shows "Total: 27").
- Winner named "Player 1" has the higher total (36 > 27). Correct.
- Every intermediate total on screen (screenshots 021 to 037) matched the running sum of that player's cards.

## Effort

- Time: roughly 60 minutes, including both driver restarts and the re-login.
- Clicks and actions: about 120 browser actions in total, with about 25 of them failing, timing out, or landing on the wrong control (counted as scripting mistakes below). About 15 useful edits to the game.
- Screenshots: 38.

## Stumbles, in order

1. Doing: opened "New game", typed a name. Saw: dialog "New game" with a Name box and "Start from: Blank"; my script filled the wrong box and CREATE was pressed with the name empty. Expected: the name I gave. Tries: 1. The game was created as "Untitled game" (screenshot 004). Renamed it on the Game tab later.
2. Doing: Game tab, max players. Saw: Min players "2", Max players "4" (screenshot 004). Expected: max 3 is a plain number box. Tries: 1. Set to 3 (screenshot 006). No problem.
3. Doing: opened Board & pieces. Saw: "Table parts" (Title, Turn, Players, You, Log, Actions, Clock, Values...) and "Game things" (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value). Expected: a deck piece for the cards. Tries: 1. Picked "Deck" (screenshot 005). The deck came with "Standard 52" (suit and rank) and a "Shuffle Draw pile" at start. Fine.
4. Doing: switched the deck to Numbers. Saw: "Standard 52" and "Numbers" both looked selected (outlined) and the pile still said 52 (screenshot 006). Expected: a clear single choice. Tries: 2. Set "1 to 6" and "3 of each" (inputs have no visible label and are a plain From / To / How many of each), then "Add": the pile changed to 18 (screenshot 009). It was not obvious that the Add button under the number fields is the one that counts. There are several "Add" buttons on the screen.
5. Doing: added a Hand. Saw: a "Hand" shown for "You (Player 1)" and "Player 2", "Hand: empty" (screenshot 010). Seen by was "Owner" by default. Expected: kept cards face up for everyone (the user asked that cards be "face up in front of you"; I wanted them visible to others). Tries: 1. Set Seen by "All" (screenshot 011). The default was not explained anywhere.
6. Doing: added a draw action to the Draw pile. Saw: "PLAYERS CAN..." with a plus; the picker "Players can..." showed "Find", "Draw from Draw pile" and "Shuffle" (screenshot 015 and 018). Expected: "Draw from Draw pile" was the choice. Tries: 3. My first pick added "Shuffle" (screenshot 010) and I had to delete it with its trash icon. Then "Draw from Draw pile" was added: "Draw — You draw 1 from Draw pile · Pass the turn to the next player" with From "Draw pile", Into "Hand", Up to "1", When empty "Pass", "Ends turn" checked (screenshot 012). Reasonable once found.
7. Doing: added a game-end rule. Saw: "Game end" menu with "Draw pile · Draw pile runs out", "Hand · A player's Hand is empty", "Game · After 20 turns" (screenshot 015). Expected: pick the draw pile one. Tries: 1. Chose "Draw pile runs out" (screenshot 016). This created "Pile empty" with the winner line "Winner: the player who empties Draw pile". That is the wrong winner for this game.
8. Doing: fixed the winner. Saw: the winner options "Most", "Fewest", "Highest total", "Whoever ends it" with "Whoever ends it" selected (screenshot 017). Expected: "Highest total". Tries: 1. Picked "Highest total". Then "Total of: value", "In: Hand", "If tied: Share the win" were filled in automatically (screenshot 018). Good.
9. Doing: looked at the table. Saw: "Total: 0" under "You (Player 1)" and "Player 2" (screenshot 019). Expected: a visible running total. Works without a separate piece.
10. Doing: Try it. Saw: "Your turn", a "Draw" button (with a "D" key hint), "Draw pile (18)" (screenshot 020). Counted 18, correct. Drew 18 cards in turn; each draw showed the card on the drawing player's Hand and updated "Total" and the log (screenshots 021 to 037). The seat dropdown changed who you are, so the other player's cards were shown face up while your own were dark with a dashed outline. That difference was not explained.
11. Doing: last draw. Saw: "Game over. Winner: Player 1", ranking "1. Player 1 36 Winner" and "2. Player 2 27", "Draw pile: empty" (screenshot 038). Correct.

## The 5 worst problems

1. The game-end winner defaults to "Whoever ends it". Adding "Draw pile runs out" silently produced "Winner: the player who empties Draw pile". For a deck-empty game a first-time designer would ship the wrong rule without noticing. The winner choice needs to be visible and asked for at the point the end rule is created.
2. The deck preset is ambiguous. After choosing "Numbers", "Standard 52" still looked selected and the pile still said 52 until a separate "Add" button under the From / To / How many of each fields was pressed. "Add" is also the label of several other buttons on the page (one opens the "What can players do?" menu instead).
3. Pickers stay open and block the page. The "At start…" picker (Find / Shuffle / Deal) stayed open after I clicked elsewhere and blocked clicks on the "+" beside it and on the Board & pieces heading. I could not close it without a key press (Escape was not tried because my driver had no key command at that time; this is an untested finding).
4. Overlapping zones make pieces hard to select. A normal click on the Draw pile's heading or count timed out (the click was intercepted); a forced click on the same spot selected the "You" hand zone instead. A user clicking on the pile may also select the wrong zone.
5. Hand visibility defaults to "Seen by: Owner", so kept cards are hidden from the other player unless changed. Nothing says so, and the Try-it view later shows own cards dark and dashed while the other player's cards are bright, without a label. Both are easy to misread as a bug.

## What was easy

- "Blank" started with a usable table (Title, Turn, Players, You, Log, Actions).
- The numbers deck took a From / To / How many of each and produced exactly 18 cards.
- "Highest total" with its "Total of" / "In" / "If tied" fields was filled in with sensible defaults.
- Totals appeared under each player without adding a separate piece.
- Try it was clear: "Your turn", a Draw button with its keyboard hint, the pile count, and a log that said what happened each turn. The "Game over" panel gave the ranking and the winner.
- The "2 to fix" count and the warning mark on the top bar pointed to the unfinished parts, and cleared when they were fixed.

## Scripting mistakes (not app problems)

- Filled the Name field using the wrong selector, so CREATE went through with the default name "Untitled game" (renamed later).
- A broad "Add" selector clicked the wrong "Add" button, which opened the "What can players do?" menu.
- Ran `pkill -f "node driver.mjs"`, which also stopped my own driver and recreated the browser page; undo history in the tab was lost (the game itself was saved on the server). Had to restart the driver, which broke the "one page alive" rule. A second restart was needed to add an Escape key command; in that restart the old process kept port 7717, so the new one failed until it was force-stopped. Both restarts were my doing.
- Used `nth=-1` for "Players can…" and hit the Delete button (a confirmation dialog appeared; I pressed Cancel, nothing was deleted), and then hit the "At start…" plus button.
- Used `nth=1` for the "Players can…" option and picked "Shuffle" instead of "Draw from Draw pile"; removed it again.
- Several selectors matched no visible element at first (the "Board & pieces" tab label has a line break; the name fields are found by id, not name attribute).
- The sign-in page requests an avatar from a host the proxy blocks (gravatar, 403). Harmless to this walkthrough.
