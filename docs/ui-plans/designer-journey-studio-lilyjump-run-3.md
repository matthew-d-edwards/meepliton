# Walkthrough: "Lily Jump" from empty

- **Tester:** Claude (Haiku 5.5), a first-time designer who does not code; scripted Playwright driver, headless chromium, 1400x900.
- **Account:** jan@dev.local
- **Game id:** `d3c55433-502f-4558-9d27-0c86cf6e5705` (named "Lily Jump 3" in the Studio)
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw85/keep/` (numbered; final ones `hh01-after-final-jump.png`, `ff01…`, `cc01-far-click-5-1.png`)

## Outcome

Finished with a winner

Caveats (rules dropped or changed): **none dropped.** Two implementation choices, both within the Studio's own options:
- "A player with no frogs left loses" is checked when a turn starts (event "a turn starts"), not immediately after the capture. In play this made no visible difference: Player 1's last jump ended the game at the start of Player 2's turn.
- The Studio has no "enemy" word, so "a Frog of the other player" is written as "its owner is not this Frog's owner" (in the jump's middle-space test and in the Remove line).

Rules as built: 5x5 hex board (Pond); 2 players; 4 frogs each, placed on their nearest row (opposite edges); Step = one empty neighbouring space; Jump = exactly 2 away in a straight line over an enemy frog into an empty space; the jumped frog is removed; turn passes; no frogs = loss.

Verified in Try it: a step works (log: "Player 1: Frog, row 5, column 1 → row 4, column 1"); a jump removes the jumped frog ("Player 2's Frog left row 2, column 2"); a far move is refused (popup); the game ends with "Game over. Winner: Player 1".

## Effort

- About 80 UI actions (clicks, dropdown choices, text entries), of which about 9 were scripting mistakes.
- About 21 minutes wall clock (sign-in 02:54 to game over 03:15). Roughly 16 full replays of the Try it game were needed, because Try it state resets on page reload.

## Stumbles, in order

1. **Lobby → "Design a game".** Doing: click "DESIGN A GAME" as a button. Saw: nothing happened (it is a link). Expected: a button press. Tries: 3 (scripting; fixed by clicking the link text).
2. **Designer list → NEW GAME.** Saw: dialog "New game", Name, Players 2 — 4, CREATE. Expected: a name and a player count. Set name "Lily Jump 3", max players 2. Tries: 1. Easy.
3. **New game sheet.** Saw: sidebar STAGES / PIECES / PLACES, "+ Place", "+ Piece kind", "Try it" panel. A Place "Place" was created with the sheet already open. Doing: click "+ Place" again to find the board → created "Place 2" (scripting mistake; deleted with Delete → banner "Deleted Place 2 · Undo · OK").
4. **Place sheet.** Saw: Spaces radio group: "none (a pile)" … "hex grid", "hex grid that grows"; rows × columns 5 × 5 appeared after "hex grid". Expected: choose a hex board. Renamed to "Pond". Tries: 1. Easy.
5. **Piece kind "Piece".** Saw: "Starts in [Pond]", checkbox "one set for each player", "How many 1", "Press a space to put [— choose a piece] there". Renamed to "Frog", ticked "one set for each player" ("for up to 2 players"), set How many to 4. Saw "Each player's start on: their nearest row / spaces I pick". Chose "their nearest row": the frogs were placed on opposite edges automatically (Player 2 row 1, Player 1 row 5). Easy and good.
6. **Methods.** Saw: "Methods Players can — New method — players do this with a Frog from [choose a place] ADD". Expected: type a name, choose the place, add. Created "Step" (card "Step · Turn stays"). Tries: 2 (scripting, the label was not clickable).
7. **Step: choose the frog and the space.** Saw: "choose [my Frog from Pond]", "+ ask for…" → "a space on Pond" → "Any space + test". "+ test" → "A space where [What is tested] [is] ×" with orange "Needs what to test". Chose "the chosen space / is / next to / this Frog's space", "+ and" → "there is no / Frogs on the chosen space". The preview sentence read: "A space where the chosen space is next to this Frog and there is no Frog on the chosen space". Easy to follow once the preview appears; the orange "Needs …" notes were helpful.
8. **Step: move and end.** Saw: "+ line in Step" → "Move [What moves] to [Where it goes]"; "+ End the turn" button in the header (it adds a line "End the turn [next: the next player]"). The header label changed from "Turn stays" to plain "Step". Easy. Note: the header "Step" name box looked like a rename field; I did not test it.
9. **Jump: space test.** Saw: "in a line from this Frog's space [any distance] [over anything]". Set "exactly", and the number "2" appeared with "away". Preview: "…in a line from this Frog exactly 2 away over anything". Easy.
10. **Jump: enemy in the middle.** Saw: "+ and" → "Frogs on the space between this Frog's space and the chosen space"; the connector offered "there is a" / "there is no" / "There is, or the number of". The orange note said "Needs "there is", "there is no" or "the number of"" — **the option "there is" does not exist, only "there is a"**. Then "+ where [its owner] [is not] [this Frog's owner]". Tries: 3 (scripting plus the label mismatch).
11. **Jump: destination empty, then Remove and Move.** "+ and" → "there is no / Frogs on the chosen space". "+ line in Jump → Remove [What goes]" offered "Frogs on the space between this Frog's space and the chosen space where its owner is not this Frog's owner" — exactly what I needed. The Remove line then repeated the where-clause under it. Then Move, and "+ End the turn". Easy but repetitive.
12. **Game events: win.** Saw: "Events When — Game starts / a turn starts / + the current player can do nothing / + nobody can do anything / + a named event…". Chose "+ a turn starts" → "If [There is, or the number of] [Frogs anywhere] + where → [then…]". Set "there is no", "its owner is the current player", "then… → A player loses" → "Who loses [the current player] loses", "+ and/+ or", "then also… → End the game, Who wins [everyone except… → Except whom: the current player]". Saw preview: "If there is no Frog where owner is the current player → the current player loses. End the game, everyone except the current player wins". Tries: 1 (each dropdown needed its own step). The win rule is three nested choices deep; it was not obvious where to put it.
13. **Try it: select a frog.** Saw: "Step or Jump: choose a piece or space"; the red frogs carry a "Choose" badge; picking a frog shows "Step: Player 1's Frog" with buttons "ROW 4, COLUMN 1" and "Jump:" buttons. The board moves down about 130 px when a frog is picked. Expected: the board stays put. Easy once the buttons were found; the layout shift made coordinate clicks unreliable (scripting).
14. **Try it: far move.** Picked the frog on row 1, column 2 and clicked an unlisted empty space (row 5, column 1). Saw: a popup "Step: only a space where the chosen space is next to this Frog and there is no Frog on the chosen space. Jump: only a space where the chosen space is in a line from this Frog exactly 2 away over anything and … ." with OK. The frog stayed selected. Expected: a short "not a legal move". Refusal works; the text is too long.
15. **Try it: play to the end.** Steps and jumps all behaved as the rules. Final jump (row 4, column 1 over row 3, column 2 to row 2, column 2) → "Game over. Winner: Player 1".

## The 5 worst problems

1. **The refusal popup is a wall of rule text.** A far move opens a modal repeating the full Step and Jump conditions as run-on English ("…where owner is not this Frog's owner and there is no Frog on the chosen space"). It covers the board and has only OK. A short "Not a legal move" with the one rule a player needs would be enough. (Terse-UI concern.)
2. **Dropdown wording contradicts itself.** The warning says `Needs "there is", "there is no" or "the number of"`, but the menu offers "there is a", "there is no" and "There is, or the number of". Costs a player a guess and several failed tries.
3. **The board moves when a frog is picked.** The Try it board drops about 130 px and the destination buttons appear above it. A clicked board position is then a different place, and the hex geometry (rows offset by half a hex) is not explained anywhere, so a designer cannot easily tell which spaces are neighbours without trial.
4. **The win rule is hidden in a three-level chain under "a turn starts".** "If … → then … → A player loses / End the game → Who wins: everyone except… → Except whom". Nothing says that a turn-start event is where end-of-game checks go. A first-time designer would not know where to look.
5. **Adding things creates them at once, silently.** "+ Place" and "+ Piece kind" create an item named "Place" / "Piece" and select it immediately; a second click creates "Place 2" with no question. The only fix is Delete, and the Undo/OK banner is easy to miss.

## What was easy

- Hex board: one radio plus 5 × 5 fields; the preview grid is clear.
- "one set for each player" + "their nearest row": opposite-edge starts with no coding.
- Live preview sentences under each test and the rule summary under "If…" (e.g. "A space where the chosen space is in a line from this Frog exactly 2 away over anything…").
- Orange "Needs …" notes and the top-bar link "Frog · Jump to, line 1: needs …" showed where each unfinished line was.
- Try it highlights legal destinations, names them by row and column, and keeps a readable game log.
- Autosave: each edit showed "Saved" in the header.

## Scripting mistakes (not app problems)

1. Clicked "+ Place" a second time → "Place 2" created (deleted).
2. A generic fill on the first text input renamed the Frog piece to "x" (saved); restored to "Frog" and verified in the sidebar.
3. Method name typed into the wrong input first (label-based selectors timed out, 2 tries).
4. Dropdown index guesses timed out several times (wrong option text "there is" vs "there is a"; the "Who loses" choice was set late).
5. Clicking the text "OK" did not dismiss the refusal popup; I clicked its button by coordinates.
6. The lobby link was clicked as a button first (timeout).
7. Board coordinates were taken from the unselected layout, but the board moves after a pick; I then used the destination button text, which is more reliable.
8. Some text clicks matched the game log before the button; fixed by using the button text.
9. Try it resets on reload, so every run replayed all moves from the start (about 16 replays). This is how the Studio works, not a bug.
