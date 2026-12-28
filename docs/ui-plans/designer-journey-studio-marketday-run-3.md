# Walkthrough: "Market Day 3" from Blank

- **Tester:** cw102, a first-time designer who cannot code (played by an agent with no code or docs read)
- **Account:** jan@dev.local
- **Game id:** 3152e5e4-7b51-4cab-9b49-c92ab45058d2
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw102/ (kept copies in /tmp/claude-0/s/893675177782/scratchpad/cw102/keep/)

## Outcome

Finished with a winner

Try it, after three rounds: "Game over. Winner: Player 1 — Coins 26 / Player 2 — Coins 19", Round shows 4.

Caveats:
- The rules were modelled with five separate places (Stall 1–5, each with a Worth property), not one row of five spaces, because "none (a row)" showed no way to set how many spaces it has.
- The round-end and game-end rules are written as if-blocks that check five stall conditions by hand. It works in Try it, but it is long and fragile to extend.
- The final placement in round 3 was made after my click on the Stall 5 choice chip missed (the chip was scrolled out of view in the sticky Try it panel). The next click on the hand card completed the placement, and Stall 5 was filled for Player 1 (Coins 21 → 26). I did not see a stall-choice prompt for that last step; treat that point as unverified.
- Coins on the "You"/Player panel showed `Coins: 0` in one screenshot directly after the first placement, while the Game log read `Coins 0 → 5`. Later screenshots showed 5, so this looks like a render lag, not seen again.
- Account game count: I did not receive any "too many games" message.

## Effort

- Browser actions: not counted exactly for the whole run. Roughly 140 screenshot-checked actions across building the game and playing three rounds, including retries.
- Scripting mistakes: several (see below), each retried.
- Time: not timed precisely; this was a long session across building and playing.

## Stumbles, in order

1. **Doing:** Creating the new game. **Saw:** Default players "2–4". **Expected:** Could set players to 2. **Tries:** Changed the max to 2; now 2–2. Worked after one try.
2. **Doing:** Adding Coins and Round properties. **Saw:** Property rows are click-to-edit; the name only commits on Tab. **Expected:** Typing a name would save. **Tries:** Click name, Ctrl+A, type, Tab. Worked.
3. **Doing:** Adding a Worker piece kind. **Saw:** "Starts in Hand" and "How many 3 (shown as '3 each')". **Expected:** A clear per-player count. **Tries:** Set How many to 3. Worked, but the "each" wording is easy to miss.
4. **Doing:** Making five stalls. **Saw:** "none (a row)" with no spaces setting. **Expected:** Five spaces in a row, each worth 1–5. **Tries:** Made five separate "none (a pile)" places with Worth properties. Worked as a workaround.
5. **Doing:** Writing "Place on a stall". **Saw:** The first choice is "a Worker from Hand"; the stall choice reads "one of Stall 1, Stall 2, Stall 3, Stall 4, Stall 5". **Expected:** Clear "choose one of my stalls". **Tries:** Accepted as is. Worked.
6. **Doing:** Adding the "Refuse when" line. **Saw:** "there is a" + "Workers in the chosen place" reads oddly ("there is a Workers…" in the editable row, though the preview reads "there is a Worker"). **Expected:** Natural grammar. **Tries:** Accepted. Worked.
7. **Doing:** Adding the round-end If. **Saw:** Five "there is a / Workers in Stall N" conditions joined by "and". **Expected:** One condition for "all five full". **Tries:** Built all five by hand. Worked, but very long.
8. **Doing:** Adding "Move" for each stall worker to its owner's Hand. **Saw:** Choosing "everything in Stall N" silently became "For each Worker in Stall N → Move it to its owner's Hand" once I picked a destination. **Expected:** The line I chose. **Tries:** Accepted the converted form. Worked.
9. **Doing:** Choosing "it" in a For's Move "what moves" dropdown. **Saw:** Nested "For each Worker in it" / "each second Worker" lines appeared. **Expected:** A plain Move. **Tries:** Deleted the For block with its row ×. Recovered after one try.
10. **Doing:** Adding "then also" Add after a For block. **Saw:** The new Add landed inside the For block. **Expected:** A sibling line after it. **Tries:** Deleted the For, moved Add first, then re-added the For. Worked on the third try.
11. **Doing:** Entering a typed number in the Add line (Add 1 to the game's Round). **Saw:** After a reload the value showed "a value…" again. **Expected:** The typed 1 stays. **Tries:** Retyped it in the same session; it held until reload. Not solved across reloads.
12. **Doing:** Clicking a panel in Table view. **Saw:** A move/resize toolbar (Hide, arrows, Narrower, Wider, Shorter, Taller, Done) instead of selecting. **Expected:** Select the panel. **Tries:** Used the Done control to leave. Worked.
13. **Doing:** Reloading the page. **Saw:** Undo was disabled after reload. **Expected:** Undo history kept. **Tries:** Accepted; no undo history across reloads.
14. **Doing:** Playing Try it, round 1. **Saw:** "Player 1's turn — Place on a stall: choose a piece", then chips "Stall 1 … Stall 5" with taken stalls listed as "Stall N — That stall already has a Worker". **Expected:** Clear. **Tries:** Worked first time; the refuse message shows for taken stalls.
15. **Doing:** Playing round 2–3. **Saw:** Hand counts drop as workers are placed, and after round end "Stall 1: EMPTY" with hand counts back to 3. Round counter moves 1 → 2 → 3 → 4. **Expected:** Same. **Tries:** Worked.
16. **Doing:** Final placement in round 3. **Saw:** The stall choice chips were scrolled out of view at the top of the sticky Try it panel. **Expected:** The chips stay visible while choosing. **Tries:** Scrolled to find them; a click on the hand card then completed the placement. See caveats.

## The 5 worst problems

1. There is no way to give a "none (a row)" place a number of spaces, so a simple row of five stalls had to become five separate places.
2. Picking a destination for "everything in Stall N" silently rewrites the line into a For-each loop, with no warning.
3. Choosing "it" in a For's Move dropdown creates nested For lines that are hard to undo or understand.
4. Adding a line after a For block lands inside the For block.
5. The Try it choice chips scroll out of view inside the sticky panel, so it is easy to lose the stall choice.

## What was easy

- Creating the game and renaming it; adding Coins and Round properties.
- Setting Worker "How many" to 3 and "Starts in Hand".
- The Try it panel's turn prompt, coin totals in the Game log, and the "Game over. Winner" box with a clear result.
- Round-end behaviour: workers return to owners' hands and the round counter moves on, exactly as the rules described.

## Scripting mistakes (not app problems)

- Wrong login-button selector at first (an exact "SIGN IN" role match failed); switched to the submit button. Retried.
- "DESIGN A GAME" is a link, not a button; switched the selector. Retried.
- Accidentally created an extra Piece kind "Piece" and an extra Place "Place" (clicked add twice); deleted both.
- A stray name was typed into the lobby join box (not submitted; harmless).
- A fill went into the wrong field of a new place once; fixed by committing with Tab and re-filling the name.
- Sidebar "+ Place" selector timed out with a button-role match; switched to the visible text.
- Proxy noise: a gravatar.com 403 shows up in tool output; unrelated to the app.
