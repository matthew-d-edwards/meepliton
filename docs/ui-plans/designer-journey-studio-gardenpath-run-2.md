# Walkthrough: "Garden Path" from empty

- Tester: Claude subagent (Haiku 5.5), first-time designer, did not read code, docs or specs
- Account: matt@dev.local
- Game id: e102a95a-6db8-4307-a243-4b29933a0b7d (name "Garden Path 2")
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw73/keep/ (numbered; `play-*` files are the Try it playthrough)

## Outcome

Finished with a winner, with two rules changed to finish (see Caveats).

Try it showed: "Game over. Winner: Player 2", "Player 1 — Score 4", "Player 2 — Score 6".

Caveats (rules changed or not met):
1. **Adjacency counts corners.** The Studio test "Tiles next to the chosen space" includes diagonal neighbours. A tile placed touching another only at a corner was accepted (Player 2, flowers at row 1, column 1, scored 1 from the diagonal flowers). The Studio has no edge-only option. Rule dropped: "shares an edge". Scoring also counts diagonal same-kind neighbours.
2. **Game ended with a tile still in a hand.** The end check is "If there is no Tile in Bag and there is no Tile in my Hand" on "a turn starts". It is checked for the player whose turn starts, not for everyone. Player 1 still held one tile ("Hand 1") when Player 2 emptied their hand and the game ended. Rule changed: "nobody has a tile" became "the player about to act has no tile".
3. Piece colours are one piece kind "Tile" with a Kind property (grass / water / flowers), not three piece kinds. Not a rule change, a modelling choice.

Checks done by hand: a placement away from all tiles was refused (the dark cell at the top-left of the board in the Try it screenshot play-08-refuse-dark.png did not move, and the banner still read "Place tile: Tile, choose a space"). Two placements scored correctly: grass beside grass gave Player 1 1 point; flowers beside matching flowers gave Player 1 1 point (Score 2).

## Effort

- Clicks (approx.): about 140 to build the game, about 12 to playtest by hand, then 18 turns played by a loop of clicks on the screen (hand tile, then first offered space).
- Scripting mistakes: 9 (listed at the end). None were app problems.
- Minutes: about 150 building, about 40 playtesting and writing this up.

## Stumbles, in order

1. **Doing:** Opening the editor from a direct URL after login. **Saw:** the session was lost and the page did not load. **Expected:** the editor opens. **Tries:** 2. Navigated by clicks from the lobby (DESIGN A GAME, then the first card's EDIT) instead.
2. **Doing:** Adding a piece kind with a Kind property. **Saw:** "or comes in kinds grass, water, flowers × 8 each" and "Make pieces" created the Kind property. **Expected:** three piece kinds, or one with a kind. **Tries:** 3 (created Water and Flowers, then deleted them). Kept one piece kind "Tile".
3. **Doing:** Changing the Board's "Laid out" setting after editing the Tile. **Saw:** the Board's "Laid out" showed "stacked, no spaces" again. **Expected:** "square grid that grows" stays. **Tries:** 2. Re-set it; the setting held after a round trip. Cause not isolated (possible regression).
4. **Doing:** Building the "Place tile" method. **Saw:** a duplicate "Place tile" appeared after repeated runs. **Expected:** one method. **Tries:** 2. Deleted the copy (accepted the confirm dialog, "Deleted Tile · Place tile").
5. **Doing:** Making the empty-space test. **Saw:** a stray nested "where What is tested is" row appeared after clicking "+ where". Removing it with × removed the whole "and" test. **Expected:** the stray row removed and the test kept. **Tries:** 3. Restored with "+ and" then "Tiles on the chosen space" → "there is no" (verified in the screenshot).
6. **Doing:** Choosing the winner. **Saw:** "Who wins" with options "the current player", "whoever has the most Score (ties share)", and others. **Expected:** a winner rule. **Tries:** 1. Chose "whoever has the most Score (ties share)".
7. **Doing:** Playing Try it. **Saw:** "Place tile: Tile, choose a space" with buttons "ROW 1, COLUMN 2" etc. and dashed markers on the board. **Expected:** only edge-touching empty spaces offered. **Saw:** a corner-only space was offered and accepted. **Tries:** 1 test (see Outcome caveat 1).
8. **Doing:** Checking the end of game. **Saw:** "Game over. Winner: Player 2" while "Hand 1" still showed for Player 1. **Expected:** game ends only when no tiles are left for anyone. **Tries:** 1 (see Outcome caveat 2).

## The 5 worst problems

1. **Next to means corners too.** The space test cannot say "shares an edge"; the only other direction choice is "Tiles on the space 1 up from …". Corner-only moves and corner scoring are allowed.
2. **The end check looks at one player.** "Tiles in my Hand" is the player about to act; there is no "Tiles in anyone's Hand". The game ended with a tile in play.
3. **Stray nested rows and lost work.** "+ where" added a row you can't see the purpose of, and its × deleted the whole "and" test. Incomplete lines ("Shuffle" with "Needs a place") were lost after a reload; completed ones stayed.
4. **Session and navigation.** Direct URLs to the editor lost the session after login. Methods and events collapse after a reload, so each must be clicked open again.
5. **Layout setting reverted.** The Board's "Laid out" went back to "stacked, no spaces" after editing the Tile kind and deleting pieces. It held once re-set.

## What was easy

- Creating the game from the NEW GAME dialog, and setting players to 2 to 2.
- Piece kinds: "or comes in kinds … × 8 each" made 24 tiles in one step.
- Places: "How many", "Laid out" and "Who sees the pieces" are clear picks.
- Game starts: "Shuffle Bag" and "Move the top Tile of Bag to their Hand" read as plain English.
- Try it: the "Choose" highlight, the game log ("Score 0 → 1"), and the bag count updated after every move.
- Winner choice: "whoever has the most Score (ties share)" was easy to find and pick.

## Scripting mistakes (not app problems)

1. Direct goto to the designer URL after login (see stumble 1).
2. Selector for NEW GAME timed out on a direct-load page; fixed by clicking through the lobby.
3. "text=Game" matched a screen-reader status line; used mouse coordinates on the left nav.
4. Clicked the wrong ADD button for piece kinds; located by bounding box.
5. Water and Flowers ADD clicks missed when the form shifted; found by bounding box.
6. Repeated script runs created a duplicate "Place tile" method.
7. A stray syntax error (a triple-click line) stopped one script; removed.
8. A select's index shifted after adding lines; switched to aria-label and option-text selectors.
9. A card-text selector waited 30 seconds for an upper-case button label that the page stores in normal case; fixed with case-insensitive matching.
