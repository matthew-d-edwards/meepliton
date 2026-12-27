# Walkthrough: "Lucky Climb 1" from Blank

- **Tester:** Claude Haiku 5.5, playing a first-time designer who cannot code (no source, docs or API read).
- **Account:** jan@dev.local
- **Game id:** 2e9d88de-d3cc-4b2d-8eb2-61c1f0dc2ce8 (game URL `/designer/2e9d88de-d3cc-4b2d-8eb2-61c1f0dc2ce8`)
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw66/keep/` (numbered in order, 01 to 91; some numbers skipped). Scripts are in `/tmp/claude-0/s/893675177782/scratchpad/cw66/`.

## Outcome

Finished with a winner.

The Try-it panel showed "Game over. Winner: Player 1", with Player 1 at 20 on the Score track (`86-play-end.png`, re-confirmed on the final design). The playthrough was driven by a script that clicked the Try-it Roll and Bank buttons (12 rolls, 19 steps), so it proves the rules end the game, not that a person played it.

Caveats:
- A die is not a built-in. I built it as a Bag of six "Die" pieces with Face 1 to 6, then Shuffle the Bag and Move the top die to "Rolled". Nothing in the builder warned that the Bag empties after six rolls. I added a line that returns the Rolled die to the Bag before each roll.
- The die shows its face as a number badge. No pip layout is offered.
- The win check sits on Bank: "If my Score ≥ 20 → End the game, the current player wins".
- The Score track only showed 0 to 10 until I set the range in the "when it changes" from/to boxes.
- Theme: Harbour. Table: Bag moved about 100 px to the right and stayed there after reopening.
- Nothing committed. The only repo file written is this doc.

## Effort

- Browser script runs: about 95. Actions a person would make: about 150.
- Scripting mistakes: 11 (listed at the end). Several were non-idempotent re-runs that duplicated rule lines.
- Time: 14:08 to 14:37 UTC, about 30 minutes including the playthrough.

## Stumbles, in order

Format: doing, then what I saw (quoted), then what I expected, then my tries.

1. **Sign in** (`01`, `02`). Saw the lobby with "DESIGN A GAME" and "LEADERBOARD". Nothing to report.
2. **Design a game, NEW GAME** (`03`, `04`). Saw the dialog "New game" with Name and Players "2 — 4". Expected 2 to 3 players, so I set the second box to 3 (`05`, `06`). It worked, and the editor showed "Players: from 2 to 3".
3. **Add the Roll method** (`10` to `11`). Saw "Methods Players can" with the box "New method … a button players can press", and just below it "RULESETS" with a "New ruleset" box. I typed "Roll" into the wrong box. The result was a ruleset named "Roll" marked "Nothing runs this" and no ROLL button in Try it. Expected a button. Tries: (a) my script used DOM order and picked the ruleset box (scripting mistake); (b) after the Roll was added to the ruleset I deleted it ("Deleted Roll  Undo  OK", `16`) and re-added it in the "New method" box, which gave ROLL and BANK buttons (`18`). The two near-identical boxes are the app problem here.
4. **Score and Turn total properties** (`07` to `09`). Saw "New property / Type number / Filled in changes in play / Starts at 0". Easy. The cards then read "Score: 0" and "Turn total: 0".
5. **Die piece kind** (`24` to `29`). Saw "Piece kind name", "Starts in" with "+ New place", and a "How many" choice. I created a place "Bag" (`27`) and the kind "Die" in it (`29`).
6. **How many** (`29` to `31`). Saw "How many 0" but the Try-it panel already showed a Die card in "BAG (1)". Expected zero pieces, or a count I could set. Tries: (a) typed 6 into the New property box by mistake (scripting), (b) set How many to 6 correctly (`31`).
7. **A Face value per die** (`32` to `34`). Saw "New property / typed for each piece". After adding "Face" I saw "Paste rows" and a box "Cells from a spreadsheet: Face". I pasted 1 to 6 and got "6 pieces" and "BAG (6)" (`34`). Easy once found, and a good fit for a non-coder.
8. **Roll a die** (`37`). Saw the line dropdown "+ line in Roll" with If…, Set, Add, Subtract, Move, Show, Shuffle, Run, Raise, End the turn, End the game, For each. There is no "roll a die". I used Shuffle Bag, then Move "the top Die of Bag" to "Rolled". The header said "Roll, line 1: needs a place", which was a clear hint.
9. **Move line** (`40`, `41`). Saw an extra "× number… 1" on the Move line that I did not add and that nothing explains.
10. **Return the die** (`60` to `62`). Each roll moved a die out of the Bag with nothing moving it back. I added "Move everything in Rolled to Bag" and pressed ↑ to move it to the top. The first ↑ moved it only one place, so I pressed again.
11. **If line** (`47` to `59`). Saw "If [What is tested] [is] → [then…]". I chose "a Die's Face", then "the top Die of Rolled", then "number…" with a value box, then "Set [What changes] to [Value]". Expected the Value list to offer "my Turn total". It did not, while the target was also "my Turn total". It only appeared after I changed the target. No message said why (`52` to `55`). Otherwise branch: "+ otherwise" then "Add [Value] to [What changes]", set to "a Die's Face" and "my Turn total" (`56`, `58`, `59`).
12. **Bank: Add / Set / win** (`63` to `77`). Saw "Add [Value] to [What changes]". The plain-English summary was good: "Add my Turn total to my Score". But changing one line's dropdown reset the other line. Line 1's Value went back to "Value" when I set line 2 (`68` to `69`). Line 2's typed 0 went back to "Value" after I changed line 1 (`70`). Typing the number with a keystroke and Enter stuck (`74`). Final Bank text: "1. Add my Turn total to my Score / 2. Set my Turn total to 0 / 3. If my Score ≥ 20 → End the game, the current player wins / 4. End the turn" (`77`).
13. **Theme** (`78`). Clicked Harbour. The table, text, panels and pieces recoloured at once with a live Try-it preview. Easy.
14. **Score as a track** (`79` to `82`). Set Score "On the table" to "a track" (options: no, a number, a die, a track, tokens). The track showed 0 to 10, so the win at 20 was not visible. Expected the track to follow the number range. The range was in the "when it changes" from/to boxes, which I found by trial. Setting 0 and 20 gave a 0 to 20 track.
15. **Die as a die** (`90`, `91`). The Shape list was "Card, Wide card, Tile, Token, Block, Pawn, Die". Set it to Die. The piece became a square block with a number badge. Easy to find, but a die still shows no pips.
16. **Play** (`84` to `86`). The first two Try-it attempts looped without effect (see mistakes). The third ran and ended with "Game over." and "Winner: Player 1" in the right-hand panel.
17. **Table view** (`87` to `89`). Saw dashed parts labelled Moves, Other players, Bag, Rolled, You, Log, and "Drag or press a part to move it". Dragging "Bag" moved it about 100 px; a toolbar appeared with ←, ↑, ↓, →, Narrower, Wider, Shorter, Taller and Done. After reopening, Bag was still moved. Afterwards the moved Bag box overlapped "Rolled". Easy, but there is no snap or overlap warning.

## The 5 worst problems

1. **Two look-alike "New" boxes.** "New method" (creates a button) and "New ruleset" (creates a hidden ruleset with "Nothing runs this") sit close together on the Game tab. Typing into the wrong one silently gives a dead rule with no button and no warning. (Stumble 3.)
2. **Editing one rule line can reset another.** Choosing a dropdown in Bank line 2 reset line 1's Value to "Value". Choosing line 1's target reset line 2's typed number. I had to re-set values several times. The text summary changed without any warning. (Stumble 12.)
3. **Value list silently drops the target property.** "my Turn total" disappears from the Value list while it is also the "What changes" target, with no explanation. Changing the target first brings it back. (Stumble 11.)
4. **The track range is hidden.** "a track" shows 0 to 10 until the range is set in the separate "when it changes" from/to boxes on the same property row. A 20-point game looks broken until then. (Stumble 14.)
5. **Piece counts are unclear, and the Bag runs dry silently.** The kind showed "How many 0" yet a die appeared in the Bag. There is no roll-a-die action, so rolling has to be built from Shuffle and Move. Nothing warns that the Bag empties after six rolls unless the die is returned. I only caught this by reasoning about the rules. (Stumbles 5, 8, 10.)

## What was easy

- New game dialog and the player range.
- Adding properties and methods (Enter works in the method box).
- Plain-English summary under each method, plus header hints such as "Roll, line 3: needs a value".
- "Paste rows" for per-piece values (six faces in one paste).
- Theme buttons with live preview in Try it.
- Shape "Die" in the list.
- Table view: drag a part by its label, and it stays put after reopening.
- Try it: the track fills, the Game log is readable, and the end text "Game over. Winner: Player 1" is clear.

## Scripting mistakes (not app problems)

1. Sign-in button name did not match the accessible name; retried with `type=submit`.
2. NEW GAME text match was case-sensitive; retried case-insensitively.
3. Typed "Bank" and "Roll" into the wrong box (DOM-order selector). The look-alike boxes are the app problem above.
4. Clicked the Try-it ROLL button instead of the Roll row. This only made a test move; the design was unchanged.
5. Second Delete match removed the Bank method instead of the stray Roll ruleset. Re-added Bank.
6. Typed "6" into the New property box and cleared the piece-kind name "Die" (first text box). Restored the name.
7. Re-running scripts that added Shuffle or Move lines duplicated them (non-idempotent). Removed the extras.
8. A dropdown helper picked the first match, which was Bank line 1, and scrambled it. Fixed.
9. The Try-it loop matched the design-panel "Roll" header (same name) for 600 steps. Re-ran with right-column buttons only.
10. One Table re-run could not find "Done". Not needed for the result.
11. Extra clicks on "+ otherwise" and "+ line in Roll" re-ran on already-built lines. Harmless, but noted.
