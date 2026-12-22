# Walkthrough 16: "Top Total" from Blank

- Tester: a first-time designer who cannot code (Claude Haiku 5.5 acting as the newcomer), driving the Workshop with a Playwright script. Not an engineer; did not read source, docs or specs.
- Account: matt@dev.local
- Game: "Top Total", game id `cc1f6b6c-189b-423d-aaf7-06856b9db49c` (designer URL http://localhost:5173/designer/cc1f6b6c-189b-423d-aaf7-06856b9db49c)
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw16/keep/` (01 to 55, in order)
- Scripts: `/tmp/claude-0/s/893675177782/scratchpad/cw16/driver.mjs` (one long-running browser page, port 9516) and `cmd.sh` next to it.

## Outcome

Not finished: stuck at Rules > Values > "Total — each player" > Changes > "Change when". Choosing "An action" there made the Total value disappear from Rules and from the board, and the local frontend dev server then went down (port 5173 refuses connections), so the editor shows "Showing the last working version. The table could not be drawn (no connection)." with "Not saved". The game was never played in Try it, so there is no winner check.

Caveats:
- The frontend outage came after a kernel message that a process was killed for lack of memory (the machine is shared with other agents). I did not restart any server, as instructed. Frontend still returned HTTP 000 about four minutes later; the API on 5000 still answered.
- The page went blank once (see problem 1); I reloaded the same tab at the same URL, which cleared the in-tab undo history. The Board and pieces state was saved before that.
- Gravatar was blocked by the agent proxy during sign-in (HTTP 403). Not an app problem, not relevant to the game.

## Effort

- About 75 driver commands, roughly 11 minutes (13:33 to 13:44 UTC).
- Scripting mistakes (not app problems): about 6. Examples: a `Down` key name Playwright does not know; two button-text clicks that matched 0 elements ("Board & pieces", "Each player"); a click at the wrong y-position that did not open the dropdown; a click that selected the "You" container instead of the pile; I set clubsJ to 2 when it should have been 1 and had to fix it; a screenshot timeout caused by memory pressure.
- Real clicks/typing into the app that counted: about 25 for the deck, pile and max players; about 15 for the draw move, value and rules.

## Stumbles, in order

1. Sign-in, then "New game" > Name typed into a field with no label (typed by key presses) > Create. Saw the "Name" field focused and "Start from: Blank". Worked. Ease: fine.
2. Workshop opened with "Min players 2", "Max players 4". Changed max to 3 with the Max players field. Worked, the header then said "Play · No moves yet".
3. Board & pieces > "Deck" added. Saw a Deck of 52 cards: "clubs A", "clubs 2" ... Expected a 24-card deck of ranks 1-8 three times. Tries: Presets menu offered "Standard 52-card deck", "24-card deck (9 to A)", "Dominoes, double six", "Dice …", "Tokens …". None gives 1-8 x3. Chose "24-card deck (9 to A)" (24 cards, but ranks 9, 10, J, Q, K, A in four suits). Then edited the rank of all 24 rows by hand: click the rank cell, Ctrl+A, type, Enter (Enter moves down one row). Saw "clubs1" after the first edit (the name followed the rank), but later "clubsQ" stayed "clubsQ" with rank 2. Checked the final table: ranks 1,1,1,2,2,2 (clubs), 3,3,3,4,4,4 (diamonds), 5,5,5,6,6,6 (hearts), 7,7,7,8,8,8 (spades); the deck still shows 24. Names no longer match ranks.
4. Panel layout shifted several times while editing (the table moved up and down when the "Shape" row appeared and when the panel scrolled), so click coordinates changed between steps.
5. Board: "Pile" added. Its "Whose" was "Shared" by default; set to "Each player", which put "Pile: empty" in both player areas. Renamed the Label to "Kept cards". Worked and was clear.
6. Rules: "Add a move" offered two near-identical options: "Draw from Draw pile" and "Draw pile · Draw from Draw pile". Expected to know which is right. Chose the second; the result read "Draw — You draw 1 from Draw pile · Pass the turn to the next player", with the effect "From Draw pile, Into Kept cards, Up to 1, When empty: Pass, Ends turn". Good.
7. Board: "Value" added. Saw "Round" as a game-wide number, not a per-player total. Expected a per-player Total. Tried "Whose: Each player" for Round: the screen went completely blank (React root empty, body 103 characters). Reload of the same tab showed the saved board again; the Each player change had not saved. Retry of the same click worked the second time (so the blank screen looks intermittent).
8. Renamed Round to "Total". "Kind of value" offers only: "A number", "One of some choices", "Yes or no", "Text", "A player", "A piece", "A place", "A list", "Anything (plain value)". No "sum of card ranks". Expected the total to be a built-in sum. It is not.
9. Rules > Values > "Total — each player" > Changes > "Change when" offers "Choose…", "An action", "The turn passes", "A piece moves (game values only)". Expected a way to say "add the drawn card's rank". Picked "An action" (the first click missed because the dropdown had moved; the second click registered). Then the VALUES section disappeared from Rules and the Total piece disappeared from the board. Confirmed on Board and pieces: no Total or Round piece. This is the worst stumble.
10. Re-added a Value (Round again, Each player). The editor then showed "Not saved", "Showing the last working version", "(no connection)" because the frontend was down (problem 2 below). Stopped here.

## The 5 worst problems

1. **Losing the Total value.** Choosing "An action" under "Change when" removed the Total value from Rules (VALUES section gone) and from the board. Nothing said why, and undo was not used. Expected: the value stays, and "An action" lets me pick the draw move.
2. **No way to add the card's rank to a total.** A Value's "Kind of value" has no card-rank sum, and the "Change when"/"Add" controls under "Each player" do not say how to add a card's rank. A first-time designer cannot finish the total from the screens alone.
3. **Blank screen.** Clicking "Each player" on a Value once emptied the whole page (`#root` empty). Reloading the same tab restored the last saved board, and the same click then worked. No error message was visible.
4. **Editor loses its connection and shows stale content.** After the frontend stopped, the editor kept showing "Showing the last working version. The table could not be drawn (no connection)." with "Not saved" and an active Save button, with no retry control. Unsaved changes are at risk and the designer is not told how to recover.
5. **Deck setup is 24 cell edits.** No preset gives ranks 1–8 three times, so the designer must edit every rank cell (24 edits, Ctrl+A, type, Enter, with the table moving around). Names like "clubsQ" stay after the rank changes to 2, so the table shows contradictory data.

## What was easy

- Creating a game from Blank, and setting min/max players.
- Adding a Deck, and "Shuffle Draw pile" already present at game start.
- Making a pile per player: "Whose: Each player" shows "Pile: empty" in each player's area at once.
- The draw move was written for me in plain English: "Draw — You draw 1 from Draw pile · Pass the turn to the next player", with clear effect fields (From, Into, Up to, When empty, Ends turn).
- Rules page layout (Game start / Turn / During the game / Game end / Values) is easy to scan.
- The Turn/Players/Log/Actions table parts already on the board are sensible defaults.

## Scripting mistakes (not app problems)

- `Down` is not a valid Playwright key name (used Enter to move between rows instead).
- Button-role matches for "Board & pieces" and "Each player" returned 0 (they are a link and a plain label); retried with the right role.
- A few clicks at fixed coordinates landed before the panel finished moving; each was retried after a screenshot.
- I edited clubsJ to 2 instead of 1 by mistake; fixed it and re-checked the full rank list.
- A `clickAt` on the "You" area selected the container, not the Kept cards pile; I did not press Delete or Edit.
- A screenshot timed out while the machine was short on memory (see Outcome caveats).
