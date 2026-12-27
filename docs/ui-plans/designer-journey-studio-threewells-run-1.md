# Walkthrough: "Three Wells" from empty

- Tester: Claude (Haiku 5.5) driving headless Chromium via Playwright, 1400x900, no source or docs read.
- Account: jan@dev.local
- Game id: `a61272c2-912d-4385-a230-f66d5acd8547` (named "Three Wells 1", 2–3 players)
- Screenshot folder: `/tmp/claude-0/s/893675177782/scratchpad/cw69/keep/` (numbered 01–100)
- Scripts: `/tmp/claude-0/s/893675177782/scratchpad/cw69/` (`g.js` = Workshop actions, `play.js` = Try it auto-play)

## Outcome

Not finished: stuck at the round end ("when no one can place, the round ends"). Try it stopped on the second turn with the app's own message: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." No winner was reached.

Caveats (rules dropped or changed to get as far as I did):
- Round end on "nobody can place" was not built. The "+ this stage ends" event only fires on a stage end, and no builder line ends a stage. I did not find a way to express "the stage ends when nobody can move".
- Round counting and the end check are built: `Add 1 to the game's Round` and `If the game's Round > 4 → End the game, whoever has the most Points (ties share)`. The stage-end event returns all pieces from Well, Field and Market to their owners' Hands.
- Tie-breaking ("ties share") was my choice; the rules are silent on it.
- Workers: "How many: 2 each" was set on the Worker piece kind (not in the form at creation; see stumbles).
- Turn-start workaround (`If the current player can do nothing → …`) was looked at but not built. Each `If` line holds one effect, so the round reset would need about six `If` lines. Not tried.

## Effort

- UI actions: about 150 scripted clicks, fills and selects. About 20 were my own scripting mistakes (see the last section).
- Minutes: roughly 90 (estimate; I did not time it).
- Try it turns played: 1 successful turn (Player 1 to Well). Then stuck.

## Stumbles, in order

1. Designer list → NEW GAME → dialog "New game", Players "2 — 4", buttons CANCEL / CREATE. I had to change the max to 3 myself. Created the game; the default Player tab, Game tab and Stage "Play" appeared.
2. Player tab → New property. Typing a name and pressing ADD worked. Each property then appeared as an editable row with "Starts at 0" and "Who sees it: everyone". No trouble here.
3. PIECES → "+ Piece kind" → name "Worker" → "Starts in" → "+ New place" opened a place form inside the piece-kind form with "How many: one, shared / one for each player, overlapping" and "Laid out: stacked, no spaces …". It was unclear which option gives two per player. I chose "one for each player" and it gave one per player.
4. Pressing "Add place" inside the piece-kind form silently created the place "Hand" and collapsed the form to "Starts in: [Hand ▾] ADD". The second ADD then created the kind.
5. After creating the Worker kind, a new control appeared: "How many [1] each". Set it to 2 → Hand (2) per player. This control only shows after the kind exists, so it was easy to miss.
6. PLACES → "+ Place" → Well, Field, Market. Each place form: How many (one, shared / one for each player), Laid out (9 radio options), Who sees, Starts with (nothing). Worked fine; the places appear on the table as "Well: empty" etc.
7. Worker → Methods → New method → "players do this with a Worker from [choose a place ▾]" → ADD. The method then opens a builder: "choose a Worker from Hand / any one I choose", "+ ask for…", "+ line in <method>", and header buttons "+ End the turn". Plain-English summaries under each line ("Move this Worker to Well", "Add 2 to my Water") made the logic easy to check.
8. "+ line in …" → "Refuse… (checked first)" → "If [What is tested ▾] [there is a ▾] [Workers in Well ▾] + where → Refuse [reason]". The reason text box only showed the placeholder "reason"; it was easy to miss. Sentence "If there is a Worker in Well → Refuse 'Well already has a worker'" was a good readback.
9. Comparisons: "If [my Water ▾] [is ▾] [Compared with ▾] → Refuse". To get a number I had to choose "number…" in a third dropdown; then a number box appeared. Operators were "is / is not / < / ≤ / > / ≥". Three dropdowns for one comparison was heavy.
10. Add/Subtract lines: "Add [number… ▾] [2] to [my Water ▾]" → summary "Add 2 to my Water". Clear once found.
11. "+ End the turn" in the method header added an End-the-turn line with "next: the next player" at the end of the method. Works, but the header label "Turn stays" changes to nothing when you add it, which is not obvious.
12. Stage "Play": "Who acts: the current player, in turn" and a list of the three methods, all ticked. "+ this stage ends" → I added "Move everything in Well → their Hand". The builder wrapped it in "For each player" automatically. Good.
13. Game tab → New property "Round", type number, Starts at 1 → table shows "Round: 1". The game property then appears in "What changes" as "the game's Round".
14. "+ this stage ends" → "If the game's Round > 4 → End the game, who wins [whoever has the most Points (ties share)]". The `4` is correct only if the counter is incremented before the test (I corrected 3 → 4 after working it out).
15. Try it (Restart) → "Your turn: To Well: choose a piece". Hand cards show a "Choose" tag. Clicking a card and then "TO WELL / TO FIELD — Field needs 1 Water / TO MARKET — Market needs 2 Grain" works. Refusal reasons are shown on the disabled buttons. Good.
16. Player 1 → To Well: Worker moved to Well, Water 0 → 2, log "Player 1: Worker, Hand → Well; Water 0 → 2; Player 2's turn".
17. Player 2's turn: all three buttons refused (Well occupied; Water 0; Grain 0). Banner: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." This is the blocker.
18. Attempt: added "+ a turn starts → End the turn" to test whether the turn could pass. The next Try it showed "Cannot start / Details" (collapsed). Deleted the event (undo banner "Deleted Game · a turn starts").
19. Attempt: "+ a turn starts → If [What is tested] [is] → [then… ▾] [then stop]" holds one effect per If (no nested block). Stopped here and deleted the unfinished event.

## The 5 worst problems

1. **No way to end a stage or round.** The rules need "the round ends when nobody can place". The Workshop offers no line that ends the stage. When nobody can move, Try it says "stuck" and asks the designer to "tell whoever made the game". A designer cannot fix this from inside the Workshop as far as I could find.
2. **Silent "Cannot start" after a turn-start change.** Adding "End the turn" to "a turn starts" made Try it show "Cannot start" in the side panel; the reason is behind a collapsed "Details". A new designer would not know to look.
3. **Piece count hidden until after creation.** The Worker form offers "one for each player" but no count; "How many [1] each" appears only after ADD. The first attempt gave one worker per player.
4. **Unlabelled text inputs everywhere.** The top name box of each page, "New property", "New method", "New place" and the refusal "reason" are all bare boxes. Several of my typed values landed in the wrong box (see scripting mistakes). A label or placeholder per box would prevent this.
5. **Changes can be lost if the page is left quickly.** A piece kind with a new place was lost when the page closed a second after the last edit ("Saving…" was still showing). I could not confirm this is a bug in the app and not my script, but the "Saving…" indicator is easy to miss.

## What was easy

- Creating the game and adding properties (name + ADD).
- Places: add a name, then ADD. Shown on the table at once.
- Method builder summaries in plain English ("Move this Worker to Well", "Refuse 'Field needs 1 Water'") and the red "Needs a value / Needs what to move" hints.
- "For each player" added by the builder with the right "their Hand" target.
- Try it as a hot seat: clicking the card, then the method button; refusal reasons shown on each button; a log line after each turn.
- The "Undo" banner after deleting a method or event.

## Scripting mistakes (not app problems)

About 20 in total:
- `getByRole('button', {name: 'SIGN IN'})` and `getByText('CREATE')` missed uppercase-by-CSS buttons; switched to `button[type=submit]` and a case-insensitive filter.
- `fill('input')` hit the wrong box several times: "Grain" went into the Water name; "Worker" was typed over the piece-kind name ("Place a worker"), which I renamed back.
- A `Points` fill went into a number box and failed ("Cannot type text into input[type=number]").
- A reason string went into the "New method" box and a "1" went into the reason box (two runs).
- Piece-kind and place edits made in the same run as the browser close were not saved; I added a 2-second wait before closing and blur (Tab) after each edit.
- Duplicate "Place" method created by re-running a script; deleted via the Delete button.
- `selectOption` with the wrong label text ("Refuse…" instead of "Refuse… (checked first)"; "is not" instead of "≥"); fixed by matching the exact option text.
- Clicked "Hide Try it" in one run and "Restart" in others; harmless.
- The Try it auto-play script first matched "wins" in the rules text and stopped at once; tightened the end-of-game check.
