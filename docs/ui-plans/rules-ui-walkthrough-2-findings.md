# Workshop walkthrough 2: can a first-time designer build two games from blank using only the screens?

Tester: a first-time designer who cannot code. Driven by Playwright on localhost, logged in as bob@dev.local (second player jan@dev.local). I did not open the source code, the JSON view or "Fine-tune". Screenshots are in [rules-ui-walkthrough-2/](rules-ui-walkthrough-2/).

## 1. Result in three lines

- **High Card (card game): finished and played.** One full game was played in two browsers to "Game over" (Bob 16, Jan 5, turns alternated). It only got there after I removed or changed about half of what the "Card game" button loaded (see problems 1 and 2). It still shows a wrong description and one problem badge.
- **Three in a Row (board game): built but not playable. Stuck at step 6 (each player's own marker colour), with the real blocker at step 13 (the win rule "three in a line").** Nothing was played. A 3x3 board and a "put a piece on a space" move were built.
- **Overall:** the screens take a newcomer a long way on setup, dealing and scoring. They do not yet let a newcomer set up a non-card game from blank, because the "Board game" button loads a racing game and the screens have no way to describe lines or colours.

## 2. Step log

Verdict key: clear = did it first try from the screen; unclear = got there, but only by guessing or trying; stuck = could not finish by picking.

### Game A: High Card

| # | Goal | What the screen offered (exact words) | Verdict |
|---|---|---|---|
| 1 | Start a new game | Designer: "NEW GAME" → dialog "New game" with "Blank" plus about 30 copies of other games; "Name", "CREATE" | clear |
| 2 | Choose the kind of game | Game tab: "Card game", "Board game", "Dice game", "Skip". I clicked "Card game". Screen jumped to "Board & pieces" with toast "Start: Card game" and a 52-card deck, "Draw pile (41)", "Hand (5)". Nothing asked first. | unclear (surprising, see problem 1) |
| 3 | Set players | "Min players", "Max players" | clear |
| 4 | Make cards 1 to 10 | Bottom bar "◆ cards" opens a 52-row sheet; "Presets ▾" lists "Standard 52-card deck", "24-card deck (9 to A)", … "Numbers 1 to 10". Choosing it gives 10 rows. | unclear (found after a few tries; the box is the only way in) |
| 5 | Keep changes | Top bar shows "Unsaved" and a "Save" button. Changes I did not save were lost when I reloaded (happened 3 times). | unclear |
| 6 | Shuffle and deal 3 | Rules → "Game start setup": "Shuffle … Draw pile", "Deal 5 from Draw pile to each Hand". Changing the number box to 3 worked. | clear |
| 7 | Game ends when the draw pile is empty | Rules → "Game end and scoring" → "Ends when": "Pile empty", "Hand empty" (already ticked), "Reaches a number", "After some turns". Clicking "Pile empty" adds it. | unclear |
| 8 | Remove the hand rule that was added for me | "Rules that end the game": "Empty hand wins" (added by default). Clicking the ticked "Hand empty" tile opened a rule editor rather than unticking it. Deleted via the trash icon "Delete Empty hand wins" (tooltip "Delete (Delete key)"). Toast: "Deleted emptyHandWins." | unclear |
| 9 | Highest score wins | Winner "Most" is greyed out (tooltip "Add a value for each player first"). Under it: "Needs a score" "Add score". Clicking added a value called "score" and enabled "Most", with "Most of Score". | unclear, then clear |
| 10 | Play a card from hand to discard, add its number, draw one | Play stage already held "Play a card" and "Draw a card" (not added by me; they came from the Card game button). | unclear |
| 11 | Remove the card-matching rule | "Play a card" → "Allowed if": "Discard pile … is empty", "Card's suit … is … the suit of the top card of Discard pile", "Card's rank … is …", and "If not, say: It must match the top card's suit or rank." Removed each with its × (the layout moved after each click). | unclear (wrong rules nobody asked for) |
| 12 | Remove the second game's draw rule | "Draw a card": "Allowed if: No card in your hand where … that card's suit", "Sometimes move everything from Discard pile to Draw pile". No delete control on the move. Selecting it and pressing the Delete key asked "Draw a card is still used. Used in 1 place. Keep it / Delete anyway". | stuck, then resolved by a key |
| 13 | Add "score = the card's number" | "Add" menu: "Move…", "Change a value…", "Pass the turn to the next player", "Do something only if…", "Repeat…", "Game and stages…". "Change a value…" → "Add to a value", then the amount box: "Players", "Values: your score", "Calculations", "Type in a number", "Work out … the value named…". The card's number first showed up as "Card's rank", which was the wrong field after the 1-to-10 preset (see problem 7). | unclear (took many attempts) |
| 14 | Draw one card to hand | "Move…" → "You draw from Draw pile" added "You draw 1 from Draw pile". | clear |
| 15 | Order the steps | Up/down arrows on each step. Moved "Pass the turn" to last. | clear |
| 16 | Save, then play | "Save and play" and "Play now" both appear. "Play now" opened a room with code; second player used the join link; host pressed "START GAME". | clear |
| 17 | Play to the end | Game screen: "Your turn", "Choose a card to Play a card", "Score: 0", "Draw pile (3)". Single click on a hand card plays it and draws. Turns alternated (Jan, then Bob). End: "Game over", "Draw pile is empty.", "Winner", "1. Bob 16 / 2. Jan 5". One problem appeared in the editor earlier: "A rule failed: Rule error: max() needs a number, not text." (it cleared after I switched the amount to the card's value). | finished |

### Game B: Three in a Row

| # | Goal | What the screen offered (exact words) | Verdict |
|---|---|---|---|
| 1 | Start a new game | Same as A. First try named "Three in a Row". | clear |
| 2 | Board game | Clicking "Board game" loaded a racing game: "Track" (20 spaces), "pawns", "Player 1's turn", "Start: Board game", and rules named for a race ("Roll the die", "reachTheEnd"). | unclear (wrong game loaded) |
| 3 | Remove the race track | Deleting "Track" → "Track is still used" / "Used in 4 places." and listed rules, one shown as computer code (for example "endGame(filter(players, p => spaceOf(p.pawn).index …"). Buttons "Keep it" / "Delete anyway". I did not delete it. | stuck |
| 4 | Start clean (second game, "Three in a Row 2") | Same new game, but chose "Skip" instead of a kind. Board & pieces: "Table parts" and "Game things" lists. | clear |
| 5 | 3x3 grid board | "Board" → sheet "Paint": "Grid", "Hex", "Track", "Ring", "Rows 8 −/+", "Columns 8 −/+". Pressing − five times on each gave 3 by 3. | clear |
| 6 | Each player their own marker colour | "Pieces" adds a piece with "Colour: —" (only option). Presets list has cards, dice, tokens, numbers, not a marker set. Checkbox "Per player" present but I did not get colours to work. | stuck |
| 7 | Place a marker on an empty space | Rules → Play: "Has no moves and nowhere to go next". "Add move" → "New action". | clear |
| 8 | Pick an empty space | "Add a pick" → "Name", "What does the player give?" (One thing / …), "From" → "Places", "Work out", "every space of a board". Chose "every space of Board". | clear-ish |
| 9 | The move itself | Step menu → "Move…" → "Put a piece on a space"; it added "Move Piece to Space" and a "Piece one thing from Table" pick automatically. | clear |
| 10 | Only empty spaces can be chosen | "Add “allowed if”" offered only "Table is empty" / "Table is not empty". "Space is empty" was not offered. Workaround under the pick: "Work out → only those that match a test: the number of pieces in that space, at least 1". I did not finish setting it to "empty". | stuck (workaround only) |
| 11 | Turns, one at a time | "Who: One at a time / Everyone, any order / Everyone secretly". | clear |
| 12 | Turns pass | Warning "Turn never passes" with a button "Pass after each move". | clear |
| 13 | Three in a line wins | "Add" → "When…" creates "When a piece arrives" with "A piece arrives at … Table" and "If: Table is empty". Game end options: "Pile empty", "Hand empty", "Reaches a number", "After some turns"; winners: "Most", "Fewest", "Points per piece", "Whoever ends it". Nothing that checks for a line of the same owner's markers. The pick menu offered "the links touching…" and "the two spaces joined by…", which I did not work out. | **stuck: the first thing I could not do by picking** |
| 14 | Board full with no line = draw | Not attempted (blocked by 13). | not reached |
| 15 | Play a game to the end | Not attempted. | not reached |

## 3. Top problems, ranked

1. **Starter buttons silently load another game's rules.** *Where:* Designer → Game tab, buttons "Card game" and "Board game". *Words:* toast "Start: Card game", "Start: Board game"; "Hand (5)", "Draw pile (41)". *Why a newcomer would not understand:* the choice looks like picking a type, not loading a whole game. *Expected:* a plain empty table of the type chosen, or a question "Start from an example?". *Screenshots:* [02-card-game-starter-52-cards.png](rules-ui-walkthrough-2/02-card-game-starter-52-cards.png), [08-board-game-starter-track.png](rules-ui-walkthrough-2/08-board-game-starter-track.png).

2. **Computer code and internal names show on screen.** *Where:* the "Track is still used" dialog; toasts after deleting; a dropdown in the "Put a piece on a space" step. *Words:* "Deleted emptyHandWins.", "Deleted draw.", "Track is still used / Used in 4 places." followed by lines such as "endGame(filter(players, p => spaceOf(p.pawn).index …" and "foreach (var p in players) { … }". *Why:* a newcomer cannot read these and cannot tell whether deleting breaks the game. *Expected:* a plain sentence such as "Track is used by 4 rules: end the game when a pawn reaches the end. Delete those rules too?" *Screenshot:* [09-track-still-used-dialog.png](rules-ui-walkthrough-2/09-track-still-used-dialog.png).

3. **Missing words for the rules a board game needs.** *Where:* "Add “allowed if”" and "When" rule builder. *Words:* only "Table is empty" / "Table is not empty"; the pick filter reads "the number of pieces in that space — at least 1". *Why:* there is no "this space is empty" and no "three in a line". *Expected:* "This space is empty" and a line or pattern option (for example "3 in a row of the same owner"). *Screenshots:* [11-allowed-if-only-table.png](rules-ui-walkthrough-2/11-allowed-if-only-table.png), [12-put-piece-on-space.png](rules-ui-walkthrough-2/12-put-piece-on-space.png).

4. **Markers cannot get a colour per player.** *Where:* Board & pieces → piece sheet → "Colour". *Words:* "Colour" with only "—" as the option; "Per player" checkbox. *Why:* the brief said "each with their own colour"; nothing on screen lets me say which marker is whose colour. *Expected:* a colour per player, or a preset "two colours for two players".

5. **Unsaved changes are easy to lose, and the screen does not say so clearly.** *Where:* top bar. *Words:* "Unsaved" with a "Save" button; "Saved" after saving. *Why:* my brief said it autosaves, and it did not every time; three changes were lost after a reload. *Expected:* autosave, or a warning when leaving the page with unsaved work.

6. **Game end defaults to the wrong rule, and a ticked tile opens an editor.** *Where:* Rules → "Game end and scoring" → "Ends when". *Words:* "Hand empty" ticked by default, plus an added "Empty hand wins" rule. Clicking the ticked tile opened "When … If … Do" for that rule. *Expected:* nothing ticked by default, and a click on a ticked tile to untick it.

7. **Changing a preset leaves old rules pointing at things that no longer exist.** *Where:* after "Numbers 1 to 10" replaced the 52-card rank and suit columns. *Words:* "the value named … rank"; "A rule failed: Rule error: max() needs a number, not text." *Expected:* the rule updated to the new column, or a plain warning naming the rule.

8. **No visible way to delete a move.** *Where:* Rules → a move card. Only stages have a trash icon. *Words:* none; I found Delete only by selecting the move and pressing the Delete key, then "Delete anyway". *Expected:* a trash icon on each move.

9. **Description is written for me, and it is wrong.** *Where:* Game tab → Description. *Words:* "Play a card that matches the top card, or draw. The first player to empty their hand wins." (not the game I described.) *Expected:* empty, or generated from the game I chose.

10. **Duplicate names are allowed without warning.** I created "High Card" and the account already had one. Also repeated clicks on "Board" added extra boards and "Pieces" added extra pieces, and I could not see the extra board on the canvas after "Fit".

Also seen: the "Play" selector I used matched "Play now" (my mistake), so a room was created by accident.

## 4. Things that were clear and worked well

- New game → Blank → name → CREATE was obvious.
- The "Game start setup" steps (shuffle, deal, move top card) read like plain sentences, and the deal number is a simple box.
- The "Add a step" menu is well grouped (Move…, Change a value…, Pass the turn…, Do something only if…).
- "Add score" under a winner option creates the value for you.
- The "Turn never passes" warning has a one-click fix ("Pass after each move").
- The board grid size is set by plain − / + buttons and the preview updates.
- Play screen during the game is easy to read: "Your turn", "Choose a card to Play a card", score per player, pile counts, "Game log". A single click plays a card and draws. Turns alternated. End screen shows the winner and scores.
- Lobby flow: "Play now" → room code and join link → second player joins → host presses "START GAME".

## 5. What I could not check, and side effects

**Not checked:** Game B play, its win rule, its draw rule, per-player colours; the "Try it", "Look" and "Share" tabs; the phone layout; "Used in" lists; anything in the JSON view or "Fine-tune" (I did not open them). I did not read any source code. For Game B step 10, the "only those that match a test" filter was not set to "empty" because I stopped.

**A note on my method:** in one early script I typed "2" into an input chosen by position, not by name. I cannot tell which input it was. It did not cause a visible problem in High Card.

**Side effects left in the bob@dev.local account (nothing was deleted):**
- "High Card" (designer id 69f3dd4a-f53c-474b-9c04-2ad02376673c): finished and played. A second "High Card" from earlier also exists (id not recorded).
- "Three in a Row" (id 8d1a8779-f4b6-45b9-aacc-d74c720fea5b): half-built with the race starter, a Track board still in place, extra boards and pieces from repeated clicks. Probably best deleted.
- "Three in a Row 2" (id 22db4c98-8a1a-4b2f-94df-379392400ccf): 3x3 board, extra pieces "piece", "piece2" and "c1", "c2", one "When a piece arrives" rule, one unfinished move "New action".
- Rooms left open: HCYUT6 (accidental, waiting, 1 player); VJMDW2 (waiting, Bob and Jan); 7J9XU3 (the finished High Card game, room id da338c12-d9f8-4b7c-b3b6-7cc66e860676); room ids f0b5fe8b-907b-4d03-813e-5c6c196e0ebe and 71c37634-5865-49bd-868b-fcb881396312 (waiting, never started).
- Scratch scripts and raw screenshots are in /tmp/claude-0/s/893675177782/scratchpad/walk2/ (not in the repo). Nothing in the repo was edited except this file and the folder rules-ui-walkthrough-2/.
