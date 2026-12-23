# Steps to build a roll-and-move game with reward spaces in the Workshop

Built in the browser as bob@dev.local (headless Chromium, 1400x900), from "Blank", game "Scratch Trail tr1 (delete me)". Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/tr1/keep/`. A click is any press of the mouse, a tick or a pick from a list; a typed field is one box filled.

The game: 2 to 4 players, a 20-space track, one six-sided die, one pawn each starting on space 1, Coins from 0. Roll, move that far, turn ends. Landing on space 5, 10 or 15 gives 3 Coins; rolling a 6 gives 1. The game ends when a pawn reaches space 20 (no exact roll needed); that player gets 2 Coins; most Coins wins.

**This is my own from-Blank build, which does not count as the proof.** It was driven by a script that knew the route. A cold walkthrough has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | Screenshot |
|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** | 2 | 1 | 003 |
| 2 | A track of 20 | Board & pieces, **Track** | **Board & pieces**, **Track**, **Add** | 3 | 0 | 007 |
| 3 | One pawn each, on space 1 | **Pieces** | **Pieces**, name "Pawn", Start "on Track, first space", **Add** | 3 | 1 | 009 |
| 4 | Coins | **Value** | **Value**, name "Coins", **Each player**, **Add** | 3 | 1 | 010 |
| 5 | One die | **Dice** | **Dice**, **Add** | 2 | 0 | 011 |
| 6 | The turn, and every reward | Header **Add a move** | **Add a move**, **Move a pawn along Track**; **+ if the roll is**, type 6, **add**; **+ on some spaces**, type "5, 10, 15", **add**, amount 3; **+ on some spaces**, **on the last space**, **add**, amount 2; **Ends the game**; **Add this move** | 11 | 4 | 016 to 020 |
| 7 | Most Coins wins | "Who wins?" opens by itself | **Most Coins** | 1 | 0 | 022 |
| | **Totals** | | | **25** | **7** | |

The newcomer's first run (`designer-journey-trail-run-1.md`) took about 84 actions and announced the wrong winner.

The move question, after the answers:

> ✓ Move their pawn along Track by the roll · stops on the last space · ✓ Roll: a button to press before moving · ✓ If no pawn can move, the turn passes · ✓ If the roll is 6: Coins +1 · ✓ On space 5, 10, 15: Coins +3 · ✓ On the last space: Coins +2 · ✓ The game ends when a pawn reaches the last space

"Who wins?" offers Most Coins, Highest total, The player who gets there, No winner, and nothing is chosen.

## The game played in Try it (2 players)

Roll and Move clicked with the mouse; after every turn a script compared both players' Coins and the logged space with positions worked out separately. Three games (10, 11 and 12 turns), no mismatch. In the third, Player 2 reached space 20 with 6 Coins against 9, and "Game over. Winner: Player 1" was announced. Three and four players were not played in the browser.

`dotnet run --project tools/gamecheck -- built.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 rule errors, 19.4 actions on average
3 players: 200/200 finished, 0 dead ends, 0 rule errors, 27.1 actions on average
4 players: 200/200 finished, 0 dead ends, 0 rule errors, 34.6 actions on average
```

## Traps left

1. "Highest total" is offered although nothing here has a number to add up (the die's sides are counted).
2. "A piece lands on a space with shade" is still the name of the rule trigger for a painted kind.
3. The pawns are card-shaped; a disc is one more click.
4. The last-space reward is a row of the move; the end itself is asked by "Reaching the last space" in the same question.
