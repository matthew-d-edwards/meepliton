# Steps to build a shedding game in the Workshop

Built in the browser as bob@dev.local, from "Blank", game "Steps Shed v1" (left in bob's account). Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/sd1/keep/` (build `b-01` to `b-15`; the played games `p-00` to `p-04`; keyboard `k-01` to `k-06`; phone width `m-01` to `m-03`; a question over the table `q-01`). One scratch game is also left, because this run may not delete: "Scratch keyboard sd (delete me)". Counts are as in `build-steps-tricks.md`.

The game: 2 to 4 players, 52 cards, shuffle, 5 each, one card face up on a discard pile. On a turn, play a card of the same suit or rank, or draw one. Once the draw pile is empty nobody can draw. The first empty hand wins; if nobody can do anything, fewest cards wins.

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough after these changes has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** (2 to 4 players already) | 2 | 1 | Game page | |
| 2 | 52 cards | Board & pieces, **Deck** prompt | **Board & pieces**, **Deck**, "High card: 2 low … Ace high", **Add** | 4 | 0 | "Added a deck of 52 cards." | b-01 |
| 3 | A hand each | **Hand** prompt | **Hand**, **Add** (each player, only them) | 2 | 0 | | b-02, b-03 |
| 4 | Deal 5 each | Rules | **Rules**, Game start **+**, **Draw pile · Deal** | 3 | 0 | "Deal 5 from Draw pile to each Hand" | b-04, b-05 |
| 5 | Play a matching card | **Add a move** | **Add a move**, **Play a card from Hand**, new spot "Discard pile", name "Play a card", "Must match the suit or rank of the last card", **Add this move** | 4 | 2 | "Only if Card has the same suit or rank as the top card of Discard pile, or Discard pile is empty" | b-07 |
| 6 | One card face up | Rules, Game start | **+**, **Discard pile**, **Deal 1 face up from Draw pile** | 3 | 0 | "Deal 1 from Draw pile to Discard pile" | |
| 7 | Or draw one | Rules, Turn | **+ Move**, **Draw from Draw pile**, **Another thing they can do, instead of Play a card**, name "Draw a card", **Add this move** | 4 | 1 | "On your turn, one of:" | b-10 |
| 8 | An empty hand wins | Rules, Game end | **+**, **A player's Hand is empty** | 2 | 0 | Header: "Draw pile can run out · Draw a card" | b-11, b-12 |
| 9 | The draw pile runs out | Header to-do | **Choose what happens**, **They can no longer draw**, **Fewest cards in Hand wins** | 3 | 0 | "When nobody can do anything — Who wins?"; header: nothing left to do | b-13 to b-15 |
| | **Totals** | | | **27** | **4** | | |

Left-rail switches: 2. Nothing was written by hand.

In this run the play move was added before the question it used to raise ("when every player has put one card in Discard pile") was stopped for a pile that must be matched; I pressed **Not now** there (not counted). The same move in the scratch game raised no question afterwards.

## The two ends, played in Try it (2 players, one mouse click per move)

- **Hand empty:** 29 moves; Player 1 played their last card, "Player 1 has no hand left.", winner Player 1 (0 cards against 1).
- **Blocked:** draw whenever possible, else play; 82 moves; the draw pile emptied, then "Nobody can do anything.", winner Player 2 (4 cards against 6). Top card 2♦; neither hand (5♠ 9♠ 5♥ 3♠ and Q♣ 7♠ A♣ 7♥ 4♣ Q♥) holds a diamond or a 2.
- A dimmed card, clicked or pressed with Enter: "Needs the same suit or rank as 3♦".

`dotnet run --project tools/gamecheck -- shed-def.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 82.9 actions on average, wins by seat [108, 119], 0 draws
  games ended by: rule 'handEmpty' x61, rule 'nobodyCanAct' x139
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 77.1 actions on average, wins by seat [84, 70, 85], 0 draws
  games ended by: rule 'handEmpty' x125, rule 'nobodyCanAct' x75
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 70.4 actions on average, wins by seat [49, 61, 58, 52], 0 draws
  games ended by: rule 'handEmpty' x170, rule 'nobodyCanAct' x30
```

## Traps left

1. The end-of-game table lists players by card count, most first, although fewest wins.
2. The Draw move's line reads "Only if draw pile is not empty" (lower case).
3. The routes for Blackjack, tricks and the pawn race were not changed and were not rebuilt.

Later change (market-row pass): the Deck prompt first asks what the cards are (Standard 52 already chosen; same clicks), a new place for a played card is called a "shared row", and an emptied place reads "... is empty". Click counts are unchanged. Not rebuilt in the browser after that pass.
