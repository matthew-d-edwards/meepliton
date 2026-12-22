# Walkthrough 15: "High Haul" from Blank

- Tester: cold-walkthrough agent (newcomer, no code or docs read), browser only (Playwright, headless chromium, 1400x900).
- Account: rick@dev.local
- Game id: a5b71bce-cf33-4024-9a41-725e3d2f0b02 (name "High Haul", started from Blank)
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw15/keep/ (01 to 25)
- Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw15/

## Outcome

Not finished: stuck at reverting the draw pile to a shared zone after a mis-click (the game shows "▲ 2 to fix" and "Not playable yet.", so Try it was never reached). Caveats: the deck was built to 20 cards (numbers 1 to 10, twice each), but the rest of the rules (kept cards per player, running totals, end when the deck is empty, winner) were never finished. The Max players field was set to 3 with an unverified script; the Game tab was not re-checked.

## Effort

- Clicks: about 40 browser actions across 25 screenshots. Scripting mistakes: about 9 (see the last section).
- Time: about 40 minutes, most of it on the draw pile repair.

## Stumbles, in order

1. **Create game.** Doing: New game, name "High Haul", Start from "Blank", Create. Saw: the dialog and the "Game" tab (Name, Min players "2", Max players "4"). Expected: fine. Tries: 1. Easy.
2. **Max players.** Doing: set Max players to 3. Saw: the field is a plain input, not a labelled textbox. Expected: a labelled field. Tries: 2 (script). Not re-checked on screen after the change.
3. **Add the deck.** Doing: clicked the "Deck" tile under Game things. Saw: a piece called "cards" with "Shows rank / suit", a "Draw pile (52)" and the text "Add Deck" with Undo. Expected: a deck of 20 number cards. Tries: 1. Confusing: the tile builds a standard 52-card deck, not a number deck.
4. **Make 20 number cards.** Doing: opened Presets on the cards piece. Saw: "× 10", "1 — 10", "a, b, c", "Standard 52-card deck", "24-card deck (9 to A)", "Dominoes, double six", "Dice ×10", "Tokens ×10", "Numbers 1 to 10", "One of each: …". Changing "×" to 2 did not change the result. Clicking "Numbers 1 to 10" opened the dialog: "rank, suit are still used / Used in 1 place: The game / Replace anyway". Expected: a clear way to get two of each. Tries: 3. The "×" field is not tied to "Numbers 1 to 10". Replacing gave 10 cards (Draw pile (10)).
5. **Two of each.** Doing: in the cards panel I set the bottom "Count" field to 2 (row reads "Each player Count 1 of each in Draw pile"). Saw: "Draw pile (20)" and the chip "20 cards". Expected: 20 cards, numbers 1 to 10, two each. Met. Tries: 1. The count is hidden at the bottom of a long panel; I did not verify each value appears exactly twice in the table, only the count of 20.
6. **Add a per-player pile.** Doing: clicked "Pile". Saw: "Add Pile / Undo" and a Pile panel (Label, Start with "Nothing", Whose "Shared / Each player"). Expected: Pile with label "Kept cards", set to "Each player". Met the first part.
7. **Mis-click, the big one.** Doing: clicked the board at a fixed coordinate to select the new pile, then filled "Kept cards" and clicked "Each player". Saw: the piece I had selected was the draw pile, not the new pile. The draw pile became "Kept cards (20)", "Each player", and the top bar shows "▲ 2 to fix", "cards · Shared pieces must start in a shared place". The draw pile then vanished from the table. The panel reads "Error: Components must start in a shared zone, but 'deck' is a player zone." Expected: selecting a piece on the table opens its panel, and an error on the deck would show where it is. Tries: 4+. Reverting the label to "Draw pile" and Whose to "Shared" was not possible: the draw pile is no longer on the table, the Undo arrow is greyed out, and Ctrl+Z did nothing. Stopped here.
8. **Recovery attempts.** Clicked the "20 cards" chip (opens the "cards" piece panel with "Shuffle Kept cards" and the error above). Expanded the shuffle row; it has a "Kept cards ▾" dropdown but no way to open the draw pile itself. Clicked the You, Players and Log areas: each opens that table part, not the pile. Clicked the top-bar undo icon and pressed Ctrl+Z: no change.

## The 5 worst problems

1. **One wrong click can silently move the deck into a player zone, and then the deck cannot be found.** The board goes "Not playable yet." and the draw pile disappears from the table. (Stumble 7, 8.)
2. **Undo does not recover.** The undo arrow is greyed out after the change, and Ctrl+Z does nothing. There is no obvious way back. (Stumble 8.)
3. **The error text is hard to act on.** "Components must start in a shared zone, but 'deck' is a player zone" uses an internal name ("deck") that the screen never shows as a label, so a newcomer cannot tell which piece to fix. (Stumble 7.)
4. **Making a number deck is a maze.** The "Deck" tile gives a 52-card deck; the "×" field in Presets does nothing to "Numbers 1 to 10"; "Replace anyway" warns about "rank, suit" in a way that does not say what will be lost; the real fix (Count = 2) is at the bottom of a long panel. (Stumble 3 to 5.)
5. **Piece selection on the table is by exact position.** Once the layout changes (for example a new Pile appears, or a zone goes to "Each player"), the same click lands on a different piece. There is no visible selection outline that says which piece will be edited before the fields are changed. (Stumble 7.)

## What was easy

- Creating the game from Blank and getting the default table (Title, Turn, Players, You, Log, Actions, one "Draw pile" zone and a "Waiting for Player 1..." line) was quick.
- The "Numbers 1 to 10" preset gives exactly one card each for 1 to 10 once it is applied.
- The Count field in the cards panel changed the draw pile to "Draw pile (20)" and the chip to "20 cards" immediately.
- The "Shuffle Draw pile" at start was already in the default setup, so no shuffle step had to be added.
- The Board & pieces screen showed the table parts with ✓ marks and the Game things tiles clearly.

## Scripting mistakes (not app problems)

1. Max players: locator `getByRole('textbox')` timed out (the field is not a textbox); retried with a generic input locator.
2. Presets: the "Presets" button was not present on a fresh load until the piece panel was open; first script timed out.
3. "Draw pile (52)" text click timed out; retried with a mouse coordinate.
4. The "Each player" control is not a button role; first attempt timed out; retried with text.
5. The coordinate click at (505, 560) selected the draw pile, not the new pile (the layout had moved). This caused the bad state in Stumble 7. This is my misfire, but the app should not let a single click change another piece's setting with no warning.
6. First Presets value fill ("10" to "2") did not stick, so the first "Numbers 1 to 10" run used ×1 (10 cards). Fixed by setting Count = 2.
7. The top-bar undo icon has no accessible name; `getByRole('button', {name: /undo/i})` found nothing; retried with coordinates.
8. A few reruns used the saved storage state, which is expected and not an app problem.
