# Walkthrough: "Majority" from empty

- Tester: Claude agent cw80, playing as a first-time designer who cannot code.
- Account: matt@dev.local (Admin portal visible in lobby).
- Game id: `9a0a4a1d-9013-4b43-818c-10f9c9469119` ("Majority 1", players 2–3).
- Screenshot folder: `/tmp/claude-0/s/893675177782/scratchpad/cw80/keep/` (numbered 01–17). Scripts and notes: `/tmp/claude-0/s/893675177782/scratchpad/cw80/`.

## Outcome

Not finished: stuck at adding the per-region "Points" property (places North/East/South/West worth 3/4/5/6). Stopped after 4 tries on that step, per the run rules. Only North was added as a place. No Token piece kind was saved, and the game was not played.

Caveats: no rules were dropped or changed. The step was not finished, so nothing was scored.

## Effort

- Clicks: about 14 real clicks and 6 field entries (name, players, piece-kind name, place name, property name, starting value). Scripting mistakes were about 9 of the failed runs (see below).
- Minutes: roughly 25 (estimate).

## Stumbles, in order

1. **Lobby → Design a game → NEW GAME.** Saw dialog "New game" with Name and Players "2 — 4". Set name "Majority 1", max 3. Created with CREATE. Editor opened with header "Saved". Easy.
2. **+ Piece kind.** Saw form "Piece kind name", "Starts in" (`choose a place`), "How many" (1). Expected to name a token and set it per player. The Starts in list (read from the dropdown) offers "choose a place" / "add a place first" / "a player" / "a place or space". Nothing in the form says that a token can start in each player's hand. Tokens not saved yet.
3. **+ Place (sidebar).** Saw "Place name", "How many" (one, shared / one for each player, overlapping), "Laid out" (stacked, no spaces / side by side / …). The sidebar column is narrow, so the radio labels wrap onto 3–4 lines. The place's ADD button sits below the fold (y≈1120 at 900px high). Expected a plain "add region" button near the name. Tries: one, it was reached by Playwright auto-scroll.
4. **Place North added.** Saw the place detail pane: "North" / "place", Properties with "New property", "Type number", "Filled in changes in play", "Starts at 0", ADD. Also "Starts with: nothing". Expected to add "Points" with starting value 3.
5. **Points property on North (4 tries).** Typed "Points", Starts at 3, clicked ADD. ADD lit up on hover. Screenshot showed the field still holding "Points" and "Starts with: nothing"; no new property row. Tries: (a) Playwright click; (b) fill, Tab, click; (c) Enter in the name field; (d) real keyboard typing and a mouse click at the ADD. In every try no row appeared, no error was shown, and after a fresh page load "Starts with: nothing" was still there. Header still said "Saved". Expected: a row "Points 3" under Properties.
6. **Game tab / Player tab.** Saw Player → Properties with the same form. Added "Tokens in hand", number, Starts at 8. It saved at once: a row appeared with "Name / Type / Starts at / On the table / Who sees it", and the Try it panel shows "Tokens in hand: 8" for each player. This works, so the failure in step 5 is specific to places.
7. **Not reached:** Token piece kind, four regions, the Play stage, the "place a token" method, the scoring rule and Try it play.

## The 5 worst problems

1. **A place property does not save and gives no feedback.** Four tries of "Points" on North: nothing appeared, no message. A designer cannot tell whether it failed, was ignored, or needs another step. (Untested hypothesis: the name "Points" might clash with a reserved word. Not tried, as the run stopped at 4 tries.)
2. **Place form is cramped and its ADD is off-screen.** The sidebar holds the whole place form in a narrow column; the labels wrap to 3–4 lines and the ADD button is below the 900px fold.
3. **Jargon with no explanation.** "How many: one, shared / one for each player, overlapping", "Laid out: stacked, no spaces", "Filled in: changes in play / worked out", "Starts at", "Who sees the pieces". A non-coder cannot tell which to pick for "four fixed regions worth 3–6 points".
4. **Two places to edit one place.** The sidebar holds the place's settings and name, while the detail pane under it holds its properties. The split is not explained, and it is not clear which pane a new property belongs to.
5. **Piece kind depends on places, with no hint.** "Starts in" says "add a place first" and gives no way to say "each player's hand", so the token design cannot be set up from the form alone.

## What was easy

- NEW GAME dialog: name and player range in one step, created in seconds.
- The editor's header "Saved" indicator was reliable on every screen I checked.
- Player → Properties → "Tokens in hand" (8) worked first time, and the Try it preview showed the value on each player card at once.
- The Try it panel updates live (e.g., "North: empty" appears when the place exists).

## Scripting mistakes (not app problems)

- Each run reloaded the page, which cleared any open form. Forms had to be filled and submitted in one script.
- Index-based selector `input >> nth(3)` hit the "Most players" number field instead of the piece-kind name (first attempt).
- `getByDisplayValue` is not available in this Playwright version. Fixed with the placeholder selector `input[placeholder="Piece kind name"]`.
- A run with `-` as URL opened a blank page, so the NEW GAME button was not found.
- `text=Game` in the left column matched nothing; a coordinate click was used instead.
- Button text is "Add" in the sidebar and "ADD" in the property rows. Matching was made case-insensitive.
- A `scrollIntoViewIfNeeded` on the last ADD button scrolled the page only (no click), and the Methods ADD was left empty.
