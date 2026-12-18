# Rules UI walkthrough: findings for a first-time designer

## What this is

A cold walkthrough of the Workshop rules screens, done on 2026-12-18 as a non-programmer would do it, UI only. The goal was to build a small card game, "High Card", from a blank game.

The from-scratch build got partway. A game was created and a deck was added, but the deck is not 1 to 10 and has a stray header card. One move with one pick and one "Move" step exists. Hands, dealing, drawing, discarding, the deck-empty end, and "highest total wins" were not built. The walkthrough stopped at about step 23 of 25, where the next needed control (a Hand piece, then "Pile empty") either did nothing visible or was missing.

## Top problems

Ranked by how badly they block a designer.

1. **"Blank" is not blank.** A new game arrives with a pre-written description, a pre-made move, starter piles, and a scoring rule the designer did not choose.
   - Where: New game dialog → Blank; Game tab → Description; Rules → Play → "Score a point"; Board & pieces → the "card" pile and "tokens" box.
   - Designer sees: "A blank game to start from: take turns scoring points, first to 5 wins." Move: "Score a point / Add 1 to your score, and 1 more step."
   - Why it makes no sense: the designer cannot tell which parts they made. Every later dropdown is mixed with things the app added.
   - A designer would expect a blank game to have nothing in it.
   - Screenshots: [01-game-tab-prefilled.png](rules-ui-walkthrough/01-game-tab-prefilled.png), [02-board-starter-pieces.png](rules-ui-walkthrough/02-board-starter-pieces.png), [07-rules-prefilled-move.png](rules-ui-walkthrough/07-rules-prefilled-move.png)

2. **No way to make a deck of 1 to 10.** "Add Deck" creates a 52-card standard deck with suit and rank columns.
   - Where: Board & pieces → GAME THINGS → Deck → piece sheet → Presets ▾.
   - Designer sees: "Standard 52-card deck", "24-card deck (9 to A)", "Dominoes, double six", "Dice ×10", "Tokens ×10". Draw pile shows "(52)".
   - Why it makes no sense: none of the presets gives the numbers 1 to 10, and the designer's own game needs exactly that. Editing 52 rows by hand is the only other route.
   - A designer would expect to type the values they want, or pick a count and a value range.
   - Screenshots: [03-deck-52-cards.png](rules-ui-walkthrough/03-deck-52-cards.png), [05-deck-presets.png](rules-ui-walkthrough/05-deck-presets.png)

3. **The paste dialog leaves a stray header card.** I pasted "value" then 1 to 10 into "Paste from a spreadsheet" with the header box ticked. The header line became a card, and the deck had 11 cards.
   - Where: piece sheet → paste icon → Paste from a spreadsheet dialog.
   - Designer sees: "Cells", "First row is the column names", "Replace rows", "Add rows", "11 rows × 1 columns".
   - Why it makes no sense: the header box did not reliably control the result in my test. The paste also replaced the rank and suit columns with a single "value" column without saying so.
   - A designer would expect the header line to be dropped, and the result to match the preview.
   - Screenshot: [06-paste-result-11-cards.png](rules-ui-walkthrough/06-paste-result-11-cards.png)

4. **Saving is unclear, and "Save and play" opens a room.** The only save button is "Save and play". A deck added without saving vanished on reload. Ctrl+S saves, but nothing on screen says so.
   - Where: editor header.
   - Designer sees: "✓ Saved" then "● Unsaved", a "↻" icon, and "Save and play".
   - Why it makes no sense: a designer who wants to save is sent to a waiting room with a join code.
   - A designer would expect a plain Save button and an autosave indicator.
   - Screenshot: [04-save-and-play-opens-room.png](rules-ui-walkthrough/04-save-and-play-opens-room.png)

5. **"Choices come from" does not list the designer's own deck.** The choice list offers "Table" and "Draw pile". The deck I named "cards" never appears. "Draw pile" is the starting place, not the piece.
   - Where: Rules → Play → New action → Add a pick → "Choices come from".
   - Designer sees: "Choose where the choices come from", "Table", "Draw pile", "A short list I type in (numbers or words)", "Something else, written as a rule".
   - Why it makes no sense: the menu says "where", but the designer thinks in pieces they named. The link between the named deck and the "Draw pile" place is not shown.
   - A designer would expect to pick the deck they made, by its name.
   - Screenshot: [09-move-sentence.png](rules-ui-walkthrough/09-move-sentence.png)

6. **Move sentence dropdowns use words the designer never made.** The move reads "Move [the chosen choice ▾] to [Draw pile ▾]". The first menu lists "This rule", "Pieces", "the top piece of…", "the bottom piece of…", "Other…". The second lists "The game: Table, Draw pile" and "Places: the place that holds…".
   - Where: Rules → move → Does → step sentence.
   - Designer sees: the listed text above, exactly.
   - Why it makes no sense: "the chosen choice" refers to the pick, but nothing says so. The destination menu does not list the designer's deck. "the place that holds…" is unfinished.
   - A designer would expect a menu of the things they named.
   - Screenshots: [09-move-sentence.png](rules-ui-walkthrough/09-move-sentence.png), [10-destination-menu.png](rules-ui-walkthrough/10-destination-menu.png)

7. **Game end options are not tied to anything on screen, and clicks show no change.** "Ends when" and "Winner" are shown with no link to a value. "Whoever ends it" is already selected. Clicking "Pile empty" and then "Most" produced no visible selection change.
   - Where: Rules → Game end and scoring.
   - Designer sees: "Pile empty", "Hand empty" (greyed: "Needs a hand Add hand"), "Reaches a number", "After some turns", "Most", "Fewest", "Points per piece" (greyed), "Whoever ends it", "Add final score".
   - Why it makes no sense: the designer cannot see what "Most" counts, and a click that should select something looks like it did nothing. I did not find out whether this is a bug or a missing step.
   - A designer would expect the selected option to show, and to be told what it counts.
   - Screenshots: [12-game-end.png](rules-ui-walkthrough/12-game-end.png), [13-most-no-visible-change.png](rules-ui-walkthrough/13-most-no-visible-change.png)

8. **Operand menus mix "This rule", "The game", "More", and "A value".** In a loaded game, the "Allowed if" condition shows "the chosen card's suit ▾ | is ▾ | Suit to match ▾". The name "Suit to match" is listed under "The game", but I did not find where it is defined on the Board & pieces screen.
   - Where: Rules → Play (Crazy Eights copy) → Allowed if.
   - Designer sees: "A value", "a particular one", "words with values in them", "This rule", "The game", "Suit to match", "More", "Other…".
   - Why it makes no sense: "words with values in them" reads like translated code. The grouping is not explained, and the board shows "Suit to match: ♥" with no matching control.
   - A designer would expect to find each named value where it was made.
   - Screenshot: [15-allowed-if-dropdown.png](rules-ui-walkthrough/15-allowed-if-dropdown.png)

9. **The same setting appears in two places with unlabelled dropdowns.** "How a turn ends" is on Turn comfort, and "How a turn ends here" is repeated in each move's Rules section. Several dropdowns in a pick have no label at all, for example "None / Double click or double tap / Long press" and "Automatically / The player presses End turn / End turn any time".
   - Where: Rules → Turn comfort; Rules → move → Rules; Rules → New action → Picks.
   - Designer sees: the option text above, with no label next to it.
   - Why it makes no sense: the designer cannot tell which setting applies, or whether the two places are the same.
   - A designer would expect one setting with one label.
   - Screenshot: [14-crazy-eights-play-move.png](rules-ui-walkthrough/14-crazy-eights-play-move.png)

10. **The "Add a step" menu has no card, deal, or draw step.** It has nine groups. Inside "Move pieces…" there are only "Move to a place" and "Shuffle a place". Dealing three cards into a hand and drawing one card are not offered as steps. The Move step can express a draw, but I did not test that.
    - Where: Rules → move → Does → + Add step.
    - Designer sees: "Move pieces…", "Change a value…", "Pass the turn to the next player", "Do something only if…", "Do one thing if…, otherwise another", "Repeat…", "Dice and notes…", "Game and stages…", "Ask a question…".
    - Why it makes no sense: the first thing a card-game designer does is deal and draw, and the menu does not name either.
    - A designer would expect "deal" and "draw" to be named as the designer thinks of them.
    - Screenshot: [08-add-step-menu.png](rules-ui-walkthrough/08-add-step-menu.png)

## Step-by-step log (Part A)

Verdicts: clear, unclear, or stuck. Each row is one step. "Offered" lists what the screen showed.

| Step | Goal | What the screen offered | Verdict |
|---|---|---|---|
| 1 | Start a blank game | Designer list → NEW GAME → dialog: list of starting points, Blank selected, Name, CREATE | Clear |
| 2 | Name the game and see the setup | Game tab: Card game / Board game / Dice game / Start empty / Skip. Name "High Card", min 2, max 4, a pre-written description, Teams tabs | Unclear (pre-written description) |
| 3 | Find where pieces go | Board & pieces: table parts and game things. The board already has a "card" pile, "Table (3)", a "tokens" box, and "Score: 0" panels | Unclear |
| 4 | Make a deck of 1 to 10 | Click Deck: a 52-card "Draw pile (52)" and a piece panel named "cards" | Unclear |
| 5 | Set the card values | Piece sheet → Presets ▾: five presets, none 1 to 10 | Stuck |
| 6 | Save | "Save and play" saves and opens a waiting room. Ctrl+S saves without a message. An unsaved deck was lost on reload | Unclear |
| 7 | Replace 52 rows with 1 to 10 | Paste dialog. Result: 11 cards including a stray "value" card; rank and suit columns replaced | Stuck (no clean 10-card deck) |
| 8 | Find the rules | Rules tab: "Game start setup", the "1 Play" stage, Who and Clock segments, a pre-made move "Score a point", Add move, Mechanic, Game end and scoring, Turn comfort | Unclear |
| 9 | Add a move | Add move → "New action": Button text, Picks ("None: just a button", Add a pick), Add "allowed if", Does ("No steps." + Add step), Feel, Fine-tune. I did not use Fine-tune | Clear |
| 10 | Add a card choice | Add a pick → "choice": "What does the player give?" (One thing / Several things / Things in an order / A number / Amounts / Some text), "Choices come from" | Unclear |
| 11 | Pick the deck to choose from | "Choices come from": Table, Draw pile. My deck "cards" is not listed | Unclear |
| 12 | Add an action step | + Add step → nine entries (see Every dropdown seen) | Unclear (no deal or draw) |
| 13 | Move a card | Move pieces… → "Move to a place" / "Shuffle a place" | Clear |
| 14 | Set what moves and where | Sentence: "Move [the chosen choice ▾] to [Draw pile ▾]" | Unclear |
| 15 | Check "the chosen choice" | Menu: This rule / Pieces / the top piece of… / the bottom piece of… / Other… | Unclear |
| 16 | Check the destination | Menu: The game (Table, Draw pile) / Places (the place that holds…, Other…) | Unclear |
| 17 | Score a point | Change a value… → Add to a value / Take away from a value / Set a value | Clear |
| 18 | Set the amount and target | "Add [− 1 + ⋯] to [your score ▾]". "your score" is built in; I did not open "⋯" | Clear (⋯ unexplained) |
| 19 | End the game from a move | Game and stages… → End the game / Go to another stage | Clear |
| 20 | Set when the game ends | Game end and scoring → Ends when (Pile empty, Hand empty, Reaches a number, After some turns), Winner (Most, Fewest, Points per piece, Whoever ends it) | Unclear |
| 21 | Choose "Pile empty" and "Most" | Clicks ran; no visible selection change on screen | Stuck |
| 22 | Check turn settings | Turn comfort: Players can take moves back (No / One step / The whole turn), How a turn ends, Ask "are you sure?" before | Clear (labels) |
| 23 | Deal, draw, discard, end on empty deck, highest wins | Not reached. No Hand piece added; "Hand empty" is greyed out with "Needs a hand Add hand" | Stuck |

## Every dropdown seen

Yes or no columns: "Meaning clear?" means a designer can tell what the option means. "Source visible?" means the screen shows where the option came from (a thing the designer made, a built-in, or named as typed). "Outcome predictable?" means the designer can tell what will happen if it is picked.

| Screen | Control label | Options exactly as shown | Meaning clear? | Source visible? | Outcome predictable? |
|---|---|---|---|---|---|
| New game dialog | Starting point (radio) | Blank; Pig: Coin Rush (copy); Tidepools (copy); Snakes and Ladders (copy); Ridge Lines (copy); Reversi (copy); Pig (copy); Pig, Your Way (copy); Night Market (copy); Magpie (copy); Lemonade Row (copy); Honeycomb Hollow (copy); Hedgerows (copy); Four in a Row (copy); Fenlight (copy); Euchre (copy); Dominoes (copy); Cut-and-Carry (copy); Crazy Eights (copy); Checkers (copy); Brownout (copy) | No ("Blank" is not blank) | Partly (copies only) | Partly |
| Game tab | Type (buttons) | Card game; Board game; Dice game; Start empty; Skip | Yes | No | Unclear |
| Game tab | Teams (tabs) | No teams; By seat (1, 3 vs 2, 4) | Yes | Yes | Yes |
| Piece sheet (deck) | Shows (chips) | suit; rank | Yes | Yes | Yes |
| Piece sheet (deck) | Colour | — ; suit; rank | Unclear | No | Unclear |
| Piece sheet (deck) | Colour per suit (selects) | plain; red; dark; blue; green; gold; gray (per suit and "else") | Yes | Yes | Yes |
| Piece sheet (deck) | Presets ▾ | Standard 52-card deck; 24-card deck (9 to A); Dominoes, double six; Dice ×10; Tokens ×10. Plus a "× 10" count field | No (no 1 to 10 option) | Yes | Yes |
| Piece sheet (deck) | Starts in (select) | Table; Draw pile | Yes | Yes | Yes |
| Piece sheet (deck) | Per player (checkbox) | on / off | Yes | Yes | Yes |
| Piece sheet (deck) | Powers ? → Add a power | Costs 1 less; Worth 2 points at the end; When played, draw a card (not yet); Earn 1 when another player acts; Others may not do an action; Something else, in my own words | Unclear ("not yet") | No | Unclear |
| Piece sheet (deck) | SEEN | Hidden from others; Off; Only its owner can see it once it moves | Unclear ("SEEN" label) | No | Yes |
| Piece sheet (deck) | VALUES → Add | Choose...; One of some choices; Yes or no; A number with limits; Text; A player; A piece | Yes | No | Yes |
| Paste dialog | First row is the column names (checkbox) | tick / untick | Yes | No | No (stray header card) |
| Paste dialog | Action buttons | Replace rows; Add rows; Cancel | Yes | No | Unclear (Replace removed columns) |
| Editor header | More menu | History…; Find or do anything (Ctrl K); Make an add-on…; View or edit the JSON… (not used); Switch to the dark theme; Classic view; Keyboard shortcuts; Account settings | Yes | Yes | Yes |
| Rules → Play | Who (segments) | One at a time; Everyone, any order; Everyone secretly | Yes | Yes | Yes |
| Rules → Play | Clock (segments) | Off; 15 s; 30 s; 1 min; 2 min | Yes | Yes | Yes |
| Rules → New action → Picks | Double-click (unlabelled select) | None; Double click or double tap; Long press | Yes | No (no label) | Unclear |
| Rules → New action → Picks | Pick "What does the player give?" | One thing; Several things; Things in an order; A number; Amounts; Some text | Unclear ("Amounts") | No | Unclear |
| Rules → pick | Choices come from | Choose where the choices come from; Table; Draw pile; A short list I type in (numbers or words); Something else, written as a rule | No | No (my deck not listed) | Unclear |
| Rules → New action → Does | + Add step (menu) | Move pieces…; Change a value…; Pass the turn to the next player; Do something only if…; Do one thing if…, otherwise another; Repeat…; Dice and notes…; Game and stages…; Ask a question… | Unclear (no deal or draw) | No | Unclear |
| Add step → Move pieces… | (submenu) | Move to a place; Shuffle a place | Yes | Yes | Yes |
| Add step → Change a value… | (submenu) | Add to a value; Take away from a value; Set a value | Yes | Yes | Yes |
| Add step → Game and stages… | (submenu) | End the game; Go to another stage | Yes | Yes | Yes |
| Move step sentence | the chosen choice ▾ (listbox) | This rule: the chosen choice; Pieces: the top piece of…; the bottom piece of…; Other… | No | No | Unclear |
| Move step sentence | Destination ▾ (listbox) | The game: Table; Draw pile. Places: the place that holds…; Other… | No (my deck not listed) | No | Unclear |
| Change a value step | Amount (− 1 + ⋯) | number; ⋯ not opened | Yes | n/a | Yes |
| Change a value step | to [your score ▾] | not opened in the High Card game (its options were not captured) | Yes | Partly | Yes |
| Game end and scoring | Ends when | Pile empty; Hand empty (needs a hand); Reaches a number; After some turns | Unclear | No | Unclear (no click result seen) |
| Game end and scoring | Winner | Most; Fewest; Points per piece (needs a hand); Whoever ends it (selected by default) | No (what "Most" counts) | No | Unclear |
| Game end and scoring | Rules that end the game | None; Add final score | Yes | Yes | Unclear |
| Turn comfort | Players can take moves back | No; One step; The whole turn | Yes | Yes | Yes |
| Turn comfort | How a turn ends (select) | Automatically; The player presses End turn; End turn any time | Unclear ("Automatically") | Partly | Unclear |
| Turn comfort | Ask "are you sure?" before (select) | Nothing; Moves that end my turn or the game | Yes | Yes | Yes |
| Crazy Eights copy → Play move → Allowed if | Left operand ▾ | the chosen card's rank; the chosen card's suit (This rule); the chosen card; you; the current player; your hand; the current player's hand; The game: Suit to match; the next player; the previous player; the first of all players; a random player; Other… | No | Partly | Unclear |
| Crazy Eights copy → Allowed if | Operator (select) | is; is not | Yes | Yes | Yes |
| Crazy Eights copy → Allowed if | Right operand ▾ | A value: a particular one; words with values in them. This rule: the chosen card's rank; the chosen card's suit. The game: Suit to match. More: the rank of the top piece of Draw pile; the suit of the top piece of Draw pile; the rank of the top piece of Discard pile; the suit of the top piece of Discard pile; the rank of the top piece of your hand; the suit of the top piece of your hand; the rank of the top piece of the current player's hand; Other… | No | Partly | Unclear |
| Crazy Eights copy → Play move → Move step | Onto (select) | Onto Draw pile; Onto Discard pile | Yes | Yes | Yes |

## Loaded-game observations (Part B)

I copied "Crazy Eights" (as "Crazy Eights review copy") from the New game dialog, then opened its Rules.

- **Summaries hide content.** "Move the chosen card to Discard pile, and 3 more steps" hides three steps. "Write “… has nothing to play or draw…” in the game log, and 1 more step" puts an ellipsis inside a quote. Both read like a code dump.
- **"worked out by hand" appears as a value name.** The Play move's condition reads "Only if the chosen card's suit is Suit to match or worked out by hand". A designer would read this as an unfinished sentence. (The text comes from a fallback for long expressions.)
- **Same idea, two names.** "How a turn ends" (Turn comfort) and "How a turn ends here" (inside each move) are the same setting. "Ask 'are you sure?' before" and "Moves that end my turn or the game" appear in both places too.
- **Menu words that do not match the board.** The board shows "Suit to match: ♥" in the turn box. The Allowed-if menu lists "Suit to match" under "The game". The Board & pieces palette does not show a separate control for it. A designer cannot tell where the value is defined.
- **"Allowed if" builds a sentence from dropdowns.** It reads "the chosen card's suit ▾ | is ▾ | Suit to match ▾ | or another | or | the chosen card's rank ▾ | is ▾ | the rank of the top piece of Discard pile ▾". Each dropdown is a separate choice, and the sentence is only readable once all of them are set.
- **"Play" appears as a stage and as a move.** The stage named "Play" holds moves named "Play" and "Play an 8". Nothing on screen shows how the stage name and the button names relate.

Screenshots: [14-crazy-eights-play-move.png](rules-ui-walkthrough/14-crazy-eights-play-move.png), [15-allowed-if-dropdown.png](rules-ui-walkthrough/15-allowed-if-dropdown.png).

## Where the menus are built (Part C)

Read-only pointers, by file under `apps/frontend/src/platform/designer/workshop/` unless stated.

1. **Choices come from / pick source menu:** `PickFrom.tsx` lines 73 to 78 (Choose where the choices come from, Table, Draw pile, A short list I type in, Something else, written as a rule). Same option text also in `PickParts.tsx` lines 59 to 60 and 126.
2. **Add step menu and its submenus:** `sentence/defaults.ts`. Move to a place (line 90), Add to a value (line 95), Pass the turn to the next player (line 101), End the game (line 117), Go to another stage (line 118), Ask a question (line 120). Groups and their labels are in the same file.
3. **Operand menus (the chosen card's suit, Suit to match, the rank of the top piece of…):** `sentence/slotTypes.ts` around lines 430 to 443 (group labels "A value", "This rule", "The game", "More", "Pieces", "Places"). `sentence/env.ts` around line 488 builds "the top piece of". `sentence/words.ts` line 15 defines "worked out by hand" and line 533 builds the "last" phrase.
4. **Game end options (Pile empty, Hand empty, Reaches a number, Points per piece, Whoever ends it):** `blocks/mech/end.ts` lines 26, 38 and 56; `blocks/mech/winner.ts` line 84; `blocks/mech/points.ts` line 9; `blocks/GameEnd.tsx` line 106 (Whoever ends it).
5. **Deck presets and paste dialog:** `sheet/presets.ts` line 13 (Standard 52-card deck and the other presets); `sheet/SheetBits.tsx` line 86 (Paste from a spreadsheet dialog); `sheet/PieceSheet.tsx` line 208 (paste button) and line 232 ("Starts in").

Also worth a look:
- Turn comfort options: `comfort.ts` line 17 (The player presses End turn); `ComfortCard.tsx` line 64.
- Starting templates and the blank description: `recipes.ts` line 299 (Start empty). The "A blank game to start from" text is in `src/Meepliton.Api/Services/Designer/DesignerTemplates.cs`.
- Powers menu: `PowerCards.tsx` lines 41 and 73.
- Value types: `tabs/PropertyDecl.tsx` line 16 (One of some choices), `commands.ts` line 396.

## What I could not check

- **Not reached:** dealing three cards to hands (no Hand piece was added), the draw and discard steps, the deck-empty end, and "highest total wins". The game was not finished.
- **Not opened:** the "Other…" entries, the "⋯" amount button, the Add menu in Board & pieces, the Rules "Add ▾" menu, the Desktop/Phone and View controls, and the "Feel" and "Fine-tune" sections. Fine-tune and the JSON tab were avoided on purpose.
- **Unconfirmed:** whether "Pile empty" and "Most" are broken, or whether they need a second step I did not find. The screenshots show no change, but I did not check the saved data.
- **Unconfirmed:** the paste dialog's header checkbox. It did not behave the same way on each of my clicks, so I could not say exactly when it applies.
- **Unconfirmed:** the "card" pile on the starter board later showed as "token". I did not check why.
- **Side effects in the test account (bob@dev.local):**
  - A game "High Card" (id c266ec5b-7d65-4f10-9a8e-1fbce134962b) with two decks ("cards" with the stray header card, and "cards2" with 52 cards), five or six extra "New action" moves from repeated test runs, and extra Add-step rows.
  - A copy "Crazy Eights review copy" (id 6b311f1e-04e3-41c1-a1a3-641e44890d7d).
  - A waiting room with code VAGXVW, created by "Save and play".
  - Neither game was deleted. Both can be deleted from the designer list.
- **Console error:** a SignalR "connection was stopped during negotiation" error appeared after "Save and play". I did not find its cause.
- **Scripts:** a few of my first scripts failed on selectors and were re-run. The results reported above are from the re-runs.
- **Screenshots:** 15 are copied into `docs/ui-plans/rules-ui-walkthrough/` (the limit). Others I took but did not copy: the Crazy Eights board, the Turn comfort view, the More menu, and the first pick and chosen-choice menus. Their on-screen text is quoted above.
- No commits or pushes were made. No product code was changed.
