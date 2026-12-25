# Walkthrough: "Corners 1" from Blank

- Tester: AI tester (Claude Haiku 5.5), playing a first-time designer who cannot code. Did not read source, docs, specs or earlier findings.
- Account: jan@dev.local
- Game id: 661e2f74-4e67-4135-a2e1-4646995801f9 (name "Corners 1", 2 players)
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw63/keep/ (numbered in order, 01 to 101)
- Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw63/

## Outcome

Finished with a winner. "Game over. Winner: Player 1 / Player 1 — Points 4 / Player 2 — Points 0" (keep/95-p2-m7.png). Playing "Try it" with 6 stones each.

Caveats:
- The "board full" half of the end rule is NOT built. The end rule only checks "the number of Stones in the current player's Supply = 0". With 12 stones and 16 spaces the board cannot fill, so the game still ends correctly, but the rule was not modelled as asked.
- The corner rule is built as four separate "If" lines (top-left, top-right, bottom-left, bottom-right). The adjacency fallback was not built.
- The first game ran with no "End the turn" in the method; it was found in Try it and added (see stumble 14). The winning game above is the one with that fix.

## Effort

- Clicks and fills: about 120 actions in total. About 25 were scripting mistakes (listed at the bottom); the rest were real designer steps.
- Time: about 60 minutes (estimate, no clock was kept).
- Browser was one persistent headless Chromium (1400x900), reached through CDP. Each step was one small script plus a screenshot that I looked at before the next step. Try-it moves were done one move per script call, each with its own screenshot.

## Stumbles, in order

1. Lobby → "DESIGN A GAME" → designer list with "NEW GAME" → dialog "New game", Name, Players 2 — 4. I typed "Corners 1" and set 2 — 2, then "CREATE". The game opened with "Saved" and the default look "Felt".
2. Game page, left column: "STAGES + Stage", "PIECES + Piece kind", "PLACES + Place". I clicked "+ Piece kind" first and named it "Stone". Result: red error box "Stone has no starting place — choose one under Stone". I had to make a place first. I did not expect that order.
3. "+ Place" → name "Board", "How many" radio ("one, shared" / "one for each player"), "Laid out" radios including "square grid of spaces". The Rows and Columns fields and the ADD button sit below the fold of the left column. I had to scroll the sidebar to find them. Set 4 × 4.
4. Board appears as a 4x4 grid of empty squares with "New property … Filled in: painted on spaces". Good.
5. "+ Place" → "Supply": "one for each player", "stacked, no spaces". Preview text "Starts with: nothing".
6. Stone → "Starts in: choose a place" → "Supply". The look auto-filled "Its face shows: Its owner as a colour", and the preview showed Supply (1) with a red card. Nice.
7. Stone pieces: a "#" grid with "0 pieces", "+ Row" and "Paste rows". Each "+ Row" is one piece. I pressed "+ Row" six times to get "6 pieces" (Supply (6)). The grid rows show numbers 1–6 with a "×" at the end; no hint that the row is the piece itself.
8. Player → "Properties": "New property" table. Added "Points" (number, starts at 0). Shows "Points: 0" on each player card.
9. Stone → "Methods Players can" → "New method" "Place a stone" with "players do this with a Stone from Supply". The method expanded to "choose a Stone from Supply / one I choose" with "+ new line" and "+ ask for…" dropdowns. The "+ new line" menu is a bare select with "If…, Refuse…, Set, Add, Subtract, Move, Show, Shuffle, Run, Raise, End the turn, End the game, For each". No visible hint of what it does.
10. "+ new line" → "Move". Line reads "Move [choose…] to [choose…]" with "Needs what moves". "the Stone you chose" fixed the first slot. The second slot listed "my Supply", "a piece's space…", "the space between…", "the space … steps from…", "a piece's place…", "the bottom of my Supply", "New place…". There was no "a space on Board" choice, which is the one a player needs.
11. I picked "New place…" by mistake (to see what it offered). It opened an inline "New place" form with "How many / Laid out" inside the method. I closed it with its "×". That was a wrong turn I made, and it is the app's doing: the list invites "New place…" right where you need to pick an existing place.
12. "+ ask for…" menu had "a space on Board". Choosing it gave "choose a space on Board" with "Any space" and a "+ test" button. This is the real fix for "pick an empty space". It took me about 10 tries to find because the choice lives in the "ask for" menu, not the destination.
13. "+ test" → "A space where [choose…] … Stones on the chosen space" → the default "there is a" made the test the opposite of what I wanted. Changing it to "there is no" fixed it. Sentence then read "A space where there is no Stone on the chosen space". Before the fix, the game showed "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." (kept as the first clue that a test was wrong).
14. "Move [the Stone you chose] to [the space you chose]" appeared after the space was asked for. Sentence: "Move this Stone to the chosen space". Works.
15. The turn did NOT pass to Player 2 after a move. In Try it the same player kept "Your turn" after placing. Nothing in the editor said the method had to end the turn. I only found it by watching the Try-it panel. Fixed by "+ new line" → "End the turn" (shows as "End the turn / next: the next player"). After this fix the turn alternated correctly.
16. Scoring: "+ new line" → "If…" → the test is a select: "choose…, this Stone's owner, …, the chosen space's row, the chosen space's column, …, where the chosen space is, …, spaces on Board". "where the chosen space is" → relation "next to / in a line from / ahead of / a painted step from / on the edge / joined to / row… / column…". "on the edge" → side "at the top / at the bottom / on the left / on the right / on the far side". The default side was "on the far side" with a "for the player who did this" tail. There is no single "corner" option, so a corner is two edge tests joined with "+ and", and "+ or" is a flat list (no grouping).
17. Built the top-left corner as "on the edge at the top" + "+ and" + "on the edge on the left", then "then…" → "Add" → "number…" typed 1 → "to my Points". Sentence read "If the chosen space is on the edge at the top and the chosen space is on the edge on the left → Add 1 to my Points". The "Needs a value" warning stayed until I pressed Tab after typing the number.
18. Three more corners: I used the line's copy control (a bare "⧉" icon, found by its accessible name "Copy line 4") and changed its two sides. The four lines together: TL, BL, TR, BR. This is clumsy. The rule is 4 copies of one idea.
19. Game-level: "Events When → + a turn starts" → "+ new line" → "If…". Test: "the number of" + "Stones in the current player's Supply" = 0 (value "number…" typed 0). Then "then…" → "End the game" → "who wins: whoever has the most Points (ties share)". Sentence: "If the number of Stones in the current player's Supply = 0 → End the game, whoever has the most Points (ties share) wins". The board-full branch was not built.
20. Look: "LOOK" row of 10 theme buttons (Felt, Parchment, Slate, Harbour, Orchard, Ember, Meadow, Dusk, Chalk, Clay). Clicked "Harbour" → blue table, white pieces, dotted surface. Stone "Shape" select: Card, Wide card, Tile, Token, Block, Pawn, Die. Picked "Token" → round coloured stones. Looks good.
21. Try it (right column): stone pick "Choose" → "Place a stone: choose a piece or space". Board cells show dashed targets when picking; after picking a stone the layout changes (cards grow, the board moves), so clicks had to be re-aimed after each pick. Late in the game the Try panel listed the empty spaces as buttons "ROW 1, COLUMN 2", "ROW 2, COLUMN 1" … which was much easier to use.
22. Game end in Try it: "Game over. Winner: Player 1 / Player 1 — Points 4 / Player 2 — Points 0", and the Supply card changed to "Supply: empty".
23. Table view: parts "Moves", "Board", "You", "Other players", "Log", "Supply (mine)". Hint: "Drag or press a part to move it; drag its corner or use the arrow keys." I dragged "Supply (mine)" about 60 px right. A toolbar appeared with arrows, "Narrower", "Wider", "Shorter", "Taller", "Done" and covered the Log part until I pressed "Done".

## The 5 worst problems

1. The "Move … to" destination list has no "a space on Board" choice; that choice is hidden in "+ ask for…", and the destination list offers "New place…", which opens an inline place form in the middle of a method (stumbles 10–12).
2. A method does not end the turn by itself and nothing in the editor warns about it; the game just keeps the same player on turn (stumble 15).
3. A corner is not a thing you can say: "on the edge" only gives top/bottom/left/right, "+ and"/"+ or" are flat, so the corner rule needed four copies of one If line (stumbles 16–18).
4. Defaults flip meaning silently: "there is a" (should be "there is no" for an empty space) and "on the far side" with a "for the player who did this" tail; the only clue was the stuck-game message (stumbles 13, 16).
5. Stones need a place before they can be configured, and six identical pieces are six "+ Row" clicks in a "#" grid with no label that a row is a piece (stumbles 2, 7).

## What was easy

- Naming the game and creating a blank one from the designer list was immediate.
- Board: choosing "square grid of spaces" built a 4x4 board with no further steps.
- Supply "one for each player" + "stacked" gave each player their own pile, and the preview showed the counts live.
- The sentence summary under each If/Move line ("Move this Stone to the chosen space", "If the number of … = 0 → End the game …") checks your logic in plain English. Very helpful.
- Looks: theme buttons and the stone "Shape" select changed the whole table at once. "Token" looked good on "Harbour".
- Try it works and shows the result clearly with "Game over. Winner: …".
- Table view: parts can be dragged and nudged; "Done" closes the edit.

## Scripting mistakes (not app problems)

- Sign-in button selector: first wrong ("SIGN IN" exact match; the label is "Sign in" with CSS uppercase). Also my first script never exited, needed a timeout kill.
- "CREATE" text match was case-sensitive; retried with a regex.
- Rows/Columns fill: picked a checkbox by mistake once, then the wrong input (rows overwrote columns); fixed by location.
- ADD button clicks: my selectors hit a hidden "ADD" first (3 tries).
- I clicked "×" on the wrong line once and deleted Stone piece 6; restored it with "+ Row" (the Stone is back to 6 pieces).
- A "×" click meant for the inline "New place" form hit a Move line and then a piece row; both undone by re-adding.
- Some select-by-position calls missed by a few pixels after the page scrolled (about 5 tries).
- In Try it the board moved after each pick, so some coordinate clicks landed a row off (the app's layout shift is real, but I did not expect it to move the board while I was clicking).
- Playwright scripts used a persistent Chromium on CDP port 9233; I stopped that helper process after the walkthrough. Nothing else was started or stopped.
