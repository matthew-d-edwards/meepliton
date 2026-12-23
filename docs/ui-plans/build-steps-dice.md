# Steps to build a push-your-luck dice game in the Workshop

Built in the browser as bob@dev.local (headless Chromium, 1400x900), from "Blank", game "Scratch Dice dc1 (delete me)". Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/dc1/keep/` (`build-*`, `play-*`). A click is any press of the mouse, a tick or a pick from a list; a typed field is one box filled.

The game: 2 to 4 players, one six-sided die, a shared Turn total and a Score each. Roll as often as you like: 2 to 6 adds to the Turn total, a 1 zeroes it and ends the turn. "Bank" adds the Turn total to your Score, zeroes it and ends the turn. First to 30 wins.

**This is my own from-Blank build, which does not count as the proof.** It was driven by a script that knew the route. A cold walkthrough has not been run since this change.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** | 2 | 1 | Game page | build-01 |
| 2 | One die | Board & pieces, **Dice** prompt | **Board & pieces**, **Dice**, **Add** | 3 | 0 | "Dice · [1] dice · [6] sides · Cancel · Add" | build-03 |
| 3 | Turn total and Score | **Value** prompt, twice | **Value**, name, **Add**; **Value**, name, **Each player**, **Add** | 5 | 2 | "Value · Name · Whose (Each player, Nobody — shared) · Starts at · Cancel · Add" | build-04, 05 |
| 4 | Roll: 2–6 adds, a 1 loses it | Try it, click the die | **Try it**, click the die, **+ add** (the row is already "Turn total · add the roll"), **+ add** under "If it shows 1", pick **set to** (0 is filled in), tick **and their turn ends**, **Add this roll** | 7 | 0 | See below | build-07, 08 |
| 5 | Bank | Board & pieces, **Button** tile | **Board & pieces**, **Button**, name "Bank", **+ add**, pick **Score**, pick **add Turn total**, **+ add**, pick **set to**, **Add this button** | 8 | 1 | See below | build-10, 11 |
| 6 | First to 30 wins | Header, then Rules | **Try it**, **Add an end rule**, **Score · Score reaches 10**, **Rules**, "At least" 30 | 5 | 1 | "Winner: the player who reaches 30 score" | build-14 to 17 |
| | **Totals** | | | **30** | **5** | | |

The newcomer's first run (`designer-journey-dice-run-1.md`) took about 105 actions.

The roll question:

> Let players roll Die? · Name · What it does + add · If it shows [1] · Then also + add · ☐ and their turn ends · then their turn (ends, goes on) · ✓ Roll: Turn total + the roll · ✓ If it shows 1: Turn total = 0, their turn ends · ✓ Roll: their turn goes on · Add this roll / Not now

The button question:

> Button · Button for (Something new, Take back, Roll) · Name · Pressing it + add · then their turn (ends, goes on, is finished for this round) · ✓ Bank: Score + Turn total, Turn total = 0 · ✓ Bank: their turn ends · Add this button / Not now

A row is "value · add / set to / add the roll / add ⟨another value⟩ · number · ×".

## The game played in Try it (2 players)

| Turn | Player | Presses (Turn total after) | Score after | Log |
|---|---|---|---|---|
| 1 | 1 | Roll 5 (5), Roll 3 (8), Roll 4 (12), Bank (0) | P1 12 | "Player 1 rolls 5." … "Player 1: Bank" |
| 2 | 2 | Roll 1 (0), the turn passes | P2 0 | "Player 2 rolls 1." |
| 3 | 1 | Roll 2 (2), Roll 4 (6), Roll 3 (9), Bank (0) | P1 21 | "Player 1: Bank" |

Then P2 banked 10, P1 banked 9 to reach 30: "Player 1 reaches 30.", "Game over. Winner: Player 1".

`dotnet run --project tools/gamecheck -- dice.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 34.3 actions on average, wins by seat [111, 89], 0 draws
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 46.3 actions on average, wins by seat [83, 67, 50], 0 draws
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 53.8 actions on average, wins by seat [53, 56, 56, 35], 0 draws
  games ended by: rule 'reachesTarget' x200 (each player count)
```

## A rule written by hand

In a scratch game with a die, a Score and the roll: "if the die shows 6, the player gains 1 Score". **During the game +**, **Roll**, **Roll is done**, **Add condition**, **Die shows…**, the number (type 6), **+ Step**, **Score**, **Add**: 9 clicks, 1 typed. It played: each 6 added 1.

## Traps left

1. The Roll move's one-line summary says "If the roll of the die is 1, set Turn total to 0" and leaves out "End their turn" (only the first step inside an "If" is said).
2. A button put on the table by the Button tile also shows in the actions bar, so "Bank" is there twice.
3. The number to reach is not asked when the end rule is picked; it starts at 10 and is changed on the Rules page.
