# Walkthrough: "Twin Find 7" from Blank

Tester: an AI agent (Claude Haiku 5.5) driving Playwright at 1400x900. It was told not to read source, docs or specs, and did not. It has no prior knowledge of the Studio beyond what the screens showed.
Account: matt@dev.local (test account). The account has about 15 existing games; no "too many games" message appeared. No other game was touched.
Game id: 0dd183ad-12c7-4781-ab71-78ce173a295e (the only game made in this run; name "Twin Find 7").
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw97/ (kept images in /tmp/claude-0/s/893675177782/scratchpad/cw97/keep/, numbered 01 to 43).

## Outcome

Not finished: stuck at turning up a tile does something (the turn-up method has no visible effect and its editor cannot be reopened). The game never reached "Try it" with a winner.

Caveats:
- Built so far: 2 players (2 to 2). Piece kind "Tile" starts on "Board" (a square grid, 3 rows by 4 columns), "How many" 12, "shuffled when the game starts" ticked, "Starts face down" ticked. Property "picture" (a word from a list: sun, moon, leaf, wave, star, stone), "2 of every picture", "Fill in 12 pieces" done, so each picture is on two tiles. "Its face shows" shows the picture as words.
- Play stage has one method, "Tile · turn up", from Board. It is enabled. It has no lines, so it does nothing visible.
- NOT built: a turn-up effect (turning the tile face up); a "turned up" state; the match check; keeping a matched pair and scoring a point; "go again" after a match; flipping both back and ending the turn after a mismatch; a score property on Player; the end-of-game test (no tiles left) and the winner.
- Not checked: whether the tiles were in a different order after "New shuffle" (see Stumbles 9); whether the second tile could be seen before it turned back (no mismatch was reached).
- Rules bent: none. The game was left in its unfinished state, which is saved ("Saved" was shown before each page change).

## Effort

- Browser actions that changed something or looked at a screen: about 30 (sign-in, New game, dialog, piece kind, place, grid, tile settings, picture property, fill, face, method).
- Scripting mistakes among them: 9 (see the last section).
- Time: about 40 minutes, most of it on the method editor.

## Stumbles, in order

1. Sign-in: typed email and password, clicked the submit button. Saw the lobby with "Your rooms" and "DESIGN A GAME". Expected the same. No stumble for the app.
2. Designer list: clicked "DESIGN A GAME". Saw "Game designer", "NEW GAME", and cards for existing games (Flip Match 6, Turn Two 5...). Expected the same. Fine.
3. New game dialog: saw "New game", "Name", "Players 2 — 4", "CANCEL", "CREATE". Expected to set 2 players. Set the second number to 2 and typed "Twin Find 7". Fine.
4. Editor opened on "Game" with "Players: from 2 to 2", a "Try it" panel with "Player 1's turn". The "Game" page shows many sections at once (Properties, "CHOSEN BEFORE PLAY", "LOOK", "PICTURES", "Methods"). Expected a first step. The first step was not obvious: "+ Piece kind" is the only visible thing to add. Fine.
5. Clicked "+ Piece kind". Saw an inline box holding "New piece kind" and a button "Add piece kind". Expected the piece to be made at once. It was not made until I typed a name and clicked "Add piece kind". My first attempt reloaded to nothing: the sidebar item was gone. Tries: 2 (the second try typed "Tile" and worked).
6. "+ Place" works the same way: inline box, then "Add place". Typed "Board", clicked "Add place". Saw the Board editor with "Spaces" radio buttons: none (a pile), none (a row), none (a hand), square grid, square grid that grows, hex grid, hex grid that grows, a ring, ones I link. Chose "square grid". The default 5 by 5 grid appeared with "rows" and "columns" boxes. Set 3 and 4. Fine after that.
7. Tile page: "Starts in" dropdown with "Board" and "a new place each player has". Saw "Error: Tile has no starting place — choose one under Tile" until I set it. Expected: the error told me where to look. Good.
8. "How many" 1 became 12 when typed. Saw "One on each space, in order" with Tile 1 to Tile 12 laid out. Then ticked "shuffled when the game starts" and "Starts face down, until turned up or moved". Fine and clear.
9. Shuffle: the tiles are face down, so a shuffle leaves no visible order. Turning up a tile did not show its picture (see 12), so I could not compare order before and after "New shuffle". Expected to see the order change. Not answered: no visible result.
10. Added property "picture", type "a word from a list". Saw "Values, one per line" appear. Typed six words, clicked "ADD". Then the panel said "12 Tiles have no picture", "1 of every picture", "Fill in 6 pieces", and a "Piece" row with "list (6)". Expected pictures to be assigned to pieces. They were not automatic; the fill control assigned them. The count box reset to "1" after a page reload (it is not saved). Set 2, clicked "Fill in 12 pieces". Result: "2 of every picture" and "+ 0 pieces". Worked, but the path was long, and the "How many" box had disappeared.
11. "Its face shows": the button "Show something more" added two rows: "picture as words in the middle" and "The same on every one as words in bottom band" with an empty text box. I did not expect the second row. Fine for the face, but the empty row is unexplained.
12. Try it: the tiles show "Tile" on the face (not the picture) until the face rule was set; face-down backs appeared after "Starts face down". Turned up tile 1 by clicking it in Try it. The log said "Player 1: turn up (a hidden piece)". Nothing turned over. Expected the picture to show. Tries: 3 (turned up tile 1 before and after "New shuffle" and "Restart"; the tile stayed face down each time).
13. Play stage: "+ method on Tile" opened "New method", "players do this with a Tile from [choose a place]", "ADD". Typed "turn up", chose Board, clicked ADD. The method card then appeared expanded: "turn up", "Turn stays", "+ End the turn", "choose a Tile from Board", "+ ask for…", "ask to confirm", "+ line in turn up". Expected to add lines there. The card did not stay open. Stuck point.
14. After a page reload, the Play stage shows only "Tile · turn up" with a checkbox. Clicking the label toggles the method off ("Warning: Problem in Tile · turn up"). Clicking the empty part of the row also toggles it. A double-click also toggles it twice. I could not find a way to reopen the card to add "turn it face up" or the match rules. Tries: 4 (label click, row click, double-click, reload and look). Stopped here per the 4-tries rule.

## The 5 worst problems

1. The method card cannot be reopened. After a reload, "Tile · turn up" is only a checkbox; any click on it turns the method off ("Problem in Tile · turn up"). The lines (what the turn-up does) are unreachable. (Stumble 14)
2. Turning up a tile does nothing visible. Try it logs "Player 1: turn up (a hidden piece)" and the tile stays face down; nothing says the method has no effect. (Stumble 12)
3. Piece and place creation are two-step inline boxes. "+ Piece kind" shows a box with the text "New piece kind" and an "Add piece kind" button; nothing is saved until the button is pressed, and an unfinished box disappears on reload without a warning. (Stumble 5)
4. Picture assignment is hidden in a control that replaces "How many". Adding the picture property removes the "How many" box; "of every picture" with a count and "Fill in 12 pieces" takes over, and the count resets to 1 on reload. Nothing says that the pictures must be filled before play. (Stumble 10)
5. "New shuffle" cannot be checked by eye while tiles are face down, and the turn-up that would show a picture does nothing (see problem 2). A designer cannot tell whether shuffle works. (Stumble 9)

## What was easy

- Sign-in and the designer list were plain, with clear "NEW GAME" and "DESIGN A GAME" buttons.
- The New game dialog was small: name, players from and to, Create.
- The grid editor was clear: "square grid" with "rows × columns" boxes and a live picture of the grid.
- The "Error: Tile has no starting place — choose one under Tile" message named the problem and where to fix it.
- "Starts in" with "Board", "one on each space, in order" and "shuffled when the game starts" were easy to find and tick.
- "Values, one per line" for a word list is a plain way to enter the six pictures.
- "Fill in 12 pieces" filled all twelve tiles in one click once the count was 2.
- The "Saved" label reappeared after each change.

## Scripting mistakes (not app problems)

1. Clicked "+ Piece kind" a second time while the first inline box was open, so I could not find the "New piece kind" text (it was the inline box, not a list item). Retried with a typed name.
2. Button and link text: "DESIGN A GAME", "SIGN IN" and "NEW GAME" do not match the DOM text by exact case; used case-insensitive matching.
3. An XPath for the rows field matched a radio button; fixed by using the number inputs in order.
4. An XPath for the property name field matched the "New method" box, so "picture" was typed there. The page was reloaded afterwards and nothing was saved from it.
5. Clicked the "Tile · turn up" label to open it, which turned the method off (Stumble 14). Re-ticked it. Later clicks on the row and a double-click also toggled it. Those were my clicks, but the row acting as a toggle with no visible opener is an app issue (problem 1).
6. Clicked "Board" in the sidebar while the Board editor was already open; the title box intercepted the click, so the script timed out.
7. The first "Play" click in one script matched text in the wrong place; the script was rerun with the sidebar item found by exact text.
8. Every script reloaded the page, so unsaved UI state (such as the "of every picture" count) was lost between runs; this was my harness design, not a fault in the app. The count reset is still noted under problem 4.
