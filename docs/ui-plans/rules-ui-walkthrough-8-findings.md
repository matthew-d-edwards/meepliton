# Rules UI walkthrough 8 — "Suit Yourself" (first-time designer, browser only)

Walkthrough by a first-time designer who has not read the code or docs. Only the browser UI was used. No game was played or tested.

## Outcome

Not finished: stuck at the "Play a card" action in the TURN section.

- Built so far: game created from Blank (2–4 players); Draw pile (52 cards, auto-shuffled); Discard pile; Hand (each player, hidden from others); GAME START steps: shuffle, deal 5 to each Hand, move the top card of Draw pile to Discard pile.
- "Play a card" has a choice "card" from the current player's hand. Its "Only if" is still wrong: it holds two duplicate "Card's suit" rows. The correct condition ("Card has the same rank or suit as the top card of Discard pile") was found on the 4th try, but not yet added.
- Not built: the "Does" steps for Play a card (move card to Discard pile), the "Draw a card" action, the rule that passes the turn, the win condition ("Final score · No way to win yet" warning), and the solo test.
- No winner reached. No turns played. The step "try alone / switch seats" was not reached.

Caveats: the editor state was edited across many separate browser sessions, so some duplicate rows came from my own scripts re-running steps (see Scripting mistakes). Screenshots are in /tmp/claude-0/s/893675177782/scratchpad/cw8/keep/.

## Effort

- Time: about 70 minutes of effort (estimate).
- Clicks: roughly 60 deliberate clicks or typed entries in the app, plus about 20 script retries and selector fixes. Counts are rough.
- Stuck-count on one step: "how to make a card match the top of the discard pile" took 4 tries before it was found.

## Stumbles (in order)

Format: doing → saw (quoted) → expected → tries

1. **Opening the designer's new-game form.** Doing: clicked "NEW GAME" on Game designer. Saw: a "New game" list with "Blank" preselected; the Name box and "CREATE" button were below the fold at 1400x900 and I had to scroll the dialog. Expected: Name and CREATE visible without scrolling. Tries: 2.
2. **Opening my game.** Doing: clicked the game's name on its card. Saw: nothing happened. Expected: the game opens. Found "EDIT" (on the card), which opens it. Tries: 2.
3. **New game shows "Errors" and disabled PLAY.** Doing: looked at the new card. Saw: "✖ Errors" next to "2–4 players" and a greyed "PLAY". Expected: some hint of what is missing. Tries: 1 (no explanation was visible on the card).
4. **Top bar meaning.** Doing: looked for how to start. Saw: "Play · No moves yet", "Add a move", "○ 2", greyed "Save", "Try it", "Play now", "⋯". Expected: a clear next step. I could not tell what "○ 2" is or how "Try it" differs from "Play now". Tries: 1 (I skipped them).
5. **"Add ▾" on the Rules screen.** Doing: clicked "Add ▾" to look for options. Saw: no menu; a toast "Added action New action, allowed in Play. Undo with Control Z." and a new row "New action — Does nothing yet." Expected: a menu of what to add. Tries: 1. I had to Undo-style ignore it and reuse the row.
6. **Top bar button changed.** Doing: after the accidental add, looked at the top bar. Saw: "Add a move" had become "Pass after each move" and the status "Play · Turn never passes", plus a warning counter "△ 2". Expected: an explanation. Tries: 1.
7. **GAME START has no add control when empty.** Doing: looked for how to add a game-start step. Saw: under "GAME START" nothing, and no "+" (only GAME END has a "+" at that point). Expected: a visible add control for an empty section. The "+" first showed up after the deck automatically added "Shuffle Draw pile". Tries: 3.
8. **Deck added with extra steps.** Doing: clicked "Deck" in the Board & pieces palette. Saw: a 52-card "cards" piece, "AT START… Shuffle Draw pile", and the toast "Add Deck / Undo". Expected: an empty deck (I expected to set up cards). This was helpful, but I did not know it had created a start step until I came back to Rules. Tries: 1.
9. **Pile settings.** Doing: opened the new Pile. Saw: a floating bar "Seen by [All] Edit Count Off Delete" and a panel with "Starts: Start with Nothing", "Whose: Shared / Each player", "Seen by: All / Top only / None", "Counts seen by". Expected: plain labels. "Off" and "Count" in the floating bar do not say what they do. Tries: 2.
10. **Deleting an accidental piece.** Doing: removed a duplicate Pile I had created. Saw: a selection that showed "Discard pile" in the right panel, not the piece I clicked, and a toast "Delete Pile / Undo". Expected: the panel to show the piece I clicked. Tries: 2.
11. **Hand vs. current player's hand.** Doing: picked the source for a choice. Saw: the From menu lists "Hand" and also "the current player's hand", plus "Work it out ›", "a list…", "New place…". Expected: one obvious choice. I picked "the current player's hand". Tries: 1.
12. **Deal step's count control.** Doing: opened "Deal 5 from Draw pile to each Hand". Saw: a "−" "5" "+" control with an unlabeled "▾" beside it and "to each [Hand ▾]". Expected: an explanation of the ▾. Tries: 1 (I left it alone).
13. **Warning link.** Doing: clicked the top status "Play a card · Has a rule the game cannot read". Saw: a "Warnings" popover with "✖ Play a card · Has a rule the game cannot read" and a "Show" button. Expected: the reason in plain words. Tries: 1.
14. **Only-if default text.** Doing: opened "Only if". Saw: "No condition yet.", "+ Add condition", and "If not, say: You cannot do that now." Expected: it is clear what the default message is for. Tries: 1 (I kept the default).
15. **Condition menu.** Doing: clicked "+ Add condition". Saw: "This move ›", "Draw pile ›", "Discard pile ›", "Hand ›", "Players ›", "Any of a list…". Expected: the common comparison "same suit or same number as the top card" to be obvious. Not obvious. Tries: 1 (into "This move").
16. **"This move" gives fixed values.** Doing: chose "Card's suit is…". Saw: "clubs / diamonds / hearts / spades" chips with "clubs" pre-selected and a "▾" beside them. Expected: a way to compare to the discard pile. The ▾ offered only "Card's suit" (which compares the card with itself, summarised as "Card's suit is Card's suit") and "a particular one". Tries: 2.
17. **Comparison search.** Doing: typed "discard" into the "Second thing to compare" search. Saw: "Nothing found". Expected: the discard pile's top card. Tries: 3.
18. **Found it.** Doing: "+ or another" → "Discard pile ›". Saw: "Card has the same rank or suit as the top card of Discard pile" (also "same rank" and "same suit" versions). Expected: it would have been under the first condition menu, not hidden in "or another". Tries: 4.
19. **Duplicate rows and icon-only removal.** Doing: tried to remove a duplicate condition. Saw: the remove control is an icon "×" with no text or label. Expected: a labelled "Remove" like the choice has. My earlier runs had added duplicate rows, which were hard to find. Tries: 3 (not resolved before stopping).

## The 5 worst problems

1. **The obvious way to compare with the discard pile does not exist.** Under "Card's suit is…" the only choices are fixed suits or a self-comparison ("Card's suit is Card's suit"), and searching "discard" finds nothing. The right condition is only under "+ or another" → "Discard pile ›". A first-time designer would not find it.
2. **Controls act without warning or without showing options.** "Add ▾" on Rules adds "New action" immediately, with no menu. The top bar button quietly changes from "Add a move" to "Pass after each move". The user must undo or work around it.
3. **An empty GAME START section has no visible add control.** The first step appeared only because the deck added a "Shuffle" step by itself. A designer who starts from Blank has no obvious way to begin game setup.
4. **Warnings are vague and unexplained.** "Has a rule the game cannot read", "Errors" on the game card, and a warning count (△ 2, △ 3) with no reason next to each item. The only detail is behind "Show" or "Details".
5. **Unlabeled icon controls and duplicate rows.** The remove "×" for a condition has no text or label, duplicates pile up easily, and the summary reads "Card's suit is Card's suit", so mistakes are hard to spot and fix. Also the new-game Create button sits below the fold at 1400x900.

## What was easy

- Creating the game: "NEW GAME" → Blank preselected → Name → CREATE. Name, min and max players (2 and 4) were filled in already.
- Deck: adding it created a 52-card deck and a shuffle step with no extra work.
- Hand: "Each player" and "Owner" for "Seen by" made the hidden hand easy to set up.
- Deal: "Deal 5 from Draw pile to each Hand" was pre-filled with 5.
- Move: "Move the top card of Draw pile to Discard pile" was a clear single sentence with two dropdowns.
- The plain-English sentence under each rule header (for example "Only if Card's suit is 'clubs'") made it easy to check what a rule says.
- "Needs a choice" under From told me exactly what was missing.

## Scripting mistakes

These were my script's faults, not app problems. Each was retried.

- Used the wrong role for "DESIGN A GAME" and "EDIT" (they are not buttons). Fixed by matching text.
- A `.last()` selector on the card grid matched the wrong element. Fixed by using the first card (the newest game).
- "Choose" matched a hidden "Choose a picture" file input. Fixed by matching the exact button text.
- Each script re-ran a step that had already been saved, so pieces were added twice (a second Pile) and condition rows were duplicated (two "Card's suit is clubs" rows, then a repeated "Card's suit is Card's suit"). I deleted the extra Pile; the duplicate conditions were still there at the end.
- Re-running the walkthrough script reopened the Rules screen with the action collapsed each time, so every script had to expand "Play a card" first.
- Clicking the dropdown chevron with `.last()` hit a scrim from an open popover, so the click failed and the state was partly changed.
- I did not open or copy any other game; the only game I opened was "Suit Yourself".
