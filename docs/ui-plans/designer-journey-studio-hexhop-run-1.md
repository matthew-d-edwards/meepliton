# Walkthrough: "Hex Hop" from empty

- **Tester:** cw76 (Claude Haiku 5.5 sub-agent), playing a first-time designer who cannot code. Browser only, Playwright headless Chromium, 1400x900.
- **Account:** rick@dev.local
- **Game id:** `cd239ab0-fe47-460a-91de-a8ceddc4c5f4` (shown as "Hex Hop 1" in the Studio)
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw76/keep/` (numbered 01–53). Scripts are in `/tmp/claude-0/s/893675177782/scratchpad/cw76/`.

## Outcome

Not finished: stuck at Jump, on the test that makes the second frog an enemy frog next to the jumper (the landing must also be straight beyond it).

Caveats:
- No rules were dropped or changed.
- Built: the board (hex grid, 5×5), 8 frogs (4 per player, one set each, on opposite edges), a Step method (one step to an empty neighbouring space, then end the turn).
- Not built: the Jump method is incomplete. No "player with no frogs loses" rule was built. The game was not played in Try it to a winner, and the "far move refused" check was not run.
- I stopped after four tries on the Jump's second-frog test, which is the stop condition in the brief.

## Effort

- About 75 scripted actions (clicks, fills, selects). About 13 were my scripting mistakes (see below), so about 60 were real app actions.
- Time: roughly 40 minutes. This is an estimate; I did not time it.

## Stumbles, in order

1. **Place "Board".** Doing: "+ Place", then "hex grid of spaces". Saw: "rows × columns" set to 5 and 5, and the 1·1…5·5 preview. Expected: a hex board. Tries: 1. Easy.
2. **Frog "How many 4".** Doing: "+ Piece kind", "Starts in: Board", "How many: 4". Saw: all four frogs stacked on space 1·1 ("Fro1-P1 … Fro4-P1"). Expected: a way to place them. Tries: 1. After ticking "one set for each player", the form read "Press a space to put [Frog 1, player 1] there or one on each space, in order". Eight select-then-click pairs were needed.
3. **Placement reset on reload.** Doing: after a reload, clicked space 5·2. Saw: "Frog 1, player 1" was the selected frog and it moved from 1·2 to 5·2 (screen 17). Expected: the selection to stay, or a clear "move" action. Tries: 2 (fixed by choosing each frog explicitly before clicking).
4. **Step method.** Doing: "+ method on Frog" from the Play stage. Saw: the page scrolled to the Frog page, with "players do this with a Frog from [choose a place]". Expected: a method on the Play stage. Tries: 1. The method "Step" then appeared with "Turn stays" and "choose my Frog from Board".
5. **Space test.** Doing: "choose a space on Board", "+ test", "next to". Saw: the sentence "A space where the chosen space is next to this Frog's space". Expected: this. Easy.
6. **"+ and" row lost.** Doing: "+ and", then I navigated away straight away. Saw: header "Saving…", and on return the row was gone (screen 34). Expected: the row kept, or a warning. Tries: 2 (re-added and waited for "Saved", then it held).
7. **Empty-space test.** Doing: "+ and", "What is tested" → "Frogs on the chosen space", then "There is, or how many" → "there is no". Saw: "A space where the chosen space is next to this Frog and there is no Frog on the chosen space" (screen 37). Easy.
8. **Move and end turn.** Doing: "+ line in Step" → "Move", set "What moves" → "this Frog" and "Where it goes" → "the chosen space", then "+ End the turn". Saw: "Move this Frog to the chosen space" and "End the turn [next: the next player]" (screens 40–41). Easy.
9. **Jump: second frog test.** Doing: "+ method" "Jump", "choose the second Frog: from Board", then "Any Frog" → "+ test". Saw: the Jump block collapsed to a summary and no test row appeared (screens 44, 47, 50, 51b). Expected: a "What is tested" row, as on the space test. Tries: 4 (also tried a real click, a DOM click and clicking the summary). The summary also shows "Any Frog" twice (screen 52).
10. **Jump: alternative route.** Doing: "+ line in Jump" → "Refuse…". Saw: "If [What is tested] is → Refuse [why not, told to the player]" (screen 53), with tests such as "the second Frog's owner" and "Frogs next to the first Frog's space". This route works and is the one I would continue with. I stopped before using it.

## The 5 worst problems

1. **"+ test" on the second frog does nothing and collapses the block.** The Jump block folds to a summary and no test row is created (screens 44, 47, 50, 51b). A designer cannot tell that anything failed.
2. **Placement selector resets on reload, and a click silently moves a placed frog.** Frog 1 (player 1) moved from 1·2 to 5·2 with no message (screens 16–17).
3. **Unfinished rows are dropped on reload while the header says "Saving…".** The "+ and" row vanished with no warning (screens 33–34). "Saved" in the header is not a reliable signal for incomplete rows.
4. **Eight frogs need eight select-then-click pairs.** The default puts all of a player's frogs on 1·1, stacked (screens 07, 12, 14). There is no obvious "place these on the spaces I click" mode in the form (the "or one on each space, in order" option was not tested).
5. **Method blocks collapse and hide their own controls.** Focusing Jump folded Step to a summary (screen 43), and the summary repeats "Any Frog" (screens 48, 52). It is hard to tell which block is open for editing.

## What was easy

- Creating the game, the hex board, and the frogs' ownership ("one set for each player" with the owner colour shown on the board, screen 14).
- Space and frog tests written as sentences ("A space where the chosen space is next to this Frog's space", screens 28, 37).
- "Move this Frog to the chosen space" and "End the turn [next: the next player]" (screens 40–41).
- The "Try it" panel said "Step: choose a piece or space" and highlighted choosable frogs (screen 29).
- The breadcrumb link at the top ("Frog · Step, line 1: needs what to test") pointed at what was unfinished (screen 31).

## Scripting mistakes (not app problems)

1. Typed into the sign-in form before navigating (the page was `about:blank`): 2 failed fills.
2. Clicked "SIGN IN" text, which matched the heading. Used the submit button instead.
3. "DESIGN A GAME" with `exact` did not match (the text is uppercased by CSS). Used a non-exact match.
4. "+ Place" clicked on `about:blank` (a page-state error).
5. `nth=-1` targeted the Board's column count and set it to 4. Not saved; reverted on reload (5×5 confirmed).
6. Read the placement selector before clicking, which had reset on reload. This moved Frog 1 (see problem 2).
7. A selector helper matched the first select rather than the intended one (no effect). Stale tag attributes caused a strict-mode error once.
8. Several `▸ Jump` text clicks timed out because the header markup did not match the text. Used a DOM click instead.
9. Navigated away during "Saving…" on the "+ and" row (see stumble 6).
