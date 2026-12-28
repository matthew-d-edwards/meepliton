# Walkthrough: "Flip Match 6" from Blank

- Tester: Claude subagent cw94 (Haiku 5.5), playing a first-time designer who cannot code. Driven with Playwright at 1400x900.
- Account: matt@dev.local (signed in at http://localhost:5173/sign-in, then the lobby, then Game designer).
- Game id: 935f71f1-62e7-455b-85a7-a78f4adea8a9 (editor URL: /designer/935f71f1-62e7-455b-85a7-a78f4adea8a9). Left in the account, partly built, not deleted.
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw94/ (key shots copied, numbered in order, to /tmp/claude-0/s/893675177782/scratchpad/cw94/keep/).

## Outcome

Not finished: stuck at making the second tile differ from the first (the guard "A Tile where the second Tile is not the first Tile" was lost and I could not get it back), so the match / mismatch branches were never built.

Caveats:
- The guard was lost through my own scripting error (a dropdown selector matched the guard's dropdown instead of the If line's). After that, "+ test" showed no visible result on click (tried twice, plain and forced), removing the "choose the second Tile" row was refused with "Still used by: Tile · Turn up", and clicking "Any Tile" did nothing. Four tries on this step, so I stopped as the instructions say.
- Built so far: a Tile piece kind (12 tiles, starts face down, shuffled at start, "Picture" = sun/moon/leaf/wave/star/stone, 2 of each, shown as words); Board (square grid 3 rows x 4 columns); Pile (each player has their own, none (a pile)); Player "Score" number (starts 0); Play stage (current player acts); method "Turn up" (a Tile from Board, then the second Tile from Board, with the guard above, which is now "Any Tile" and so allows the same tile twice); line 1 "Turn the first Tile face up"; line 2 "Turn the second Tile face up"; line 3 "If the first Tile's Picture is the second Tile's Picture" with no then-branch.
- Not built: "then" actions (Move to Pile, Add 1 to Score, keep turn), the "otherwise" branch (turn both face down, End the turn), the end-of-game rule (End the game when no Tiles remain, most Score wins), and the Try-it winner.
- Rules bent: the New game dialog offers no "Blank" choice (see stumbles), so I took the empty editor that opens after "NEW GAME" as Blank. Pictures are words, not images (no uploads). Players set to 2 to 2.
- I did not play a full turn, so the two questions below are only partly answered.

## Effort

- Browser runs: about 65 Playwright runs. About 20 of them were scripting mistakes (listed at the end).
- Clicks/edits that counted as real steps: about 45.
- Time: not measured (no timer). My rough estimate is about 75 minutes of wall time, including the guard recovery attempts.

## Stumbles, in order

1. Doing: sign in, then the lobby, then "DESIGN A GAME". Saw: "Game designer" with "NEW GAME" and a list of about 20 existing games ("Turn Two 5", "Suit Partners 5", ...). Expected: a clear new-game entry. Tries: 1. Fine.
2. Doing: "NEW GAME". Saw: a "New game" dialog with "Name", "Players 2 — 4", "CANCEL" and "CREATE". No "Blank" option anywhere. Expected: "from Blank" as a choice. Tries: 1. I set the name to "Flip Match 6" and the maximum to 2, then CREATE. It opened straight into the editor (Game / Player / Stages "Play" / Pieces / Places) with nothing in it.
3. Doing: read the empty editor. Saw: "Players: from 2 to 2", "no teams", "Try it" panel on the right with "Restart / New shuffle / Step back". Expected: a way to start a piece. Tries: 1. "+ Piece kind" created a piece named "Piece"; I renamed it "Tile".
4. Doing: Try it with no place. Saw: red "Error: Tile has no starting place — choose one under Tile" with a link. Expected: a hint toward adding a place. Tries: 1. The message points to "under Tile", but there is no place to choose yet. I added one with "+ Place".
5. Doing: place "Place" set to "square grid". Saw: "rows x columns" boxes defaulting to 5 x 5 and a grid preview. Expected: a size input that is obvious. Tries: 2. Set 3 rows x 4 columns (first run set rows to 4 by mistake, see scripting mistakes). The grid now shows 12 spaces. Good.
6. Doing: Tile "Starts in" = Board. Saw: options "One on each space, in order" with a "shuffled when the game starts" checkbox and "Starts face down, until turned up or moved". Expected: shuffle and face-down to be near the piece setup. Tries: 1. Easy to find. I ticked shuffle and face down.
7. Doing: "How many" 12. Saw: a 12 set and a "Press a space to put — choose a piece there" control. Expected: the picture list to show as a per-picture count. Tries: 1. Then "New property of each Tile": type "a word from a list", with "Values, one per line" textarea. Typed sun/moon/leaf/wave/star/stone and ADD. Saw: "12 Tiles have no Picture", "[1] of every Picture" and "Fill in 6 pieces". Expected: an obvious "2 of each". Tries: 2. Setting the number to 2 made the button read "Fill in 12 pieces", which was clear once I saw it. Clicked; the warning cleared and the row read "2 of every Picture / + 0 pieces / 12 pieces".
8. Doing: "Its face shows" > "Show something more". Saw: a new row "Its own picture as a picture in the bottom band" with 12 "No picture" slots (Row 1 ... Row 12). Expected: the words of the picture on the face. Tries: 4. Removing rows was where things went wrong (see scripting mistakes). "Back to the usual face" reset it to the single row "Picture as words in the middle" (the one I wanted).
9. Doing: Player > "New property" "Score", number, Starts at 0, ADD. Saw: "Score: 0" under each player card in Try it. Expected: the same. Tries: 1. Easy.
10. Doing: "+ Place" "Pile", "each player has their own", "none (a pile)". Saw: "Pile: empty" in each player card. Tries: 1. Easy.
11. Doing: Tile > method "New method" "Turn up", "players do this with a Tile from" = Board, ADD. Saw: the method box "Turn stays / in Play / choose a Tile from Board", and Try it "Turn up: choose a piece or space". Tries: 3 (plus one accidental event, see scripting mistakes). Easy once found; the method box is clear.
12. Doing: "+ ask for…" = "another Tile from Board". Saw: "choose the second Tile: from Board" and an automatic guard "A Tile where [the second Tile] [is not] [the first Tile]" with the sentence "A Tile where the second Tile is not the first Tile". Expected: this guard. Tries: 1. This was good: the app added the rule for me.
13. Doing: "+ line in Turn up" = "Turn face up or down". Saw: "Turn [what turns…] face up" with "Needs what turns" and the top bar link "Tile · Turn up, line 1: needs what turns". Expected: a sentence I can fill in. Tries: 2. Chose "the first Tile" in the visible dropdown. The line then read "Turn the first Tile face up" and the top bar cleared. Line 2: "the second Tile", "Turn the second Tile face up". Good.
14. Doing: "+ line in Turn up" = "If…". Saw: "If [what to test…] [is] [+ and] [+ or] → [then…] [then stop] [+ otherwise] [+ otherwise if]", top bar "line 3: needs what to test". Expected: a condition I can build. Tries: 2 (one run changed the wrong dropdown). The test became "the first Tile's Picture" and the comparison "compared with…" offered "the second Tile's Picture". Set it. The line read "If the first Tile's Picture is the second Tile's Picture", with "Needs what happens" for the then-part. I did not get to "then".
15. Doing: fix the guard after the wrong dropdown change (see scripting mistakes). Saw: the guard now reads "Any Tile" with a "+ test" button and "Any Tile" below. Expected: "A Tile where the second Tile is not the first Tile" back. Tries: 4 (click "+ test" plain: no visible row; click "+ test" forced: same; remove the "choose the second Tile" row via its ×: refused with a red-bar toast "Still used by: Tile · Turn up" and OK; click "Any Tile" text: nothing). Stuck. Stopped here.
16. Doing: Try it, "New shuffle" (question: did the tiles change order?). Saw: the board still showing one stack "Tile 12" on the first space; the other 11 spaces empty. Expected: 12 face-down tiles, one on each space, in a new order. Tries: 1. The board does not show one tile per space at this point, and face-down tiles show no picture, so I could not see the order change. Not answered.
17. Question: after a mismatch, could you see the second tile before it turned back? Not reached: there is no mismatch branch yet. Not answered.

Also noted: the "Undo" button was disabled after every reload (history is not kept across reloads), so a bad edit cannot be undone after leaving the page.

## The 5 worst problems

1. Adding a condition back is blocked: "+ test" in the guard did nothing visible on click (two attempts), so a lost "A Tile where the second Tile is not the first Tile" could not be restored (see stumble 15). Without it, the same tile can be picked twice.
2. Removing a row that another row uses is refused with only "Still used by: Tile · Turn up" (red toast). It does not say which line or condition uses it, so a newcomer cannot tell what to undo first.
3. "Its face shows" rows are unlabeled and each has a plain × button. "Show something more" adds rows (including 12 empty "No picture" slots for a picture row), and clicking the wrong × removed the "Picture as words" row. "Back to the usual face" is the only clear recovery.
4. Try it does not show the layout the setup describes. The 12 tiles all stack on the first space ("Tile 12"), though the setup says "One on each space, in order", and New shuffle does not visibly change the board. A newcomer cannot tell if shuffle works.
5. Two unlabeled dropdowns sit side by side in the method and the events lists (the method's "from" dropdown and "+ this Tile arrives at…"). Picking an option in the wrong one silently creates an event ("this Tile arrives on Board") that the designer did not ask for. The toast with Undo/OK helped, but only after the change.

## What was easy

- Creating a game and renaming it; the editor's left column (Game, Player, Stages, Pieces, Places) is clear.
- Square grid sizing for Board, and the grid preview under it.
- "Shuffled when the game starts" and "Starts face down" are plain checkboxes near the piece setup.
- The picture list: "a word from a list" with a one-per-line box, then "N of every Picture" and a "Fill in 12 pieces" button that gave an exact count.
- Player "Score" and the Pile place showed up immediately on the player cards in Try it.
- The method sentence builder: "Turn the first Tile face up" and "Turn the second Tile face up" read like plain English, and the top bar ("needs what turns", "needs what to test") tells you what is still missing.
- The automatic guard when you add "another Tile from Board" was a nice surprise.

## Scripting mistakes (not app problems)

Counted, about 20 in total:
- NEW GAME: targeted a button, not the text link (1 timeout).
- Board size: the first fill set rows to 4 instead of 3; fixed with number-input targeting (2 runs).
- Piece rename: a text-input index picked a checkbox; then the first "Picture" property attempt timed out because each run reloads and the unsaved name was lost (3 runs).
- Face-show rows: clicked "Show something more" again by mistake (added a row); clicked the wrong × and removed "Picture as words" instead of "Its own picture" (about 4 runs).
- Method: a dropdown selector picked the events "arrives at…" dropdown and created an unwanted event; deleted it with its own Delete (1 run plus recovery). ADD buttons timed out until I targeted by index (2 runs).
- Line 1: selected by value when the visible label was needed; the first selector matched a hidden copy (2 runs).
- If line: the test-dropdown lookup matched the guard's dropdown instead of the If line's, which turned the guard into "Any Tile". This is the cause of stumble 15.
