# Walkthrough: "Suit Partners" from empty

**Tester:** subagent cw89 (first-time designer, no coding)
**Account:** matt@dev.local
**Game id:** 1f24efe6-edb2-4b6a-ba64-5cd12f064051
**Screenshots:** /tmp/claude-0/s/893675177782/scratchpad/cw89/keep/ (numbered 01 to 153)

## Outcome

Not finished: stuck at "winner must hold the led suit" (4 tries). Game end after 6 tricks and team scoring were not built.

Caveats: The first trick was played end to end in Try it and resolved correctly (Player 4 won with sun 8, took the trick, and led next). The off-suit refusal works. The rest of the rules are missing (see below).

## Effort

- Clicks and typed values: roughly 250 browser actions, most of them in the Card "play" method.
- Scripting mistakes: about 12 (listed at the end).
- Minutes: not measured. Rough estimate across the whole run is 2 to 3 hours.

## Stumbles, in order

1. **Doing:** Creating the Card piece kind. **Saw:** a default kind named "Piece" plus a stray "Place". **Expected:** the one kind I asked for. **Tries:** deleted both, then renamed.
2. **Doing:** Filling in 24 cards. **Saw:** "24 Cards have no suit/number" until every row was set by hand. **Expected:** the cross-product table to fill values. **Tries:** set each row (24 suit selects, 24 number inputs).
3. **Doing:** Adding the led-suit rule to the play method. **Saw:** a Refuse line that read "What is tested" with "Needs a reason". **Expected:** plain wording. **Tries:** picked options one at a time until the sentence read "Refuse when this Card's suit is not the game's led suit and there is a Card in my Hand where suit is the game's led suit because 'You must follow the led suit'". Worked.
4. **Doing:** Setting the led suit when the trick is empty. **Saw:** a Set line appearing under the "If" with the wrong condition. **Expected:** "If there is no Card in Trick -> Set the game's led suit to this Card's suit". **Tries:** correct after removing a duplicate.
5. **Doing:** Clearing the led suit when the trick ends. **Saw:** the Set added at the end of the branch, so it ran after the winner was chosen. **Expected:** the winner check and clear to run in the right order. **Tries:** rebuilt the branch in the order Add, End the turn, Move, Set.
6. **Doing:** Restricting the trick winner to led-suit cards. **Saw:** "who played the highest number Card in Trick" with a new where line reading "What is tested is". **Expected:** a plain "suit is the game's led suit" filter. **Tries:** (a) chose "a Card's suit" as the subject, which left a "Which piece" selector; (b) changed the wrong selector, which broke the Refuse line; (c) restored Refuse; (d) removed the where clause, which removed the whole End the turn step. Stuck after 4 tries.
7. **Doing:** Playing a trick in Try it. **Saw:** "Player 4: play sun Card" in the log with the turn unchanged, while the next run showed the winner taking the trick. **Expected:** a clear result for each card played. **Tries:** re-ran the same play and read the log and hand counts.

## The 5 worst problems

1. **Filter builder defaults are confusing.** Picking "who played the highest..." auto-adds a where line "What is tested is", and the piece selector offers "the top Card of...", "it", "this Card", "a Card's suit" with no clear meaning. I could not get "led suit" filtering on the winner in four tries.
2. **Steps inside one "If" run in list order and cannot be moved.** The up/down arrows only move whole lines. To reorder steps inside a branch I had to remove and re-add them. The end-of-trick winner must be chosen before the trick is moved to Discard, and nothing in the editor says so until Try it shows "Trick is already empty here".
3. **Removing a condition can remove the wrong thing.** The × beside a where clause once removed the whole End the turn step.
4. **Selectors look alike.** "is" and "is not" both match a plain "is" choice, and my scripts changed the wrong row twice. The on-screen sentence and the controls do not always agree (e.g. "suit of the top Card of..." versus "a Card's suit").
5. **Try it is cramped and card clicks are unclear.** The side panel needs scrolling to reach the hand, and the first click on a card sometimes only focuses it ("Tap or focus a piece marked i for details"). The log says "play sun Card" before the move is shown.

## What was easy

- Teams "partners sit opposite" set up correctly; Try it shows Team A (seats 1, 3) and Team B (seats 2, 4).
- Dealing 6 cards each with "For each player: Move the top 6 Cards of Deck to their Hand".
- Places (Deck, Hand, Trick, Discard) with visibility settings were clear.
- Refuse with a reason message ("You must follow the led suit") shows in Try it as a tooltip.
- "led suit" starts at nothing and shows as "led suit: --" on the table.
- The trick count and winner tricks won (Add 1 to tricks won) worked.

## Rules dropped or not built

- **Dropped:** Winner must hold the led suit. The current winner is the highest number among all four cards, so an off-suit high card can wrongly win a trick (only possible when that player has no card of the led suit, which the Refuse rule allows).
- **Not built:** Game ends after 6 tricks. No end-of-game rule was added.
- **Not built:** Team totals and the comparison of 3-3 ties. Individual "tricks won" counts exist, but no team total.
- **Not tested:** A full game to a winning team.

## Scripting mistakes (not app problems)

1. A selector matching "is" also matched "is not", so the wrong Refuse row changed.
2. `then also…` `.nth(0)` added a Move to the wrong branch (line 2).
3. `+ where` clicked at a guessed position opened the wrong row once.
4. "Which piece" and "the top Card of..." selectors were not found after a re-render; scripts timed out.
5. Clicking "Table" switched to Table view; the next script then saw a different layout.
6. "Restart" returns to the Game page scroll position, so card coordinates changed between runs.
7. Card clicks in Try it used fixed coordinates, which drifted when the panel scrolled.
8. A first-click focus was mistaken for a played card; the second run re-checked the log.
9. A "×" click on a where line removed a whole row (scripted, not manual).
10. Two Set lines were added under the same branch by accident and then removed.
11. An ordering error in the trick branch (End the turn after Move) was found only after a play-through.
12. Screenshots were taken per action, but not every screenshot was viewed before the next action in scripted batches.
