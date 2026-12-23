# Steps to build a tile-placing game on a grid in the Workshop

Built in the browser as bob@dev.local (headless Chromium, 1400x900), from "Blank", game "Scratch Neighbours2 gr1 (delete me)". Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/gr1/keep/` (`b01` to `b12`, `p*`). A click is any press of the mouse, a tick, a drag or a pick from a list; a typed field is one box filled.

The game: 2 to 3 players, a 5 by 5 board, 12 tiles each in front of them, a Score each. Place one of your tiles on an empty space; gain 1 for each of your own tiles orthogonally next to it. Highest score wins when the board is full.

**Two players have 24 tiles for 25 spaces**, so "Board is full" alone leaves a two-player game stuck after the 24th tile. The build adds a second ending, "Nobody can do anything"; the header's "1 to sort out" says so and its button opens the list of endings.

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says |
|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, "Most" `3`, **CREATE** | 2 | 2 | Game page |
| 2 | A 5 by 5 board | Board & pieces | **Board & pieces**, **Board**, **Fewer rows** three times, **Fewer columns** three times | 8 | 0 | "Rows 5 · Columns 5" |
| 3 | 12 tiles each | **Pieces** prompt | **Pieces**, name "Tile", "How many" `12`, "Start" in front of each player, **Add** | 3 | 2 | "12 Tiles for each player, in front of them, in Tiles" |
| 4 | Score | **Value** prompt | **Value**, name "Score", **Each player**, **Add** | 3 | 1 | |
| 5 | Place a tile and score | Try it | **Try it**, **Edit**, drag a tile onto a space, **+ add**, pick **add**, tick **for each**, **Add this move** | 7 | 0 | See below |
| 6 | Full board, highest score wins | Try it | **Done**, **Add an end rule**, **Board is full**, **Most Score** | 4 | 0 | "Who wins?" with nothing chosen |
| 7 | Two players run out first | Header | **1 to sort out**, **Add an end rule**, **Nobody can do anything** | 3 | 0 | "30 of 30 test games with 2 players got stuck" |
| | **Totals** | | | **30** | **5** | |

The question of step 5: "Let players put a tile from their Tiles on Board? · to [Board] · on [any empty space / next to one of their own / next to any piece] ☑ Only one piece per space · When it arrives, On Board: [Score] [add] [1] ☑ for each [their own] [tile] [next to it] · Name · then their turn [ends] / goes on". The row's choices are filled in once "for each" is ticked.

The same question opens from a tile or the board ("Players can +"), and from **Add a move**.

## The played game (2 players, Try it)

A script clicked a tile and then a space 24 times, checking the log after each. The scores after the first 8 moves were 0 0, 0 0, 1 0, 1 1, 2 1, 2 2, 4 2, 4 2, as worked out by hand. "Game over. Winner: Player 1" (7 to 6; an independent count of adjacent pairs gives 7 and 6).

`dotnet run --project tools/gamecheck -- neighbours.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 24.0 actions on average
  games ended by: rule 'nobodyCanAct' x200
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 25.0 actions on average
  games ended by: rule 'boardIsFull' x200
```
