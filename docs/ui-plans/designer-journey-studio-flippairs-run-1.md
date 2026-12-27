# Walkthrough: "Flip Pairs" from empty

Tester: cw70 (an AI agent acting as a first-time designer who cannot code; Haiku 5.5, driving headless Chromium through Playwright at 1400x900).
Account: rick@dev.local
Game id: 61959422-78f6-496b-b920-d65dd1863c14 (named "Flip Pairs 1")
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw70/keep/ (numbered; scripts in /tmp/claude-0/s/893675177782/scratchpad/cw70/)

Method note: I did not read source, docs, specs, or earlier findings, and did not open JSON or typed formulas. Native `<select>` dropdowns do not show their popups in headless screenshots, so for those I listed the option labels from the page and then chose from that list (noted again under Stumbles). I used no API calls to make progress.

## Outcome

Not finished: stuck at "play the first flip in Try it" (the Try it board does not accept clicks on the face-down cards). Eight or more attempts on that step failed, so I stopped there.

Caveats (rules dropped or changed, and what was not built):
- **Shuffle dropped.** "Filled in" offers only "typed for each piece", "changes in play" and "worked out". No shuffle exists, so I hand-typed a fixed arrangement of six symbols, two each, across 12 cards (Moon, Fish, Star, Leaf, Sun, Heart, Heart, Sun, Leaf, Star, Fish, Moon). "New shuffle" in Try it did not visibly change the board.
- **Reveal step not built.** The Flip method chooses two cards and then compares them. It never shows the first card to the other players before the second is chosen, and the mismatch branch hides both cards without ever showing them. As built, players never see a symbol on a non-matching pair. This is a rule gap, not a finished rule.
- **Win condition not built.** There is no "grid empty → most cards wins" line, and no end-of-game event. Points are implied by the number of cards in each player's "Taken" pile; there is no score property.
- **Grid size.** 3 rows × 4 columns (default was 5×5).
- **Players:** 2 to 3, as asked.

## Effort

- Browser actions: about 75 scripted steps across about 80 script runs. Each step was followed by a screenshot that I read before the next step.
- Scripting mistakes: about 12 (listed at the end). Most were my selectors or coordinates. Each was retried.
- Time: about 75 minutes (estimate; no timer was kept).

## Stumbles, in order

1. **Sign-in → lobby.** Doing: signed in with the account. Saw: lobby with "DESIGN A GAME" and "LEADERBOARD" buttons, and "Your rooms". Expected: the same. No stumble.
2. **Designer list → NEW GAME.** Doing: clicked NEW GAME. Saw: "New game" dialog with Name, Players 2 — 4, CANCEL, CREATE. Expected: a name field and a player range. Fine; I set name "Flip Pairs 1" and players 2–3, then CREATE. Workshop opened at once with Players 2 to 3.
3. **Piece kind "Card".** Doing: "+ Piece kind", typed "Card", "Starts in". Saw: a "Starts in" dropdown reading "choose…" with nothing to choose until a place existed. Expected: a way to create the place from here (there is a "+ New place" choice, which I did not use first). Tries: 2 (created the Grid place first, then set Starts in = Grid).
4. **Grid place.** Doing: "+ New place" → "Grid", "square grid of spaces". Saw: "Rows 5 / Columns 5" with "Add place". Expected: a size preview. Set 3 rows × 4 columns. The Try-it board then showed a 4×3 grid. Fine.
5. **Piece count and face.** Doing: "How many" 1 → 12; ticked "Starts face down". Saw: all 12 pieces stacked on space 1 ("Car1 Car2 Car3 Car4" in the cell). Expected: pieces spread over the grid. Tries: 12 separate "Place [Card n] on a space" pick-then-click steps to lay them out.
6. **Symbol property.** Doing: "New property" = Symbol, Type = "a word from a list". Saw: "Values, one per line" box; then "Filled in": typed for each piece / changes in play / worked out. Expected: a "shuffled" choice. Tries: 1 (listed all three; none shuffles). Fell back to a fixed arrangement typed per card (12 dropdowns in a table).
7. **Per-card symbol table.** Doing: set each card's symbol. Saw: a table of 12 dropdowns plus "One of each: [x] Symbol  + 0 pieces" (unexplained). Expected: the checkbox to be explained. I left it ticked.
8. **Lost edit.** Doing: set the 12 symbols, closed the browser about 1 second later. Saw: after reopening, every card showed "—" again; the header had read "Saving…" when I closed. Expected: edits persist. Tries: 2 (waited 3 seconds until the header read "Saved"; the values then stayed). This may be my timing rather than the app, but nothing warned about unsaved edits.
9. **Flip method on Card.** Doing: "New method" = Flip, "players do this with a Card from" = Grid. Saw: "Flip" with "Turn stays", "+ End the turn", "choose a Card from Grid", "+ ask for…", "ask to confirm", "+ line in Flip". Expected: understandable. The words "Turn stays" and "End the turn" are not explained. Try it shows "Flip: choose a hidden piece in a hidden place". Good.
10. **Two-card choice.** Doing: "+ ask for…" → "another Card from Grid". Saw: a second choice labelled "a Card 2" and also an extra "a Card:" line, with "Any Card + test" under each. Expected: one "second card" choice. Tries: 3 (the extra "a Card:" choice was removed; a "Card 3" added by a re-run was removed).
11. **If line.** Doing: "+ line in Flip" → "If…". Saw: "What is tested" / "is" / "then…", then "Compared with" offering "the second chosen Card's Symbol". Expected: a comparison of the two cards. This was the easiest part: good.
12. **Move lines.** Doing: "then…" → Move; "What moves" = this Card, "Where it goes" = my Taken; "then also…" second Move = the second chosen Card. Saw: "Move this Card to my Taken. Move the second chosen Card to my Taken" as a plain-English summary. Expected: the same. Good. "Taken" had to be created first ("one for each player").
13. **Otherwise branch.** Doing: "+ otherwise" → Show. Saw: "Show [What is shown] to [everyone]". Expected: a way to flip back to face-down. Options were "everyone", "only its player", "nobody" (chose nobody). Then "End the turn" with "next: the next player". Summary read "Otherwise → Show this Card to nobody. Show the second chosen Card to nobody. End the turn." Expected: that the cards show again to nobody. Plausible but never tested in play (see Outcome).
14. **Play stage.** Doing: opened "Play". Saw: "Methods Players can, in this stage" with a checkbox "Card · Flip" (ticked). Expected: that the method is attached. It was. But the stage's "+ method on Card" link takes you to the Card page rather than offering a choice.
15. **Try it: first flip.** Doing: restart in the Try it pane, then clicked the "Flip: choose a hidden piece in a hidden place" text, then clicked a face-down card. Saw: nothing changed; "Your turn" stayed; no error. Expected: a card to turn face up and a prompt for the second card. Tries (4+): clicked different cards (several coordinates), clicked the card label text, clicked the "You" seat, clicked the turn box, pressed Restart, pressed New shuffle (button highlights, board unchanged), then Restart and click again. Every try: no response. Stopped.

Note on the Try it step: the one thing I could not settle is whether this is an engine stall caused by my design (for example, a line the engine rejects silently) or a board that is not clickable in this build. Neither was visible on screen.

## The 5 worst problems

1. **Try it ignores clicks on face-down cards, with no message.** The status line still says "Flip: choose a hidden piece in a hidden place" after every click. Blocks the walkthrough.
2. **No shuffle.** "Filled in" has no shuffled option and "New shuffle" in Try it changes nothing visible, so a face-down memory game must be hand-arranged. A first-time designer would not know which to use.
3. **Laying out 12 pieces is 12 separate pick-then-click steps**, with every piece stacked on space 1 until placed. Nothing says how to place many at once.
4. **Edits can be lost silently.** Closing the page while the header reads "Saving…" reverted the 12 symbol values on reopen. No warning, no prompt.
5. **Flip logic is hard to read.** Duplicate labels ("a Card:" and "a Card 2:"), an unexplained "One of each: Symbol + 0 pieces" checkbox, "Turn stays" with no explanation, methods that collapse on reload, and a link ("+ method on Card") that navigates away instead of adding anything.

## What was easy

- Creating the game and the dialog (NEW GAME → name → players → CREATE).
- Grid place with a visible preview in Try it (the 4×3 board appeared at once).
- The If line's "Compared with" list, which offered "the second chosen Card's Symbol" directly.
- The plain-English summary under each collapsed method ("If this Card's Symbol is the second chosen Card's Symbol → Move this Card to my Taken …"). It was the clearest feedback in the whole editor.
- The Taken place with "one for each player".

## Scripting mistakes (not app problems)

1. Looked for "DESIGN A GAME" with exact text; the DOM text is not uppercase. Retried with case-insensitive substring.
2. Reused a create-game script that re-ran "+ New place" against a game that already had it; the step timed out. Reran without the place steps.
3. Re-running the "ask for another Card" step added "a Card 3"; the earlier state persisted. Removed it and made later runs check the saved state first.
4. Click coordinates missed the "ADD" button once and selected page text; once missed a "×" because the layout had shifted.
5. Browser closed about 1 second after an edit (the lost-edit stumble above). Waited for "Saved" afterwards.
6. Mouse-wheel scroll landed on the inner table, not the page, twice; moved the pointer to the panel edge to scroll the whole page.
7. Selected "Compared with" with a label that had already been set; the option no longer existed. Dropped the repeat.
8. A helper clicked the "▸ Flip" header on every run, which toggled it open and closed unpredictably. Replaced with a check for the collapsed marker.
9. Read native dropdown option lists from the page (not the screen), since headless screenshots do not render select popups. Used only to choose labels, not to make progress.
