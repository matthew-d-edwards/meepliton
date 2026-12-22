# Blackjack designer journey, run 4

- **Tester:** Claude subagent (claude-haiku-5-5), playing a first-time designer who cannot code, per the brief. No source, docs or API used.
- **Account:** matt@dev.local (Workshop, http://localhost:5173/designer), started from "Blank".
- **Game id / name:** not visible in the UI; the game is named "Twenty-One M4" (created from Blank, private).
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw21/keep/ (numbered 001 to 094).
- **Scripts and notes:** /tmp/claude-0/s/893675177782/scratchpad/cw21/ (driver.mjs, cmd.sh, notes.txt).
- **Click counts** below are approximate (counted from the driver log and screenshots), not exact.

## Outcome

Not finished: beats 10 and 11 not done (no winner rules, no soft Ace). Beat 9 partly done. Beats 1 to 8 and 12 done, with the caveats below.

- Done: 1, 2, 3, 4, 5, 6, 7, 8, 12
- Partly: 6 (bust works, but a stuck-game error reproduced), 9 (dealer draws only as an end rule; hidden card never turned up)
- Not done: 10 (no winner rules; game ends "Draw" for every hand), 11 (Ace is always 11, no 1-or-11 choice)

## Beat by beat

### 1. Deck: two decks (104)
- **Did:** Board & pieces → "Deck" tile. Got "Standard 52" draw pile (52). Set the small "×" number beside "Each player" to 2.
- **Saw:** "Draw pile (52)" → "Draw pile (104)" with "104 cards" in the tray. The number box is unlabeled until you type a value (then "× 2 decks in" appears). The "Each player" checkbox sits next to it and looks like the thing that controls the count.
- **Went back and changed:** Not needed.
- **Round trip:** ~5 clicks, 0 screen changes. Detour: opened the header "More" menu by mistake (it has "View or edit the JSON"); closed it without clicking anything.
- **Result:** Done.

### 2. Play, draw face up for everyone
- **Did:** Try it → clicked the deck.
- **Saw:** "Let players draw from Draw pile?" with Yes / No. After Yes: "Added Draw.", "Player 1: Draw.", the card shows as a card back in "Hand (1)" under Player 1, and the turn passes to Player 2. The app auto-created a "Draw" action.
- **Went back and changed:** Edit on → clicked Player 1's hand → "WHO SEES" panel → "Each player's Hand is seen by" was "Only them" → clicked "Everyone". The card then shows face up (10♠).
- **Round trip:** ~6 clicks, 0 screen changes (stayed on Try it). The first click on "Everyone" failed on a role lookup; the coordinate click worked.
- **Result:** Done.

### 3. Card points (K, Q, J = 10; number = number; Ace 1 or 11)
- **Did:** Edit on → clicked the card in Player 1's hand → "Piece: cards" panel → scrolled to VALUES → "+ Add a value" → "A number with limits" (auto-named "level"). Renamed it "points", limits 1 to 11. Then table More → "Add column: New column" → a column named "cost" appeared with a "Fill cost from [rank]" row (A / J / Q / K fields, then Fill).
- **Saw:** Fill with A blank wrote 10 for every Ace (the A field only shows the placeholder "1 or 11"). With A typed as 11 and Fill again: A = 11, 2–10 = number, J/Q/K = 10. Rename of "cost" to "points" did not take.
- **Went back and changed:** Two mistakes of mine: a value-based selector changed the deck "×" count from 2 to 1 (corrected); and a focused "Starts as" field changed 1 → 2 under the mouse wheel (corrected). Both are noted below.
- **Round trip:** ~25 clicks, ~8 screen changes (within the same screen and panel, no page change). Expensive.
- **Result:** Done for the number part. Confusing: there are now two numbers, a VALUES entry "points" (1 to 11 per card, starts as 1, not used by the totals) and a table column "cost" (the one the totals and fill use).

### 4. Running total per player, check the sum
- **Did:** Piece "cards" panel → "Show each player's total of cost in" → "Hand (each player)".
- **Saw:** "Total of cost: 0" under "You" and "Total of cost: 10" under Player 1 (10♠), shown next to the hands. Then Play: Draw ×3 for Player 1 (with Player 2's draws in between).
- **Went back and changed:** Not needed.
- **Round trip:** ~3 clicks to add the total; the drawing played in 4 clicks.
- **Result:** Done. Sums checked by eye (see Hands checked 1 and 2).

### 5. "Hit" (no turn pass) and "Stand" (done for the round)
- **Did:** Edit on → clicked the Draw action → Name "Hit", unchecked "Ends turn". Add a button → "A button" → "You are done for this round" → renamed it "Stand".
- **Saw:** Header changed to "Play · Turn never passes", then "1 to fix" (cleared once Stand existed). Play: Hit, Hit, Stand → Hit kept Player 1's turn; Stand passed it: "You (Player 2)" up.
- **Round trip:** ~7 clicks, 0 screen changes. The header nudged the layout when it changed status.
- **Result:** Done.

### 6. Bust: finished, cannot Hit again, next player up
- **Did:** Value "Total of cost" → WHEN "+" → "Total of cost goes over 21" → "The player is done for this round". Start over. Player 1 hit until bust.
- **Saw:** Player 1 at 10 → 12 → 23 (10♠, 2♦, A♣). Turn passed to Player 2 automatically. Note: 23 is only a bust because the Ace counts 11 (see beat 11).
- **Went back and changed:** Player 2 then hit from 0 → 10 → 15. A further Hit at 15 gave: "A rule could not run. Rule error: The game is stuck: nobody is left to act in phase 'play' (it is nobody's turn: every player has left the turn order…). Add a rule for when that happens… or end the game." Draw pile did not change. Stand for Player 2 was also refused. Reproduced in a second run from Start over (same sequence). Start over did not clear it, because toggling Edit replays the move log and the error came back. "Step back" removed the bad move and cleared it.
- **Round trip:** ~12 clicks to get to a bust; ~8 more to recover from the stuck state; 0 screen changes.
- **Result:** Partly. Bust → done → next player works. The stuck state at Player 2 = 15 is a bug I could not explain from the screen.

### 7. Setup: shuffle, two cards each; two runs with a new shuffle
- **Did:** Draw pile → AT START → "+" → "Deal" → "Deal 5 …" changed to 2. Shuffle was already first ("Shuffle Draw pile").
- **Saw:** "Deal 2 from Draw pile to each Hand". "Start over" twice gave identical hands (P1 10♠ 2♦; P2 A♣ Q♥). "New shuffle" twice gave different hands (see Hands checked 5 and 6).
- **Round trip:** ~6 clicks for the deal, 2 for the New shuffle checks.
- **Result:** Done. "Start over" does not reshuffle; "New shuffle" does.

### 8. Dealer spot with one face down and one face up
- **Did:** Board & pieces → "Hand" tile → Whose "Shared" → label "Dealer". Dealer's AT START "+" → "Deal 1 face down from Draw pile" and then "Deal 1 face up from Draw pile" (menu labels). The menu also offered "Move the top card…" steps, which the panel shows as "Move the top 1 of Draw pile to Dealer, face down" and "Move the top card … face up".
- **Saw:** Try it → "Dealer (2)" with Q♦ face up and a card back. Each player still has two cards.
- **Went back and changed:** One mis-click added an unwanted "Move everything from Draw pile to Dealer" step; removed with ×.
- **Round trip:** ~12 clicks, 2 screen changes (Board & pieces ↔ Try it).
- **Result:** Done.

### 9. After every player is finished, the dealer turns its card up and draws to 17+
- **Did:** Dealer → WHEN "+" → "Keep drawing from Draw pile to Dealer until its total is 17 or more" (template). Rules page showed: "Keep drawing from Draw pile to Dealer until the total of [points] is at least 17. Starts when [Everyone is done]". Changed "points" → "cost". Then both players Stand.
- **Saw:** Before the change: after Player 2's Stand, "Rule error: The game is stuck: nobody is left to act…" and the dealer did not draw. After changing to "cost" and retesting: the same stuck error. Added end rule "Dealer · Dealer stops drawing" from "Add an end rule": "Game over. Draw", log "Dealer has finished drawing." The dealer showed Q♦ and a back (no visible draw in that run).
- **Went back and changed:** The face-down card was never turned face up. I found "Turn every card face up" only as an AT START option and did not add a step for the dealer at the right moment.
- **Round trip:** ~20 clicks, ~4 screen changes (Try it ↔ Rules ↔ Try it).
- **Result:** Partly. The dealer draws (3 cards in the 3-seat hand); the hidden card is never turned up and the dealer total cannot be read off the screen.

### 10. Who wins
- **Did:** Looked for a winner rule. The game-end menu has "Pick who wins" as an option (the header shows "Game end · Pick who wins" and "1 to do"), but I did not build the comparison.
- **Saw:** Every hand ended "Game over. Draw".
- **Round trip:** n/a.
- **Result:** Not done.

### 11. The Ace: 11 when that fits, 1 when 11 would bust
- **Did:** Found a hand with an Ace (10♠ A♣ 5♥, and J♠ A♣ 3♦ type hands).
- **Saw:** Totals always count the Ace as 11. 10♠ A♣ 5♥ = 26 (should be 16); 10♠ 2♦ A♣ = 23 (should be 13) → Player 1 busted wrongly.
- **Went back and changed:** Looked for a "1 or 11" choice in the fill row and the value settings. Found only a blank field with placeholder "1 or 11" that filled Aces as 10. Did not find a soft-total or "best total" rule.
- **Round trip:** ~10 clicks searching.
- **Result:** Not done (failed as tested).

### 12. Players: 1 to 5; play one hand with 3 seats
- **Did:** Game → Min players 1, Max players 5. Try it → Players select "3". Start over. All three players Stood.
- **Saw:** Seats "Player 1, Player 2, Player 3", totals 13 / 6 / 18. Stand ×3 → "Game over. Draw".
- **Round trip:** ~6 clicks, 2 screen changes.
- **Result:** Setup done and one hand played; no winner logic.

## Hands checked

Totals as the app shows them (Ace always 11). "Correct" means the sum of the cards; the rules' Ace (1 or 11) is noted where it changes the answer.

1. Beat 4, Player 1 (3 draws): 10♠, A♣, 5♥ → app **26**. Sum with Ace 11 = 26, correct as arithmetic; correct for the rules = **16** (Ace as 1). App is wrong.
2. Beat 4, Player 2: 2♦, Q♥ → app **12**. Correct.
3. Beat 5, Player 1 (Hit, Hit): 10♠, 2♦, A♣ → app **23**. Correct for the rules = **13**. App says bust; wrong.
4. Beat 6, Player 2 (hits): Q♥ → **10**; then 5♥ → **15**. Correct. A further Hit from 15 → stuck error (see beat 6).
5. Beat 7, Start over (twice, identical): Player 1 10♠ 2♦ = **12**; Player 2 A♣ Q♥ = **21** (Ace 11 is right here). Correct.
6. Beat 7, New shuffle #1: Player 1 5♠ 7♦ = **12**; Player 2 5♣ Q♣ = **15**. Correct.
7. Beat 7, New shuffle #2: Player 1 5♥ 3♠ = **8**; Player 2 Q♥ 7♣ = **17**. Correct.
8. Beat 8, New shuffle (dealer test): Player 1 J♠ 3♦ = **13**; Player 2 2♣ 4♠ = **6**. Dealer Q♦ face up + card back. Correct.
9. Beat 9 end-rule run (2 seats): both Stood; "Game over. Draw"; dealer showed Q♦ + back, no visible draw. Dealer total cannot be read. Result "Draw" is not a rule result (no winner rule yet).
10. Beat 12, 3 seats: Player 1 J♠ 3♦ = **13**; Player 2 2♣ 4♠ = **6**; Player 3 8♦ Q♦ = **18**. Dealer 7♥ face up + J♠ + card back (3 cards, drew once). Dealer total not readable (hidden card). Correct result if the dealer is 17 or more and under 21: Player 3 (18) wins, the others lose. App says "Game over. Draw" — no winner rule, so this is not checked.

## Things I wanted that I could not find

- A single "points" number on each card that is also the total (I had two: VALUES "points" and table "cost").
- Rename of a table column (the new column stayed "cost").
- A soft-total / "best total" rule for an Ace (1 or 11).
- A dealer step "turn the hidden card face up, then draw until 17" as one step on the dealer (I found only the separate pieces).
- A winner rule that compares totals to the dealer (I found only "Pick who wins" as an end option, unbuilt).
- A way to clear a rule error without stepping back (Start over and Edit toggle replay the same error).
- Also noticed: a focused number field changes value on mouse-wheel scroll (Starts as 1 → 2); the deck "×" field has no label until typed.

## The 5 worst problems

1. **Stuck game, unexplained.** Player 2 at 15 with one more Hit → "Rule error: The game is stuck: nobody is left to act…" Stand is refused and Start over does not clear it because edits replay the move log. Only "Step back" recovered. A non-coder cannot read the fix it suggests ("add a rule for when that happens … on 'turn' with current == null").
2. **Two "points" numbers.** VALUES "points" (1 to 11, not used in totals) and table column "cost" (used in totals and fill). The dealer rule defaulted to "points", so the dealer never drew until I switched it. Rename of "cost" to "points" failed silently.
3. **Ace is always 11.** No 1-or-11 choice. 10♠ A♣ 5♥ = 26 and 10♠ 2♦ A♣ busts wrongly. The Fill row's Ace field shows "1 or 11" as a blank placeholder and fills 10 if left blank.
4. **Start over is not a new shuffle, and edits silently replay.** Start over gave identical hands twice. Any rule edit replays earlier moves with a fresh shuffle: Player 1's 10♠ became 7♠ and the pile went 103 → 51 with no action by me.
5. **Dealer's hidden card and winners are missing.** Nothing turns the hidden dealer card up at the right step. The game ends "Game over. Draw" for every hand because no winner comparison exists; "Pick who wins" is listed but not built.

## What felt natural

- Clicking a thing in Try it with Edit on opens its settings (hand, card, pile, action). This made beats 2, 3 and 5 quick.
- "Who sees" panel (Everyone / Only them / Top only / Nobody) was clear.
- "Show each player's total of … in Hand (each player)" put the running total right on the table.
- Ready-made rule templates in WHEN ("Keep drawing from Draw pile … until its total is 17 or more", "Total of cost goes over 21 → done for this round") saved a lot of building.
- The "Hit" action's "Ends turn" checkbox made "Hit does not pass" a one-click change.
- The Deal/Move AT START menu had the exact dealer phrases ("Deal 1 face down from Draw pile").

## Scripting mistakes (not app problems)

- Opened the header "More" menu by mistake (it contains "View or edit the JSON"); closed it without using it.
- A value-based selector (`input[value="2"]`) changed the deck count from 2 to 1 instead of "Starts as"; corrected by hand.
- Scrolling the mouse wheel over a focused number field changed "Starts as" from 1 to 2 (my scroll; a real user could do this too; recorded above as an app issue).
- Clicked the Try it header button after the layout changed and landed on "Play now" / the Game page; recovered with the left nav.
- One AT START menu item was clicked by a stale coordinate and added an unwanted "Move everything" step; removed.
- Several role-based clicks failed (overlays from open menus); coordinate clicks worked after closing them.
