# Steps to build a market-row game in the Workshop

Built in the browser as bob@dev.local, from "Blank", game "Steps Market v1" (left in bob's account), in the order the newcomer of `designer-journey-market-run-1.md` took. Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/mk1/keep/` (build `004` to `020`; the move was undone and added again once for a rule name, `017`, `018`; the played game `022` to `028`; scratch checks `029` to `047`). One scratch game per check is also left, because this run may not delete: "Scratch stuck mk", "Scratch fill mk", "Scratch fill2 mk" (all "(delete me)"). Counts are as in `build-steps-tricks.md`.

The game: 2 to 4 players, 30 cards numbered 1 to 10 three times, shuffled. Four lie face up in the Market. On your turn take one of them, your choice, into your collection; the Market is refilled from the deck. The game ends when the Market is empty; the highest total wins.

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough after these changes has not been run.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** | 2 | 1 | Game page | 004 |
| 2 | 1 to 10, three of each | Board & pieces, **Deck** prompt | **Board & pieces**, **Deck**, **Numbers**, "of each" 3, **Add** | 4 | 1 | "Added 30 cards." | 007 |
| 3 | A market of four | **Row** | **Row**, **Limit**, **−**, name "Market" | 3 | 1 | | 010 |
| 4 | Four face up at the start | Market's panel | **At start… +**, **Deal 1 face up from Draw pile**, **No** (it does not play by itself), count 4 | 3 | 1 | "Deal 4 from Draw pile to Market" | 011 |
| 5 | A collection each | **Row** | **Row**, **Each player**, name "Collection" | 2 | 1 | | 012 |
| 6 | Take one of them, refill | Market on the table, **Players can… +** | click the Market, **+**, **Move a card from Market to…**, name "Take a card", **Add this move** (to their Collection, "one they choose", ☑ refill and "ends" already chosen) | 4 | 1 | "When a card leaves Market: filled back to 4 from Draw pile" | 017, 018 |
| 7 | End when the market is empty | Header | **Add an end rule**, **Market is empty** | 2 | 0 | "Market is empty" | 019, 020 |
| 8 | Highest total wins | Rules, Winner | **Highest total** | 1 | 0 | nothing left to sort out | |
| | **Totals** | | | **21** | **6** | | |

Left-rail switches: 1. Nothing was written by hand. The newcomer needed about 52 clicks and fields and ended with a game that could not be played.

## The game played in Try it (2 players, one click per take, always the highest card showing)

30 takes, then "Market is empty." and Game over: Player 1 87, Player 2 78 (30 cards in all, 87 + 78 = 165 = 3 × 55). The first four turns: Player 1 took 8 of 2 8 8 7 (total 8, a 10 came in); Player 2 took 10 (total 10); Player 1 took 8 (total 16); Player 2 took 10 (total 20). The draw pile went 26, 25, 24, 23, 22 and ran out after take 26; the row then shrank to nothing.

`dotnet run --project tools/gamecheck -- market.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 30.0 actions on average, wins by seat [94, 106], 0 draws
  games ended by: rule 'pileEmpty' x200
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 30.0 actions on average, wins by seat [64, 77, 68], 0 draws
  games ended by: rule 'pileEmpty' x200
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 30.0 actions on average, wins by seat [64, 80, 30, 34], 0 draws
  games ended by: rule 'pileEmpty' x200
```

## Why the newcomer's game was stuck

**Limit** on the Market wrote a rule that said no to every move while the Market held four, including the move that takes from it. A limit now refuses only the moves that add to its place. When a check finds that nobody could move, the line names the move and the reason ("Take a card is never allowed: Row is full.", screenshot 029) with a pencil to the move.

## Traps left

1. **Players can…** on a shared row lists both "Draw from Market" and "Move a card from Market to…"; they ask the same question.
2. The limit's line in Rules is titled "Row limit" (from the tile it was made with), though it reads "Market is full."
3. The move's line reads "Move Card to your collection".
