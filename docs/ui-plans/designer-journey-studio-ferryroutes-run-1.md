# Walkthrough: "Ferry Routes" from empty

- **Tester:** Claude agent acting as a first-time designer who cannot code. Driven by Playwright (headless Chromium, 1400x900). Did not read source, docs or specs.
- **Account:** matt@dev.local
- **Game id:** a904d6bc-b996-4b87-83a0-6c43c4142076 (name "Ferry Routes 1")
- **Screenshots:** /tmp/claude-0/s/893675177782/scratchpad/cw77/keep/ (numbered; the final playthrough is `play2-claim-01..08.png` and `play2-final.png`; the Game starts fix is `gs10-x3.png`; the Deck refusal is `rf13.png`)

## Outcome

Finished with a winner

Caveats:
- The end was a tie. The game ended with "Game over. Tie: Player 1 and Player 2" (Player 1 score 6, Player 2 score 6, Player 3 score 4). The "ties share" rule was used.
- The game ended because all 8 routes were claimed, not because the deck ran out (deck still had 9 cards). The deck-empty path was not reached.
- Mixed-colour refusal was NOT verified. The Claim methods only offer same-colour picks, and no reshuffle gave a hand with Blue and Green together (New shuffle did not change the hand in the one try).
- Played with 3 players only. The 2-player setting was not tried.

## Effort

- Clicks: not counted by hand. Playwright scripts made roughly 300 scripted actions across all runs, most of them in the Try-it panel and the first build. This number is not a fair measure of a human designer's clicks.
- Scripting mistakes: about 20 (listed at the end). Several cost whole runs.
- Minutes: not measured.
- Final state: 3 piece kinds (Red, Blue, Green ticket, 10 each), 5 places (Deck, Hand, Discard, Map, Routes), 1 game method (Draw 2 tickets), 3 claim methods (one per colour), 2 game events plus the "Game starts" deal.

## Stumbles, in order

1. **Doing:** Making the map. **Saw:** Clicking two linked spaces in turn toggles the link off. **Expected:** the second click links them. **Tries:** Clicked A then B, the link vanished; clicked again to re-add it. Worked on the second try.
2. **Doing:** Trying to record who claimed a route on the map. **Saw:** Links have no properties; the Map only offers "cost". **Expected:** "Claimed by" on a link. **Tries:** Made a separate Routes board with its own "Claimed by" property. Worked.
3. **Doing:** Adding a claim method on a piece. **Saw:** The "New method" box needs a "players do this with a X ticket from [choose a place]" choice before the name is accepted; Enter did nothing until a place was chosen. **Expected:** Name, then Enter. **Tries:** Chose the place first. Worked.
4. **Doing:** Building the claim method on the Red ticket page. **Saw:** Method appeared on the piece, not on Game, and was lost after a reload. **Expected:** It would be on the game. **Tries:** Rebuilt it per colour on each piece page (three times). Worked, but this is three copies of the same 5 lines.
5. **Doing:** Adding a "nobody can do anything" event and an "If" that ends the game. **Saw:** The If sentence reads "There is no spaces on Routes where Claimed by is nobody" and the winner select was easy to confuse with the where select. **Expected:** Clear pick of the test and the winner. **Tries:** Two wrong selects set; fixed by reading the screen after each one.
6. **Doing:** Setting up the start of the game (each player takes 3 tickets). **Saw:** "▸ Game starts" is collapsed by default and empty. **Expected:** An obvious place for start-of-game setup. **Tries:** Opened it, added a Move line. The line was not saved until the top bar said "Saved" (see Scripting mistakes). Then the "Move the top of Deck to each player's Hand" line auto-wrapped into "For each player (they)" with a quantity box. Worked on the second attempt.
7. **Doing:** Playing in Try it. **Saw:** After the 3-ticket deal, Player 1 was already in a "Claim a route with 2 Green" state. **Expected:** Nothing unusual. **Tries:** Accepted as a real claim possibility. Not a fault.
8. **Doing:** Playing a claim. **Saw:** The first ticket click leaves the prompt text unchanged; a check mark appears on the card and the hand is labelled "Choose". **Expected:** A clear "choose the second green ticket" prompt. **Tries:** Clicked the second green card, then a route button appeared in the turn card ("ROUTE A-B" etc.). Worked.
9. **Doing:** Playing past the deck running out. **Saw:** With 0 cards in the deck, "DRAW 2 TICKETS" was still offered and nothing happened; the game did not end. **Expected:** The game ends when the deck is empty and nobody can claim. **Tries:** Added a Refuse line to the Draw method: "If the number of pieces in Deck is 0 → Refuse 'The deck is empty'". Its value box only appears after choosing "number…" from "Compared with". Worked.
10. **Doing:** Finishing the game. **Saw:** "Game over. Tie: Player 1 and Player 2 / Player 1 — Score 6 / Player 2 — Score 6 / Player 3 — Score 4". **Expected:** A winner line. **Tries:** Nothing needed. Clear and correct (16 points = 8 routes × 2).

## The 5 worst problems

1. **Links cannot hold state.** A route is a link in the Map, but the "Claimed by" property is only on the separate Routes board. A designer has to invent a second board that mirrors the first, and nothing tells them the two are unrelated.
2. **Same claim rule typed three times.** The Claim method is per colour. Each copy is 5 lines and must be built on its own piece page. Changing a rule means changing three methods. There is no "any one colour" choice.
3. **Empty deck does not end the game by itself.** A Draw is always legal, so the "nobody can do anything" event never fires. The designer has to know to add a refusal on the Draw method. The "Refuse" line also has no hint about what happens with 1 card left (second Move).
4. **Incomplete lines are saved, and closing early loses changes.** An unfinished line shows "needs a value" in the top bar, but a line whose "Saving…" had not finished was lost on reload. Nothing warns that the save is pending.
5. **Start-of-game setup is hidden.** "Game starts" is collapsed and empty by default, and the Try-it state resets after every edit, so the effect of a change is only visible after several clicks.

## What was easy

- Places and spaces: "Place name" and "space N" fields are clear, and "Laid out: spaces I link myself" works for a map.
- Piece kinds: "How many 10" and "Starts in Deck" are obvious.
- Method lines read in plain English ("Move the top of Deck to my Hand", "Set the chosen space's Claimed by to me", "Add 2 to my Score").
- Try it shows Score, hand counts, the Deck count, and a route list that only shows unclaimed routes.
- The end text names the winners with scores.

## Scripting mistakes (not app problems)

- Used the wrong selector for "DESIGN A GAME" (it is an anchor, not a button).
- "text=Play" matched the Player tab; fixed with an exact sidebar click.
- Typed into placeholders instead of values for place and space names.
- Clicked the wrong x-position for "×"; this hit the "Starts at" box of an unsaved property form (not saved, cleared by reload).
- Matched the Draw method header instead of the Try-it button; fixed with a panel-only x filter.
- Closed the browser while "Saving…" was still showing, so the Game starts line was lost. Redid it and waited for "Saved".
- Colour case bug: the prompt text is "green" but the card text is "Green"; the claim clicks found nothing until the colour was capitalised.
- Several runs drew until the Try-it prompt appeared but read the wrong card (the header card, not the turn card); fixed by reading the largest "Your turn" card.
- Reshuffle did not change the hand in the one test, so the mixed-colour check was abandoned.
