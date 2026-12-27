# Walkthrough: "Match Up" from empty

- **Tester:** cold walkthrough agent (cw75), browser only, no code or docs read.
- **Account:** jan@dev.local
- **Game id:** `c16d0f44-e7d8-4d0b-8a5e-03554ee8e2c5` (named "Match Up 3" in the app)
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw75/keep/` (numbered; scripts in `/tmp/claude-0/s/893675177782/scratchpad/cw75/`)

## Outcome

Not finished: stuck at the Turn over method's "If" test: how many face-up Cards on Grid share this Card's Kind (match check). The line shows "Needs \"there is\" or \"there is no\"" and I could not get the "how many" choice to take.

Caveats (what was changed or not yet built):
- Grid is 3 rows × 4 columns (4 across, 3 down). I read "4×3" as 4 across, 3 down.
- Cards are one piece kind, "Card", with six Kinds (Star, Moon, Sun, Heart, Leaf, Drop) × 2 via "or comes in kinds". I first made six separate "Star"-style kinds, then deleted Star and switched to this.
- Cards start face down. Not verified as shuffled: they are face down, so the order can't be seen; "New shuffle" was pressed.
- Built so far: Turn over method (flips a chosen Card in Grid; turn stays); the "Shown" counter on the game; the "Pairs" property on each player.
- Not built: the match / mismatch branches, turn-back-down and end-turn on mismatch, taking pairs into a player place, and the end-game and winner rule. No rule was dropped; these are unbuilt.

## Effort

- Browser runs: about 58 (each one a fresh page load); roughly 75 clicks/keystrokes in total, of which about 14 were scripting mistakes.
- Minutes: not timed precisely. Not finished, so the count is only for this session.

## Stumbles, in order

1. **Lobby → Design a game.** Doing: click the button by its text. Saw: no match (the control is not a button); the click timed out. Expected: a button. Tries: 2 (then clicked at its screen position). *Scripting.*
2. **New game dialog.** Doing: name and players. Saw: "New game", Name, Players 2 — 4. Expected: fine. Set 2 — 3. Worked first time.
3. **Piece kind → Starts in.** Doing: create a piece kind. Saw: the dropdown shows only "add a place first". Expected: a choice of places. Tries: 1 — created a Grid place first, then it worked.
4. **Grid place.** Doing: pick "square grid of spaces". Saw: Rows 5, Columns 5 default. Expected: fine. Set 3 × 4.
5. **Star kind → Make pieces.** Doing: created a "Star" kind with 2 pieces. Saw: the piece page offers "or comes in kinds × count each — Make pieces". Expected: a clear single "Card" with six kinds. Changed design: deleted Star (undo/OK banner) and made "Card" with six kinds × 2 → 12 pieces.
6. **Placement.** Doing: after Make pieces. Saw: all 12 stacked in "Car1" on the first space, with "Press a space to put Card 1 there or one on each space, in order". Expected: pieces spread across spaces. Tries: 2. The "or one on each space, in order" text is a control that doesn't look like a choice; clicking it placed them in order. No shuffle option appears here.
7. **Starts face down, until it moves.** Doing: tick it. Saw: cards show "Card" backs. Expected: flip by a player action. The label ties facing down to "moves", but flipping is a method line ("Turn face up or down"). Confusing wording.
8. **Methods → New method "Turn over" → Grid.** Doing: name the method and choose the place. Saw: "Turn over … Turn stays" with "+ End the turn", "choose a Card from Grid", and "+ line in Turn over". Expected: working. Worked; the method starts collapsed on every page load.
9. **Line "Turn this Card face up".** Doing: pick a line. Saw: "Turn [What turns] [face up]" then "Needs what turns". Expected: a choice of which card. Picked "this Card" — "Turn this Card face up" saved.
10. **Line "Add 1 to the game's Shown".** Doing: a counter on the game. Saw: "Add [Value] to [What changes]" with "Needs a value"; picking "number…" shows an empty box. Tries: 3. An incomplete line is not saved when the page is left, so my first pick (in a separate run) disappeared. Completing both in one run worked: "Add 1 to the game's Shown".
11. **Line "If".** Doing: add an If line to test the match. Saw: "If [What is tested] [is] → [then…] then stop; + otherwise; + otherwise if". Expected: a test I can build. Worked (lots of options).
12. **What is tested → Cards on Grid.** Doing: pick "Cards on Grid". Saw: "If [There is, or how many] [Cards on Grid] + where → then…" with "Needs \"there is\" or \"there is no\"". Expected: "how many" as a choice I can select. Typing "how many" did not change it. **Tries: 5 — stopped.** A "+ where" filter must still be built (face up; same Kind as this Card).

## The 5 worst problems

1. **No way to finish the match test.** The If test's first control reads "There is, or how many" and only accepts "there is" / "there is no" in the state I reached. Typing "how many" did nothing. The match check (count of face-up Cards with this Card's Kind) can't be completed in this editor from the screen alone.
2. **Pieces stack on one space by default, and the fix looks like a label.** After Make pieces, all 12 cards sit on the first space. "or one on each space, in order" is the only option shown, it isn't marked as a control, and no shuffle option is visible. Whether the cards are really shuffled at start can't be seen with them face down.
3. **Hidden state for methods and lines.** Method bodies collapse on every reload, and the header click toggles them, so the same click sometimes opens and sometimes closes. Layout also shifts after each edit, so the next click lands on the wrong control (I opened "+ line" when I meant "What is tested").
4. **Incomplete lines are silently lost.** A line stuck at "Needs a value" or "Needs what turns" is not saved when the page is left, with no warning. The header only shows "Saved" for complete changes.
5. **Wording around face-down cards.** "Starts face down, until it moves" describes flipping as a move, while flipping is a method line ("Turn face up or down"). A first-time designer would expect one place to set face up / face down.

## What was easy

- New game dialog: name and player range, one click to create.
- The Try-it panel updates live: "Your turn", "Shown: 0", "Pairs: 0" on every player, and the grid itself.
- The Card page's "Its face shows: Kind as words" gave readable card faces straight away.
- "Make pieces" from a list of kinds produced 12 pieces with one Kind each (Star, Star, Moon, Moon …).
- Plain-language lines: "Turn this Card face up", "Add 1 to the game's Shown".
- The "Saved" indicator returned after each complete change.

## Scripting mistakes (not app problems)

- Playwright text selector for "Design a game" timed out; used the on-screen position instead.
- Clicked "+ Place" at a stale position once, after the piece form had collapsed.
- Native select options did not respond to mouse clicks; used ArrowDown + Enter (or typing the option name).
- Re-running a setup script added a duplicate "+ line" (line 2); removed it with its ×.
- Several method-header clicks toggled the method closed; typed "Add" into the page once with no effect.
- One run picked "+ line" instead of "What is tested" after a layout shift; closed with Escape.
- Split "number…" and the value into two runs, so the first was lost (see stumble 10).
