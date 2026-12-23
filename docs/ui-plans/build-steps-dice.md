# Steps to build a push-your-luck dice game in the Workshop

Built in the browser as bob@dev.local (headless Chromium, 1400x900), from "Blank", game "Scratch Dice dc1 (delete me)". Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/dc1/keep/` (`build-*`, `play-*`). A click is any press of the mouse, a tick or a pick from a list; a typed field is one box filled.

The game: 2 to 4 players, one six-sided die, a shared Turn total and a Score each. Roll as often as you like: 2 to 6 adds to the Turn total, a 1 zeroes it and ends the turn. "Bank" adds the Turn total to your Score, zeroes it and ends the turn. First to 30 wins.

Rebuilt 2026-12-23 as "Scratch Dice af2 (delete me)" after the effect rows were merged (screenshots in `scratchpad/af2/keep/a*`). The counts are for this route; new rows now ask for the verb.

**This is my own from-Blank build, which does not count as the proof.** It was driven by a script that knew the route. A cold walkthrough has not been run since this change.

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game | "New game" dialog | **NEW GAME**, name, **CREATE** | 2 | 1 | Game page | build-01 |
| 2 | One die | Board & pieces, **Dice** prompt | **Board & pieces**, **Dice**, **Add** | 3 | 0 | "Dice · [1] dice · [6] sides · Cancel · Add" | build-03 |
| 3 | Turn total and Score | **Value** prompt, twice | **Value**, name, **Add**; **Value**, name, **Each player**, **Add** | 5 | 2 | "Value · Name · Whose (Each player, Nobody — shared) · Starts at · Cancel · Add" | build-04, 05 |
| 4 | Roll: 2–6 adds, a 1 loses it, a 6 scores 1 | Try it, click the die | **Try it**, click the die, **+ add**, pick **add the roll**, **+ if it shows** (1), pick **set to** (0 is filled in), tick **and their turn ends**; **+ if it shows**, type 6, pick **Score**, pick **add** (1 is filled in); **Add this roll** | 11 | 1 | See below | a* |
| 5 | Bank | Board & pieces, **Button** tile | **Board & pieces**, **Button**, name "Bank", **+ add**, pick **Score**, pick **add Turn total**, **+ add**, pick **set to**, **Add this button** | 8 | 1 | See below | build-10, 11 |
| 6 | First to 30 wins | Header, then Rules | **Try it**, **Add an end rule**, **Score · Score reaches 10**, **Rules**, "At least" 30 | 5 | 1 | "Winner: the player who reaches 30 score" | build-14 to 17 |
| | **Totals** | | | **34** | **6** | | |

The newcomer's first run (`designer-journey-dice-run-1.md`) took about 105 actions.

The roll question:

> Let players roll Die? · Name · What it does · If it shows [n] [exactly, at least, at most] × · row (value · choose… / add / set to / add the roll · number · ×) · and their turn ends · + if it shows · then their turn (ends, goes on, is finished for this round) · Add this roll / Not now

The button question:

> Button · Button for (Something new, Take back, Roll) · Name · Pressing it + add · then their turn (ends, goes on, is finished for this round) · ✓ Bank: Score + Turn total, Turn total = 0 · ✓ Bank: their turn ends · Add this button / Not now

A row is "value · choose… / add / set to / add the roll / add ⟨another value⟩ · number · ×".

## The game played in Try it (2 players)

Played to "Game over. Winner: Player 2" (P2 30, P1 28), rolls, 1s and Bank included.

`dotnet run --project tools/gamecheck -- dice.json 200`:

```
2 players: 200/200 finished, 0 dead ends, 0 rule errors, 33.1 actions on average
3 players: 200/200 finished, 0 dead ends, 0 rule errors, 42.6 actions on average
4 players: 200/200 finished, 0 dead ends, 0 rule errors, 48.7 actions on average
```

## "If the die shows 6, gain 1 Score"

A row of the roll question (step 4). The second route, **During the game +**, **Die is rolled**, was not re-run in the browser.

## Traps left

1. The Roll move's one-line summary says "If the roll of the die is 1, set Turn total to 0" and leaves out "End their turn" (only the first step inside an "If" is said).
2. A button put on the table by the Button tile also shows in the actions bar, so "Bank" is there twice.
3. The number to reach is not asked when the end rule is picked; it starts at 10 and is changed on the Rules page.
