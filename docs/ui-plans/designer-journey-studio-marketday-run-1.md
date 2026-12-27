# Walkthrough: "Market Day" from empty

- **Tester:** AI agent (session cw71), acting as a first-time designer who cannot code. No source, docs, specs, JSON views or typed formulas were read; no API calls were made to progress.
- **Account:** matt@dev.local
- **Game id:** `ed24551c-0653-4465-9779-f5e9e8060600` (named "Market Day 1")
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw71/keep/` (numbered in order, `01` to `95`; `-pre` files are before-click shots). Scripts are in `/tmp/claude-0/s/893675177782/scratchpad/cw71/`.

## Outcome

Finished with a winner. The Try-it screen shows: "Game over. Winner: Player 1 — Score 22; Player 2 — Score 18; Player 3 — Score 18."

Checked by hand (Player 1, 8 cards in the Stall: Apple ×2, Bread ×1, Cheese ×4, Fish ×1): 4 + 1 + 16 + 1 = 22. Player 3 (Apple ×2, Bread ×3, Cheese ×1, Fish ×2): 4 + 9 + 1 + 4 = 18. Matches the screen.

**Rules dropped:** none. The game was played to the brief: 24 cards (6 each of 4 goods), shuffled, 4 face-up in the Market, one card taken per turn into your own Stall, Market refilled from the Deck to 4, game ends when Deck and Market are both empty, score = sum of squares per good, most points wins. 3 players (set in the New game dialog, range 2–3).

**Modelling choices (not rule changes):**
- Four piece kinds (Apple, Bread, Cheese, Fish), each starting 6 in the Deck, each with its own "Take" method (the Studio has no "any good" option, so the same method was built four times).
- Setup: "Game starts" → Shuffle Deck, Move the top 4 of Deck to Market.
- Each Take: Move this X to my Stall → Move the top of Deck to Market → End the turn.
- Score is recalculated for every player at the start of every turn (so the scores on screen are live), not only at the end.
- End check: "If the number of pieces in Market is 0 → End the game, whoever has the most Score (ties share) wins". Market can only reach 0 after the Deck is empty, so one check covers both conditions.
- Takes were chosen so that no tie occurred; the tie rule was not exercised.

## Effort

- **Clicks:** roughly 150 Studio clicks or dropdown selections, plus 27 Try-it clicks. Roughly 12 of the Studio steps were scripting mistakes (see below).
- **Time:** about 23 minutes from the first browser script to the final "Game over" screenshot (file timestamps 15:59 to 16:22), not counting thinking time.

## Stumbles, in order

1. **Lobby → Design a game → New game.** Saw the dialog "New game" with Players "2 — 4". Expected 2–3 for this brief. Tries: 1 (edited the maximum to 3).
2. **+ Piece kind.** Saw "Starts in" dropdown "choose…" with options Deck / Market / Stall / "New place…", and ADD disabled until a place is chosen. Then "or add a property to Apple" appeared as a link under it. Expected: a simple name + place + ADD. Mostly fine; the extra link is an unexplained aside.
3. **Piece kind → How many.** Typed 6. Saw "How many 6" on screen, but after a reload it read 1, and Try-it showed "DECK (4)" (one of each kind). Expected 6 each (DECK 24). The value only saved after Tab (a click-away is probably enough, not tested). Tries: 3.
4. **Play stage → "+ method on Game".** Saw the Game page scroll to "Methods Players can … a button players can press". Expected a method for taking a card from the Market. Card actions live on each piece kind ("players do this with a Apple from [choose a place]"). Tries: 1.
5. **Piece → Take method.** Saw "Turn stays" with a "+ End the turn" shortcut and "+ line in Take". Clear once found.
6. **Move line.** Saw "Move [What moves] to [Where it goes]", with a "× number… 1" box. The "number…" dropdown is a value-type picker (number / text / a player…), not a quantity. Typing 4 gave "Move the top 4 of Deck to Market". The quantity field was not where I expected. Tries: 2.
7. **Game starts → "+ line in Game starts".** Picked "If…" by mistake. Undo was greyed out after a reload, so I deleted it with the small × (scripted mistake, but it shows Undo does not survive a reload).
8. **Shuffle.** New lines are always appended at the bottom. The Shuffle had to be moved above the Move with a ↑ arrow. Tries: 2.
9. **Try-it Take prompt.** Saw "Take: choose a apple". Expected "an apple". Also "Fishs" appears in the event sentences ("the number of Fishs in their Stall").
10. **Scoring loop.** "For each" → "each player" → "Set their Score" → "Value". The loop variable is called "their" inside the loop, "my" and "the current player's" outside it. Three words for one idea, and the loop variable is not labelled. Once "their Stall" appeared under "Which ones", the product (× with two "the number of" operands) was easy to build. The English summary under the loop confirmed it.
11. **End check.** "If … the number of pieces in Market … is 0 → then… End the game, who wins [Who wins]". The "Who wins" options were plain: "whoever has the most Score (ties share)".
12. **Try-it play.** Each click advanced the game and the seat changed to the next player. Market cards show truncated labels ("Che…"). At the Deck's last card, a red box appeared: "Warning: Deck ran out at 3 players — Fish · Take, line 2". The game still worked, but a novice would think something is broken. Also: reloading the page resets the Try-it game, which matters to testers.
13. **Game over.** "Game over. Winner: Player 1 — Score 22; Player 2 — Score 18; Player 3 — Score 18."

## The 5 worst problems

1. **Three names for the same thing.** Inside a loop the same person is "their Stall" / "their Score"; outside it, "my Stall" / "my Score" or "the current player's Stall". Nothing says which one a loop changes. A designer will guess wrong.
2. **Repetition for every good.** Four piece kinds, four identical Take methods, four squared Add lines written by hand. There is no "any good" or "any card from the Market" choice, so a 4-good game needs about 30 lines of identical structure.
3. **Lines are always appended.** No insert or drag; only ↑/↓. Undo is greyed out after a reload, so one wrong line means hunting for its small × button.
4. **Quantities commit late and are not labelled.** "How many" and the number boxes keep the old value until Tab or blur. Try-it kept showing "DECK (4)" with no sign of a pending edit. The "× number… 1" dropdown reads like a quantity picker but chooses a value type.
5. **Noise and rough text in Try-it.** The red warning "Deck ran out at 3 players — Fish · Take, line 2" appears when the Deck empties, though the game is fine. "Take: choose a apple", "Fishs", truncated card names ("Che…"), and Try-it state that disappears on page reload.

## What was easy

- New game dialog; place dialog with clear radio choices for "How many", "Laid out" and "Who sees the pieces".
- "What moves / Where it goes" pickers on Move lines, with a plain-English summary under each line ("Move the top 4 of Deck to Market").
- The event summary paragraph under the scoring loop made it easy to check the logic in words.
- Try-it: live counts for Deck and Market, per-player Score, stacked Stall with a count badge, Choose highlight on takeable cards, and a clear Game over banner with the winner and scores.
- "whoever has the most Score (ties share)" needed no explanation.

## Scripting mistakes (not app problems)

1. Selected dropdown index 1 instead of "Move" → accidental If line (removed with ×).
2. Looked for ADD as a button role; it is a text element. Timeouts, then fixed.
3. An "enabled ADD" filter with the wrong y cutoff resolved to a disabled button. Timeout, then fixed.
4. Playwright `fill()` on number boxes did not commit; typing then Tab did. I did not test a click-away commit.
5. Test runs left stray lines (an If, a Set, a For each) in the turn-start event; cleaned with scripted deletes, which needed several passes.
6. An empty Move line appeared once in the Apple Take method. I could not tell whether my script added it twice; deleted it.
7. Each script reloaded the page, which reset the Try-it game. To finish the play-through I used one background Playwright driver (started and closed by me) that kept the page open. No app server was started or stopped.
