# Walkthrough: "Pick and Pass 3" from Blank

- **Tester:** Claude Haiku 5.5 (AI agent), playing a first-time designer who cannot code. Browser-only, Playwright at 1400x900.
- **Account:** jan@dev.local
- **Game id:** 58963f14-c5e9-48d9-902e-5edd50ddca92 (named "Pick and Pass 3", players 2 to 3)
- **Screenshots:** /tmp/claude-0/s/893675177782/scratchpad/cw103/ (all steps). Kept in order: /tmp/claude-0/s/893675177782/scratchpad/cw103/keep/
- **Other games on the account:** Market Day 3, Duo Tricks 9, Sealed Offers 5 (not touched). No "too many games" message appeared.

## Outcome

Not finished: stuck at setting the winner when the Market runs out ("End the game, who wins…" with a player's Score). The game was never played to a winner or tie.

Caveats:
- The winner step is blocked. The "who wins" choices offer only card-based rankings. After four tries (see Stumbles #15) I stopped, as the brief says.
- The end-of-game check is built ("If Cards in Market, there is no → End the game"), but it is untested, because the game cannot yet name a winner.
- One Try-it take was played to check the working parts: Player 1 took the 6 red, Score became 6, Collection (1) showed the 6 red, Deck went 13 to 12, the Market refilled to 5, and the turn passed to Player 2. Final scores were not checked (no end).
- Rules as built: setup deals the top 5 of a shuffled Deck to the Market; Take moves the chosen Card to the taker's Collection, moves the top Deck card to the Market (one per take, which keeps the Market at 5 while the Deck has cards), then ends the turn. Score is the total of Number on the player's Collection cards. 18 cards = 3 colours × numbers 1–6, made with "1 of every Colour, Number 1–6 → + 18 pieces".
- Nothing was bent to make a step work; the winner gap is an open problem, not a workaround.

## Effort

- Clicks and fills: roughly 150 across about 60 scripted browser runs. Roughly 14 of those runs misfired (scripting mistakes, listed below).
- Time: about 18 minutes (04:13 to 04:31 UTC).

## Stumbles, in order

1. **New game dialog.** Doing: "NEW GAME". Saw: a dialog with "Name" and "Players 2 — 4" (inputs labelled "Fewest players" and "Most players"). Expected: a max of 3. Tries: 1. Easy.
2. **Adding the first piece kind.** Doing: "+ Piece kind". Saw: "1 problem: Piece has no starting place — choose one under Piece", and the kind is named "Piece". Expected: a prompt to make a place first. Tries: 1 (made a place, then the error cleared).
3. **Renaming things.** Doing: click the name "Piece" or "Place". Saw: plain heading text with no edit cue; it becomes a text box only on click. Expected: an obvious edit affordance. Tries: 2 (my first rename went to the wrong field).
4. **"Starts in" dropdown.** Doing: set the Card to start in Deck. Saw: "choose a place" then "Deck". Expected: fine. Then "No problems" and "DECK (1)" appeared. Easy.
5. **Unexplained default property.** Doing: add a property. Saw: a row named "Card" with type "number" and blank "from / to", on the piece, with no explanation. Expected: a clear choice. Tries: 2 (the row had to be removed; the removal banner needed "OK").
6. **Two similar "Type" controls.** Doing: name a new property "Colour" and set its type to "a word from a list". Saw: a select labelled "Type of Card" that changed the piece's own "Card" row (not the new property); a stray "Colour" number property then appeared on the piece. Expected: the type dropdown for the new property sits next to its name box. Tries: 4 (undo reverted nothing after a reload, so I removed the stray property by hand). The new-property Type select has no label; the labelled one belongs to the existing row.
7. **Values for a word list.** Doing: enter the colours. Saw: a "Values, one per line" box next to the ADD button, which then adds "Colour". Expected: as described. Tries: 1. Clear once found.
8. **The piece count builder.** Doing: after adding Colour and Number, look at the pieces row. Saw: "1 of every [x] Colour [x] Number 1–6  + 18 pieces" (the tick boxes are unlabelled). Expected: a way to say "one of each combination". Tries: 1 (entered the 1 and 6 in unlabelled "from / to" boxes). Clever, but the tick boxes are unexplained.
9. **Places.** Doing: add Market and Collection. Saw: "Who has one" (everyone shares one / each player has their own) and "Spaces" radio buttons with plain names ("none (side by side)"). Expected: as seen. Easy.
10. **Method on a piece.** Doing: "+ method on Card", name "Take", from "Market". Saw: "Card · Take Does nothing yet Turn stays", with the warnings "Market is empty — deal in Game › Game starts" and "Take does nothing yet". Expected: the warnings guided the next step. Good.
11. **Move line.** Doing: "+ line in Take" → Move. Saw: "Move [what moves…] to [where it goes…]" and "Needs what moves". Expected: this Card to my Collection. Tries: 2 (my retried scripts added extra blank Move lines, which I then removed). Clear once set.
12. **Turn stays.** Doing: read the method header. Saw: "Turn stays" beside a "+ End the turn" button; after clicking it, line "3 End the turn, next: the next player". Expected: a clear "end the turn" choice. Tries: 1. The header label changes meaning, which is confusing.
13. **Refill line.** Doing: Move "the top Card of Deck", how many "typed number 1", to Market. Saw: "Move the top Card of Deck to Market". Expected: as seen. Easy.
14. **Game starts.** Doing: "Shuffle" (needs a place: Deck), then Move "the top Card of Deck", 5, to Market. Saw: "Move the top 5 Cards of Deck to Market"; Try it showed MARKET (5). Expected: as seen. Easy.
15. **Winner: stuck here.** Doing: "+ a turn starts" → "If… there is no Cards in Market" → "then… End the game" (all clear). Then "End the game, who wins…". Options seen: "the current player", "nobody", "a Card's owner", "who played the highest…", "who played the lowest…", "New player property…".
    - Try 1: "who played the highest…". Saw: "Number", the only property offered. Expected: the Score I had defined. Not offered.
    - Try 2: "which ones…" set to "Card anywhere". Saw: still only "Number".
    - Try 3: "New player property…". Saw: an inline "New player property name" box with "Add player property". This makes a new property, not the existing Score.
    - Try 4: re-checked after reload. Same "Number" only. Stopped.
    - Expected: "the player with the highest Score wins". This is the blocker.
16. **Score property.** Doing: Player page → "New property of Player" "Score", value "worked out from…", ADD. Saw: formula "typed number 0" → "the total of" → "a property…" → "Number" → "which ones…" → "Card in this player's Collection" → "the total Number of Cards in this player's Collection". Expected: as seen. Easy and readable. Score then showed on player cards ("Score: 0").
17. **Try it, one take.** Doing: click the first Market card in Try it. Saw: "Player 2's turn", Player 1 "Score: 6", "COLLECTION (1)" with "6 red", "DECK (12)", "MARKET (5)". Expected: as seen. Good.
18. **Undo.** Doing: press Undo after a reload. Saw: Undo disabled. Expected: undo to survive a reload, or at least a clear note. Tries: 1.

## The 5 worst problems

1. The winner cannot be the highest Score: "who wins…" only offers card-based rankings ("who played the highest…" offers only "Number"), and "New player property…" makes a new property instead of picking Score. This blocks finishing the game.
2. Two near-identical "Type" controls: "Type of Card" is the existing Card row, not the new property. I changed the wrong row, and undo could not revert it after a reload.
3. Names are plain text until clicked (piece "Piece", place "Place"), with no edit cue. New piece kinds fail with "Piece has no starting place" before the designer knows why.
4. An unexplained default property "Card" (number, blank from/to) appears on every new piece, and removing it needs an extra "OK" on a "Deleted" banner.
5. The method header toggles "Turn stays" / "+ End the turn" as a button in the title row, so the turn-ending choice is hard to read; the piece face also adds duplicate badges (Number, Colour, and "The same on every one: words") without asking.

## What was easy

- The Move line with "what moves… / where it goes…" and "Needs …" warnings.
- The "Market is empty — deal in Game › Game starts" warning, which pointed to the next step.
- Places: "Who has one" and "Spaces" radio choices.
- The "+ 18 pieces" builder, once Colour and Number are set.
- The Score formula builder, and that Score showed on player cards at once.
- Try it: taking a card updated Score, Collection, Deck and Market straight away.

## Scripting mistakes (not app problems)

- Login button name: "SIGN IN" is uppercase in the DOM; matched case-insensitively instead.
- "Design a game" is a link, not a button; located by visible text.
- First rename went into the wrong text box (`getByRole('textbox').first()`), so nothing changed.
- Selecting "Type of Card" by its label changed the wrong row (see Stumbles #6); the stray property was removed by hand.
- Scripts that retried after a failed step added extra "Move" lines to the Take method (four in total). Removed by hand. Lesson: check the state before re-running a step.
- Several `selectOption` calls matched the wrong select (ancestor scope too wide, or `hasText` matched "the top Card of my Collection" as "my Collection").
- A `×` remove control is not exposed as a button; removed by clicking its position.
- The inline "New player property" state is UI-only, so it was lost on reload (not a designer-facing bug, just how the check was run).
