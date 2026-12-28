# Walkthrough: "Four Corners" from empty

- **Tester:** cw81 (first-time designer persona, no code reading)
- **Account:** matt@dev.local
- **Game id:** 0b252f8b-29fa-43a1-9b36-b8d6b1b89995 ("Four Corners 2", created from Games → NEW GAME)
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw81/keep/ (numbered 01–145; scripts and the scripting-mistake log are in /tmp/claude-0/s/893675177782/scratchpad/cw81/)

## Outcome

Finished with a winner. Try it ended with `Game over. Winner: Player 3` and `Player 1 — Score 3`, `Player 2 — Score 5`, `Player 3 — Score 6`. I checked these by hand against the rules (see below) and they match.

Hand check, from the final Try it board: NORTH (6) = P1 3, P2 2, P3 1 → P1 gets 3. EAST (4) = P1 2, P2 2 → tie, nobody scores. SOUTH (7) = P2 3, P1 2, P3 2 → P2 gets 5. WEST (7) = P3 5, P1 1, P2 1 → P3 gets 6. Totals P1 3, P2 5, P3 6.

**Caveats (rules dropped or changed):**
- No region rule was dropped. The tied EAST region scored for nobody, as the rules say.
- The final winner uses the builder's only option, "whoever has the most Score (ties share)". The rules do not say what happens on a tied total, so I left the tie-share option as is. Not tested.
- Played with 3 players only. The 2-player setting was not played.
- Points are a place property ("Points", starts at 3/4/5/6, Value "set by rules").
- Token supply is a per-player place created by "Starts in: a new place each player has", with "How many: 8 each".

## Effort

- Studio + Try it: about 150 clicks and selections, of which 17 were scripting mistakes (listed at the end). Roughly 70 minutes wall clock (estimate; I did not time it).
- Try it: 24 placements, each a token pick and a region pick, in one live browser session. The Try it state does not survive a page reload, so I could not split play across scripts.

## Stumbles, in order

1. **Game → New game dialog.** Saw `New game` with Name and Players `2 — 4`. Expected 2–3. Set max to 3, then CREATE. Easy.
2. **+ Place.** Saw a new place named `Place`, with the name selected. Renamed to `North` and added Points. The rename worked. Panel shows `North: empty (Points: 3)`. Friction: Points is a property added with "Starts at", value "set by rules". Nothing says "fixed number". Accepted it.
3. **+ Piece kind → Starts in.** Saw options `choose a place`, `North`…`West`, `a new place each player has`. Chose the last one, How many 8, each. Saw `Token supply` created and the look `Its owner as a colour`. Easy and clear.
4. **Token method, "New method".** Typed `Place a token`, chose `players do this with a Token from Token supply`. Saw `Turn stays`. Expected a way to pick a place. Added `+ ask for…` → `one of the places`, then `+ line in Place a token` → `Move`. Saw `Needs what moves` and `Needs "there is"…` in the header. The header breadcrumb helped. Jargon, though.
5. **+ End the turn** in the method header added `End the turn` with `next: the next player`. Also fine.
6. **Game end.** Play stage shows `this stage ends` with `Never: nothing leaves this stage`. Nothing on the Play stage says how a stage or the game ends. I added an empty event and then deleted it (banner `Deleted Play · this stage ends` with Undo / OK). Expected a "game ends when…" setting. Not found.
7. **End-of-game as a line.** Added `If…` inside the Place method. `What is tested` has `Tokens in anyone’s Token supply`. The condition then shows an unlabeled second dropdown (options: blank, `the chosen place`, `nothing`, `my Token supply`, `North`…). Its purpose was unclear. I left it blank. The sentence still reads `If there is a Token in anyone’s Token supply → End the turn. Stop`. Works, but the blank dropdown is confusing.
8. **Scoring line.** `Add` → `North's Points` → `to` → `the only player with the most…` → `Token in North` → `'s Score`. Sentence preview: `Add North's Points to the only player with the most Tokens in North's Score`. This is the rule I needed. Finding it took a while: it sits in the `Which player` list, between `the first player with the most Score` and `the only player with the least Score`. I did not try `For each` to loop over the four places. I repeated the line four times.
9. **Winner.** `End the game, who wins` → options include `whoever has the most Score (ties share)`. There is no "only one player" option for winners. Accepted.
10. **Try it, first placement.** Picked a token in the supply (`Choose` highlight). Clicking the region boxes did nothing. The only way to place was the buttons `NORTH` / `EAST` / `SOUTH` / `WEST` in the `◆ Your turn` box at the top of the panel. The box is above the fold once you scroll to the supply, so I had to scroll up. Saw `Place a token: Player 1's Token`.
11. **Hot-seat labels.** After Player 1's move, the Your turn box reads `You` with seat badge `2`. The Seat selector still said `Player 1`. Confusing: which player is "You"?
12. **Game log.** Helpful: `Player 1: Token, Token supply → North; Player 2's turn`. Each turn adds a line.
13. **Game over.** Clear: `Game over. Winner: Player 3`, with each player's score and `Token supply: empty`.

## The 5 worst problems

1. **"Most tokens in a region" takes a four-part sentence and a hunt.** The rule needs `the only player with the most…` inside a `Which player` dropdown, plus `Token in North` and `'s Score`. The four regions need four copies. I did not find a loop over places; `For each` exists but I did not try it.
2. **No game-end setting.** "Ends when all tokens are placed" is not offered. The end is a manual `If` line in the move method with `then stop`. The stage says `Never: nothing leaves this stage` and gives no next step.
3. **Unlabeled dropdowns.** The second dropdown in the `there is a` condition has no label and no clear purpose. In the piece and place forms, the number fields are labeled only by their position ("Starts at", "How many") and by an aria label, so typing into the wrong field is easy. I did this myself (scripting mistake 6–7), and the Try it players changed to 8 until I fixed it.
4. **Try it placement.** The region boxes look clickable but do nothing. The real controls are NORTH/EAST/SOUTH/WEST buttons in a box that scrolls out of view. Tokens have no label beyond a count.
5. **Who is "You".** In hot-seat, the Your turn box says `You` for whichever player is moving, while the Seat selector stays on `Player 1`. Also, the only winner rule is "ties share", which I did not verify.

## What was easy

- New game dialog and naming.
- Places with a Points property: the panel shows `North: empty (Points: 3)` right away.
- Piece kind with a per-player supply: `Starts in: a new place each player has`. Tokens take each owner's colour automatically (`Its owner` as `a colour`).
- Sentence previews under each line: `Move this Token to the chosen place`, `Add East's Points to the only player with the most Tokens in East's Score`.
- Header validation messages that name the missing piece.
- Try it: token and region clicks worked once found; the Game log and Game over panel are clear.

## Scripting mistakes (not app problems)

These are my own script errors, not app problems. Each was fixed or harmless unless noted.

1. Assumed the Place editor was still open after a reload; filled the wrong number field (no edit).
2. Used `input[value="New property"]`, which is a placeholder (timeout).
3. Guessed an input index; it was a radio button.
4. Wrong selector for the piece kind name field; retried.
5. `getByText('Game')` matched two elements (strict mode).
6. Typed 8 into the Game "Starts at" field instead of "How many" (not added).
7. **Changed the game:** typed 8 into the Players "from" and "to" fields. Repaired to 2 and 3 (screenshot 25). Verified before the playtest.
8. `getByRole('button', {name: 'Token'})` matched 25 elements; used the sidebar class instead.
9. `ADD` locator hit a disabled button (timeout).
10. Clicked `+ this stage ends` again after it existed (timeout).
11. Re-ran an add-line command and left three `If` lines in the Play stage event; deleted the event (banner Undo/OK) and recreated it. Final event is clean.
12. Added a second `If` line by re-running the command; deleted it.
13. Dropdown filter matched the wrong select (thenSel fail).
14. `If…` filter matched the `+ line` dropdown and added a stray `End the turn` line; deleted it.
15. Used a curly apostrophe in an option label that is straight in the DOM (timeout).
16. A North click that did not register early in the Try it run (before I found the NORTH buttons). No effect on the game.
17. Used `getByRole('button', {name: 'south'})`, which matched the left sidebar `South` place and opened its editor. No edit. Also first attempts at Try it buttons missed because the accessible name includes `Place a token Player N's Token: <Region>`.

**Deviations from the instructions (for the record):**
- I read dropdown option lists and aria-labels from the DOM with scripts to pick exact option text (not from what the screen shows). I did not open the JSON view or typed formulas, and I did not call the API.
- I took a screenshot after each action, but the four scoring lines and their sub-dropdowns were chained, with one screenshot per line. The 24 Try it turns were two actions each (token, then region), with a screenshot after each action.
- The Try it state does not survive a reload, so the playthrough used one live browser session driven one command at a time.
