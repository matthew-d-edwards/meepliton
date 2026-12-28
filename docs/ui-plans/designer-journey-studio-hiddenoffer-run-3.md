# Walkthrough: "Hidden Offer" from empty

Tester: agent cw84 (Claude Haiku 5.5), playing a first-time designer who cannot code. Browser only (headless Chromium via Playwright, 1400x900).
Account: matt@dev.local
Game id: 6a176fa1-a7bb-4440-8ae3-47f902f8cefd ("Hidden Offer 3", players 2 to 3)
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw84/keep/ (numbered 01 to 91, plus full-*, fin-*, r1-*, r2-* run sets)
Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw84/

## Outcome

Finished with a winner. Verified in Try it: "Game over. Winner: Player 3" (final run: Player 1 Coins 7 / Points 1, Player 2 Coins 3 / Points 6, Player 3 Coins 0 / Points 8).

Caveats (rules dropped or changed):
- **Bids are not revealed.** The Bid property is "only its player", so nobody sees the other bids at reveal. The rules say bids are shown. The end summary prints "Bid 0" for one player only.
- **Bid range is "0 to my Coins" as set in the method**, but the Try it dialog only showed "From 0 to 10" at 10 Coins. I did not check it at lower Coins.
- **Round resolution is in one event, not a separate stage.** My first attempt used a second "Award" stage; it was deleted again.
- **Ties:** the "only player with the most Bid" selector returns nobody on a tie, so the award lines do nothing. Round 1 (bids 3, 5, 5) confirmed: all players stayed at 10 Coins / 0 Points and the prize went to Discard.
- **Shuffle** was added to "Game starts" after the first full run. The final run was replayed with it.

## Effort

- Clicks and selections: about 150 scripted actions for the build, plus about 20 Try it sessions. About 40 were scripting mistakes.
- Minutes: about 120 wall-clock (estimate; not timed precisely).

## Stumbles, in order

1. **Doing:** Clicked "+ Piece kind". **Saw:** A piece named "Piece", error "Piece has no starting place — choose one under Piece". **Expected:** Piece kind created with a clear place choice. **Tries:** 1. Renamed to Prize and set "Starts in: Deck".
2. **Doing:** Typed "Coins" as a new property while the Game tab was open (it opens by default). **Saw:** The property was added to Game, shown as "Coins: 10" once on the table, not per player. **Expected:** Property on Player. **Tries:** 1. Removed with the × (a "Deleted · Undo · OK" banner appeared). 2. Re-added from the Player tab.
3. **Doing:** Set Prize "How many" to 6. **Saw:** Six pieces appeared at once in Deck (6); "Make pieces" stayed disabled. **Expected:** An explicit "make" step. **Tries:** 1. Used the value table to type 1 to 6.
4. **Doing:** Created a method "Bid" on Game. **Saw:** The method appears under Game, not Player, and a "▸ Bid" list. **Expected:** A player action. **Tries:** 1. Used "ask for… → a number".
5. **Doing:** Chose "a number" in "ask for…". **Saw:** Two "choose a number from … to …" rows, each defaulting to 1 to 10. **Expected:** One row, 0 to my Coins. **Tries:** 1. Deleted the duplicate row. 2. Set "to" to "my Coins" and "from" to 0.
6. **Doing:** Added a "Set" line in Bid. **Saw:** "Set [What changes] to …" with the text "Needs what to change". **Expected:** Clear prompts. **Tries:** 1. Picked "my Bid" then "the chosen number". Worked.
7. **Doing:** Added a "Bid" property on Player. **Saw:** "Who sees it" with "everyone" as default; Try it showed each bid to everyone. **Expected:** Secret. **Tries:** 1. Set "only its player".
8. **Doing:** Set Play to "everyone at once". **Saw:** "Choices stay hidden until everyone has chosen", and an "everyone has chosen" event with "Nothing happens next". **Expected:** Clear. **Tries:** Fine.
9. **Doing:** Built the round with "each round starts → Move the top Prize of Deck to Offer". **Saw:** The Move line reads back in plain English. Good. But I accidentally added a second, unfinished Move line from a test script. **Tries:** Deleted it.
10. **Doing:** Added a new stage ("+ Stage"). **Saw:** The new stage had the Bid method ticked by default. **Expected:** Only what I choose. **Tries:** Unticked it.
11. **Doing:** Built the winner logic as an If line on the Play stage. **Saw:** "If [What is tested] → players → where their Bid …" with "+ where" filter chains. **Expected:** Simple "highest bid". **Tries:** 1. Used "the only player with the most Bid" in the player selector. 2. The result text read "Subtract the only player with the most Bid's Bid from the only player with the most Bid's Coins". Correct but hard to read.
12. **Doing:** Added "End the turn" as the last line of "everyone has chosen". **Saw:** Try it showed the red warning "Problem in Play: Simultaneous phase 'play' has no 'resolved' rule, and no action or rule can leave it, so players would submit forever." **Expected:** A resolved round to just continue. **Tries:** 1. Added an If line: "If there is no Prize in Deck → End the game, who wins: whoever has the most Points (ties share)". The warning cleared. This was the hardest step.
13. **Doing:** Reordered lines with the ↑/↓ arrows. **Saw:** A click on the wrong row moved "Move" above "Add", which would have discarded the prize before it scored. **Expected:** Clear order. **Tries:** Fixed by moving it back down.
14. **Doing:** Played the game in Try it. **Saw:** Clicking BID opened a dialog "Bid · Number [−] [0] [+] · From 0 to 10 · BID / CANCEL". The seat dropdown and "You" card jump to the next chooser after each bid. **Expected:** Predictable seats. **Tries:** Scripted each bid.
15. **Doing:** Reloaded the page between bids. **Saw:** Try it started a new game each time (Deck 5 / Offer 1 with a new prize). **Expected:** Progress kept, or a clear note. **Tries:** Played all six rounds in one page session.
16. **Doing:** Ran the full game. **Saw:** Round 1 tie: no change in Coins or Points. Round 2 (P3 bid 4, prize 5): P3 Coins 10 to 6, Points 0 to 5. Round 3 (P3 bid 6, prize 4): P3 Coins 6 to 0, Points 5 to 9. Final: "Game over. Winner: Player 3". Deck and Offer empty; Discard (6). **Expected:** Matches the rules. **Tries:** Met.

## The 5 worst problems

1. **A simultaneous round has no visible way to end.** "End the turn" (default "next: the next player") does not count as resolving the phase. The only fix was a game-end rule. The warning ("players would submit forever") does not say what to add.
2. **Adding a property goes to whichever tab is open.** The Game tab opens by default, so a Player property typed there silently lands on Game. The Try it table shows it as one shared value.
3. **"ask for… → a number" makes two duplicate rows** defaulting to 1 to 10. Getting 0 to "my Coins" needs two dropdowns that are not labelled.
4. **The expression builder reads badly.** "the only player with the most Bid's Bid from the only player with the most Bid's Coins", and loose "'s Bid" / "'s Coins" dropdowns with no label. A first-time designer cannot tell what is compared.
5. **Try it state and seats are hard to predict.** Reloading restarts the game, the seat auto-advances after each bid, and bids are never shown at reveal (only the end summary shows one "Bid" value). Stage methods (Bid) are ticked automatically in each new stage.

## What was easy

- Properties with "Starts at" and "Who sees it" are one row each and easy to read.
- Places: "Who has one", "Spaces", and "Who sees the pieces" are plain radio buttons.
- Plain-English read-backs under each line ("Move the top Prize of Deck to Offer", "Add Points of the top Prize of Offer to…").
- "everyone at once" plus "Choices stay hidden until everyone has chosen" explains simultaneous play.
- Try it Bid dialog ("From 0 to 10", − / + / BID) is clear.
- The end-of-game panel names the winner and each player's Coins/Points.

## Scripting mistakes (not app problems)

- Clicked "DESIGN A GAME" as a button (it is a link). Timeout; retried with text match.
- Used the wrong selector for "ADD" buttons and for the "1, 2, 3…" shortcut; timed out. Used coordinates instead.
- Typed "Prize" into a number input on the Game tab (first try). Error, then redid it on the piece kind.
- Coordinate clicks after scrolling hit the wrong rows: one click landed in "In the lobby", one × click hit an empty area, one ↑ click moved the wrong line.
- Duplicate "Move" line and an unused "Turn" line were added by my own scripts; deleted both.
- Filter "Value" matched the wrong select; option labels are "the current player's Bid" (not "my Bid" as the dropdown text suggested).
- Clicking "OK" on the "Deleted" banner timed out (the banner had already gone).
- Try it bid runs failed twice because the page had reloaded and the game had restarted.
