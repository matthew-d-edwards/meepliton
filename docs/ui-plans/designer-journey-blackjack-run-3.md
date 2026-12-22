# Blackjack designer journey, run 3

- **Tester:** Haiku 5.5 subagent, playing a first-time designer who cannot code. Browser driven with Playwright, headless Chromium, 1400x900.
- **Account:** jan@dev.local (started from "Blank", named "Twenty-One N"). Did not open "Playtest Race", "Twenty-One" or any other game.
- **Game id:** 814d177d-1ece-4479-beda-c88acc64d8f9
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw20/keep/ (001 to 065, numbered in order)
- **Scripts:** /tmp/claude-0/s/893675177782/scratchpad/cw20/ (driver.mjs, send.sh)

## Outcome

Not finished: beats 6, 7, 8, 9, 10, 11 and 12 not done; beat 2 only partly done.

- **Done:** 1 (deck of 104), 3 (points per card), 4 (running total shown next to each hand), 5 (Hit and Stand; Hit keeps the turn, Stand passes it).
- **Partly:** 2 (drawn cards are face up to their owner only; I did not find how to make them visible to everyone).
- **Skipped / not done:** 6 (bust), 7 (setup: two cards each), 8 (dealer spot), 9 (dealer plays), 10 (who wins), 11 (Ace 1 or 11), 12 (3 seats).

## Beat by beat

### Beat 1 — Deck of two standard decks (104)
- **Did:** Board & pieces → Game things → Deck. The deck came as "Draw pile (52)" with preset "Standard 52". Opened the deck's More ▾ button, then Advanced, then set "Copies of each" to 2.
- **Played and saw:** Draw pile shows "104" in Try it. The top tray shows "104 cards".
- **Went back and changed:** Nothing more.
- **Round trip:** The first click went to the page-level "..." menu, which was the wrong menu. About 4 clicks and 2 panel changes to reach "Copies of each".
- **Cards kept:** yes.
- **Result:** Done.

### Beat 2 — Drawn cards face up, visible to everyone
- **Did:** Clicked the deck in Try it. Got the prompt "Let players draw from Draw pile?" with Yes and No. Clicked Yes. The game added a "Draw" move that draws 1 and passes the turn.
- **Played and saw:** "Player 1 draws a card." Player 1's hand shows a face-down "1" to Player 2. When I switched the seat to Player 1, the card showed face up as "5♠".
- **Went back and changed:** Looked for a per-hand "visible to everyone" setting in Try it (gear, pile, drawn card, piece panel), then in Board & pieces (Draw pile, "You" part). Found "Draw pile is seen by: Everyone / Top only / Nobody" on the pile and "Hidden from others" (Off) on the card piece. Setting these did not change what Player 2 sees of the hand. Not resolved.
- **Round trip:** Many clicks. Several accidental prompts ("Let players play a card from Hand?" from clicking the hand card), and the error count rose to "2 to fix" with no explanation.
- **Cards kept:** Start over reset the table. Cards were still the same deck.
- **Result:** Partly. Drawn card is visible only to its owner.

### Beat 3 — Points per card
- **Did:** Board & pieces → tray chip "104 cards" → card piece → More ▾ → Add column: New column. Typed 52 values down the column with Enter (Enter moves down a row): A=11, 2–10 as their number, J/Q/K=10 for each suit. Renamed the column to "points" (Rename column).
- **Played and saw:** Shows "points" in the table. "Show each player's total of points in" now lists "Draw pile" and "Hand (each player)".
- **Went back and changed:** Ace is a fixed 11. The 1-or-11 choice is not modelled (see beat 11).
- **Round trip:** Many steps; the Rename input didn't show up under a normal selector, so I renamed it by setting its value in the page. The "Add a value" dropdown sits on the Pile panel and one wrong selection added a "level" value to the Draw pile. Undo removed it.
- **Cards kept:** yes.
- **Result:** Done.

### Beat 4 — Running total next to cards
- **Did:** Board & pieces → "Show each player's total of points in" → "Hand (each player)". Then in Try it I drew cards, alternating players (5 Draw presses) to get 3 cards for Player 1 and 2 for Player 2.
- **Played and saw:** "Total of points: 10" for Player 2 (3♠ 7♣). "Total of points: 23" for Player 1 (5♥ Q♥ 8♥).
- **Went back and changed:** Nothing.
- **Round trip:** 2 screen changes (Board to Try it).
- **Cards kept:** yes.
- **Result:** Done. Sums are correct (see Hands checked).

### Beat 5 — Hit and Stand
- **Did:** Opened the card piece's Draw action (Players can…). Renamed it "Hit" and unticked "Ends turn". Added the Stand action: the "+" search for "stand" returned "Nothing found". Used the top bar's "Add an End turn button", then in Rules renamed "End turn" to "Stand" (it keeps "Pass the turn to the next player").
- **Played and saw:** Top bar: "Play · Turn never passes" after unticking. Hit, Hit, then Stand: Hit kept Player 1 on the turn, Stand passed it to Player 2 ("Your turn" for Player 2).
- **Went back and changed:** Nothing more.
- **Round trip:** Many clicks across Board, Rules and Try it.
- **Cards kept:** yes.
- **Result:** Done for the basic flow. Gap: Stand does not mark the player as finished, so Hit is still allowed for them on later turns.

### Beats 6–12 — not done
- **Beat 6 (bust):** Started. The Hit action's expanded view in Rules has no "Add 'only if'" control (only the Stand/End turn row has one). Did not reach a working bust rule.
- **Beats 7–12:** Not attempted after beat 6 (time limit reached).

## Hands checked

| Hand | Player | Cards | Total (counted by me) | Game said | Correct? |
|---|---|---|---|---|---|
| Try it, after 5 Draw presses | Player 2 | 3♠, 7♣ | 10 | Total of points: 10 | Yes |
| Same deal | Player 1 | 5♥, Q♥, 8♥ | 23 | Total of points: 23 | Yes |
| Hit, Hit, Stand (separate run) | Player 1 | 2 cards (not totalled) | — | Turn passed to Player 2 | Turn order yes; cards not checked |

There is no dealer, no bust and no winner yet, so no full hand result was checked.

## Things I wanted that I could not find
- A per-hand setting to show drawn cards face up to everyone (not only to the owner).
- A way to mark a player as "stood" or finished, so Hit stops for them.
- An "only if" condition on the Hit action's own row in Rules.
- A way to set Ace as 1 or 11 (the table only holds one number per card).
- A Stand entry in the "Players can…" search (it returns "Nothing found"). Stand came only from "Add an End turn button".
- A plain way to set a rank-to-points map without typing 52 cells.

## The 5 worst problems
1. **Unexplained prompts:** Clicking the deck raised "Let players draw from Draw pile? Yes / No". Clicking a card in hand raised "Let players play a card from Hand?". These appeared as auto-generated moves, and the error count went to "2 to fix" with no explanation.
2. **Drawn cards hidden from others, with no clear fix:** Others see a count ("1", "2") instead of the face. The "Seen by" controls I found are on the pile and on the value, not on the hand. I could not make drawn cards face up to everyone.
3. **Draw passes the turn by default:** "Ends turn" is ticked on the Draw action. Turning it off changes the top bar to "Turn never passes", which is easy to miss.
4. **Stand has no proper home:** "Players can…" search finds nothing for "stand", so the only route was the top bar's "Add an End turn button" and then renaming it in Rules. Stand also does not block later Hits.
5. **Points entry is slow and easy to misfire:** 52 cells typed by hand. The "Add a value" dropdown sits on the Pile panel, and one wrong choice added a "level" value to the Draw pile (needed Undo). Pile and card piece are hard to tell apart.

## What felt natural
- "Copies of each" under Advanced made 104 cards in one step.
- Typing down the table with Enter moved to the next row, so 52 values went in quickly.
- "Show each player's total of points in [Hand (each player)]" gave a live total that matched my own sums.
- The seat dropdown in Try it let me look at each player's hand (face up only to its owner).
- Hit/Stand/turn order worked once the Draw action was renamed and "Ends turn" unticked.

## Scripting mistakes (not app problems)
- Opened the page-level "..." menu by mistake when looking for the deck's More menu.
- Made one stray call to a misspelled tool name (no effect).
- A `selectOption` on the first matching dropdown changed the Draw pile panel (added "level"); undone with Undo.
- A text match on "Board & pieces" hit a hidden status message and timed out; used coordinates instead.
- The rename input was not found by its value attribute; set its value through the page instead.
- A click on a hand card triggered a prompt that I then had to dismiss; the table was reset with Start over afterwards.
