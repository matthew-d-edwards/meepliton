# Walkthrough: "Crew Tricks" from empty

**Tester:** cw90 (first-time designer, browser only; no source, docs or API used for progress)
**Account:** rick@dev.local
**Game id:** 7c8f08b6-1161-4b1f-a158-4aad479a5e7f (game name "Crew Tricks 6")
**Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw90/keep/ (numbered 01 to 123; `-ERR` files are error captures)

## Outcome

Not finished: stuck at scoring each trick for both partners (the second Add line targeting the leader's partner's Team tricks), after 4 tries. Not yet built: turn passing beyond the Leader, end of game after 6 tricks, team points comparison, winner announcement, and a Try it playtest of the full game.

## Effort

- Clicks and runner calls: roughly 120 browser actions, each followed by a screenshot. Exact click count not tallied.
- Scripting mistakes: about 9 (listed below).
- Time: roughly 2 hours of wall-clock, mostly on the condition builder.

## Stumbles, in order

1. **Adding a Card with per-piece values.** Doing: set "How many" to a range. Saw: "1 of every Number 1–8 ☑ and Suit ☑" replaced the 24-row grid; warning read "24 Cards have no Suit · fill 1 to 8 for each Suit", which named the wrong range. Expected: the grid stays and the warning matches the range. Tries: 2 (the stale warning cleared after a reload).
2. **Stage "+ method on Card".** Doing: add the Card method from the Play stage. Saw: the app navigated to the Card page instead of adding it to the stage. Expected: a method line added to Play. Tries: 2.
3. **Refuse line (follow the led suit).** Doing: build "Refuse when … there is a Card in my Hand where its Suit is the game's Lead card's Suit". Saw: selecting "What is tested" in a nested row replaced the first condition's select; the AND rows look like they belong to the wrong line. Expected: the first condition stays put. Tries: 2 (one rebuild). Summary read back correctly: "Refuse when this Card's Suit is not the game's Lead card's Suit and there is a Card in my Hand where its Suit is the game's Lead card's Suit because "You must follow the led suit when you can"".
4. **Try it before turn logic.** Saw: warning "Nobody can move, and no rule says what then — Game › nobody can do anything". Expected: no warning once the method is valid. Tries: 1 (this is expected until turn logic exists, but the wording gave no hint of what to add).
5. **Trick-winner step.** Doing: "Set the game's Leader to who played the highest …". Saw: "who played the highest" offers Number, not a suit-filtered highest. Expected: a clear way to say "highest card of the led suit". Fixed by adding "+ where its Suit is the game's Lead card's Suit", then "the top Card of …" to "the game's Lead card". Tries: 3.
6. **Add amount.** Doing: type 1 into an Add. Saw: "number…" opens a bare number box with no label; the value only sticks after a blur. Tries: 2.
7. **Team tricks for the partner.** Doing: a second Add to "a player's partner's Team tricks". Saw: target reads "…'s partner's Team tricks" with no base player picker; the "Which player" select vanishes. Expected: a picker for the base player. Tries: 4 (set via What changes, via Which player, via the target select, via clicking the target). Stopped per rule. Line removed so the game is saved clean.
8. **Status labels.** Saw: header "Needs a player" and "Needs what to test" stayed after the sentence was complete. Expected: the header clears when the line reads complete. Tries: 1 (noticed, not fixed).

## The 5 worst problems

1. **Partner base player cannot be picked** (stumble 7). Team scoring is blocked; the sentence shows "…'s partner's" with no way to name the partner's base.
2. **Nested condition builder loses the first condition** (stumble 3). Picking "What is tested" in a nested row can overwrite the first row's select.
3. **"+ method on Card" navigates away** (stumble 2). Adding a method from Stage goes to the Card page instead.
4. **Range settings silently change the piece model, and the warning names the wrong range** (stumble 1).
5. **Stale "Needs …" header labels** (stumble 8). The header keeps saying "Needs a player" or "Needs what to test" after the line reads complete, so it is hard to tell what is still missing.

## What was easy

- Creating the game and setting 4 players with partners sitting opposite; Try it showed Team A on seats 1 and 3 at once.
- Piece kind "Card" with a Suit list (sun, moon, star) and a Number property; all 24 cards read back correctly.
- Dealing: "For each player … Move the top 6 Cards of Deck to their Hand" dealt 6 each; Deck emptied.
- Place Hand "only its player sees" and Trick "everyone sees" were clear radio-like choices.
- Set/Add/Move lines read as plain English in the summary sentence once complete.

## Scripting mistakes (not app problems)

1. Runner started on about:blank; fixed by reopening the stored URL.
2. Exact text match failed on uppercase-rendered buttons; switched to case-insensitive matching.
3. Name box was located by checkbox index; switched to coordinates.
4. ADD control is a div, not a button; clicked by coordinates.
5. Number cell fill only partly ran because the piece list collapsed; fixed by expanding the list each run.
6. `selhas` picked the first select with a matching option and overwrote the first condition; replaced with position and shown-text selectors.
7. Scroll position was unreliable between runs, so coordinate clicks sometimes hit the wrong element.
8. Used a select lookup whose needle had a straight apostrophe where the page uses a curly one, so a lookup missed.
9. Typed the trick-count target number before the number box had rendered; a re-run fixed it.
