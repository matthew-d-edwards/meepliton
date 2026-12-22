# Rules UI walkthrough 6: "Race to Ten D" from Blank

Tester: a first-time designer who cannot code, driving the app in a headless browser as jan@dev.local.
Game: "Race to Ten D" (id 03b04ce5-b324-44da-a289-40df11559c6b), created from Blank, 2–4 players.
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw6/keep/ (numbered 01–42)

## Outcome

**Finished with a winner.** The game was built (one 10-space track, one piece per player, one six-sided die, a "Roll and move" action that rolls and moves forward, a win trigger on reaching the last space) and tested alone with **Try it**, using the seat selector to act for both players. Game 1 ended after 5 rolls with the banner "Game over. Winner: Player 1".

Caveats:
- The game-start warning (`△ 1`) never cleared. The game still shows "Fix problems first" in the warnings popup when I stopped.
- The win rule was added from the piece panel but ended up under Rules › Game end (see stumble 11).
- The "Final score · No way to win yet" warning was never resolved on its own; it disappeared after I added the win trigger.

## Effort

- About 75 clicks total (rough). About 15 of those were wasted on my own mis-aimed selectors and duplicate track creation.
- Roughly 50 minutes of effort.

## Stumbles, in order

Format: what I was doing → what I saw (quoted) → what I expected → tries.

1. **New game dialog has no name field.** Trying to name the game. Saw: "New game" with radio options "Blank", "Hedgerows (copy)", "Brownout (copy)" … and buttons "CANCEL" / "CREATE". Expected a name prompt. The game was created as "Untitled game" and I renamed it on the Game tab. 1 try.

2. **Unlabelled badge in the top bar.** Saw: "○ 2" at creation, then "△ 1", "△ 3", "○ 1" in the same spot. Nothing explains what the number or the symbol means. I only worked out later that it is the problem count. 1 try to understand, several glances.

3. **Teams question on the Game tab.** Saw: "Teams: No teams | By seat (1, 3 vs 2, 4)". For a race game for 2–4 people I did not know whether to answer it. I left "No teams". Minor.

4. **Track palette item made a 20-space board, and clicking it again made a second one.** Saw after one click: the palette button "Track" and a board labelled "Track" with "Spaces − 20 +". Expected a track I could set to 10 spaces. I had to click "−" ten times. My own script then clicked the palette "Track" button again, creating "Track 2" and "Track 3" (my selector mistake, not the app's). The palette name and the board name are the same word, so this is easy to do by accident.

5. **Deleting a board is blocked with no explanation.** Saw: "Track is still used" / "Used in 2 places." / "Track 2" / "Track 3" / buttons "Keep it" and "Delete anyway". Expected a plain delete, or at least a reason for "used". I did not understand what "used" meant, so I chose "Delete anyway". After that, "Track 2" and "Track 3" were still there and I deleted them one at a time. Boards also auto-number as "Track", "Track 2", "Track 3" and there is no obvious rename on the canvas. 3 tries.

6. **Finding the piece to edit.** Saw: after "Pieces" was added, a canvas item "c1" under "Table (1)" and a bottom strip "BOX ◆ piece". Clicking the canvas item did not open it, and the word "BOX" means nothing. I found the piece by clicking "◆ piece" in the bottom strip. About 4 tries.

7. **Piece settings are a spreadsheet.** Saw: "Sheet" tab with a grid headed "name" and a row "#1", plus "Presets ▾", "Paste from a spreadsheet", "Add a row below", "Fill down (Ctrl+D)", "Starts in [Table]", and an unlabelled checkbox "Per player". Expected plain questions about the piece. The checkbox meaning was guessed. I set "Starts in" to "Track 3, first space" and ticked "Per player". 2 tries.

8. **Piece "Shows" got a stray chip.** Saw: "Shows — rule ×" and "Colour: Each player", which I did not set. Expected the piece to look the same as before. Unexplained. 1 try.

9. **Dice added a spreadsheet-like die.** Saw: "Dice (1)" with a grid "name: die1 / sides: 6" and "Edit (1)". The warning count jumped to "△ 1" immediately. The face shows "0" on the canvas until rolled. Easy to add, but the dice-sides grid is more than a beginner needs. 1 try.

10. **Warning says something is "out of date".** Saw in the warnings popup: "▲ Game start · Piece on Track 3 is out of date" with buttons "Show" and "Update". Expected to know what is wrong. "Update" made the warning disappear for a moment and jumped me to Board & pieces with the piece panel open. "Show" only navigated to the Rules page with nothing highlighted. The same warning came back after later edits and was still there at the end. 4 tries.

11. **Rules added from a piece land somewhere else.** Saw: I opened the piece's "WHEN…" "+" and chose "A piece reaches the last space of Track 3". The toast said "Undo: Added When a piece reaches the las…" but the WHEN section on the piece stayed empty. The rule then appeared on the Rules page under **GAME END** as "When a piece reaches the last space of track3 — End the game: its owner wins". Expected to see it under the piece's WHEN. Also "Track 3" in the menu became "track3" in the rule text. 3 tries to find it.

12. **Add a move jumps pages.** Saw: from the warnings popup, "Add a move" under "● Play · No moves yet". I expected to stay on the board. The app switched me to the Rules page and created "New action — Does nothing yet." with "Button text: New action", "Player chooses: Nothing: just a button", "Add “only if”", and "Does: No steps. + Add step". Easy once I found it, but the jump was unexpected.

13. **Add step menu uses jargon.** Saw: "Find", "Table ›", "Supply ›", "Die ›", "Track 3 ›", "Players ›", "Game ›", "Set or add — needs a value" (greyed, italic), "If… ›", "Repeat for each… ›", "Remember…". I did not know what "Find" or "Remember…" do. Under "Die ›" I found "Roll Die" after backing out of "Find" once. 2 tries.

14. **Move step is readable.** Saw under "Track 3 ›": "Move your piece forward by the roll alon…" and "Put the top piece of Supply on a space". I picked the first. The sentence then read "Then Move each of [your pieces on ▾] [Track 3 ▾] forward by [the roll of the die ▾]". This was the easiest part: a plain sentence with dropdowns. Minor issue: the menu text is cut off, and "your pieces" (plural) for a one-piece-per-player race.

15. **"Pass after each move" changed the action silently.** Saw in the popup: "▲ Play · Turn never passes" with buttons "Show" and "Pass after each move". After I clicked it, the action summary changed from "Roll the die, and 1 more step" to "Roll the die, and 2 more steps". I could not tell what got added, or whether the turn passes because of the button or the action. I trusted the Try-it result (turns did alternate). 1 try.

16. **Turn card terms.** Saw: "Who: One at a time | Everyone, any order | Everyone secretly", "Clock: Off | 15 s | 30 s | 1 min | 2 min", and buttons "Add move", "Ready-made", "Step after". I picked "One at a time" and left the clock off. "Ready-made" and "Step after" are unclear. Easy to leave alone.

17. **Two end-of-game concepts.** Saw on the Rules page: "GAME END: Winner — whoever ends it" (default) and the warning "Final score · No way to win yet / Add an end rule". I did not know whether to use the Final score or the piece-reaches-end trigger. I used the trigger and the Final score warning went away. 1 try to decide.

18. **Code identifiers in the warnings popup.** Saw: "Ended by (2 players): rule 'whenAPieceReachesTheLastSpaceOfTrack3' (30)." and "Not stuck (30 games, 2 and 4 players)." A non-coder cannot read the first line. The second line was reassuring but I did not know what "30 games" meant.

19. **Silent cleanup on the piece panel.** Saw: after "Update", the piece's "PLAYERS CAN…" section showed "▸ Roll and move — Roll the die, and 2 more steps". The same action is also on the Rules page. I had not known the action would appear under the piece. Good that it is there; unclear which place is the source of truth.

20. **Try it worked well.** Saw: top bar "Try it" → "Seat [Player 1 ▾]", "Start over", "Step back", "What happened 0", "More tools ▾". The board showed a "Roll and move" button, the die showed a number, "◆ Your turn" changed to the other seat each roll, and "Game over. Winner: Player 1" appeared with "Start over" / "Step back". Easy and clear. Clicking "Roll and move" five times finished the game. No stuck point.

## The 5 worst problems

1. **A rule added from a piece can land somewhere else** (stumble 11). The piece's WHEN section stayed empty and the rule appeared under Rules › Game end, with the track name changed from "Track 3" to "track3". I could not trust where a rule went.

2. **The problem warning never clears and its buttons do not explain themselves** (stumbles 2, 10). "△ 1 … Fix problems first" stayed up. "Update" jumped me to a different page. "Show" showed nothing. "out of date" is not defined anywhere.

3. **Piece and board setup is a spreadsheet, not a game** (stumbles 6, 7, 8, 9). "Sheet", "#1", "Presets", "Paste from a spreadsheet", "Fill down (Ctrl+D)", "Starts in", "Per player", "Shows — rule ×", "BOX". A first-time designer cannot tell which of these matter.

4. **Boards are hard to create, count and delete** (stumbles 4, 5). Default 20 spaces, a palette word identical to the board name, auto-numbering "Track 2/3", and a "still used" block with "Delete anyway" and no reason.

5. **Internal names and silent side effects** (stumbles 15, 18). "whenAPieceReachesTheLastSpaceOfTrack3" in a warning, "Not stuck (30 games…)", and "Pass after each move" changing the action from "1 more step" to "2 more steps" with no explanation.

## What was easy

- Creating a game from Blank: one dialog, one CREATE.
- The game's top bar: Save state ("✓ Saved"), Try it, Play now are clearly labelled.
- Adding a track, a piece, and a die from the left palette: each one appeared on the board right away.
- Building the move: "Add step" → "Die" → "Roll Die", then "Track 3" → "Move your piece forward…" gave a readable sentence with dropdowns, and I never got stuck there.
- Playing it alone: the Try it page with a Seat dropdown let one person act for both players. The winner banner was clear.
- The Rules page outline (GAME START / TURN / GAME END) is a readable summary once the game exists.
- The piece panel grouping "PLAYERS CAN… / WHEN… / AT START…" is the right idea for rules that sit on the thing. It was only confusing because of stumble 11.
