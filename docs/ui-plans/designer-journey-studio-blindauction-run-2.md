# Walkthrough: "Blind Auction" from empty

- Tester: cold designer walkthrough (no code, docs, specs or API read; browser only), first-time-builder perspective
- Account: rick@dev.local
- Game: "Blind Auction 2", id `a6b114d7-d9f0-40d9-ad7d-8e467af2d50f`
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw72/keep/` (numbered; key ones cited below)
- Browser: headless Chromium via Playwright, 1400x900

## Outcome

Not finished: stuck at the scoring step. The game never reached "Try it" with a winner. In Try it the sole highest bidder never pays Coins or gains Points, so the game is not played by the rules.

Caveats:
- The tie round was checked by hand and behaved correctly (nobody paid, prize discarded).
- The non-tie scoring checks failed (see Stumbles 6 and 7).
- The game-end branch ("this stage ends" → "End the game") was never reached, so it is unverified.
- Earlier in the run a red "Warning: Problem in Play" appeared in Try it. It was not visible in the screenshots of this session, so it is unverified.

## Effort

- Clicks/actions: roughly 200 browser actions in total, including about 60 Try-it bid steps. Exact count not kept.
- Scripting mistakes: 11 (listed at the end).
- Time: not measured. Several restarts were needed because the Try-it state resets on reload.

## Stumbles, in order

1. **Adding the prize deck.** Doing: created Piece kind "Prize", set Points per piece 1..6 (`20-points-seq.png`). Saw: a face badge "Points 6" on each card. Expected: six prizes worth 1–6. Result: fine. Tries: 1.
2. **Shuffling.** Doing: looked for how to shuffle the Deck at game start. Saw: "Game starts" event with only "+ line in Game starts" (`117-game-starts.png`). Expected: a shuffle option that is clearly visible. Result: "Shuffle" line added and showed "Shuffle Deck" (`119-shuffle-deck.png`). Tries: 1.
3. **Prize starts face down.** Doing: ticked "Starts face down, until it moves" on Prize. Saw: Deck shows face-down cards, Auction shows the "6" face-up (`116-facedown.png`). Expected: consistent. Result: fine.
4. **Round loop: stage start runs only once.** Doing: round 1 ended, expected a new prize in Auction. Saw: "Auction: empty" and "Deck (5)" with "Choose your move / 0 of 3 chosen" (`210-clean.png`). Expected: the "this stage starts" line ("Move the top Prize of Deck to Auction") runs for each round. Result: it ran only at game start. Tries: 2. Workaround: added "Move the top Prize of Deck → Auction" as line 9 of "everyone has chosen" (`220-add-move.png`, `223-pick-auction.png`).
5. **Tie round.** Doing: Player 2 bid 5, Player 3 bid 5, Player 1 bid 3 (`206`–`208`). Saw: "Discard (1)" with the 6 card, Coins still 10 for all, Points 0 (`209-settle.png`). Expected: tie means nobody pays, nobody scores, prize discarded. Result: correct.
6. **Sole top bidder does not pay or score (round 2).** Doing: Player 1 bid 4, Player 2 bid 2, Player 3 bid 1 (`230`–`232`). Saw: game log "Player 1's Bid 3 → 4; Player 2's Bid 5 → 2; Round 2 → 3; +1 more" and the panel "Player 1 … Coins: 10 Points: 0" (`page text`). Expected: Player 1 pays 4 Coins (Coins 6), gains the 5-Point prize (Points 5). Result: no payment, no points. Tries: 2.
7. **Diagnostic round.** Doing: restarted; Player 1 bid 3 (alone at the top), Player 2 bid 1, Player 3 bid 0 (`240`–`242`). Saw: prize 6 went to the Discard; round 2 started with "Coins: 10 / Points: 0" for Player 1 (`242-d-p3-0.png`). Expected: Coins 7, Points 6. Result: no payment, no points. Tries: 3 (total). The payout step was tried in both round 1 (diagnostic) and round 2, both failed. Stopped as stuck.
8. **Stale bids are shown while players choose.** Doing: round 2 started. Saw: Player 1 shows "Bid: 3" and Player 2 shows "Bid: 5" while both are "Choosing" (`230-r2-p2-2.png`, `231`). Expected: bids reset to 0 at round end, and bids are hidden until everyone chooses. Result: last round's bids remain visible. Bid for Player 3 did reset to 0, but Players 1 and 2 did not, so the reset is inconsistent.
9. **Bid dialog leftovers.** Doing: after some bids the Try-it panel showed "Choose your move" with an empty box over the BID button (`210-clean.png`, `123b-state.png`). Saw: clicks at the BID button hit nothing. Expected: the bid dialog is shown with "Number", "From 0 to 10" and BID / CANCEL. Result: needed repeated clicks on the panel BID button to bring the dialog back. Tries: 4 (stuck count on this step).
10. **Try-it panel scrolling.** Doing: after the page scrolled, tried to get back to the Restart and BID buttons. Saw: the panel stayed partly off-screen; the page wheel did not move it (`237-top.png`, `238-panel-up.png`). Expected: the panel stays visible or scrolls to its controls. Result: needed `scrollIntoView` to recover.
11. **Game log truncated.** Doing: tried to read why the payout did not happen. Saw: "Everyone chose: … Round 2 → 3; +1 more" with no way to expand the "+1 more" entry (`234-log.png`, `235-log-shot.png`). Expected: full log entries. Result: the one entry that would explain the payment cannot be read.

## The 5 worst problems

1. **Sole highest bidder does not pay or score.** The "everyone has chosen" event has "If my Bid is the game's Top and the game's Ties is 1 → Subtract my Bid from my Coins. Add Points of the top Prize of Auction to my Points". In both tests the bidder was alone at the top and nothing was subtracted or added. The tie branch works, so the difference is in the non-tie path or in how "Ties is 1" is evaluated.
2. **"this stage starts" runs once per game, not per round.** With the Studio's own wording ("this stage starts"), a designer expects it to repeat each round. Auction stays "empty" in round 2 and no prize is turned face up.
3. **Stale bids shown during secret choosing.** Players 1 and 2 keep last round's bid visible while "Choosing", and the reset is inconsistent between players. This contradicts "Choices stay hidden until everyone has chosen."
4. **Game log hides the entry that matters.** "+1 more" cannot be expanded, so a designer cannot see whether the payout line ran.
5. **Fragile Try-it controls.** Leftover empty bid dialogs cover the BID button; the panel cannot be scrolled back to Restart and BID. Each bid became a trial-and-error click sequence.

## What was easy

- Creating the Prize piece kind and filling Points 1..6 per piece.
- "Who acts: everyone at once" automatically adds "everyone has chosen" with "Choices stay hidden until everyone has chosen."
- The Bid method: "choose a number from 0 to my Coins" produced a clear stepper ("From 0 to 10").
- Moving cards with "the top Prize of Deck / Auction / Discard" and "Where it goes" dropdowns; the English summary under each line matched what I set.
- The tie round behaved correctly on the first try.

## Scripting mistakes (not app problems)

1. First page load timed out on about:blank; fixed by setting the start URL.
2. Typed "Prize" into the wrong text input once; not saved, re-run without it.
3. Added a duplicate "a number" ask on Bid three times across runs; removed via the × button.
4. One × click deleted the whole Bid method; recreated it.
5. A selector matched the wrong "+ line in …" dropdown and inserted stray If lines and an Add into the wrong For-each; removed them.
6. Accidentally deleted a whole For-each loop; rebuilt it.
7. Number inputs not filled promptly, so the "Value" dropdown reset; fixed by filling after picking.
8. Dialog clicks used stale coordinates after the overlay appeared; bids were lost until re-clicked.
9. Helper module loaded in the background driver was cached, so new helpers were not visible until the driver was restarted.
10. Wrote `require()` inside a driver command; the driver does not provide `require`.
11. Clicking an event title did not expand it; the disclosure arrow had to be clicked.
