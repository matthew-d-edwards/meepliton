# Rules UI walkthrough 7 — first-time builder findings ("Match Up")

Walkthrough by a first-time user (no code or docs read) building "Match Up" from Blank in the Workshop, driven through the browser only.

## Outcome

**Stuck. Did not finish.** The game never became playable, so I did not reach the Rules tab, did not write any move, and did not play a turn or see a winner.

Where I got stuck:
- Board & pieces: deck, discard pile and hand were added, but the hand deal went wrong (see stumbles 6–9). After deleting the hand, the editor showed **"Showing the last working version. Your game has 2 problems to fix before the table can update."** The problems list reads: "cards · Starts in "hand", which no longer exists", "Play · No moves yet", "Final score · No way to win yet".
- I could not get back to a clean "Start with" setting on the hand, and I did not find a way to deal exactly 5 cards to each player.

Approximate effort: roughly an hour of browser time. Approximate clicks: about 60 UI clicks in total, including about 8 that were my own mis-aimed selectors.

Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw7/keep/`

## Ordered stumbles

Each one lists what I was doing, the on-screen text quoted exactly, what I expected, and how many tries it took.

1. **Finding the way in.** Lobby button "DESIGN A GAME" → designer page. Two "NEW GAME" buttons (header and in "My games" empty card). Expected one clear "create" path. Tries: 1. Minor: the list below is full of example cards, each with "VIEW / PLAY / MAKE AN ADD-ON OF X / MAKE A COPY", so the eye has to skip past many buttons to find the create control.
2. **Choosing the template.** Dialog "New game" with a radio list "Blank, Hedgerows (copy), Brownout (copy) …", then a Name field and "CANCEL / CREATE". "Blank" was preselected. Easy. Tries: 1.
3. **Game settings.** "Game" tab: Name, Min players 2, Max players 4 (preset), Teams "No teams / By seat (1, 3 vs 2, 4)". Easy, and the numbers matched the brief. Tries: 1.
4. **Board & pieces: adding a deck.** Palette "GAME THINGS → Deck" added "Draw pile (52)" with the card faces already set up, and a toast "Add Deck / Undo". Easy and clear. But a banner "1 problem found" appeared at the same time and I did not learn what it meant. Tries: 1.
5. **Adding a hand: duplicates.** Clicking palette "Hand" once showed "Add Hand / Undo" and one hand under "You (Player 1)" and "Player 2" ("Hand: empty"). The palette button and the widget look the same name, so it is easy to think the palette button is for selecting. My own second click on the palette "Hand" added "Hand 2" to each seat, and the duplicates were saved. Tries: 2 (the second was my mistake; the app gave no warning that a second hand was being added).
6. **Selecting a hand on the board.** I tried clicking the text "Hand 2: empty" on the board. Playwright reported that a transparent "You, column 1, row 3, 16 by 7" frame intercepts the pointer, so the click lands on the "You" block, not on the hand. A person would see this as "I clicked the hand and it selected the whole player area." Tries: 3 (including one force-click).
7. **Finding a specific hand.** Clicking the "You" area opened a small toolbar: "You | Edit | Hand | Hand 2 | Hand 3 | Delete". This was the only clear way I found to pick a particular hand. The toolbar's "Delete" is next to "Edit" with no label showing what it deletes. I did not test it, to avoid deleting the wrong thing. Tries: 3.
8. **Deleting a hand.** The delete button is at the bottom of the right panel. It is not visible until I scrolled the panel down, and the page gives no hint to scroll. Once confirmed, "Delete Hand? / Used by: cards" was clear. Tries: 4.
9. **"Start with" set to "cards" (main failure).** In the hand's panel, "Start with" is a dropdown with "Nothing" and "cards". I picked "cards" hoping it would deal a few cards. It moved **all 52 cards** into the hand: "Hand (52)" for the first player, "Hand (52)" for the second, and "Draw pile: empty". There is no number field, so I could not choose "5". Toast: "Set it up with a piece / Undo". Expected: a choice of how many cards to deal. Tries: 2.
10. **Trying to undo it.** The change was saved straight away ("✓ Saved"). The toast's "Undo" was gone after a page reload, and the top undo arrow reads "Undo (nothing to undo)" after reload. Going back to "Nothing" was impossible: after the deal, the "Start with" dropdown is disabled and offers only "cards". Tries: 4.
11. **Deleting the 52-card hand.** The "Delete Hand?" dialog was clear, but after I confirmed, the top banner changed to "▲ Showing the last working version. Your game has 2 problems to fix before the table can update. See problems" and the board still showed "Hand (52)" for both players. I could not tell whether the deletion had happened. Tries: 2.
12. **"See problems".** The panel lists "✖ cards · Starts in "hand", which no longer exists", "○ Play · No moves yet" (buttons "Show", "Add a move") and "○ Final score · No way to win yet". These messages are the most useful text I saw, but they appeared only after I had broken things. Tries: 1.
13. **Not reached.** Rules tab, writing the "Play" move, discarding a card, drawing from the deck, turn order, win condition, and "Try it" to play. These are the parts the walkthrough was about, and I could not get past stumble 12.

## The 5 worst problems

1. **A dealing choice that can't express the rule.** "Start with" offers only "Nothing" and "cards", and "cards" means the whole deck. A first-time designer cannot say "deal 5 cards to each player" here.
2. **No way back from a mistake.** Changes save at once, undo does not survive a reload, and once "Start with" holds cards the dropdown is locked. A new designer cannot recover without deleting pieces.
3. **Clicks on the board land on the wrong thing.** A transparent player frame sits over hand contents, so clicking a hand selects the "You" block instead of the hand. Picking a specific hand depends on an unlabelled toolbar.
4. **Same name for palette button and placed piece.** "Hand" in the palette adds a new hand each time it is clicked, and "Hand" on the board is a different thing. Repeated clicks silently create duplicates.
5. **Warnings appear without context.** "1 problem found" at the start, and then "Showing the last working version…", give no pointer to what went wrong. The useful detail only shows after clicking "See problems", and the board stays out of date until the problems are fixed.

## What felt easy

- Creating a game from Blank, with sensible player counts (2–4) already filled in.
- Adding a Deck gave a full 52-card deck with suits and ranks already set, and the draw pile count shows straight away.
- The hand's "Whose / Seen by / Layout" choices (Shared / Each player; All / Owner / Top only / None; Pile / Row / Fan) read clearly, and "Fan" shows face cards in a row.
- The "Delete Hand? Used by: cards" confirmation says what depends on the piece.
- The "See problems" list is written in plain words, and each item has "Show".
- The board preview with "Player 1's turn", "Waiting for Player 1…" and "Game log (0)" makes it easy to see what a player will see.
