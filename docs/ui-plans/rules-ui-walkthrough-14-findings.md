# Walkthrough 14: "Last Token" from Blank

**Tester:** Haiku 5.5 subagent (first-time designer, cannot code), driving headless Chromium with Playwright at 1400x900.
**Account:** jan@dev.local
**Game id:** 3be461ba-3dd0-4ed9-8bd0-9945118ea0f5 (kept; not deleted)
**Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw14/keep/ (numbered 01 to 60; the numbers in brackets below point to them)
**Scripts folder:** /tmp/claude-0/s/893675177782/scratchpad/cw14/

## Outcome

Not finished: stuck at naming the winner (Rules > Game end > Winner). Try it does end when the pile is empty, but it says "Game over. Draw" and names no winner, so the last check in the brief fails. Stopped after 3 tries on that step (limit 4).

Caveats:
- Build state is partly from my own script reruns. Each rerun added a rule card, so I removed three duplicates and kept one empty "The stage starts" rule. The Supply row (empty) is still on the table.
- Try it replays were run as fresh browser contexts, so each check is a replay of the moves from the start, not one continuous session.

## Effort

- Clicks: about 150 across about 60 script runs. Scripting mistakes: about 20 of those clicks or runs.
- Time: roughly 60 minutes, estimated.

## Stumbles, in order

Format: doing -> saw (quoted) -> expected -> tries.

1. **Create game.** Doing: New game, name "Last Token", Start from "Blank", Create. Saw: "Last Token ✓ Saved", Min 2 / Max 4 [04]. Expected: a 2-player game. Tries: 1. Max had to be changed to 2 by hand (fine, but the default of 4 is easy to miss).
2. **Pile.** Doing: Add "Pile" from Game things. Saw: "Pile: empty"; the Pile panel's "Start with" offers only "Nothing" or "cards from a new deck" [06, 07]. Expected: a pile that starts with 12 tokens. Tries: 2. Workaround: the token piece's count is not on the Pile. It is in the tray chip "10 tokens" under "NOT ON THE TABLE" [17]. That is where "Count 10 in Supply" lives. The palette "Tokens" button puts a second "tokens" piece on the table, and the token tiles on the board select the Supply row, not the piece [14].
3. **Token count to 12.** Doing: set Count to 12, "in" to Pile. Saw: "Pile (12)" and "NOT ON THE TABLE 12 tokens" [18]. Works, but I had to find this route by trial.
4. **Unexplained Hand.** Doing: a click meant for the pile area. Saw: toast "Add Hand  Undo" and "Hand: empty" boxes on both players [13a]. Expected: nothing added. Tries: 1 (Undo). The top undo went grey, but the two Hand boxes stayed [13b]. I kept the Hands because they work as stashes. Not sure what my click hit.
5. **Rules page is empty for a take-1-or-2 move.** Doing: open On your turn. Saw: Who "One at a time", Clock "Off", "Ready-made" (Draw up to, Tricks needs a piece, Take turns...), "Step after", "Rules" [20, 21]. Expected: a clear way to say "take 1 or 2". Ready-made does not fit. Tries: 2.
6. **Add rule creates an empty rule.** Doing: "Add rule". Saw: a card "When: The stage starts / If: No condition: always. / Do: No steps." [24, 25]. Expected: a rule to fill in, which is reasonable. The card still lingered after reruns (my fault, see Scripting mistakes).
7. **+ Move is the good route.** Doing: TURN "+ Move" -> "What can players do?" -> "Draw from Pile". Saw: "Draw — You draw 1 from Pile · Pass the turn to the next player" [28, 29]. Easy and clear.
8. **Show steps toast.** Doing: "Show steps" on the Draw move. Saw: toast "Edits kept as plain rules  Undo" [31]. Expected: an explanation of what changed. The toast is unclear about what "plain rules" means.
9. **Choice names.** Doing: "Add a choice", then "A number". Saw: "1 Choice: one thing" then "Choice: a number", "Smallest 1 / Largest 10" [33, 34]. Also a second choice ("one thing") appeared, and I removed it. Expected: a single "How many" choice with 1 to 2. I had to set Largest to 2 by hand. The "Remove" button is far down the card and easy to miss.
10. **Name field.** Doing: fill "How many" quickly. Saw: the name read "many" [35, 36]. Retyping slowly gave "How many" [43]. Expected: the full name. Possibly a typing or re-render problem; not confirmed.
11. **Saving on Rules.** Saw: "Unsaved" with a "Save" button appearing after the choice edits [35]. On Board & pieces it autosaves ("Saved"). The difference is not explained.
12. **Amount is a choice.** Doing: amount ▼ next to "1". Saw: a menu headed "How many" with "Many", "the number of players", "a number" [45]. Picking "Many" then shows "you draw Many from Pile into Hand" [46]. Works. But the menu's item says "Many" (not "How many").
13. **Game end.** Doing: "Add an end rule" -> "Pile · Pile runs out" [47, 48]. Saw: "Pile empty · Place: Pile" and "Winner: nobody", with "Whoever ends it ✓" under it [49, 60]. Expected: "Winner: whoever ends it" or similar. Clicking "Whoever ends it" again does nothing [61]. Tries: 3 (game end winner).
14. **Try it dialog.** Doing: Draw button in Try it. Saw: dialog "Draw / many / 1 / From 1 to 2" [52]. Expected: the chosen name "How many", and a cap based on the pile. The range is always 1 to 2.
15. **Take 2 with 1 left.** Doing: with Pile (1), press + so the count is 2, then Draw. Saw: "2" in the box with "+" greyed out [57]. After Draw: "Game over. Draw", pile empty, Player 1 hand 6 [58]. Expected: the dialog refuses 2 when only 1 is left, and Player 1 wins.
16. **Normal ending.** Doing: a normal game where Player 1 takes the last token with 1. Saw: "Game over. Draw" and log "Pile is empty." [59]. Expected: "Player 1 wins" (the player who took the last token). This is the main failure.
17. **Log wording.** Saw: every draw logs "Player 1 draws a card." even when it was 1 or 2 tokens [54, 55]. Expected: "takes 2 tokens" or similar. The message is generated from a template ("draws a card.") that does not match the move.

## The 5 worst problems

1. **Game ends as a draw with no winner named.** The normal finish (Player 1 takes the last token) gives "Game over. Draw" [59]. Rules shows "Winner: nobody" even with "Whoever ends it" ticked [49, 60]. A designer cannot make the game name the winner from the UI.
2. **Winner choice is stuck.** "Whoever ends it" is already ticked, clicking it does nothing, and the header still says "nobody" [61]. There is no visible way to change it.
3. **The dialog allows taking 2 with one token left.** Pile (1), + goes to 2, Draw takes the last token anyway [57, 58]. The range "From 1 to 2" is fixed and ignores the pile.
4. **Making a pile of 12 tokens is a hunt.** The Pile cannot start with tokens. The count sits in a tray chip, not on the Pile, and clicking the tokens selects the wrong thing [14, 17, 18].
5. **Wording does not match the moves.** The log says "draws a card." for a take of 1 or 2 [54, 55]. The choice shows as "many" in Try it and "Many" in the amount menu [36, 52]. Plus a toast "Edits kept as plain rules" with no explanation [31].

## What was easy

- Creating a game from Blank, and the Board & pieces autosave ("Saved").
- "+ Move" -> "Draw from Pile" made a working move immediately, with "Pass the turn" already attached.
- Choosing "A number" in the choice with Smallest/Largest fields was clear once found.
- Choosing the "How many" choice as the draw amount ("draw Many from Pile into Hand") was simple.
- "Add an end rule" lists "Pile · Pile runs out", which matches the brief.
- Try it: the Draw button shows the dialog, Pile counts go down (12 -> 11 -> 9 -> ... -> 0), Hand counts go up, and the seat switches to the other player each turn. The pile count and the stashes stayed correct in every replay.

## Scripting mistakes (not app problems)

- Several script runs each called "Add rule" or "Add a choice" again, so the saved game gained duplicate rules and choices. I removed the extra rule cards and one extra choice.
- Clicking the move title toggles it. The move seemed to open already expanded in some runs (likely saved in browser storage, not confirmed), so some clicks collapsed what I had just opened.
- Text lookups missed because the buttons are "+ Step" and "+ Move" with icons, and CSS uppercase. `getByText` with exact matches sometimes failed.
- A Playwright `fill` on "Name" went to the wrong box once.
- A stray click added a "Hand" to both players (see Stumble 4). I could not confirm it was my click; it may not be.
- I dumped a CSS stylesheet to the output by matching every element on the page. No harm, but noisy.
