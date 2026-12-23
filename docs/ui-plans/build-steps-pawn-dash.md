# Steps to build a pawn race in the Workshop

Built in the browser as bob@dev.local, from "Blank", game "Steps Pawn Dash v1" (left in bob's account). Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/pw1/keep/`. Scratch games are also left, because this run may not delete: "Scratch pawn run one (delete me)", "Scratch pawn try door (delete me)", "Scratch pawn phone (delete me)", "Scratch tricks recount (delete me)", "Scratch blackjack recount (delete me)". Counts are as in `build-steps-blackjack.md`: clicks include rail and header clicks, a select is one click, typing is counted as fields.

The game: 2 to 4 players, a track of 20 spaces in one line, 2 pawns each starting off the track, one six-sided die. On your turn roll, then move one pawn of your choice by the roll. Landing on another player's pawn sends it back. A pawn stops on the last space. Both pawns there wins.

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough by someone who does not know the route has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says |
|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** (players are 2 to 4 already) | 2 | 1 | Game page |
| 2 | A track of 20 | Board & pieces, **Track** prompt | **Board & pieces**, **Track**, **Add** | 3 | 0 | "Track: [20] spaces. Drawn as: One line / Rows of / A loop" |
| 3 | 2 pawns each | **Pieces** prompt | **Pieces**, "How many" `2`, **Add** (Each player and off the table are filled in; a name is optional) | 2 | 1 | "☑ 2 piece for each player, off the table, in Supply" |
| 4 | Choose a pawn, move it by the roll, capture | The pawn's **Players can +** | **+**, **Move a piece along Track**, "Sends it back to where it started", **Add this move** | 4 | 0 | Question and ticked lines below |
| 5 | Who wins | Header **Add an end rule** | **Add an end rule**, **All of a player's pieces are on the last space of Track** | 2 | 0 | "Added: All of a player's pieces are on the last space of Track." |
| | **Totals** | | | **13** | **2** | |

The question of step 4: "Let players move a piece along Track? Which [One of theirs, they choose] · How far [The roll of the die] ☑ Rolls it first · Past the end [Stops on the last space] · Landing on another player's piece [Nothing] ☑ Pieces on the last space are safe (shown once landing sends back or takes out) · Name · then their turn [ends] / goes on", then "☑ Die: one six-sided die ☑ Move a piece they choose along Track by the roll · stops on the last space ☑ Roll: a button to press before moving ☑ If no piece can move, the turn passes ☑ They click the piece to move ☑ A piece off the track starts just before space 1". Only the landing answer had to be changed.

Other doors to the same question: in Try it, one click on a waiting pawn (checked in the browser); on the Track, **Players can +** (unit-tested, not clicked in the browser). The pawns here are card-shaped; choosing the shape Disc is one more click.

## The played game (2 players, Try it)

Roll pressed and the pawn clicked on the table, checked by a script after every move against positions worked out separately: 39 moves, 5 captures, 3 moves stopped on the last space, no mismatch. "Game over. Winner: Player 1", "Player 1 has every piece there." Three and four players were not played in the browser.

`dotnet run --project tools/gamecheck -- final-def.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 61.2 actions on average, wins by seat [96, 104], 0 draws
  games ended by: rule 'allPiecesThere' x200
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 102.3 actions on average, wins by seat [61, 68, 71], 0 draws
  games ended by: rule 'allPiecesThere' x200
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 159.6 actions on average, wins by seat [61, 51, 50, 38], 0 draws
  games ended by: rule 'allPiecesThere' x200
```

## A second thing in the same turn

"Add a move" on a turn that has a move lists the moves first; once one is picked it asks "Another thing they can do, instead of …" or "The next thing they do, after …" (a move along a track is not asked: it rolls first and is a whole turn, and takes over a plain Roll Die button, with that button's other steps). "The next thing" with the **Ends your turn** button was played for three turns: roll, move, End turn, then the other player. Gamecheck on that game finished 200 of 200 for 2, 3 and 4 players with no dead end.

## Ideas the designer has to already know

| Idea | Explained or offered when needed? |
|---|---|
| Blank, and how many players | Yes |
| The left-rail sections | No |
| The "Track" and "Pieces" tiles under Board & pieces | No (two tiles among many) |
| "Each player" gets their own pieces | No. It is a tick box on the pieces panel |
| "Players can +" on a thing | Partly |
| Which pawn, how far, past the end, landing | Yes, asked |
| A die, a Roll button, passing when stuck | Yes, ticked before Yes |
| Clicking the pawn to move it | Yes, ticked |
| When it ends and who wins | Offered by the header; the entry is one of five |

## Traps met, and what is left

1. **"Each player" is asked by the Pieces prompt** (it was a tick on the panel).
2. **The end rule is picked from a list, not asked.** It does not open by itself after the move.
3. **A second step of the turn is named "Then"** and its two keeping-the-turn rules show under "During the game" as "Pass the turn to you" and "Go to the Play stage", which a designer did not write.
4. **The pawns are called "piece"** until renamed.
5. "Sends it back" returns a pawn to the player's own supply. A start square on the track is not offered.
6. Nothing was written by hand. No formula is shown on the way.

## The other two games, rebuilt

- **Tricks:** 16 clicks and 3 typed fields (was 17 and 3): "Deal" is now in the cards' own "At start…" list, one click fewer than going to Rules.
- **Blackjack, Try-it door:** the same scripted route as before, 32 clicks and 8 typed fields. One hand was played to "Game over. Draw" (players 15 and 12, dealer 18).
