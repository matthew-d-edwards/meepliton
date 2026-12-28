# Walkthrough: "Sealed Offers 5" from Blank

- Tester: cw95 (AI agent, playing a first-time designer who cannot code; drove the browser with Playwright).
- Account: jan@dev.local (Meepliton, http://localhost:5173).
- Game id: dfb1379f-d356-4e2a-818e-d85b029a9b8a (designer URL /designer/dfb1379f-d356-4e2a-818e-d85b029a9b8a). Game name "Sealed Offers 5", created from the Designer's NEW GAME dialog (2–3 players, the editor opened on a blank game with "Game", "Player", "Play" stage).
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw95/ (kept set in /tmp/claude-0/s/893675177782/scratchpad/cw95/keep/, numbered 01–31). Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw95/step.mjs, play.mjs, mk_full2.mjs.

## Outcome

Finished with a winner. Try it reached "Game over. Winner: Player 1" with round 6 after five rounds.

Caveats (rules bent or left out, and how the game was built):

- Ties are not in the spec for the end of the game. I picked "whoever has the most points (ties share)" for the end-game winner. The per-round tie rule is as specified (a tie for the highest bid: nobody gets the prize, nobody pays). Both ties happened in the playtest (round 1 at 5–5, round 4 at 3–3).
- "Bid above coins is refused" is implemented by the bid range ("choose a number from 0 to my coins"). I tested it in Try it only (typed 12 with 10 coins). I did not verify server-side enforcement; I did not use the API.
- Revealed bids go to a separate per-player property "shown" that is set at "everyone has chosen". Nothing resets "shown" between rounds, so the last round's bids stay visible during the next round. I did not add a reset line.
- Deck: "Shuffle Deck" at game start; each round "Move the top Prize of Deck × 1 to Prize spot", then "Set the game's prize to worth of the top Prize of Prize spot", and at the end of the round "Remove the top Prize of Prize spot". Five prize pieces are typed worth 1–5 each.
- Bids are not reset to 0 at round start (each player must choose each round, so the stale value is overwritten).
- I played only three seats. The 2-player setting is in the designer but was not played.
- Try it is one browser; "another seat" was checked by switching the Seat dropdown, not on separate devices.
- Dropdown labels were read partly from the DOM (option lists), not only from the screen, to pick the right option. I did not open the JSON view or any typed formula.

## Effort

- About 23 minutes wall clock (18:27 to 18:50 UTC, including my reasoning).
- About 120 scripted actions (clicks, typed values, dropdown picks, screenshots after each one, 60+ of them in the full playtest).
- About 25 of those were my scripting mistakes (see the last section). Each one was caught from the screenshot and corrected; none was an app crash.

## Stumbles, in order

1. Sign-in: Playwright fill timed out on a fresh page. Fix was to goto the page first. Not an app problem.
2. Lobby "DESIGN A GAME" click by role timed out; the text is uppercase CSS. Clicking by text worked. Not an app problem.
3. NEW GAME dialog: "Name" and "Players 2 — 4" are plain number fields. Doing → set max to 3 → saw "2 — 3" (fine). No problem.
4. Doing: Add a player property "coins" (Starts at 10). Saw "Player" section with "New property", Type, Value "set by rules", Starts at, ADD. Expected: a clear "Add" button. Tries: 2 (the first ADD click missed; the button text is uppercase "ADD").
5. Doing: Add "bid" as a player property. Saw the bid row "Who sees it: everyone". Changed it to "only its player". Saw it reflected in the Try it as hidden from others. Then, on a later screen, the same option read "only its player, never shown". The option wording changed between screens; I could not tell whether it was the same setting. Expected: one name for one setting.
6. Doing: Game → "Who acts" on the Play stage. Options: "the current player, in turn", "anyone, in any order", "everyone at once", and many "the first/only player with the most …". Saw "everyone at once" create an automatic event "everyone has chosen" with a "+ line in everyone has chosen" dropdown. This was clear and helpful. Scripting mistake: I first picked the last option in the list by index (wrong), then corrected it.
7. Doing: "+ method on Game" in the Play stage. Saw the page jump to the Game page, with a "New method — a button players can press" field. Expected: a method on the stage. Tries: 3. The Game-level Methods block is where bid methods are created; the stage only ticks them on. Not clearly explained on screen.
8. Doing: bid method → "+ ask for…" → "a number" → "choose a number from [typed number] 0 to [my coins]". Saw the range as "From 0 to 10" in the Try it dialog. Clear and good.
9. Doing: "Set my bid to the chosen number" line. Saw "Needs what to change" then "Needs a value" hints. Good. Tries: 1.
10. Doing: add a piece kind for prize cards. Clicking "+ Piece kind" makes a piece named "Piece" immediately; the sidebar button stays visible, so a second click (mine) made a second unnamed piece. Expected: a dialog or a name before creation. I deleted the extra one. Same with "+ Place" (made an extra "Place", deleted). App problem: items appear on click with no name step.
11. Doing: Prize piece "Starts in: Deck", "How many 5", "worth" per piece typed 1–5. Saw the per-piece table with "5 Prizes have no worth" until typed. Good. Tries: 1 each.
12. Doing: "Move the top Prize of Deck to Prize spot" and "Set the game's prize to worth of the top Prize of Prize spot". Saw "Prize spot: empty" and then "prize: 1" after the round starts. The "+ where" control, and a "the top Prize of …" selector that appears after picking "worth", were confusing: the sub-dropdowns read "a piece…" and then "the top Prize of …" without me choosing a place. Tries: 2.
13. Doing: "For each" → "each player" → "Set their shown to their bid". Saw the line "For each player (they) → Set their shown to their bid". Clear, but the inner line dropdown was easy to misplace; I changed the wrong line once (see "Scripting mistakes").
14. Doing: Winner logic. Subtract "the highest … of which ones … from a player …" appears as a very long line. I used "a player's bid" + "the only player with the most bid" instead. The finished sentence reads: "Subtract the only player with the most bid's bid from that player's coins". The "'s bid" suffix dropdown and the repeated "the only player with the most bid" are hard to read as one sentence. Tries: 3.
15. Doing: "Add the game's prize to the only player with the most bid's points". Saw the expected sentence. Good.
16. Doing: End the game. "If the game's round is 6 → End the game, whoever has the most points (ties share) wins" is a clear sentence once complete. Good. Tries: 2 (the first pick was the wrong option by my fallback; corrected).
17. Doing: Try it bid. Clicked the "bid" chip; a dialog "bid — Number [−] [0] [+] From 0 to 10 BID CANCEL" appeared. Typed 12: "Not accepted: Number: enter a number from 0 to 10" and BID disabled. Good.
18. Doing: Try it with three seats. Seat switch via the Seat dropdown. Player 2's view after Player 1 chose: "Player 1 — coins: 10, points: 0, shown: 0"; no bid visible; "1 of 3 chosen, 2 still choosing." Good for secrecy.
19. Doing: round 1 resolved after the third choice. Round 1 bids 3/5/5 were a tie for the highest: coins unchanged, points unchanged. Round 2 starts: "round: 2", "prize: 4", "shown: 3 / shown: 5" still shown from round 1. Stale reveal visible (see caveat).
20. Doing: full five-round game. "Game over. Winner: Player 1 — coins 1, points 7, shown 5; Player 2 — coins 4, points 5, shown 1; Player 3 — coins 10, points 0, bid 2, shown 2." Arithmetic checked: prizes 1, 4, 5, 2, 3; P1 won rounds 2 and 5 (pays 4 and 5, gets 4 and 3); P2 won round 3 (pays 6, gets 5); round 4 tie (no prize). Matches.

## The 5 worst problems

1. Items appear the moment you click "+ Piece kind" or "+ Place" with a default name ("Piece", "Place"), and the button stays right beside the new items, so extra junk is easy to make and must be deleted by hand.
2. Sentences built from nested dropdowns are hard to read and check: "Subtract the only player with the most bid's bid from that player's coins", and a Subtract line that becomes "the highest … a property… of which ones… from a player…" with four empty pickers.
3. Changing one value inside a "For each" block silently replaces the value with new pickers ("a player…", "a player's bid…") and marks it "Needs a player"; with several similar lines it is hard to see which line was changed. I broke one line this way.
4. Reloading the page wipes the Try it session and the Undo history (the Undo button was dead after a reload). A first-time designer has no warning that a refresh loses this.
5. The "same" control gets different names on different screens ("only its player" in the dropdown, "only its player, never shown" in the properties table), and the bid method's "in Play" / "+ method on Game" split is not explained, so it was not clear where to add a playable action.

## What was easy

- NEW GAME → name → players 2–3 → Blank editor opened straight away.
- Properties: name, type, Starts at, and ADD in one row; the table then shows "when it changes", "On the table", and "Who sees it".
- "Who acts → everyone at once" creates the "everyone has chosen" event for you.
- Bid as "choose a number from 0 to my coins" with a live "From 0 to 10" range in Try it, and "Not accepted" for out-of-range input.
- Hints such as "Needs what to change", "Needs a value", "Prize has no starting place — choose one under Prize" told me what was missing.
- Piece cards with worth badges and "Deck (4)" / "Prize spot (1)" labels in Try it made the state easy to read.
- Try it shows "1 of 3 chosen, 2 still choosing." and hides others' bids until the reveal.
- The final "Game over. Winner: …" summary lists coins, points and shown per player.

## Scripting mistakes (not app problems)

1. Clicked "Play" by index and landed on the Game page once; later clicks used exact text.
2. Double-clicked "+ Piece kind" and "+ Place" (created extra items); deleted the extras.
3. Typed "round" into the "New method" field by mistake (not added; cleared on reload).
4. Picked the last option of the "Who acts" dropdown by index (wrong), then corrected to "everyone at once".
5. Re-ran a step that appends a line, so three junk lines were added inside "For each"; removed them.
6. A value selector matched the wrong row and changed "Set their shown to their bid" to a "a player…" picker; restored by re-selecting "their bid". Undo was not usable because the page had been reloaded.
7. "Who wins" fallback picked "the current player" by mistake; corrected to "whoever has the most points (ties share)".
8. In the playtest script, a fill targeted the wrong number input (the each-round Move count) and set it to 2; restored to 1 (checked by reading every number input on the page). The first full-game attempt therefore recorded no real bids; the valid playtest is the second full run, with the bid dialog located by its own input.
