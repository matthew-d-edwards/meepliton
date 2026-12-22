# Blackjack designer journey, run 8 (build steps)

- **Tester:** AI agent (Haiku 5.5), playing a first-time designer who cannot code. Built only through the browser.
- **Account:** rick@dev.local
- **Game:** "Twenty-One R8", id `bc3270b1-4c24-43fe-9e75-8b18c15a0dda`, started from Blank (1–5 players).
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw25/keep/ (numbered 001–057 in order)
- **Step log (raw):** /tmp/claude-0/s/893675177782/scratchpad/cw25/steps.md
- **Time:** about 17 minutes from first click to second hand finished (21:58 to about 22:15 UTC).

## Outcome

- **Items done:** 1 to 8, all of them. None partly, none skipped.
  - Item 1 (players, two decks, card values): done in 2 steps (the deck's "Number cards count their number" option fills in J Q K = 10, A = 1 or 11, best total 21 by itself).
  - Item 2 (Hit / Stand): done in 5 steps through "Add a move" → "Draw from Draw pile"; the same dialog also made Stand, the "skip finished players" rule, the 21 bust rule and the per-player total.
  - Item 3 (running total): came with item 2 automatically ("Total of points — each player" on each seat).
  - Item 4 (deal two each at start): done via the Draw pile piece → AT START "Deal", changing 1 to 2. Not from Rules.
  - Item 5 (dealer, one face down and one face up): done with a shared "Dealer" hand plus two dealer start rows (face up, face down).
  - Item 6 (dealer draws to 17): done in one "Yes" answer, the value 17 was prefilled.
  - Item 7 (winners): done in one click ("Everyone who beats Dealer's total", not over 21, otherwise everyone not over wins).
  - Item 8 (two hands): both played to "Game over" in Try it.
- **Total build steps (clicks + typed fields, login and test play excluded):** about 47, of which **12 wrong turns**.
  - Right-route: 35. Wrong: 12 (see groups below).
- **Hand 1** (first shuffle, 2 players):
  - Player 1 (You): 10♠ 2♦ K♥ = 22, busted.
  - Player 2: A♣ Q♥ = 21.
  - Dealer: 5♥ (face up), Q♣, Q♥ = 25, busted.
  - Announced: "Game over. Winner: Player 2" and "Dealer has finished drawing." **Right** (dealer over 21, so everyone not over 21 wins; Player 2 at 21 wins; Player 1 busted).
- **Hand 2** (after "New shuffle"):
  - Player 1: 5♠ 7♦ 3♥ J♠ = 25, busted.
  - Player 2: 5♣ Q♣ 6♥ = 21.
  - Dealer: Q♦ (face up), 8♣ (turned up) = 18; stopped because 18 is at least 17.
  - Announced: "Game over. Winner: Player 2." **Right** (21 beats 18 without going over).
- **Checks run:** header check popup reports "Not stuck (30 games, 1 and 5 players)" and no problems at the end.

## Steps, in the order I did them

Numbers are my own. "R" = right route, "W" = wrong turn, "S" = scripting slip (not counted as a build step).

### Group A: account and new game (5 steps, all R)

1. (login, not counted) Typed "Email" and "Password" (labels), clicked the sign-in button. S: first click used the uppercase text "SIGN IN" as the accessible name, which timed out; retried with the name "Sign in". Logged in.
2. R: Clicked "NEW GAME". Dialog "New game" opened: Name, Start from (Blank), Players (2 and 4). Why: the only way to start a game. Happened: dialog shown.
3. R: Typed Name "Twenty-One R8".
4. R: Typed Players 1 and 5 (aria "Fewest players", "Most players"). Left "Start from" at "Blank".
5. R: Clicked "CREATE". Game page opened: Min players 1, Max players 5 already right.

### Group B: the deck (5 steps, all R)

6. R: Left nav "Board & pieces". Why: the table shows parts to add. Happened: palette of "TABLE PARTS" and "GAME THINGS" (Deck, Pile, Hand, Value and so on).
7. R: Clicked palette "Deck". Dialog "Deck": count (1) "deck".
8. R: Typed "2" → "decks".
9. R: Clicked radio "Number cards count their number". Happened: "J Q K = 10", "A = 1 or 11", "Best total not over 21" appeared, all prefilled right. One step for item 1.
10. R: Clicked dialog button "Add". Happened: "Draw pile (104)" placed on the table; toast "Added 2 decks of 52 cards. · Also: Shuffled at the start".

### Group C: Hit and Stand (8 right + 2 wrong)

11. W: Left nav "Rules". Clicked "+" beside "GAME START". Picker "Game start" offered only "Draw pile · Shuffle". Typed "deal" into "Find": "Nothing found". Why wrong: I expected a deal to live in game start. (W1 = steps 11–12, 2 steps)
12. (see 11)
13. R: Header "Add a move" (I clicked it by accident; my selector matched it first). It opened "What can players do?": "Draw from Draw pile · draw, hit, take, deal, top, move". Why right: it is the Hit I wanted.
14. R: Clicked "Draw from Draw pile". Dialog "Add a move": "Let players draw from Draw pile?", Name, "then their turn" (ends / goes on), "Their hand is seen by" (everyone / only them), checkboxes.
15. R: Typed Name "Hit".
16. R: Clicked "goes on". Happened: "…until they press [Finish]" field and "or ☑ their Total of points goes over [21]" appeared.
17. R: Typed "Stand" into the Finish field (the button name). Checkbox text changed to "Stand button (finished for this round)".
18. R: Clicked "everyone" (default was "only them").
19. R: Clicked "Yes". Toast: "Added Draw. Also: Hand for each player, seen by everyone · Only while Draw pile is not empty · Stand button (finished for this round) · Skips anyone finished for this round · Total of points (each player) · Hit only while Total of points is under 22 · When Total of points goes over 21: finished for this round."
   Happened: TURN now reads "On your turn, one of: Hit … / Stand …"; DURING THE GAME two rules; VALUES "Total of points — each player". One dialog gave me item 2 and most of item 3.
20. W: Rules header "Add ▾" → "Move" → same "What can players do?" list; then "Add ▾" → "When…" → "Game ›" (no game start trigger, only "Everyone is finished for this round", "After 20 turns", "It becomes true that"); then "Add ▾" → "Ready-made" ("Draw up to", "Tricks", "Secret pick", "Take turns", "Bid", "Keep drawing"). None deal. (W2 = 7 steps, dropdown exploration)

### Group D: deal to start (6 steps right, 1 wrong)

21. W: Left nav "Board & pieces", then I clicked empty space that selected the "Actions" table part (my coordinate error). (W, 1 step)
22. R: Clicked the draw pile piece (the "104" box). Toolbar "Draw pile | Edit | Count | Off | Delete".
23. R: Clicked "Edit Draw pile" (the toolbar button). Piece panel: WHO SEES (Shared / Each player; Draw pile is seen by Everyone / Top only / Nobody), Layout (Pile / Row / Fan), PLAYERS CAN… (Hit), WHEN…, AT START… (Shuffle Draw pile).
24. R: Clicked "+" beside AT START…. List: "Shuffle", "Deal". Clicked "Deal". Happened: "Deal 1 from Draw pile to each Hand" with Do/Deal count, from, to, face up/down.
25. R: Changed the count to 2 (typed in "How many"). Happened: "Deal 2 from Draw pile to each Hand"; each seat shows 2 cards. Autosaved.

### Group E: dealer (5 right + 2 right prompts + 1 wrong misclick)

26. R: Palette "Hand". Dialog "Hand": Whose ("Each player" / "Nobody — one shared spot"), Seen by ("Everyone" / "Only them"), "☑ Total of points in Hand 2 (each player)".
27. R: Clicked "Nobody — one shared spot" → Seen by "Everyone" / "No one", Name field.
28. R: Clicked "Everyone" (scoped inside the dialog). (S: first attempt hit the header overlay.)
29. R: Typed Name "Dealer". Clicked "Add". Happened: "Added Dealer. · Also: Total of points in Dealer". Shared spot shows "Dealer: empty", "Total of points in Dealer: 0".
30. W: I clicked where I thought "AT START +" was on the Dealer panel; the layout had shifted, and it opened a Deal row "Deal 2 from Dealer to each Hand" (wrong source and destination) and popped the prompt in step 31. (my coordinate error)
31. R (prompt): "When everyone is finished for this round — Does Dealer play by itself after the players are finished? If yes: turn its cards face up, then keep drawing until its total is at least [17]. Yes / No". Clicked "Yes" (17 is right).
32. R (prompt): "When Dealer stops: who wins?" → "Everyone who beats Dealer's total — not over [21] — if it goes over, everyone not over wins", "Highest total", "Nobody", "Decide later". Clicked the first. Toast: "Added: Dealer turns its cards up, then keeps drawing until its total is at least 17. Also: The game ends when Dealer stops · Winner: Everyone who beats Dealer's total."
33. W: To fix the wrong row, I used selectOption on "Which place" (the "to" select) to "Dealer". It silently changed the sentence to "Move the top 2 of Dealer to Dealer" and opened "Place to take from". (W, 1 step)
34. R: Chose "Draw pile" in "Place to take from". Row: "Move the top 2 of Draw pile to Dealer, face up".
35. R: Typed count 1 ("How many cards"). Row: "Move the top card of Draw pile to Dealer".
36. R: AT START "+" on the Dealer → list now shows presets "Deal 1 face up from Draw pile", "Deal 1 face down from Draw pile", "Shuffle", "Deal", "Lay out", "Turn every card face up", "Gather into", "Move the top card to Draw pile". Clicked "Deal 1 face down from Draw pile". Row: "Move the top 1 of Draw pile to Dealer, face down". Dealer shows 2 cards (one hidden).

### Group F: check and play (testing, not build)

37. Header check icon: popup "Ended by (1 players): Stops drawing: 30 games … Not stuck (30 games, 1 and 5 players)".
38. R: "Try it". Seat "Player 1", Players "2", Edit, Same cards again, New shuffle, Step back, Play it out, What happened, More tools, Details.
39. Hand 1: Hit (Player 1), Stand (Player 2). Announced "Game over. Winner: Player 2".
40. "What happened" panel opened. It listed "Player 2: Stand", the rules that fired, "Game over. Won by Player 2", and "Why can't I…? Player 2: 0 possible, 2 not."
41. New shuffle (ambiguous name; used the group "Test tools"). Hand 2: Hit (P1), Hit (P1, busted at 25), Hit (P2), Stand (P2). Announced "Game over. Winner: Player 2."

### Subtotals

| Group | Right-route steps | Wrong turns |
|---|---|---|
| A. Account and new game | 5 | 0 |
| B. Deck | 5 | 0 |
| C. Hit and Stand | 8 | 2 (Game-start "+" dead end, 2 steps) |
| D. Deal to start | 6 | 1 (Board misclick) + 5 (Add ▾ explorations: Move, When, Game, Ready-made) |
| E. Dealer | 5 + 2 prompts + 4 fix | 2 (misclick that made the wrong row; selectOption that changed the verb) |
| **Total** | **35 right** | **12 wrong** (counting the 5 Add ▾ explorations as wrong steps) |

Note on counts: I counted each of my clicks and typed fields as one step. The Escape presses and the scripting slips are not counted.

## Prompts the tool showed me

1. **New game** (dialog): "Name" [Twenty-One R8]; "Start from" [Blank]; "Players" [1] – [5] (I changed the 2–4 default). Answered: name, Blank, 1–5. Clear.
2. **Deck** (dialog): "[2] decks"; "Give cards a number": None / Number cards count their number / My own…; when the middle option was chosen: "J Q K = 10", "A = 1 or 11", "Best total not over 21 = 21"; "☑ Shuffled at the start"; Add. Answered: 2 decks, number cards, defaults as they were. Clear; J Q K and A defaults were right.
3. **Add a move** (dialog, from "Draw from Draw pile"): "Let players draw from Draw pile?" Name; "then their turn: ends / goes on"; "…until they press [Finish]" (appeared after goes on); "or ☑ their Total of points goes over [21]"; "Their hand is seen by: everyone / only them"; a list of checkboxes; Yes / No. Answered: Hit, goes on, Stand, 21, everyone, Yes. Unclear: "Finish" is the button name (I typed Stand); "Hit only while … under 22" appeared with no way to change it here.
4. **Hand** (dialog): "Whose: Each player / Nobody — one shared spot"; "Seen by: Everyone / Only them"; "☑ Total of points in Hand 2 (each player)"; Add. Answered: shared spot, Everyone, name Dealer. Unclear: "each player" wording on a shared spot.
5. **When everyone is finished for this round** (dialog, popped up from the Dealer panel): "Does Dealer play by itself after the players are finished? If yes: turn its cards face up, then keep drawing until its total is at least [17]. Yes / No." Answered: Yes, 17. Clear once I had read it; I had not expected it.
6. **When everyone is finished for this round** (dialog, second): "When Dealer stops: who wins?" Everyone who beats Dealer's total [not over 21] / Highest total / Nobody / Decide later. Answered: first option with 21. Clear.
7. **Toasts** (not prompts): "Added 2 decks of 52 cards. · Also: Shuffled at the start"; the long "Added Draw. Also: …" list; "Added: Dealer turns its cards up … Winner: Everyone who beats Dealer's total." I read them as the only record of what the tool had added.
8. **Header check popup** (after the dealer rules): "Ended by (1 players): Stops drawing: 30 games." "Not stuck (30 games, 1 and 5 players)". It stayed open and covered the header buttons until I clicked the check icon again.

## Words and ideas I had to work out

- "Shuffled at the start" vs "Shuffle Draw pile" (a rule under GAME START): two places say the same thing.
- "Give cards a number" / "Best total not over": the card value setup.
- "goes on" vs "ends" for the turn, and "…until they press" = which button ends the turn.
- "Finished for this round": what Stand leads to, and the "leaves the turn order" text.
- "Hand … seen by everyone / only them": the hidden-card setting.
- "Nobody — one shared spot": the shared dealer hand (the word "Nobody" means "no player owns it").
- "Total of points": the running total label; "Total of points in Dealer — whole game".
- "Piece rules work while pieces are here", "Pile / Row / Fan", "Top only": piece settings I did not need.
- "Place to take from" and "Move the top N of X to Y": the sentence form of a move.
- "Draw up to", "Tricks", "Keep drawing" under Ready-made: I could not tell whether any of them was dealing; I did not use them.

## Things the tool did that I did not ask for

- Hit move: auto-created the Stand button and its rule; "Skips anyone finished for this round"; "Only while Draw pile is not empty"; "Hit only while Total of points is under 22"; "When Total of points goes over 21: finished for this round". All correct for the game, but none of them was asked for in the dialog.
- Added "Total of points — each player" and "Hand for each player, seen by everyone" automatically; seats appeared on the table ("You (Player 1)", "Player 2").
- Deck: "Shuffled at the start" pre-checked, and "Shuffle Draw pile" added to rules.
- Deal row: created with the wrong default ("Deal 2 from Dealer to each Hand"), and changing one select silently changed the verb to "Move".
- The "When everyone is finished" dialog arrived unannounced from my Dealer click; it asked questions that I had not started.
- Winner rule: "The game ends when Dealer stops" appeared as a game-end rule with "Winner: Beats a total".
- The game log (hand 1) recorded "Player 1: Hit" and "Dealer has finished drawing" but nothing when Player 1 busted.

## Things I wanted that I could not find

- A way to deal at game start from the Rules page. Rules → GAME START "+" offered only "Shuffle". I tried "deal" in its Find box: "Nothing found." The Deal is on the Draw pile piece instead.
- Under Rules "When…", no "game starts" option; "Game ›" only had end triggers.
- A clear label for the Stand button; I had to type it into the "…until they press" field of the Hit move.
- A way to see the dealer's face-up / face-down setup in one place: it is split across two AT START rows on the Dealer and the Draw pile.
- A sentence that tells me what the Hit move does in one place: the Rules list shows "Hit — You draw 1 from Draw pile / Only if draw pile is not empty, and 1 more" — the "and 1 more" is unclear to a novice.
- "Hit only while under 22" cannot be edited in the Hit dialog itself (it is not in the form), so I could not see where to change it.
- A rename for "Hand 2" on the Dealer hand (the total label kept saying "Hand 2").

## The 5 worst problems for building

1. **Dealing is hidden on the Draw pile piece.** Rules → GAME START offers only "Shuffle", so I spent 2 steps on a dead end. Deal is under Board & pieces → Draw pile → AT START "+" → Deal. (Cost: 2 wrong steps plus about 4 extra clicks to find it.)
2. **Four different "add" menus with no deal in any of them.** Header "Add a move", Rules "Add ▾" (Move / When… / Stage / Question / Value / Calculation / Routine / Ready-made) and the "+" beside GAME START each list different things. I explored 5 of these before finding Deal on the piece. (Cost: 7 wrong steps.)
3. **Dealer deal rows default to the wrong thing and change silently.** A new AT START row read "Deal 2 from Dealer to each Hand". Changing the "Which place" select rewrote the sentence to "Move the top 2 of Dealer to Dealer" and opened a picker without a warning. (Cost: 2 wrong steps.)
4. **Dealer rules arrive as surprise dialogs.** The "does Dealer play by itself" question and the "who wins" question appeared after an unrelated click in the Dealer's AT START area. Their answers are right, but a novice cannot tell what will be asked or where the answers are kept afterwards.
5. **One Hit dialog creates a lot.** "Add a move" made the Hit, the Stand button, the skip rule, the 21 bust rule, the 22 limit and the totals in one "Yes", then reported it in one long toast. The Stand button's name comes from a field labelled "…until they press" that I had to find. The game log does not say when a player busts.

## Scripting mistakes (not app problems)

- Sign-in: used the uppercase text "SIGN IN" as the accessible name (actual: "Sign in"). Retried.
- "CREATE" button: accessible name is "Create". Retried.
- "Add" button in the Deck dialog: matched both the palette "Add" and the dialog's "Add". Scoped to the dialog.
- "Add" in Rules: the regex matched the header's "Add a move" first (this was my choice of selector, recorded as step 13).
- "Edit": the toolbar "Edit" was not matched by exact name ("Edit Draw pile").
- "Save" clicked while disabled ("Nothing to save"): the design had autosaved.
- "Everyone" inside the Hand dialog: matched the header overlay until scoped to the dialog.
- "New shuffle": two buttons with the same name; used the group "Test tools".
- Coordinate misclicks (steps 21 and 30): I used screenshot coordinates after the layout had moved. These are counted as wrong turns because they changed the game.
