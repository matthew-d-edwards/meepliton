# Walkthrough: "Mill Hands" from empty

- Tester: cw83, a newcomer agent (Claude Haiku 5.5). Did not read code, docs or specs; drove the browser with Playwright (headless Chromium, 1400x900).
- Account: jan@dev.local
- Game id: `9b7f3815-0712-45cf-a50b-30f24874feac` (name "Mill Hands 2")
- Screenshot folder: `/tmp/claude-0/s/893675177782/scratchpad/cw83/keep/` (numbered; `01`–`81`). Scripts are in `/tmp/claude-0/s/893675177782/scratchpad/cw83/`.

## Outcome

Finished with a winner (Try it: "Game over. Winner: Player 1", Player 1 Points 6, Player 2 Points 3, Player 3 Points 0; Round counter ended at 5 after rounds 1–4).

Caveats (rules dropped or changed):
1. **Added rule, not in the brief:** when the current player has no legal move but others still do, the turn passes on. Without it the game stalled (see problem 1). Built as Game › "the current player can do nothing" → "End the turn".
2. **Round end is on Game › "nobody can do anything"**, not on the Play stage. The stage never ends by itself (see problem 2).
3. **Tie for most Points:** the end-game line reads "whoever has the most Points (ties share)". I chose it; the brief did not say what a tie does.
4. Round counter is a game property "Round" starting at 1. Each round end adds 1; the game ends when "the game's Round > 4".
5. Everything else followed the brief: 2 workers each, three spots (Well, Field, Market) each holding one worker, Well +2 Water, Field −1 Water +2 Grain (refused without Water), Market −2 Grain +3 Points (refused under 2 Grain), occupied spot refused, workers return each round.

Method caveat: the brief said to choose from what the screen shows. For dropdown option lists and for locating elements I read the page DOM (option text, aria-labels, box positions) in scripts. Clicks and choices were otherwise driven by what the screen showed. I also did not check the header "Saved" after each edit; I waited a fixed 1–1.5 s and looked at screenshots, which mostly showed "Saved".

## Effort

- Clicks/interactions: about 120 (about 80 in the designer, about 40 in Try it, with several reloads). Scripting mistakes: 9 (see the last section).
- Time: not timed precisely. Estimate about 1–1.5 hours of wall-clock work including the fixes.

## Stumbles, in order

1. **Sign-in and "Design a game"** — the lobby button was not a `<button>` in my first selector; retried with text. Scripting, not app.
2. **New game dialog** — "New game" with Name, and Players "2 — 4". Expected a plain 2–3 range; I set the upper value to 3. Easy.
3. **Player sheet, "+ property"** — typed Water, Grain, Points as number, starts at 0; each shows "Water: 0" etc. on the Try it player cards. Easy.
4. **"+ Place"** — the click made a place named "Place" at once, with no name prompt; the name box is the top field. My probe created one stray "Place" (renamed to "Field"; no data lost).
5. **"+ Piece kind" → Starts in** — chose "a new place each player has". It became a place called "Worker supply" in the left list with no warning. Expected "each player's hand". Count "2" made 2 cards per player. Worked, but the name change was silent.
6. **Worker method "Place on Well"** — the "players do this with a Worker from" row created a method with "choose a Worker from Worker supply, any one I choose" and the header "Turn stays". Expected to name the spot it goes to; I had to add a line "Move [this Worker] to [Well]".
7. **"+ line in…" → Add** — the "Value" dropdown's "number…" revealed a bare number box with no label. Two steps before the amount is set. Then "What changes → my Water".
8. **"+ line in…" → End the turn** — default "next: the next player". Easy. The method also had a separate "+ End the turn" button in its header: two ways to do the same thing.
9. **Refuse** — "Refuse… (checked first)" inserted "If [What is tested] [is] → Refuse". "What is tested → Workers in Well", then quantifier options are lowercase: "there is a / there is no / the number of". My first try with "There is" did not match. Then a reason box "why not, told to the player". 2 tries.
10. **Water threshold** — "my Water" → comparison "is / is not / < ≤ > ≥" → "Compared with → number…" → bare box. Three steps; the amount box appears only after "number…". Easy once found, but slow.
11. **Play stage → "+ this stage ends"** — the header said "Never: nothing leaves this stage". No control to set an exit. Clicking the text did nothing. Tried 2 approaches, then moved round logic to Game level.
12. **Stage-end Move lines** — I chose "everything in Well → each player's Worker supply". The engine showed it as "For each Worker in Well → Move it to its owner's workerSupply" inside a collapsed "Advanced" row. Surprise: the wording changed and the lines are hidden until opened. I deleted the Play stage's stage-end block once I found Game level was the right place.
13. **Game › "nobody can do anything"** — added three Moves (Well, Field, Market → each player's supply) and "Add 1 to the game's Round"; then If "the game's Round > 4" → End the game, with "Who wins" required. Chose "whoever has the most Points (ties share)". Worked, 4 steps.
14. **Try it, first full turn** — Player 1 placed on Well. Player 2 had no Water and no Grain, so had no move. Banner: "Nobody can move." plus warning "Nobody can move, and no rule says what then — Game › nobody can do anything". That message is misleading: Player 1 could still place on Field. Tried 2 driver runs before the fix. Fix: Game › "the current player can do nothing" → End the turn. This event is not hinted in the warning.
15. **Try it, playing** — worker cards are at the bottom of the side panel; method buttons are at the top. Playing a turn means scrolling the panel down to pick a card and up to press the method. The panel is not tall enough to show both. Disabled methods show their reason ("Not enough Water", "Well already has a worker"), which is clear.
16. **Full game** — after the fix the driver played rounds 1–4 and got "Game over. Winner: Player 1" with the scoreboard. Round 5 is shown when it ends.

## The 5 worst problems

1. **A player with no legal move stalls the game.** With only "Nobody can move" for the current player, the warning points at "nobody can do anything", which needs everyone stuck. Nothing tells the designer about the per-player case. Result: a stuck turn with no way out until a designer finds the event by trial.
2. **The stage cannot end, and the UI does not say how.** "Never: nothing leaves this stage" sits on the stage's "this stage ends" with no control to change it. The round logic had to move to Game level by trial.
3. **Lines silently change and hide their meaning.** "everything in Well → each player's Worker supply" became "For each Worker in Well → Move it to its owner's workerSupply" in a collapsed "Advanced" row, using the internal name "workerSupply".
4. **Numbers take several steps and the boxes are unlabelled on screen.** "number…" in one dropdown reveals a box with no label; comparisons are "is" → "<" → "Compared with" → "number…" → box. Easy to put a value in the wrong row, as my own scripts did three times.
5. **Try it layout splits a turn across the panel.** The worker cards (Choose) are at the bottom of the side panel and the method buttons and reasons at the top, so a turn needs scrolling both ways in a 900 px window.

## What was easy

- New game dialog and creating places and piece kinds.
- Method lines: Move, Add, Subtract, End the turn.
- Refuse messages show up in Try it as greyed methods with the reason in words.
- The Game-level "nobody can do anything" event with End the game and a winner once found.
- Try it shows the scoreboard and "Game over" clearly.

## Scripting mistakes (not app problems)

1. Wrong selector for "Design a game" (button vs link): two 30-second timeouts.
2. `input[value="New property"]` matched nothing (value is a property, not an attribute); used placeholder.
3. Probe click on "+ Place" left a stray "Place" place; renamed to "Field".
4. `nums.last()` set the Well Add amount to 1; restored to 2.
5. `xpath ancestor::div` matched the piece's "How many" box and set it to 1; restored to 2.
6. `.first()` on a "number…" dropdown set the Well Add amount to 1 again; restored to 2.
7. Try-it driver: a mouse-coordinate click on the method label did not commit; switched to a text locator.
8. Try-it driver clicked a disabled "PLACE ON MARKET" label (text matched inside a disabled row) several times in one run; fixed by checking for "—" and "Not enough" in ancestors.
9. One stage-end click created an event I then deleted; cleanup only.
