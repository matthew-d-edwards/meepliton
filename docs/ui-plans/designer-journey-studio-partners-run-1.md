# Walkthrough: "Partners" from empty

- **Tester:** cw82 (first-time designer, no code reading, Playwright only, headless Chromium 1400x900)
- **Account:** rick@dev.local
- **Game id:** 2a55356a-1f24-40c6-a8ac-dd4e877fa84d (name "Partners 1")
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw82/keep/ (numbered 01 to 123)
- **Scripts:** /tmp/claude-0/s/893675177782/scratchpad/cw82/ (s01.js to s123.js)

## Outcome

Not finished: stuck at the trick winner step. In Try it, the fourth card of a trick is refused with "Not allowed: Rule error: The game is stuck: nobody is left to act in phase 'play' (it is nobody's turn: 'current' was set to nothing)…".

Caveats:
- Working and checked in Try it: the deal (6 each, Deck empty after the deal), "Follow the led suit if you can" refusal, the Led suit set by the first card (shows "Led suit: sun"), turn passing to the next player.
- Not working: the trick winner lookup, so the winner never gets the point, the sweep to Discard never completes, and the winner never leads.
- Not built: team scoring check, end of game, and the 6-trick end.
- My guess at the cause (not confirmed): once a card moves into Trick it no longer has an owner, so "a Card's owner" for the winning card resolves to nobody.

## Effort

- Clicks and selections: not counted precisely. About 120 scripted runs, each with several clicks and selections.
- Scripting mistakes: see the section below.
- Time: not timed.

## Stumbles, in order

1. **Doing:** Clicked "NEW GAME" and set players to 4–4 with teams.
   **Saw:** Teams dropdown "no teams" / "partners sit opposite".
   **Expected:** Clear that "partners sit opposite" means Team A = seats 1 and 3.
   **Tries:** 1 (chose it; the team names are then shown in the Try-it panel).

2. **Doing:** Built the Card piece's suit with 24 rows.
   **Saw:** Each row needs its own suit and number typed or picked in a row dropdown.
   **Expected:** A bulk way to set suit and number over 8 numbers × 3 suits.
   **Tries:** 1 (typed each row).

3. **Doing:** Added the "Play a card" method's Refuse line.
   **Saw:** "Refuse… (checked first)" with "+ and" and "+ or", and many dropdowns with the same placeholder texts ("Compared with", "There is, or the number of").
   **Expected:** Dropdowns labelled by their role.
   **Tries:** 3 (the first two produced stray lines that needed deleting).

4. **Doing:** Built the trick-resolution event "this Card arrives at Trick".
   **Saw:** "Needs what happens", "Needs a value", "Needs which ones". Partial lines stay saved and survive a reload.
   **Expected:** Clear that a line is incomplete and cannot be saved in that state.
   **Tries:** 2.

5. **Doing:** Set the winner's point with "Add 1 to ... where ... the one with the highest number's owner".
   **Saw:** The "Whose owner" dropdown holds the card set ("the top Card of …", "the one with the highest…"). The "a Card's owner" dropdown holds the player. The label names do not match what they choose.
   **Expected:** Labels that say what each dropdown picks.
   **Tries:** 3 (reconstructed the line twice).

6. **Doing:** Ran a full trick in Try it.
   **Saw:** Players 1–3 played; Player 4's card returned "Not allowed: Rule error: The game is stuck: nobody is left to act…".
   **Expected:** The fourth card resolves the trick, the winner gets the point, and the winner leads next.
   **Tries:** 4 (stopped here per the 4-tries rule).

## The 5 worst problems

1. **Trick winner cannot be found after a card moves into Trick.** Try it stops with a rule error and nobody can act. This blocks every later step.
2. **Dropdown labels do not match their choices.** "Whose owner" holds the card set and "a Card's owner" holds the player; "Compared with" and "There is, or the number of" are reused on many lines.
3. **Incomplete lines are saved.** Partial lines persist across reloads and show only a "Needs …" note in the title bar.
4. **Action order inside a block is invisible.** Move-to-Discard must come after End the turn, because the winner lookup reads the Trick. Nothing in the UI says the actions run in order.
5. **Card faces show suit only.** The table card shows "sun" but not the number; the number appears only in a detail line bottom-right ("sun Card sun · number 7"). Players cannot see the number while playing.

## What was easy

- Creating the game and setting 4–4 players with partner teams.
- Places (Deck, Hand, Trick, Discard) and the "Starts in" setting.
- The deal: "Move the top 6 Cards of Deck to their Hand" for each player, verified in Try it.
- The off-suit refusal message is clear: "Play a card: Follow the led suit if you can", with an OK button.
- Try it shows whose turn it is and each player's hand count.

## Scripting mistakes (not app problems)

- Mixed text and label selectors failed; fixed by using getByText with exact matching.
- Created extra places (a duplicate Deck and a stray Place) by repeated runs; a delete clicked the wrong sidebar item; fixed by deleting by exact button name.
- Clicked × by coordinates after the layout moved, which removed the wrong line once; rebuilt that line.
- Clicked Try-it hand cards before scrolling the panel, so the click landed on empty space; fixed by scrolling the panel first.
- Replayed the trick from Restart each run, so clicks depended on the same deal. This works because the deal repeats on Restart, but it is fragile.
