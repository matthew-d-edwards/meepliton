# Walkthrough: "Colour Match 1" from Blank

- Tester: Claude (Haiku 5.5), playing a first-time board game designer who cannot code. Not a developer; no source, docs or API read.
- Account: rick@dev.local (game designer at http://localhost:5173).
- Game id: `ffea2b41-47a8-44a5-ae7c-d2cf06208b73` (name "Colour Match 1", created from NEW GAME, players 2–3).
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw65/keep/` (001 to 107, in order). Driver and step scripts: `/tmp/claude-0/s/893675177782/scratchpad/cw65/`.

## Outcome

Finished with a winner. Try it, 2 players: "Game over. Winner: Player 1. Player 1 — Score 4. Player 2 — Score 3."

Caveats:
- The winning run was 2 players. The game is set to 2–3 players and Try it defaults to 3. With 3 players the deal uses all 12 cards (4 each), so the Pile start card never exists. Try it then shows "Deck: empty", "Pile: empty" and "PLAY — Must match colour or number" for every card. I did not play the 3-player game to the end, so I cannot say whether it softlocks. The Draw method is meant to pass on an empty deck; I did not test that in Try it.
- The spec's counts (12 cards, 4 each, plus one face-up pile card) do not fit 3 players. The editor gave no warning about this. I built the rules as written and reported the gap rather than changing the spec.
- Deviations I made to make the rules work: the start deal uses a "For each player" loop with four Move lines, the Pile start Move runs after it, and a "Refuse" check blocks a non-matching card. Score is a player property; "End the game, whoever has the most Score (ties share) wins" runs after a play when the player's hand is empty.
- Theme: Felt. Table view: opened once and moved the Deck part (drag, then Done).

## Effort

- App actions: about 150 (clicks, typing, dropdown choices, drags). Scripts run: 119.
- Scripting mistakes (not app problems): 11 (see the last section).
- Time: about 75 minutes (estimate; I did not time each step).

## Stumbles, in order

Format: doing -> saw (quoted) -> expected -> tries.

1. **Design a game -> NEW GAME** -> dialog "New game" with "Name", "Players 2 — 4" -> expected a clear way to set 2–3 -> changed the second box to 3. OK, one try.
2. **Piece kind: "+ Piece kind"** -> "Piece kind name" box, "Starts in", "+ New place" -> expected to name the place first -> the inline place form opened under the piece form with its own "Add" button (small) and a separate big "ADD" below it. The big "ADD" was out of view until the panel scrolled. Tries: 2 (the first ADD click missed because the inline "Add" button was the one I needed).
3. **Card piece "How many"** -> it showed "0" while Try it already showed "Deck (1)" -> expected the count to match what Try it shows -> set it to 12, then "Deck (12)". One try.
4. **Property "Colour", Type "list"** -> "Values, one per line" box -> entered red / blue / green -> table of 12 pieces appeared, all set to "red" -> expected an even split -> set each of 12 dropdowns by hand (4 red, 4 blue, 4 green). The "Paste rows" button was there; I did not try it.
5. **Property "Number", Type "number"** -> "from [ ] to [ ]" and "outside 1–4" beside every row, each row "0" -> expected a 1–4 choice list -> set the range to 1 and 4, then typed 1–4 into 12 boxes. "outside 1–4" stayed on row 12 until I clicked away.
6. **Card face: "Show something more"** -> "Colour as words in the middle" and "Number as a badge in the bottom band" -> expected something that shows colour clearly -> accepted the defaults; the card reads "red" as small text on the face.
7. **Place "Hand"** -> "How many: one for each player, overlapping" -> "Who sees the pieces: only its player" -> "Starts with: nothing" -> the Try it panel then showed "Hand: empty" for each player. Good.
8. **Place "Pile"** -> "one, shared", "everyone" -> Try it "Pile: empty". Good.
9. **Game starts -> "+ new line"** -> "Shuffle" -> "Needs a place" -> chose Deck -> "Shuffle Deck" -> expected clear. Good.
10. **"+ new line" -> "For each"** -> "Needs what to go through" -> options "Each / each player / each Card / ..." -> chose "each player" -> "Needs a line inside" -> my first Move landed at the top level (my wrong dropdown; the outer and inner "+ new line" look the same). Tries: 2.
11. **Move: "What moves" / "Where it goes"** -> "the top of Deck" and "each player's Hand" -> the sentence "Move the top of Deck to each player's Hand" read well. Then the Try it hands: 5 / 2 / 5 at first, which I traced to my fifth duplicated Move line, not the app. Four lines gave 4 / 4 / 4.
12. **Copy icon (⧉) on a line** -> duplicated the line inside the loop -> expected a "repeat 4" option -> I copied three times and got five lines. No count control. Deleted one.
13. **Pile start Move** -> "Move the top of Deck to Pile" -> the deck was already empty after 4 cards × 3 players -> Try it "Deck: empty". This is the spec gap (see Outcome).
14. **Method "Draw"** (New method, "a button players can press") -> "Turn stays" label -> "+ End the turn" -> "End the turn next: the next player". Then the Move destination changed name: "each player's Hand" in the loop but "my Hand" in a method. Tries: 2.
15. **Player: "Score"** -> "when it changes" link, "Who sees it: everyone". Try it "Score: 0" under each player. Good.
16. **Card method "Play"** -> "players do this with a Card from [choose a place]" -> Hand -> "choose: a Card from Hand, one I choose". Good.
17. **"+ new line" -> "If…"** -> "What is tested" -> "=" -> "then…". The condition builder needs four dropdowns per clause ("this Card's Colour" / "is" / "Colour" / "of" / "the top Card of Pile"). Expected some shorter way. Took about 12 steps for one comparison.
18. **"+ or" / "+ and"** -> a second clause appeared with "What is tested" and "=" but the layout shifted under the first clause's "×" button. I checked each after every change.
19. **"is" vs "=" operators** -> "is not" in the first dropdown (colour), but "≠" in the number clause (a different dropdown with "=|≠|<|≤|>|≥"). Same meaning, two words. Tries: 2 (found "is not" by reading the options).
20. **"+ otherwise"** -> "Otherwise → then…" with "then stop" and "Needs what happens". Tried it first.
21. **"+ new line" -> "Refuse… (checked first)"** -> "If [What is tested] = → Refuse [reason]" appears at the top of the method. Good: illegal plays are blocked. The reason box is a single line.
22. **End-the-game line** -> "there is no" / "Cards in my Hand" -> "End the game, who wins: Who wins" -> "whoever has the most Score (ties share)". New lines are added at the bottom, so I had to press ↑ to put it before "End the turn". Easy to miss.
23. **Games list** -> "○ 1 to do" and "PLAY" greyed before I had a Play method. The list does not say what the one to-do item is. After the game was complete it showed "✔ Ready to play" and PLAY enabled.
24. **Try it: 3 players (default)** -> "Deck: empty", "Pile: empty", "PLAY — Must match colour or number" -> expected a playable start -> changed to 2 players and restarted. With 2 players: "DECK (3)", "PILE (1)" and the hand highlighted what could be played (greyed = refused). Worked.
25. **Try it play** -> clicking a highlighted card scored 1 and moved it to the Pile; the turn passed; "Game log" entries read "Player 2: chose something" (vague). Playing to the end took 8 moves; the last card ended the game with "Game over. Winner: Player 1".
26. **Theme "Felt"** -> the whole Try it panel changed to green, serif type. Easy.
27. **Table** -> opened "Table" and saw a banner: "The game changed; replayed 0 of 7 moves. Move 1 is no longer allowed (Play: Must match colour or number)." The "Players" box showed 3, and then 2 on a later screen, without my changing it. I could not tell whether anything was broken.
28. **Table, moved one part** -> dragged the "Deck" label; the Deck part moved left and a toolbar appeared ("←", "↑", "↓", "→", "Narrower", "Wider", "Shorter", "Taller", "Done"). Clicked "Done". Easy.

## The 5 worst problems

1. **Three players cannot start.** 12 cards, 4 each to 3 players, leaves none for the face-up Pile card. The editor gives no warning. In Try it with 3 players: "Deck: empty", "Pile: empty", and every card shows "Must match colour or number" when played.
2. **Same idea, different words.** "each player's Hand" (in a loop), "my Hand" (in a method), "the top of my Hand" vs "the top Card of my Hand", "is not" vs "≠". I had to read option lists each time to know which one meant "this player".
3. **Nested "+ new line" dropdowns look identical**, and copy (⧉) has no repeat count. A line lands wherever its dropdown sits; I put a Move at the wrong level, and copying three times gave five lines instead of four (deal came out 5 / 2 / 5 until fixed).
4. **Setting up 12 cards is 24 separate entries.** Every colour and number defaults to "red" and "0" with "outside 1–4" warnings. "Paste rows" exists but was not tried; no fill-in-a-pattern option.
5. **Table view banner with no explanation.** Opening "Table" showed "The game changed; replayed 0 of 7 moves. Move 1 is no longer allowed (Play: Must match colour or number)." and the Players box changed from 3 to 2 without my input. A designer cannot tell what changed or whether the game is broken.

Also noted (not in the top 5): the card's "How many" showed 0 while Try it showed a deck of 1; the games list shows "○ 1 to do" with no explanation.

## What was easy

- Creating the game and piece kind, and the deck/hand/pile place forms, with the "Who sees the pieces" and "Starts with" choices.
- Try it: it played the game live as I built it, showed "Choose" highlighting, and greyed out refused cards.
- Refuse reason text appears directly on the card in Try it.
- Themes: one click, applied at once.
- Table view drag and the Done button.
- The sentence summaries under each rule ("Move the top of Deck to each player's Hand") read like plain English and confirmed what I had built.

## Scripting mistakes (not app problems)

1. The first driver port (9333) was in use by another agent; I moved to a free port.
2. Typed "Number" into the Colour property's name box (focus was still on it); renamed back to "Colour".
3. A `text=Game` click matched the top-bar "Games" link and took me to the list.
4. A `text-is("EDIT")` selector timed out; used a position click.
5. Picked the wrong "+ new line" dropdown; the Move went to the top level. Deleted and redid it.
6. Duplicated a Move line one time too many (5 lines); the 5 / 2 / 5 deal was my extra line. Removed it.
7. Several `text-is("ADD")` and `aria-label` selector timeouts; switched to positional clicks.
8. A `:text` click after typing a number hit the Play method name field region; the End-the-turn line still got added, but I did not confirm the click target at the time.
9. Mouse-wheel scrolls landed in the piece table instead of the page; scrolled from a point below the table.
10. Two dropdown lookups returned null after an earlier change re-rendered the page; re-queried each time.
11. The Table "Players" box value was read from a screenshot after a re-render; not a script error, noted for completeness.
