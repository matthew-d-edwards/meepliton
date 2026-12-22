---
name: cold-walkthrough
description: Gate for any change to a builder or editor UI (the Workshop, rules editor, piece sheets). A newcomer agent that has not read the code or docs builds one small game from Blank through the browser only and writes a findings doc. Load before reporting a builder UI change done, or when asked for a first-time-user walkthrough.
user-invocable: true
argument-hint: <small game to build, e.g. "a 2-4 player race: 10-space track, one piece each, roll a die and move, first to the last space wins">
---

# Cold walkthrough: a newcomer builds a game from Blank

## Why

Expert proofs do not count. A builder who knows the code finds the one route that works; a newcomer takes whichever route the screen suggests. Loading an example game and replaying it proves the engine, not the editor. Real bugs in this project (space events never firing, a set-up that could not run, a move that never passed the turn) were found only this way.

## When it is required

- Any change to an editor screen counts as done only after a cold walkthrough reaches the game's end (a winner banner in Try it) with no step that needed a workaround.
- Run a fresh walkthrough per fix round, with a new game name and a new dev account if one is free. The walkthrough agent must not be the agent that wrote the change.
- Vary the game between rounds (cards, race, grid) so one route is not tuned at the expense of the others.

## The brief (send as written, filling in {game} and {paths})

```
You are a first-time board game designer who cannot code. Build {game} in the Workshop at {url}, logged in as {account}, from "Blank".
Rules:
- Do not read source code, docs, specs or earlier findings. Do not open the JSON view, typed formulas or "Fine-tune". Do not call the API to make progress.
- Drive the browser with Playwright (import from /opt/node-tools/node_modules/playwright), 1400x900. After every action take a screenshot and look at it before the next action. Choose what to click from what the screen shows, not from guesses about the DOM.
- Quote on-screen text exactly when you describe what you saw.
- If your own script misfires (wrong selector, double click, a timeout), note it under "Scripting mistakes" and retry; do not count it as an app problem. If the app confuses you, that is a finding.
- Stop when the game ends in Try it with a winner, or when you are stuck for 4 tries on one step.
- Write the findings doc to {doc path}. Keep screenshots in {your scratch subfolder}/keep/, numbered in order. Do not edit any other repo file; do not commit.
```

## Findings doc format

```
# Walkthrough {n}: "{game}" from Blank
Tester, account, game id, screenshot folder.
## Outcome        Finished with a winner / Not finished: stuck at {step}. Caveats.
## Effort         Clicks (and how many were scripting mistakes), minutes.
## Stumbles, in order   doing -> saw (quoted) -> expected -> tries.
## The 5 worst problems
## What was easy
## Scripting mistakes (not app problems)
```

## After it

- The builder fixes the worst problems, then a **new** cold walkthrough runs. A fix is not proven by the builder repeating the steps.
- For each stumble where the newcomer took a different route from the builder, check that route works too, or remove it (one route per job).
- Report the outcome line verbatim. "Not finished" means the UI change is NOT DONE, whatever the unit tests say.
