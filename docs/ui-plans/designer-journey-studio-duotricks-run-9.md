# Walkthrough: "Duo Tricks 9" from Blank

- **Tester:** first-time designer subagent (cannot code; drove the browser with Playwright only, 1400x900)
- **Account:** jan@dev.local
- **Game id:** 2509ede5-79a6-45de-90b7-97fecb505036 (http://localhost:5173/designer/2509ede5-79a6-45de-90b7-97fecb505036)
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw100/ (key shots in /tmp/claude-0/s/893675177782/scratchpad/cw100/keep/, numbered 01–09)

## Outcome

Finished with a winner

Game over in Try it after all six tricks: "Game over. Winners: Player 2 and Player 4". Tricks won: Player 1 = 1, Player 2 = 2, Player 3 = 0, Player 4 = 3 (Team B 5, Team A 1).

Caveats:
- Scoring uses each player's "tricks won" counter, and the team total is read from "YOUR TEAM / OPPOSING TEAM · TRICKS WON". The "Team A points" and "Team B points" game properties I created are never incremented; they still show 0 during play and at game over. They are leftovers.
- Dealing is six copies of the same "For each player → Move the top Card of Deck to their Hand" line (there is no repeat block).
- Trick winner is found with "who played the highest rank Card in Trick where its suit is the game's led suit", which matches the rule.
- The method has a stray fifth line ("Otherwise → End the turn, next: the next player") that I did not check in detail. I did not see it misbehave in the 24 plays.
- Only one account plays all four seats in Try it, so I did not test real multi-browser play.
- The Trick pile is moved to the bottom of the Deck after each trick, and the Deck is shown face up ("DECK (24)"), which is an unintended look.
- I played all 24 cards by following suit whenever I could. Cards were played by tapping them in the Try it hand.

## Effort

- **Clicks:** not counted exactly. Many dozens in the Studio build (cards, lines, dropdowns, names). 26 card taps in Try it (24 plays plus 2 extra on the first card), plus read-only checks.
- **Scripting mistakes:** 9 listed in the section below. Several cost one retry each.
- **Minutes:** not timed. The run spanned several sessions, with the build taking most of the effort.

## Stumbles, in order

1. **Sign-in button and "Design a game" not found by role.** Doing: logging in. Saw: "Sign in" and "Design a game" as plain text, not buttons. Expected: buttons I could name. Tries: 2 (matched by text instead).
2. **Piece kind draft vanished on reload.** Doing: clicking "+ Piece kind" and leaving the name blank. Saw: the draft gone after reload. Expected: it to stay until named. Tries: 2 (typed a name and pressed Enter).
3. **Piece renamed by accident.** Doing: filling a property name. Saw: the name "Card" became "suit", because the unlabelled property-name field sits right beside the piece-name field. Expected: the property name to go to the property. Tries: 2 (renamed back; later located fields by their form names).
4. **Partial select reset on reload.** Doing: choosing "typed number" in a rule without entering a value. Saw: after reload the rule read "compared with…" again. Expected: the partial choice to be kept. Tries: 2 (completed the value first).
5. **Nested If created by mistake.** Doing: "then also… → If…" under line 4. Saw: a nested If with no visible delete control. Expected: a clearly labelled delete. Tries: 2 (removed with "Remove outcome 2 of line 4").
6. **End-the-turn target changed by a select.** Doing: selecting in the first matching dropdown. Saw: "the first player with the most tricks won" instead of "who played the highest…", and the where filter disappeared. Expected: only the chosen field to change. Tries: 3 (reverted and re-added the filter).
7. **Team scoring looked impossible.** Doing: looking for a team test. Saw: no team-points option at first. Expected: a team winner rule. Tries: 3 (found "who wins… → the team with the most tricks won (tie: nobody)" and "a player's tricks won (team total)"). This made the team-points properties unnecessary.
8. **Dealing needed repeats.** Doing: dealing six cards each. Saw: no repeat block, so I copied the line five times. Expected: a "repeat 6 times" option. Tries: 1 (copy line).
9. **First tap on a card only opened details.** Doing: first Try it tap on the 6 of leaf (trick 1). Saw: a "leaf Card / leaf · rank 6 / What these do" panel, and no card played. Expected: the tap to play it. Tries: 2 (second tap played it). Later single taps played normally, so I could not tell why the first one differed.
10. **Try it state lost on reload.** Doing: reloading the page after one play. Saw: "Player 1's turn" again, with no card played. Expected: the game to keep its state in the same session. Tries: 1 (ran one long-lived browser to keep it).

## The 5 worst problems

1. No repeat block: dealing six cards needed six copies of the same line.
2. Team points are not a simple counter: the "Team A points / Team B points" properties show 0 during play but are unused, which is misleading.
3. Partial edits and drafts vanish on reload (unfinished select, unnamed piece kind), with no warning.
4. Ambiguous unlabelled inputs: the property-name field beside the piece-name field renamed "Card" to "suit".
5. Try it is not resumable: reloading the page restarts the game, and the first tap on a card sometimes opens details instead of playing it.

## What was easy

- Word-list property with a number range generated 24 cards from "1 of every suit, rank 1–6 + 24 pieces".
- Per-player Hand place and "Move the top Card of Deck to their Hand" made dealing easy to see.
- The "who played the highest… where its suit is…" filter gave a correct winner for each of the six tricks.
- "tricks won" with "+1" and the team-with-most-tricks win condition worked at game end.
- The Try it panel showed clear turn text ("Player 2's turn", "play: choose a piece"), a Trick pile, and a game log that showed each move.

## Scripting mistakes (not app problems)

1. Matched "sign in" by role, not by text (retry with text match).
2. Filled the piece-name field instead of the property-name field (renamed Card; fixed by renaming back).
3. Filled "New property of Card" into "New method on Card" (fixed by scoping to form names).
4. Ambiguous "Add" buttons (fixed by scoping to a region).
5. selectOption on the first matching select changed the wrong rule (reverted and re-added the filter).
6. Built the nested If by clicking "then also…" in the wrong place (removed).
7. Read a stale result file once because command numbers were out of step (re-sent with the right number).
8. Text regex for a card name did not match because the element text had no line breaks (matched by the card's "leaf · rank 6" label instead).
9. Reloaded during a Try it game, which reset the play (not a bug in the script, but a surprise).
