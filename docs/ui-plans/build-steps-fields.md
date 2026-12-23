# Steps to build a worker-placement game in the Workshop

Built in the browser as bob@dev.local (headless Chromium, 1400x900), from "Blank", game "Scratch Fields2 wp1 (delete me)" (left in bob's account, with the earlier "Scratch Fields wp1", "Scratch Market…", "Scratch Twentyone" and "Scratch Track" games from the same checks, because this run may not delete). Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/wp1/keep/` (`build-*`, `rules`, `move-card`, `game-over-table`). A click is any press of the mouse, a tick, a pick from a list or one drag; a typed field is one box filled.

The game: 2 or 3 players, two workers each in front of them, three shared spots (Forest, Quarry, Market) that hold one worker each, and Wood, Stone and Score from 0. On your turn put one worker on an empty spot: Forest +2 Wood, Quarry +2 Stone, Market -2 Wood -2 Stone +3 Score (only with 2 of each). A player who cannot is skipped. When nobody can, the workers come home and the round goes up. After round 4 the highest Score wins.

**This is my own from-Blank build, which does not count as the proof.** It was driven by a script that knew the route. A cold walkthrough has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game for 2 to 3 | "New game" dialog | **NEW GAME**, name, **Most players** 3, **CREATE**. Dialog: "New game · Name · Start from (Blank, …) · Players – · CANCEL · CREATE" | 2 | 2 | Game page | build-01 |
| 2 | A Forest spot holding one | Board & pieces, **Area** prompt | **Board & pieces**, **Area**, **Nobody — shared**, name "Forest", **Add**, then **Limit** on, "Fits" 1. Prompt: "Area · Name · Whose (Each player, Nobody — shared) · Seen by (Everyone, Nobody) · Cancel · Add" | 5 | 2 | "Forest is full." is now the reason | build-02, 03 |
| 3 | Quarry and Market | the same | **Area**, **Nobody — shared**, name, **Add**, **Limit**, "Fits" 1; twice | 8 | 4 | | build-04, 05 |
| 4 | Wood, Stone and Score | **Value** prompt, three times | **Value**, name, **Each player**, **Add**. Prompt: "Value · Name · Whose (Each player, Nobody — shared) · Starts at · Cancel · Add" | 9 | 3 | Each starts at 0 | build-06 |
| 5 | Two workers each, in front of them | **Pieces** prompt | **Pieces**, name "Worker", "How many" 2, **Start**: "in front of each player", **Add**. Prompt: "Pieces · Name · Whose · How many · Start (off the table, in front of each player) · ✓ 2 Workers for each player, in front of them, in Workers · Cancel · Add" | 3 | 2 | | build-07 |
| 6 | Place a worker, and what each spot gives | Try it | **Try it**, **Edit**, drag a worker onto Forest; tick **Quarry** and **Market** under "or"; **+ add** on each spot (five lines), pick the value on three of them, type 2, 2, -2, -2, 3; **Yes** | 14 | 5 | See below | build-08 to 11, build-prompt-move |
| 7 | Rounds: workers home, four rounds | Header | **Done**, **Add an end rule**, **Game**, **Nobody can do anything**, **A new round starts**, "Ends after round" 4 | 5 | 1 | "Nobody can do anything: a new round, ends after round 4" | build-12, 13 |
| 8 | Highest Score wins | The same dialog | **Most Score** | 1 | 0 | Nothing left to sort out | build-14 |
| | **Totals** | | | **47** | **19** | | |

The move prompt (step 6), before the lines are added:

> Let players move a worker from their Workers to Forest? · to (A new shared row, Forest, Quarry, Market) · or (Quarry, Market) · When it arrives · On Forest + add · Name · then their turn (ends, goes on) · Yes No

With the lines added, each spot has a row "value · change · ×" and, where the change takes away, a ticked box "only with at least 2 Wood". Below the questions:

> ✓ On Forest: Wood +2 · ✓ On Quarry: Stone +2 · ✓ On Market: Wood -2, only with at least 2 Wood · ✓ On Market: Stone -2, only with at least 2 Stone · ✓ On Market: Score +3

The end dialog (step 7):

> When nobody can do anything · Then (The game ends, A new round starts) · ☑ Pieces go back to Workers · ☑ Round goes up by 1 · Ends after round [ ] · Who wins at the end? · Most Score · No winner · ✓ a tie shares the win · Choose the winner later

(The first title of that dialog read "Who wins?" in this build; it was changed to "When nobody can do anything" straight after.)

## The game played in Try it (2 players, every move a drag)

| Round | Move | Wood / Stone / Score after, P1 | P2 |
|---|---|---|---|
| 1 | P1 drags to Market: refused, "Needs 2 Wood." | 0/0/0 | 0/0/0 |
| 1 | P1 Forest | 2/0/0 | 0/0/0 |
| 1 | P2 drags to Forest: refused, "Forest is full." | 2/0/0 | 0/0/0 |
| 1 | P2 Quarry. P1 cannot (only Market is free), so round 2; workers home | 2/0/0 | 0/2/0 |
| 2 | P1 Quarry, P2 Forest, P1 Market | 0/0/3 | 2/2/0 |
| 3 | P2 Market, P1 Forest, P2 Quarry | 2/0/3 | 0/2/3 |
| 4 | P1 Quarry, P2 Forest, P1 Market | 0/0/6 | 2/2/3 |

Then "Nobody can do anything.", Round 4, "Game over. Winner: Player 1" (6 to 3).

`dotnet run --project tools/gamecheck -- fields.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 9.8 actions on average, wins by seat [200, 127], 0 draws
  games ended by: rule 'nobodyCanAct' x200
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 9.8 actions on average, wins by seat [116, 124, 127], 0 draws
  games ended by: rule 'nobodyCanAct' x200
```

## Traps left

1. "to" still offers "A new shared row" for a player's own piece.
2. The table's prompt for a move says "choose a card" or names the client's noun in places; the Rules line reads "Move Worker to Place".
3. A small piece breaks its name as "Wo- rker".
4. An empty spot is a thin line, "Forest: empty", which is a small target to drop on.
5. "When it arrives" is offered for places, not for tracks or painted boards. "Pieces go back" covers places, not boards.
6. The end rule's card in Rules shows the new-round ticks; "Ends after round" starts at 3.
