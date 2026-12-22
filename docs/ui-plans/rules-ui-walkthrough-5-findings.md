# Rules UI walkthrough 5: "Race to Ten C" from Blank

Tester: first-time designer, no code reading, browser only (Playwright, 1400x900).
Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw5/keep/` (about 60 PNGs, numbered in order).

## Outcome

**Not finished. No game was played and no winner was reached.**

- Created "Race to Ten C" from Blank, set 2-4 players, added a 10-space Track, a Piece (one per player, starts on the track), a Die, and a "Roll and move" action (roll die, move piece by roll, add roll to Score).
- Set the end rule "Reaches a number" with Score at least 10.
- The game still shows "▲ 2" problems. The Try it tab says **"▲ Cannot start. The game could not be set up: The game could not be set up: Expected a list or zone, not nothing."** and shows **"No table yet"**.
- So I got stuck at the very first "play alone" step. I did not try "Play now" or the Seat options.

Effort: about 60 minutes. Roughly 80 clicks, plus about 20 value entries (names, dropdowns, amounts). Many extra driver retries were my own scripting mistakes (see the last section).

## Ordered stumbles

Each has what I was doing, what the screen said (quoted), what I expected, and how many tries it took.

1. **Start a new game.** Clicked "NEW GAME" on the Game designer page. Dialog titled "New game" lists "Blank" (already selected), then many "(copy)" options. Name field and CREATE sit below the fold; the top of the dialog is clipped under the header. Expected to see the name field. Tries: 2 (had to scroll).

2. **Pick a table part for the track.** On "Board & pieces", I clicked "Track" under GAME THINGS. The side panel then said "Board" / "track", and the tabs were "Paint / Set up / Details / Look". Expected a "Track" to be a track. Tries: 1, but the wording "Board" vs "Track" was confusing.

3. **Track length.** Panel showed "Spaces 20" with "−" and "+". The track drew as two rows. I wanted 10. Each "−" press took one space, and I could not find a count box to type into. Tries: about 10 presses. Clicks in quick succession did not register every time (my scripting, but a person would also hit this).

4. **Add a piece.** Clicked "Pieces". Panel has "Sheet / Look" tabs, a "Starts in" dropdown ("Table" / "Track, first space") and a "Per player" checkbox. Setting "Track, first space" + "Per player" changed "Colour" to "Each player" and added a chip "Shows: rule ×" that I never added. Expected the piece to just sit on the track. Tries: 2.

5. **"Showing the last working version".** Banner: "▲ Showing the last working version. Your game has 1 problem to fix before the table can update. See problems". The board preview did not update. Expected the board to be live. Tries: 1 (clicked "See problems").

6. **Rules popup.** "See problems" opened a RULES list: "Play · No moves yet / Add a move", and "Final score · No way to win yet / Add an end rule". This was the clearest prompt in the whole run: I knew what to do next. Easy.

7. **Name the action.** "Add a move" created "New action — Does nothing yet", with "Button text / Player chooses / Nothing: just a button / Does / No steps." I renamed the button text to "Roll and move". Easy.

8. **Game start line disagrees with setup.** Rules page, GAME START: "Set up Track as painted: 1 piece from Table". I had set the piece to start on the track. The row is "Read only" and says "This is read-only. Change it in the rule text (More menu)." I did not find the "More menu" for this row. Expected it to match my piece setting. Tries: 3.

9. **Add a step: dice.** "+ Add step" opened "Add a step" with "Table ›, Supply ›, Track ›, Players ›, Game ›, Repeat for each…, Remember…, If…, Make…". Under "Make…", "Roll — needs a die" was greyed out (italic). Expected to find roll there. Tries: 2.
   - Once I added a die, the menu changed: "Make…" disappeared and "Die ›" appeared (with "Roll Die" inside). Items move around as you build.

10. **Escape does not close the menu.** Pressing Escape left "Add a step" open. An outside click closed it. No X button is visible. Tries: 2.

11. **Add the die.** Board & pieces → "Dice" under GAME THINGS. Panel shows "Shows: face / sides", "sides 6". Easy.

12. **Roll step.** "Die ›" → "Roll Die" → sentence "Do Roll the die". Easy once found.

13. **Move step.** Menu "Here" section had "Move your piece forward by the roll along Track". Sentence builder: "Then Move each of [your pieces on ▾] [Track ▾] forward by [the roll of the die ▾]". This reads well. Easy.

14. **Ends when.** GAME END showed "Ends when" chips: "Pile empty", "Hand empty", "Reaches a number" (greyed, "Needs a score / Add score"), "After some turns", "In a line" (greyed, "Needs a board"), "Board full" (greyed). Winner chips: "Most" / "Fewest" (greyed "Needs a score"), "Points per piece", "Whoever ends it" (selected). Expected "reach the last space" in plain words. "Score" was never explained. Tries: 3 (clicked "Add score" link first, which created a value somewhere else).

15. **Where "Add score" went.** The link created a VALUES entry "Score — each player" at the bottom of the page, far from the end rule. Expected the score to be next to the end rule. Tries: 2 (found it by scrolling).

16. **Reaches a number got an unasked-for rule.** Selecting "Reaches a number" showed "Value: Score / At least: 10", and an unasked-for DURING THE GAME rule "Reaches target — Write '… reaches 10 score.' in the game log, and 2 more steps". Expanded, it is a wall of nested text: "It becomes true that / Any player in all players where that player's score is at least 10 / Remember reached as a list / ... End the game: ... one player wins".

17. **Track and Score are two separate numbers.** The piece moves on the Track, but "Score" is a separate VALUE. Nothing ties them together. I had to add the roll to Score by hand in the action. Expected one number. Tries: about 6 (the rest of the walkthrough was spent on this).

18. **The "Calculated" checkbox.** On Score, "Calculated" showed "Formula / Names: player / Not set. Edit" with the error "✖ Error: Unexpected input (line 1, column 1)". This is a typed formula box. I did not type into it and unticked it. The user asked me to avoid typed code, so I stopped. A first-time designer would be stuck here.

19. **Change when.** Score's "CHANGES / Change when" dropdown offered "An action", "The turn passes", "A piece moves". "A piece moves" was **disabled** with no explanation. I picked "An action". That auto-created "Score grows — Add 1 to your score", with When "Any move is done" and amount "1". Expected the roll amount. Tries: 4.

20. **The amount menu cannot see the die.** On that auto rule, "Amount to add" offered "the number of players / Top of 4 / Score / the current player's score / a number / Work it out / New value… / New calculation…". "The roll of the die" was not in the list. I deleted the auto rule ("Delete scoreGrows" toast). Tries: 2.

21. **Score change inside the action.** Opened "Roll and move", "+ Add step" → "Score ›" → "Add". Amount menu: "Dice · face", "Table · sides", "your supply · sides", "Score", "a number", "Work it out ›". "Dice · face" is what I needed, but the label does not say "the roll". Tries: 3. Result: "Then Add [the roll of the die ▾] to [your ▾] [Score ▾]".

22. **Accidental expand.** Deleting the auto rule left the "Reaches target" rule expanded (my click landed on it). Not a big issue, but it made the page very long.

23. **Problems count.** "▲ 4" then "▲ 3" then "▲ 2". Items:
    - "▲ Play · Turn never passes — Pass after each move" (fixed by clicking "Pass after each move"; the Turn card then reshaped into "Who / Clock / Add move / Ready-made / Step after / Rules").
    - "✖ Problem: A rule failed with 2 players: The game could not be set up: Expected a list or zone, not nothing." (also 4 players). **Never resolved.** I could not tell which rule or piece caused it.

24. **Try it blocked.** Clicked "▶ Try it" (top bar). Tab "Try it" showed "▲ Cannot start. The game could not be set up: The game could not be set up: Expected a list or zone, not nothing. See problems", with "No table yet". Expected a table with seats. Dead end. Tries: 2.

## The 5 worst problems

1. **Unreadable setup error blocks play.** "Expected a list or zone, not nothing" for 2 and 4 players, with no rule name, piece name or next step. "Try it" shows "Cannot start" and "No table yet". A designer cannot tell what to fix.
2. **The win number and the track are disconnected.** The piece moves on the Track, but the win is a separate "Score" value. The designer must add the roll to Score by hand in the action, and "Calculated" opens a formula box with "Unexpected input (line 1, column 1)".
3. **Options are greyed or disabled with no reason.** "Reaches a number", "Most", "Fewest" say "Needs a score". "In a line" and "Board full" say "Needs a board". "A piece moves" is disabled with no text at all. The word "score" is never explained.
4. **Rules appear that nobody asked for, and read like code.** "Reaches target" (a wall of "It becomes true that / Remember reached as a list / ...") and "Score grows — Add 1 to your score" appear on their own. The Game start row says "1 piece from Table" and is read-only, so it contradicts the track setup.
5. **The die roll is hidden and menus shift.** "Roll — needs a die" is greyed under "Make…" until a die exists, then the roll moves under "Die ›" > "Roll Die". Menus change as you build. Escape does not close them, and there is no close button. The amount menu lists "Dice · face" but not "the roll of the die", so the two labels for the same thing confuse.

## What was easy

- Creating the game from Blank: the name, min 2 and max 4 players were already filled in.
- The Board & pieces palette (Track, Pieces, Dice) is clear, and dropping items works.
- The "See problems" popup with "Add a move" / "Add an end rule" gave a clear next step.
- The action sentence builder: "Then Move each of [your pieces on] [Track] forward by [the roll of the die]" reads like English.
- Renaming the button text and adding "Roll Die" once found.
- Rules section headings (GAME START / TURN / DURING THE GAME / GAME END / VALUES) gave a good overview of the game flow.

## Scripting mistakes (not app problems)

- Some clicks timed out or hit hidden duplicate labels (e.g. "Game" matched the nav link as well as the menu item). I used DOM and position clicks instead.
- A malformed payload crashed my driver once; I restarted it and reopened the editor from its saved URL.
- Several rapid clicks on "−" registered only once, so I clicked one at a time.
- The "Rules" menu item and the "Rules" nav item both matched my text selectors at times.

None of these change the findings above.
