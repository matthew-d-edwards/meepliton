# Walkthrough: "Stones 1" from Blank

- Tester: a first-time designer who cannot code, driving the browser through Playwright (headless Chromium, 1400x900). Walkthrough run by a Haiku subagent.
- Account: rick@dev.local
- Game id: 31302344-0292-4680-99d0-4c2663bb2bc4 (name "Stones 1", URL http://localhost:5173/designer/31302344-0292-4680-99d0-4c2663bb2bc4)
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw62/keep/ (numbered 01 to 47 in order; some numbers repeat for retries, e.g. 09-track-scroll and 09-track-scrolled)
- Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw62/step.js (one run per group of actions)

## Outcome

Not finished: stuck at the Move effect (step: making a pawn move 1 to 3 spaces along Path). Caveats: no winner was reached in "Try it"; special spaces (go back 2, score a point) were never built; the Table move could not be confirmed; the game is left half-built with a broken number choice on the Move method.

## Effort

- Clicks and typing: about 60 browser actions over about 50 runs. About 17 of those were scripting mistakes (listed at the end); the rest were real steps.
- Minutes: about 9 (21:05 to 21:14 UTC by the clock).

## Stumbles, in order

1. **Log in** (/sign-in). Saw: heading "SIGN IN" and yellow button "SIGN IN", "Forgot password?", "No account? Create one". Expected: one clear sign-in button. Tries: 2 (first click matched the heading; second used the submit button). Then signed in and reached /lobby.
2. **Lobby** (/lobby). Saw: "DESIGN A GAME", "LEADERBOARD", "JOIN A ROOM", "YOUR ROOMS". Expected: a "Designer" or "Games" entry. Found "DESIGN A GAME"; it opens /designer, titled "Game designer". Tries: 1 (the page text is in mixed case; the first match was case-sensitive).
3. **Game designer** (/designer). Saw: "Game designer", "NEW GAME", "My games" with many existing games (Lantern Quay, Hop R, ...). Clicked "NEW GAME". Saw dialog "New game", "Name", "Players 2 — 4", "CANCEL", "CREATE". Expected: a choice of starting point, since the task said "from Blank". There is no template or "Blank" choice; it creates an empty game straight away. Entered "Stones 1" and clicked CREATE. Saw the editor with "Saved", "Undo", "Redo", "Table", "Hide Try it", and sections "Game", "Player", "STAGES", "PIECES", "PLACES", and "Try it" on the right.
4. **Game page** (default view). Saw: "Properties", "Players: from 2 to 4", "no teams", "Players can take back their move until the turn ends", "New property", "CHOSEN BEFORE PLAY", "LOOK" with themes Felt, Parchment, Slate, Harbour, Orchard, Ember, Meadow, Dusk, Chalk, Clay, and "Methods Players can", "Events When". Expected: a clear starting place to build the board. Did not know whether to start with the place or the stage. Went with "+ Place".
5. **"+ Place"** form. Saw: "Place name", "How many: one, shared / one for each player", "Laid out: stacked / side by side / overlapping / square grid / hex grid / ring of spaces / spaces I link myself", "Who sees the pieces", "ADD". Expected: a numbered path of spaces. Picked "side by side" and named it "Track". Added it. Saw: "Track place", "Starts with: nothing", "Track: empty" in Try it. Expected: spaces to appear. None did, and the layout options cannot be changed after creation (the edit view shows only stacked, side by side, overlapping). Deleted "Track" (Delete button).
6. **"+ Place" again**, "Path", with "spaces I link myself". Saw after ADD: "+ space", "link two spaces (press both)", "space 1", "space 2", "space 3" drawn in a diamond. Clicked "+ space" six more times: a ring of 10 spaces, with a numbered list, and "End of Path" in Try it. Expected: works as described. This was clear.
7. **Linking spaces.** Ticked "link two spaces (press both)", pressed space 1 then space 2. Saw: "Linked space 1 to space 2", a row "space 1 to space 2, cost 1" with an editable cost, and a line on the board. Linked 2 to 10 in order. Saw the final rows "space 9 to space 10, cost 1" and a closed-looking ring. Expected: a path from 1 to 10. Worked. Note: the link checkbox stays on, which is handy. The list of link rows grows and pushes the board down, which is easy to miss.
8. **"+ Piece kind"** named "Pawn". Saw: error "1 problem: Pawn has no starting place — choose one under Pawn" and "Starts in: choose a place". Expected: the pawn should start on space 1. Chose "Path" from "Starts in". Then the Pawn appeared on space 1 as "Pawn 1".
9. **"one set for each player"** on the Pawn. Saw: "shown for 4 players (set under Game)", then "Place: Pawn 1, player 1 … player 4", and the preview showed the pawns on spaces 1, 3, 6 and 9 ("Player 2's Pawn moved to Path 6"). Expected: every pawn starts on space 1. The game set their starting spaces without asking. Also "shown for 4 players" while the Game page says 2 to 4. Did not fix.
10. **Play stage.** Clicked "Play". Saw: "Who acts: the current player, in turn", "Methods Players can, in this stage: —", "+ this stage starts", "+ this stage ends". Expected: a place to add a "Move" action. There is no add-method control on the stage page, so I went to the Pawn page.
11. **Pawn methods.** Saw at the bottom: "Methods Players can", "New method", "players do this with a Pawn from [choose a place]", "ADD". Typed "Move", chose "Path", clicked ADD. Saw "▾ Move" with "choose [a Pawn from Path]", "+ ask for…", "ask to confirm", "+ new line". Expected: a simple "Move N spaces" action. This is a small rules builder, and the step is not named "move".
12. **"+ ask for… → a number".** Saw "choose a number from [number…] 1 to [number…] 10". Changed the upper bound to 3 by typing (this worked: "1 to 3"). Note: the first pick created one line, and a second run added another by mistake (scripting mistake, counted below).
13. **Deleting by accident.** A coordinate click at the number line's "×" removed the whole "Move" method, with no confirmation. The method's "×" and the number line's "×" sit close together on the right edge. Rebuilt the method (screenshot 33).
14. **"+ new line → Move".** Saw: "1 Move [choose…] to [choose…]" and "Needs what moves" in red. Expected: the chosen pawn and the number of spaces. The "what" and "to" dropdowns offer "the biggest group of", "the longest chain of", "the steps between…", "the number of", "the total of", "the highest", "the lowest", "the most with the same…", "+", "−", "×", "number…". I could not find an option for "the pawn I chose". Picking "the number of" (in the wrong dropdown, see 15) opened "choose… / players / Pawn anywhere / Pawn on Path / Pawn on …'s space / space on Path / link on Path" with "Needs which ones". Tries on this step: 4 (adding the line; reading the options; picking "the number of" on the Move line; the attempt to restore the number choice). Stopped here.
15. **Wrong dropdown.** My pick for "the number of" changed the number choice line's lower bound, not the Move line. The line now reads "choose a number from the number of … to 3". Restoring it to "number…" failed because "number…" is no longer offered in that menu. The Move method is left in this state.
16. **Method collapses on every load.** The "▾ Move" block is folded to "▸ Move" each time the page is opened; the expanded state is not saved. Expected: the state to persist, or a clear hint.
17. **Theme.** Game page → "Ember". Saw the Try it panel change to a dark brown table with cream text, an orange accent, and the wood/poster look. Clear and quick. Pawn look: Shape "Token", Size "Medium", "Its face shows: Its owner as a colour in the whole face" (the pawn showed as a coloured ball on the Table). Good.
18. **Table view.** Clicked "Table". Saw the header "Table", "Players 4", "Seat Player 1", "Desktop / Phone / Automatic", and the hint "Drag or press a part to move it; drag its corner or use the arrow keys." Parts: "Moves", "Path", "You", "Other players", "Log". Dragged "Path" by its label: the part was selected (a "Hide" tag appeared) but did not visibly move. Pressed arrow keys on it: the whole page scrolled, the part did not move. Dragged "Log" by its label: selected, not visibly moved. I could not confirm that any part moved. Expected: a visible move on drag.
19. **Not reached.** Special spaces (go back 2; score a point) were not built: the "arrives at" event offers only whole places ("New place… / Path"), not single spaces, and I found no per-space effect. The win rule (first pawn to reach the last space) was not built. No points property was added.

## The 5 worst problems

1. **The move effect is built from nested numeric dropdowns** ("the biggest group of", "the number of", "Needs which ones") with no obvious option for "this pawn moves N spaces forward", so a first-time designer is stuck at "Needs what moves" (stumble 14).
2. **Delete controls are ambiguous and unconfirmed.** A method's "×" and a line's "×" sit next to each other, and one click removed the whole Move method with no warning (stumble 13).
3. **Special spaces cannot be set on their own.** "When this Pawn arrives at…" offers only whole places ("Path"), so "go back 2" and "score a point" on single spaces have no obvious home (stumble 19).
4. **Place layouts are confusing.** "side by side" gave "Track: empty" with no spaces and the layout cannot be changed afterwards, so the first thing a new designer tries produces nothing (stumble 5).
5. **The Table view does not show a visible move.** Dragging a part only selects it, and arrow keys scroll the page, despite the hint "Drag or press a part to move it" (stumble 18).

## What was easy

- Creating a game: "NEW GAME" → name → CREATE opened straight into the editor.
- Making a path of spaces: "+ space" repeated, the ring drawing, and "link two spaces (press both)" with a clear "Linked space 1 to space 2" message.
- Pawns for each player: "one set for each player" was one tick.
- Themes: the "Ember" look changed the whole Try it panel at once and looked good.
- Try it on the right updated with each change ("Track: empty", "Linked to 2", "Pawn in Path 1 is now Player 1's Pawn").

## Scripting mistakes (not app problems)

Counted about 17:
1. First run started on about:blank (no navigation).
2. Login click matched the "SIGN IN" heading, not the button.
3. "DESIGN A GAME" click was case-sensitive; the page text is "Design a game".
4. Lobby click retried without a start URL (reloads cleared the page).
5. Delete on the Track place was tried before selecting the place (wrong view).
6. Scroll of the left panel missed the ADD button (scroll position wrong, twice).
7. Label click matched the Try it preview's numbers first (fixed by limiting to the editor area).
8. Label click did not match editor boxes (text matcher; fixed by exact text match).
9. ADD click used old coordinates after the dropdown changed width.
10. Coordinate click removed the Move method (my click landed on the method's × after the layout moved).
11. Re-ran a pick that had already added a number line (created a duplicate line).
12. "+ new line" pick ran on a collapsed method (the method folds on each load).
13. Pick for "the number of" matched the number-choice dropdown, not the Move line (changed the wrong line; see stumble 15).
14. Restore attempt timed out because "number…" was no longer an option.
15. Repeated page reloads: each run starts a fresh page, so UI-only state (expanded method, checkbox) had to be redone each run.
16. Table drag and arrow-key attempts: first drag used a label point, which only selects; arrow keys were pressed with the wrong focus. (Counted as a scripting mistake; the app behaviour is reported in stumble 18.)
17. Final Table attempt dragged the Log label, which selects only.
