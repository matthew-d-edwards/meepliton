# Tally in Studio, first-time designer (run 1)

- Tester: an AI agent (Claude Haiku 5.5) acting as a first-time designer who cannot code. Did not read code, docs or earlier findings.
- Account: matt@dev.local
- Game: "Tally M", id `132a88f4-0ef8-4874-be46-001f1350be8a`, opened at `/designer/132a88f4-0ef8-4874-be46-001f1350be8a/studio`
- Screenshots (numbered 01 to 104 in order): `/tmp/claude-0/s/893675177782/scratchpad/cw50/keep/`
- Step log (raw, timestamped by me): `/tmp/claude-0/s/893675177782/scratchpad/cw50/steps.log`

## Outcome

Finished with a winner: played Try it to "Game over. Winner: Player 2" (Player 2 Score 6, Player 1 Score 2). Caveats: the "hand is empty at turn start" ending (item 7) was built but never reached in play, and Points cannot be limited to 1–9.

Per item:
- 1. Card, 16 pieces (Name text, Points number, Colour list Red/Blue): **built** (Points range 1–9 **built wrong**: entered values 1–9 by hand, but Studio does not enforce a range).
- 2. Places: Deck (nobody sees, starts with Card, shuffled at start), Hand (one for each player, only its player sees), Pile (everyone sees): **built**. Dealing 3 each at start: **built**.
- 3. Score (starts 0, on the table): **built**.
- 4a. Hand total (only that player sees): **built**; values checked in play.
- 4b. Reds (only that player sees): **built**; values checked in play.
- 4c. Standing Strong/Fair/Weak (only that player sees): **built**; checked in play.
- 4d. Top points of the Pile (0 when empty): **built**; follows the Pile in play (7, 9, 4, 8, 9, 3, and 0 when empty).
- 4e. Beats pile on each card (yes/no): **built**.
- 5. Lay (refuse "Too low", +1 Score, win at 6, otherwise draw one and end turn): **built**; Too low refusal, scoring, win, and turn passing checked in play.
- 6. Sweep button: **built**; checked in play (Pile to bottom of Deck, draw one, turn passes).
- 7. Turn starts with empty hand → game ends, most Score wins: **built, not exercised** in play.
- 8. Play to Game over: **done**.

Total deliberate steps: about 115 (clicks, typing, dropdown picks). Wrong turns: 6 (see Steps and the list in "Where I got stuck or guessed").

## Steps, in the order I did them

1. Signed in at `/sign-in` with Email and Password, then "SIGN IN".
2. On `/designer`, clicked "New game". Dialog: Name, "Start from" (default "Blank"), two player-count boxes (defaults 2 and 4), "Cancel", "Create".
3. Typed Name "Tally M", set the second player box to 2, left Start from as "Blank", clicked "Create". Studio opened, status "Saved".
4. Studio opening screen: left column "Game" and "Player", then PIECES with "+ Piece kind", PLACES with "+ Place". Centre: "Game" panel (Properties, Methods, Events, Rulesets). Right: "Try it" panel (Players, Seat, Restart, New shuffle, Step back).
5. Clicked "Player" tab. New property: typed "Score", Type number, Filled in "changes in play", Starts at 0, clicked "ADD". Score is "On the table" and "everyone sees".
6. Clicked "SAVE" (status "Saved"), then "+ Piece kind", typed "Card" in the "Name" form, "ADD".
7. In the Card panel, added properties: "Name" (Type text), "Points" (number), "Colour" (Type list; a "Values, one per line" box appeared; typed Red and Blue).
8. Clicked "+ Row" once, which made a blank row 1 (wrong turn: left in).
9. Clicked "Paste rows": textarea "Cells from a spreadsheet", "ADD ROWS". Pasted 16 tab-separated lines (Name, Points, Colour). Result: 17 rows.
10. Deleted blank row 1 with its "×": "16 pieces".
11. "+ Place": Name "Deck", kept "a pile or row" and "one, shared", clicked radio "nobody", Starts with "Card", "ADD". Panel shows "Starts with: 0 Card" and "Built in: count, top piece".
12. "+ Place": "Pile" with defaults (everyone, shared, Starts with nothing), "ADD".
13. "+ Place": "Hand", clicked "one for each player" and "only its player", "ADD". Table shows "Hand: empty" per player.
14. Clicked "Pile" in the PLACES list. Its "New property": "Top points", Type number, Filled in "worked out", "ADD". A WORKED OUT box appeared.
15. Top points formula: operator select → "the highest" → (second select) "Points" → (third select) "Card in this Pile". Line now complete.
16. Clicked "SAVE", clicked "Card" in the PIECES list. Card "New property": "Beats pile", Type yes/no, Filled in "worked out", "ADD".
17. Beats pile: Worked out by → "give back rules". Rule row "1 If [choose…] → give back [choose…]".
18. Set If left side to "this Card's Points", then operator to ">" (wrong turn: my first right-side pick landed on the left side; fixed), right side "Pile's Top points", give back "yes". The "2 Otherwise → give back no" line was already there.
19. Clicked "SAVE". Clicked "Player" tab. "New property": "Hand total" (number, worked out), "ADD".
20. Hand total formula: operator "the total of" → "Points" → "Card in my Hand". Set "Who sees it" (the select inside the WORKED OUT box, not the Score row's) to "only that player sees".
21. "New property": "Reds" (number, worked out). Operator "how many" → "Card in my Hand". Clicked "+ where" (a button), first select "one Card's Colour", "is", "Red". Set "only that player sees".
22. "New property": "Standing" (text, worked out), Worked out by "give back rules". Rule 1: If "my Hand total" "≥" number 15 → give back text "Strong".
23. Rule 2 (via "+ If"): If "my Hand total" "≥" 8 → give back text "Fair". Otherwise → give back text "Weak". Set "only that player sees".
24. Clicked "SAVE". Clicked "Game" tab. Clicked "Game starts" to expand; "+ line" → "Shuffle", then the Deck choice.
25. "+ line" → "For each", select "each player". Put the Move inside the loop: "+ line" → "Move", What moves "the top of Deck", count 3, Where it goes "that player's Hand" (wrong turns: first placed outside the loop; see wrong turns).
26. Did not save after the Game starts build; saved after the Sweep method was added (step 27).
27. Game tab Methods: "New method" typed "Sweep", "ADD" (the button players can press). Added lines: Move "everything in Pile" → "the bottom of Deck"; Move "the top of Deck" × 1 → "my Hand"; "End the turn".
28. Clicked "SAVE". Clicked "Card" → Methods: "New method" typed "Lay", "players do this with a Card from" "Hand", "ADD".
29. Lay lines: "Refuse… (checked first)" with If "this Card's Beats pile" "is" "no" → Refuse, reason "Too low". Move "this Card" → "Pile". "Add" number 1 → "my Score". "If" "my Score" "≥" 6 → "End the game, winner" "me". Move "the top of Deck" × 1 → "my Hand". "End the turn".
30. Clicked "SAVE". Game tab → "+ a turn starts": If "the current player's Hand's count" "=" 0 → "End the game, winner" "the player with the most Score". Clicked "SAVE".
31. Clicked "Restart" in Try it. Player 1 hand: Birch, Elm, Iris. Clicked Birch (a Lay). Pile top 7, Player 1 Score 1, turn passed.
32. Seat switched itself to Player 2. Clicked greyed Juniper: modal "Lay: Too low", "OK".
33. Player 2 Laid Dune (9). Turn passed to Player 1, who had only "Too low" cards and pressed "SWEEP". Pile emptied, Deck 8 to 9, Player 1 drew one.
34. Played the rest with a short loop of clicks: lay the highest card that beats the Pile, otherwise SWEEP. After 9 more turns: "Game over. Winner: Player 2".

## Where I got stuck or guessed

- **Standing needs "text" values:** I expected a text box. It appears only after "give back" is set to "text…". Guessed; it worked.
- **Hand total "who sees":** the worked-out box has its own "everyone sees" select, separate from the Score row's. I first changed the wrong select in my script; the second one (in the worked-out box) is the right one.
- **Top points "the highest":** the line needed three choices before it finished ("the highest", then "Points", then "Card in this Pile"). The line says "Not finished" until the third is picked. I did not know this at first.
- **Beats pile comparison:** I expected to compare a card with the Pile. Found it under "give back rules" → "If" → operator (=, ≠, <, ≤, >, ≥) → right side. Operator defaults to "=".
- **Nested "+ line" inside For each:** the list inside a loop has no "For each" option. Its wording changes too: "that player's Hand" inside the loop, "the current player's Hand" outside. I expected the same words.
- **Lay's "Refuse… (checked first)":** I could not tell what "(checked first)" means. It seems to mean the refusal is checked before the other lines. Did not confirm.
- **Win in Lay:** "End the game, winner" needs a choice ("me", "the player with the most Score", …). I chose "me".
- **Points 1–9:** there is no range control on a number property, so I could not enforce 1–9. Kept to the values I typed.
- **Standing "null":** while Standing's rule was half-built, Player 2's card showed "Standing: null" in Try it. Went away after the rule was complete.

## Worked-out numbers: how I found where to make one, what each way of making it offered, what I chose for 4a–4e

- **Where:** each worked-out value is a "New property" with "Filled in" = "worked out". On a place (Pile) or on a piece (Card) it shows up as a WORKED OUT box. On the Player tab it is per player.
- **Pile (Top points):** a formula with operator (a value, how many, the total of, the highest, the lowest, +, −, ×), a source (number…, the current player's Score, this Pile's count, …), then "Points", then "of" (Card in this Pile, Card in the current player's Hand, Card in Deck, Card anywhere).
- **Player (Hand total, Reds, Standing):** same formula builder with "my Score", "my Hand total", "my Reds", "my Standing", "Card in my Hand", and "+ where" filters.
- **Card (Beats pile):** yes/no, either "a calculation" (only a constant yes or no) or "give back rules" (If → give back yes/no, Otherwise).
- **What I chose:**
  - 4a: Player property "Hand total", number, worked out, "the total of Points of Card in my Hand", only that player sees.
  - 4b: Player property "Reds", number, worked out, "how many" of "Card in my Hand" where "one Card's Colour is Red", only that player sees.
  - 4c: Player property "Standing", text, worked out, give back rules: If my Hand total ≥ 15 → Strong; If my Hand total ≥ 8 → Fair; Otherwise → Weak; only that player sees.
  - 4d: Pile property "Top points", number, worked out, "the highest" "Points" "of" "Card in this Pile". Empty Pile shows 0.
  - 4e: Card property "Beats pile", yes/no, worked out, give back rules: If this Card's Points > Pile's Top points → yes; Otherwise → no.

## Dropdowns: what was offered vs what I needed

- **"Filled in"** (on each New property): changes in play / worked out (typed for each piece on Card). I needed "worked out" for 4a–4e. Clear.
- **"Worked out by"**: "a calculation" / "give back rules". I needed rules for Standing and Beats pile; "a calculation" only gives a constant.
- **Rule "If" left side on Card**: about 23 options (this Card's Name … New game property…). Long list; "my Hand total" is not offered on a Card rule.
- **Rule "If" left side on Player** (Standing): "my Score, my Hand total, my Reds, Pile's Top points, my Hand's count, the number of Cards in my Hand, Deck's count, …, any …, no …, how many …". Many options that look alike ("my Hand's count" and "the number of Cards in my Hand").
- **Right side of a comparison**: options are a different list again ("number…", "the current player's Score", "Pile's Top points", …). In the Refuse line the list is 23 long.
- **Formula source "of"** (Pile and Player): "Card in this Pile / Card in the current player's Hand / Card in Deck / Card anywhere" on Pile; "Card in my Hand / Card in Deck / Card in Pile / Card anywhere" on Player. Two different wordings for the same idea.
- **Move "What moves"** (top level): "the top of my Hand, the top of Deck, the top of Pile, everything in …". Inside For each: "the top of that player's Hand, the top of the current player's Hand, …" (ten options). Long.
- **Move "Where it goes"**: "my Hand / Deck / Pile / the bottom of my Hand / …" at top level, "that player's Hand / …" inside For each.
- **"+ line" in Game starts** (12 options) and **"+ line" inside Lay** (13 options, with "Refuse… (checked first)").
- **"End the game, winner"**: choose…, me, the player with the most Score, the player with the fewest Score, the player with the most Hand total, …, nobody (10 options).
- **Seat** (Try it): switches by itself when the turn passes.

## What Try it showed

- Game starts: Deck 16 → 10 after dealing 3 each; Player 1 Hand (3) with Birch, Elm, Iris. Hand total 18, Reds 2, Standing Strong (correct for those three cards).
- Player 1 Lay Birch (7): Pile top 7, Player 1 Score 1, turn passed to Player 2 (Hand total 20, Reds 0, Strong: correct for Dune 9, Juniper 3, Pine 8).
- Juniper (3) refused: modal "Lay: Too low" with "OK". Card also greyed out with "JUNIPER — Too low".
- Player 2 Lay Dune (9): Pile top 9. Player 1's cards all "Too low" (5, 6, 2 against 9) so Player 1 Sweep: Pile to bottom of Deck, Deck 8 → 9, Player 1 Hand (4), Pile empty, Top points 0.
- Hidden values: when the seat is Player 2, Player 1's card shows only Score and "Hand (N)". Hand total, Reds and Standing are not shown. Deck shows only a count. Same the other way round.
- Top points followed the Pile: 7, 9, 4, 8, 9, 3, and 0 when empty.
- Win by score: Player 2 Laid Juniper to reach Score 6 → "Game over. Winner: Player 2 | Player 1 — Score 2 | Player 2 — Score 6, Hand total 3, Reds 2, Standing Weak". Correct player won.
- Not checked: the "hand is empty at turn start" ending.

## Words I had to work out

- "Filled in" (changes in play / worked out / typed for each piece): what kind of value it is.
- "Who sees it" (table) vs "Who sees the pieces" (place): the first is for a value, the second for pieces.
- "on the table": a value shown on the table.
- "Built in: count, top piece" on a place.
- "Starts with: 0 Card" on a place (the 0 is the count before any rows exist).
- "kind of piece", "place".
- "give back rules", "give back", "Otherwise".
- "Refuse… (checked first)" and the "stop" checkbox.
- "+ where" (a filter on a count or a total).
- "that player" vs "the current player" vs "my" (inside Player and For each).
- "Unfinished line" / "Not finished" (shown at the top and on the row).

## The 5 things that would have helped most

1. A "deal N from A to each player" action. Right now dealing needs For each + a Move with a count, and the wording inside the loop changes.
2. A min/max on number properties (for Points 1–9).
3. Paste rows: say which column order is expected, and that a blank first row from "+ Row" must be deleted (or do not add it).
4. One set of words for the same thing at every level: "that player's Hand" vs "the current player's Hand", "Card in my Hand" vs "Card in the current player's Hand", "everyone sees" vs "everyone".
5. In the rule and formula builders, show a short sentence as it builds (for example "If this Card's Points > Pile's Top points → yes") and label each select by its role in the sentence. The two comparison sides look identical in the list, which cost me a wrong side twice.

## Scripting mistakes (not app problems)

- Used getByLabel("Name") and matched the form instead of the input; fixed with a form locator.
- getByRole("button", {name: "+ where"}) did not match; getByText did.
- Text inputs filled by index: put "Strong" into the Player "New property" box once; cleared it without clicking ADD.
- Selected the first matching dropdown instead of the right one twice (Beats pile left side; End the game right side).
- Filtered the nested "+ line" by an option it does not have, so a Move landed outside the loop; deleted and redone.
- Read input values with innerText, which does not show them; read values from the element instead.
- A "+ Row" click before "Paste rows" left a blank row to delete.
- The Lay card-click loop chose the highest beating card, not a considered play. The game was played for the test, not for strategy.
