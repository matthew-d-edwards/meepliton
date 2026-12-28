# Walkthrough: "Pairs Table" from empty

- Tester: Playwright driver, no prior knowledge of the code (rules given in a brief; no source, docs, JSON view or API used to make progress)
- Account: rick@dev.local
- Game id: 59bc8801-a1a2-448b-9347-fa9776e76a42 (named "Pairs Table 2")
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw86/keep/ (numbered; key ones listed under Stumbles)

## Outcome

Not finished: stuck at the trick-resolution step. Every play that completes a trick is refused with "Not allowed: Card · play, line 3: nobody is next: a piece in a shared place has no owner. Use "who played …"". After two different fixes for that step (owner of the winning card, then "who played a Card"), the fourth card of a trick cannot be played, so no trick is ever resolved, no points are counted, and the game cannot reach its end.

Working so far (verified in Try it):
- 24 cards (3 suits × ranks 1–8) generated; deal of 6 each, deck emptied.
- Teams: Team A = Players 1 and 3, Team B = Players 2 and 4 (shown in the Try it seat cards).
- Lead card goes to Trick and the turn passes to the next player.
- Follow-suit rule: Player 2 holding a sun, playing a moon, got "play: Must follow the led suit" with an OK button, and the card stayed in hand.

Not built or not working: winner leads next; trick points to the winner's team; moving the trick to Discard after resolution; end of game after 6 tricks; team comparison and winning team.

## Effort

- Clicks and typed steps: roughly 250 browser actions (estimate; the count was not logged while working).
- Scripting mistakes: 9 (listed below).
- Minutes: not timed.

## Stumbles, in order

1. **Adding a piece kind.** Doing: clicked "+ Piece kind" by coordinates. Saw: two extra kinds "Piece" and "Piece 2" appeared. Expected: one new kind. Tries: 1; deleted each via the sidebar and Delete.
2. **Adding a place.** Doing: clicked "+ Place" twice. Saw: an extra place "Place". Expected: one place. Tries: 1; renamed it to Trick.
3. **Making the 24 cards.** Doing: "Make pieces" with Kind and rank. Saw: a Kind property with blank rank values. Expected: a generator producing each combination. Tries: 2; cleared rows and used "of every Kind × rank" with "+ 24 pieces" (correct: 24 pieces).
4. **Rank range.** Doing: typed 1–8 into the range. Saw: the number became "11…88" from appended digits. Expected: 1 to 8. Tries: 2; select-all then type. Now shows a warning "outside 1–8" if wrong.
5. **Dealing.** Doing: Game starts → shuffle, then "For each player: Move the top 6 Cards of Deck to their Hand". Saw: Try it shows deck 24 → 0 and each hand 6. Expected: this. Worked on first try once the line was in place.
6. **Play method.** Doing: "+ method on Card", typed "play". Saw: the method did not appear after a reload because the name field was empty. Expected: the method to stay. Tries: 2; typed the name in the same step.
7. **Follow suit.** Doing: built "If this Card's Kind is not Kind of the bottom Card of Trick and there is a Card in my Hand where Kind is Kind of the bottom Card of Trick → Refuse 'Must follow the led suit'". Saw: the Try it sentence reads the same way and the refusal works. Expected: this. Worked. The leader is exempt because the Trick is empty (not separately tested).
8. **Trick result, the "+ …" chain.** Doing: added the count check, then Add 1 to the winner's tricks, then Move Trick cards to Discard, then End the turn. Saw: the line grows into a sentence that wraps across three lines and is hard to read; each new select opens into a different nested row. Expected: a clear, flat list. Tries: 4+ across the step.
9. **Choosing the winning card.** Doing: "Which piece" → "the only one with the highest…", Card in Trick, where its Kind is Kind of the bottom Card of Trick, property rank. Saw: the Try it text reads "the only Card in Trick where Kind is Kind of the bottom Card of Trick with the highest rank's owner". Expected: correct. Worked, but it took about 12 selects.
10. **Winner leads next.** Doing: End the turn, target "a Card's owner" of the winning card. Saw: Try it refuses the 4th play: "Not allowed: … nobody is next: a piece in a shared place has no owner. Use 'who played …'". Expected: the winner's seat is next. Tries: 2 (owner; then "who played a Card"). Still refused. Stuck.

Screenshots for these: keep/ folder, files 01 through 99 (creation), 100–116 (trick result), 117–134 (follow-up edits), 135–161 (testing and the refusal). Key: keep/141 to keep/143 (follow-suit refusal), keep/157 (the "Not allowed" message), keep/161 (who played).

## The 5 worst problems

1. **Trick results are a single long sentence of selects.** The Add, Move and End-the-turn steps all live in one If line; the panel grows past three lines and the actions are hard to find.
2. **No way to say "the winner of the trick".** Shared places (Trick, Discard) have no owner, so "a Card's owner" and "who played a Card" both fail at play time, even though the card was played by someone. The message names "who played" but it does not resolve here.
3. **Stray defaults appear when adding things.** Clicking "+ Piece kind" or "+ Place" creates extra entries that were not asked for.
4. **Follow-up edits reset the Try it view.** After a page change, the Try it panel often shows an older game or a fresh deal, so it is hard to tell which state a test ran from.
5. **Selects that do not take a mouse click.** Native dropdown options cannot be clicked in the browser; keyboard selection or typing the option name is needed, and the Try it text is the only sure check.

## What was easy

- Creating the game and the four players, with a team setup that is one dropdown.
- Generating the 24-card deck from "of every Kind × rank".
- The deal line in Game starts; the Try it count updated at once.
- The follow-suit refusal: one line with a plain-English message that showed in Try it.
- The Try it panel's sentence for each line, which made it easy to check the rules.

## Scripting mistakes (not app problems)

1. Clicking sidebar items by coordinates after a toast shifted the layout, which created extra items.
2. Typing into a field appended to the old value instead of replacing it.
3. Native select popups ignored mouse clicks on options; selectOption by label timed out on some selects.
4. Reloading the editor did not reset the Try it state, so a later run read a stale game.
5. A helper click on the Try it hand landed on a different card once the panel had scrolled.
6. Some clicks on the 8 of sun in Try it did not register on the first attempt, so an extra click was needed.
7. Reading hand cards by a fixed y-range missed a row when the layout moved.
8. Not every run of the Try it deal was the same, so the scripted moves had to read the hand each time.
9. One run's keyboard typing selected the wrong option ("the top Card of …" instead of "the bottom Card of Trick") and was only caught by a screenshot.
