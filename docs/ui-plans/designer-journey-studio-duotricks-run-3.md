# Walkthrough: "Duo Tricks" from empty

- Tester: first-time game designer, cannot code. Driven by a headless Chromium script (Playwright), 1400x900.
- Account: rick@dev.local
- Game id: `71577df8-674b-4476-ba17-1862c34bb649` (name "Duo Tricks 3", 4 players)
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw87/keep/` (numbered, 01 to 86). Scripts in `/tmp/claude-0/s/893675177782/scratchpad/cw87/`.

## Outcome

Not finished: stuck at the must-follow-suit rule (Play stage, the `play` method on Card) after 4 tries.

Caveats:
- Built so far: the 4-player partners teams, the 24 cards (sun/moon/star x 1 to 8, with a `Kind` word list and a `rank` number), places Deck / Table / Hand (one per player) / Discard, the deal (shuffle, then 6 cards to each player, checked in Try it: Hand 6 each, Deck emptied), a game property `led`, and a `play` method that moves a card from Hand (no lines yet).
- Not built: must-follow suit, moving the played card to Table, trick winner, leading the next trick, team points, and game end. Nothing was played through in Try it, so no winning team was reached.
- No rule was dropped or changed. I stopped at the stuck step, as the brief says.
- A stray empty `If` line (testing "Cards in Table", no action) is still on the `play` method, and the `led` property is set to "sun" by default. The game is left in that partial state.

## Effort

- Script runs: about 90 (each run opens a fresh browser, so every run re-logs in).
- Clicks/actions that were real design work: about 60.
- Scripting mistakes: about 25 of the runs (see the last section).
- Time: not measured; I can't give a reliable figure. Roughly an hour and a half of wall time, mostly waiting for page loads and re-finding controls.

## Stumbles, in order

1. Lobby: clicked `DESIGN A GAME` (the link text is uppercase in the DOM; a case-sensitive text match failed). Saw "Game designer", a `NEW GAME` button. Expected a clear "new game" path, and it was there. OK.
2. New game dialog: "New game", `Name`, `Players 2 — 4`. Set 4 and 4, then CREATE. Saw the editor with "Saved". OK.
3. Team setup: `no teams` dropdown, chose "partners sit opposite". Try it then listed Team A (Player 1, Player 3) and Team B (Player 2, Player 4). Easy.
4. `+ Piece kind`: created a piece named "Piece" with the red error "Piece has no starting place — choose one under Piece". Expected a clear "start here" prompt. Saw an error, not a prompt. Tries: 1. I ran the add twice by accident, so a second piece kind was created, renamed "Card", and the first "Piece" was deleted later (it showed "Deleted Piece" with Undo/OK).
5. `+ Place`: "Place" appears with "Who has one: everyone shares one / each player has their own", a list of nine "Spaces" radios ("none (a pile)" is default), "Starts with: nothing". For Hand, choosing "each player has their own" silently switched Spaces to "none (a hand)". Good, but the switch was not explained.
6. Card starts: `Starts in` select ("choose a place") then "Deck". Then "or comes in kinds: apple, bread, …" with `×` count and `Make pieces`. Typing "sun, moon, star" and 8 gave "24 pieces" with a Kind column "a word from a list (3)". Easy and clear.
7. Rank: "New property of each Card", Type `number`, Value "typed for each piece". That made 24 blank cells ("24 blank") and a "from / to" range on the property. I filled the cells with an off-by-two index (my fault), which showed "outside 1–2" warnings. After correction the 24 rows read 1–8 for each suit. The per-piece typing is correct but slow: 24 separate boxes.
8. Play stage: "Who acts: the current player, in turn", a `+ method on Card` button. Clicking it jumped to the Card page, and the method lives on the piece, not the stage. The stage then shows only "Kind · play" as a checkbox. Confusing.
9. Method `play`: "choose: a Card from Hand / any one I choose", `+ End the turn` button, `+ line in play`. Clear.
10. Deal: `+ this stage starts`. The line dropdown lists 14 options (If…, Set, Add, Subtract, Move, Remove, Turn face up or down, Shuffle, Run, Raise, End the turn, A player loses, End the game, For each). `Shuffle` asked "Needs a place"; `For each` asked "Needs what to go through"; then `each player`; then `Move` with "What moves" (21 options) and "Where it goes" (14 options) and a count "number… 1". Setting the count to 6 and the source to "the top Card of Deck" produced "Move the top 6 Cards of Deck to their Hand". Try it: Hand 6 each, Deck emptied. This worked, but it took about 8 steps to find.
11. Game property `led`: Name/Type/Starts at/On the table table. Added as a word list (sun, moon, star). On the table it shows "led: sun". Clear.
12. Must-follow rule, the blocker. Tries:
    - (a) A `Refuse… (checked first)` line. Its condition is a single "If" with "What is tested" / "There is, or the number of" / "Cards in Table" / "+ where". It can't test two things at once.
    - (b) An `If` with "this Card's Kind" / "is not" / "Compared with: the game's led". The RHS does list "the game's led", but the consequence list ("then…") has no refusal. It only offers Set, Move, End the turn, etc., plus "then stop".
    - (c) Chained `+ otherwise` / `+ otherwise if`. It orders branches, but again only actions, no refusal. And there is no AND: I need "Table not empty" AND "card's Kind is not led" AND "I hold a led-suit card".
    - (d) Restricting the card choice with a "where" filter. The choose step has no "only if able" option; a player with no led card would be left with nothing to choose.
    Stuck after 4 tries. This is the core rule, so the game cannot finish here.
13. Accidental delete of the `Kind` property. I clicked the first `×` on the page, which was the Kind column. A "Deleted" banner with Undo/OK appeared, but my next script reloaded the page before I could click Undo, so it was lost. Re-created Kind with the values sun / moon / star and set all 24 kinds again (about 6 steps).
14. Accidental rename of the piece kind to "Kind" (my fill went into the title box). Renaming back to "Card" fixed it. Meanwhile the sentence read "Move the top 6 Kinds of Deck" (plural of the kind name). Confusing when a property and a piece kind have the same word.

## The 5 worst problems

1. The Refuse rule takes only one condition, and "then…" offers no refusal, so the must-follow rule (a core rule) cannot be built. There is no AND, and there is no way to refuse from an If chain. (Stumble 12.)
2. Deleting a property (the `×` on a column) happens at once with no confirm. The Undo banner disappears after a few seconds, and the top Undo stays disabled, so the piece values are lost for good. (Stumble 13.)
3. `+ method on Card` from the Play stage jumps to the piece page, and the stage only shows "Kind · play". A new designer will not know where the method lives. (Stumble 8.)
4. `+ Piece kind` and `+ Place` make named objects with errors ("Piece has no starting place"), and renaming a kind rewrites every sentence, e.g. "Kinds of Deck". The naming is not checked. (Stumbles 4, 14.)
5. Filling the rank values is one box per piece (24 separate inputs), and the from/to range sits beside them with no hint that they limit the values. Easy to get wrong. (Stumble 7.)

## What was easy

- The new game dialog and the teams dropdown. Try it shows the teams right away.
- "Make pieces" from a list of kinds × count: 24 pieces in one step.
- Place spaces radios: choosing "each player has their own" sets up a hand per player.
- The deal worked first time once found: For each player → Move the top 6 cards of Deck to their Hand. Try it shows the result (Hand 6, Deck empty).
- Try it on the right updates on each edit, and shows the turn ("play: choose a card") and the Deck/Table/Discard piles.

## Scripting mistakes (not app problems)

- Ran "+ Piece kind" twice (a second "Piece" kind; deleted later).
- Clicked "+ Place" when I meant to rename the existing place (an extra "Place", later renamed Table).
- Off-by-two index on the rank cells (the first two cells went into the range "from / to", and the "of every" count was set to 3; both corrected).
- Clicked the first `×` on the page (deleted the Kind property) and then reloaded before Undo (see stumble 13).
- Filled the piece-name box with "Kind" by index (renamed the piece kind; renamed back).
- Picked option index 1 of a dropdown by accident in a probe script (changed a move line; later replaced).
- Several failed runs from wrong selectors: a case-sensitive button name, a `getByRole` name that did not match, and a `this Card's Kind` option searched in the wrong dropdown.
- Accidentally wrote an empty placeholder file to `docs/ui-plares/` (a typo in the path), then deleted it. Nothing else in the repo was touched; `git status` is clean.
