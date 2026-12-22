# Rules UI walkthrough 9 — "Top Card" from Blank (first-time designer)

Walked through as someone who had never seen the app and cannot code. No source or docs were read.
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw9/keep/ (01 … 42, in order).

## Outcome

**Not finished: stuck at the win rule and the play-or-draw choice.**

- Game "Top Card" was created from Blank with 2–4 players.
- Deck (52 cards), discard pile, and per-player hand are on the board.
- Start steps are set: shuffle, turn top card to discard, deal 5 to each hand.
- The Play move (suit or rank match, Any one, ends turn) is filled in.
- The Draw move exists, but it sits inside the same move as Play, not as an alternative to it. I could not find how to make it a separate "either/or" move.
- The win rule is half-built. A "When a player has no cards in Hand 2" rule exists with no steps yet. "End the game" was found in the step menu but not added.
- **Try it was never run.** No turns were played, so the solo test and the 4-tries-per-step check did not happen.

Caveats: the game is not playable as designed yet. I did not verify whether Play and Draw can be chosen freely or whether they run in sequence.

## Effort

- About 75 minutes, with the time limit reached before testing.
- Roughly 70 clicks in the app, plus about 25 wasted on my own script errors (see Scripting mistakes).
- About 40 screenshots taken and checked.

## Stumbles, in order

Format: **Doing** → **Saw** (quoted) → **Expected** → **Tries**

1. **Doing:** Clicking NEW GAME on Game designer. **Saw:** A "New game" dialog with Blank preselected, then a long list of "(copy)" games; the **Name** field and **CREATE** are below the fold. **Expected:** Name near the top. **Tries:** 2 (had to scroll inside the dialog).

2. **Doing:** Opening Board & pieces after creating the game. **Saw:** Table Parts and Game Things lists. The Blank starter already has checkmarked Title, Turn, Players, You, Log, Actions. **Expected:** A clearer hint of what to add first. **Tries:** 1. Not a problem.

3. **Doing:** Clicking Deck under Game things. **Saw:** "Draw pile (52)" added already filled with 52 suit-and-rank cards, plus "Shuffle Draw pile" already in At start. **Expected:** Empty deck to fill. **Tries:** 1. Pleasant surprise.

4. **Doing:** Clicking Pile under Game things (and once more on re-run). **Saw:** "Pile", then "Pile 2", "Pile 3", "Pile 4". Label auto-named "Pile 4" in the side panel. No warning about duplicates. **Expected:** Some prompt or a single pile. **Tries:** 1 (my script created them; app allowed silently).

5. **Doing:** Deleting extra piles. **Saw:** Toolbar "Pile 4 Seen by All Edit Count Off Delete" clipped at the canvas's right edge, so Delete is only partly visible. After delete, the selection jumps to the next pile (toast: "Delete Pile 4 · Undo"). **Expected:** A fully visible Delete and selection staying put. **Tries:** 2.

6. **Doing:** Renaming the pile to "Discard pile" and setting Start with. **Saw:** Start with options: "Nothing / all cards / top card of Draw pile". At start then auto-adds "Move the top card of Draw pile to Discard pile". **Expected:** Start with exists as a choice — fine. **Tries:** 1. Easy.

7. **Doing:** Clicking Hand under Game things. **Saw:** Hand added as "Each player", "Seen by Owner", Fan layout, with "Hand: empty" in both You and Player 2 boxes. **Expected:** One hand per player. **Tries:** 1. Easy so far.

8. **Doing:** Setting Hand Start with = "cards from Draw pile" (How many = 5). **Saw:** The piece is renamed "Hand 2 (5)" and shows five cards in You. "Hand: empty" text still appears in You and Player 2, and Player 2 shows "Hand 2: 5 cards, face down". **Expected:** One clear hand per player with its name unchanged. **Tries:** 3 (I checked the page structure to see whether there were two pieces).

9. **Doing:** Opening Rules. **Saw:** GAME START lists "Shuffle Draw pile", "Move the top card of Draw pile to Discard pile", "Deal 5 from Draw pile to each Hand 2". TURN shows "1. Play" with "Add a move". GAME END shows "Winner — whoever ends it". **Expected:** Clear. **Tries:** 1. Easy.

10. **Doing:** Clicking "1. Play" and then its inner "Add move". **Saw:** "What can players do?" with Find, Draw pile, Discard pile, Hand, Hand 2, Cards, and greyed-out "Roll — needs a die" and "Set or add — needs a value". **Expected:** Clear "play" choice. **Tries:** 1. Hand and Hand 2 both listed — which one is mine?

11. **Doing:** Choosing Hand 2 → Play. **Saw:** Submenu "Play", "Draw". Then the row "Play — Move Card to Discard pile, and 2 more steps · Only if Card h… card of Discard pile, or…" with chips "Discard pile", "Hand 2". Top bar changed to "Final score · No way to win yet". **Expected:** A plain "Play a card" line. **Tries:** 1. The row text is truncated, so I could not read the full condition from the list.

12. **Doing:** Expanding the Play row. **Saw:** Form: Piece "cards", From "Hand 2", Onto "Discard pile", "Must match top card" with **rank** and **suit** both ticked, Match "Any one / All", Always allowed "No wild card / rank / suit", "Ends turn" ticked, and an **Edit as rules** button. **Expected:** A plain "same suit OR same number" choice. "Rank" is not what a card player would call "number". **Tries:** 2 — to find out whether "Any one" means OR. I checked the options and inferred OR, but the wording doesn't say so.

13. **Doing:** Adding a second move for Draw. The turn-level "Add a move" link disappears after the first step; the "+" beside TURN opens "What can players do?". **Saw:** Choosing Draw pile → Draw added a **second row inside "1. Play"**: "Draw — Sometimes move everything from Discard pile to Draw pile, and 2 more steps". **Expected:** A second alternative move (2.) so a player picks play OR draw. **Tries:** 4 (TURN "+", Rules Add ▾ → Move, the Draw row, the top-bar Add a move — which does not appear on the Rules page).

14. **Doing:** Expanding the Draw row. **Saw:** Form: From "Draw pile", Into "Hand", When empty "Shuffle Discard pile back in", Ends turn ticked. The summary line above still says "Sometimes move everything from Discard pile to Draw pile". **Expected:** Summary matches the form. **Tries:** 1 (summary and form disagree).

15. **Doing:** Setting Draw's Into to Hand 2. **Saw:** Into options "Hand / Hand 2". A new checkbox appears: "Only if nothing can be played". **Expected:** Draw as a free choice (the task says either play or draw). The new checkbox makes draw a fallback. **Tries:** 2.

16. **Doing:** Looking for how to win. **Saw:** Winner options: "Most", "Fewest", "Points per piece", "Whoever ends it" (selected), plus "Add final score". No "first to empty hand" option. **Expected:** A way to say "first player with no cards left wins". **Tries:** 2.

17. **Doing:** Finding a real win trigger via Rules Add ▾ → When… → Hand 2 → "A player has no cards in Hand 2". **Saw:** Rule added under DURING THE GAME: "When a player has no cards in hand2 — Does nothing yet." with "Do: No steps. + Add step". The title says "hand2" while the piece is "Hand 2". **Expected:** Win rule under GAME END, or a warning that it does nothing. **Tries:** 3.

18. **Doing:** Clicking "Add step" → Game. **Saw:** "Game" submenu with "End the game" and "Write in the log". I found "End the game" only after a coordinate click (a text match hit the left navigation). **Expected:** Easy to find from "Add step". **Tries:** 3. I stopped here because of the time limit.

19. **Doing:** Top bar throughout. **Saw:** "Play · No moves yet" → "Final score · No way to win yet", and a counter that changed between "○ 3", "○ 2", "○ 1", and a red "▲ 2". Nothing says what the counts mean or what is left to do. **Expected:** A readable checklist of what is still missing. **Tries:** 2 (I could not tell what "▲ 2" referred to without clicking it, and I did not click it).

## The 5 worst problems

1. **Play-or-draw cannot be built as two alternatives.** Adding Draw through the TURN "+" or Add ▾ → Move placed it as a second step inside "1. Play". Nothing in the UI shows that these two are alternatives, and Try it was not reached to check how they behave.
2. **Draw's summary text contradicts its form.** The row reads "Sometimes move everything from Discard pile to Draw pile" but the form says From Draw pile, Into Hand 2. The added "Only if nothing can be played" checkbox and "When empty: Shuffle Discard pile back in" change the meaning of draw without explanation.
3. **Two hands that look like one.** The Hand piece appears as "Hand", then "Hand 2"; "Hand: empty" remains beside the real hand; and the "What can players do?" list shows both "Hand" and "Hand 2". I could not tell which one to pick.
4. **The win condition is hard to find and easy to get wrong.** The Winner section offers only Most / Fewest / Points per piece / Whoever ends it. The working trigger was under Add ▾ → When…, landed under DURING THE GAME, and said "Does nothing yet." It took three attempts to find "End the game".
5. **The status bar says little.** "No moves yet", "No way to win yet", and the changing counter with "▲ 2" never say what is missing. Match wording ("rank", "suit", "Any one") is also unclear for someone thinking "same number or same suit".

## What was easy

- Creating the game from Blank, with 2–4 players already set.
- Deck: a full 52-card deck with shuffle already in place.
- Pile and its "Start with: top card of Draw pile" option.
- Hand "Each player" with cards-from-deck start and a 5-card stepper.
- Rules section layout: game start steps are listed in plain sentences.
- Play form: once expanded, the dropdowns (From, Onto, Match) are readable.

## Scripting mistakes (my errors, not app problems)

- Opening the designer by direct URL landed on the sign-in page. Navigating from the home page worked, so I used that route afterward.
- Re-running scripts that clicked Pile again created Pile 2, 3, 4. I deleted the extras (see stumble 5). The app did not block duplicates, which is noted in stumble 4.
- Clicking pile text was blocked by an invisible drag frame; I clicked the frame by its aria-label instead.
- Button text matching: "EDIT" is "Edit" in the DOM, so my first exact-match selector failed.
- Matching "Game" by text hit the left navigation, so I used a coordinate click.
- I avoided "Edit as rules" and any rule-text view, as instructed.
