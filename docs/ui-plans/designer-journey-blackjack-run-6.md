# Blackjack designer journey, run 6 (build steps)

**Tester:** Claude subagent (run label cw23), first-time designer persona, no code or docs read.
**Account:** jan@dev.local
**Game id:** `18d144bf-7087-4849-aabf-bb466dbaea29` (named "Twenty-One J6", started from Blank)
**Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw23/keep/` (001–068, in order)
**Driver scripts:** `/tmp/claude-0/s/893675177782/scratchpad/cw23/` (driver.cjs, run.sh)

## Outcome

- **Beats done:** 1, 2, 3 (already done by the tool), 4, 5, 6.
- **Beats partly done:** 7 (the dealer's two start cards are in; the "turn up and keep drawing to 17" part is not built).
- **Beats skipped:** none fully skipped. Beat 7's loop could not be built after several tries (see steps).
- **Build steps taken (clicks + typed fields):** about 56 across all beats, of which about 10 were wrong turns (mostly accidental clicks on the wrong row or menu item in Rules).
- **The one full hand:** Player 1 hit to 22 (busted). Player 2 stood on 21. The dealer showed Q♣ with one face-down card and a total of 10, and never drew. The game announced **"Game over. Draw"** and the log read "Everyone is done." **This is wrong.** Player 2 (21, not over 21) should win against a dealer at 10, and the dealer should have drawn to 17 or more first. The "Draw" result comes from the Game end rule "Everyone who beats Dealer's total", which the tool created on its own.

## Steps, beat by beat

### Beat 1: New game 1–5 players, deck of 104
1. Designer list: clicked "NEW GAME". Dialog "New game" appeared with Name, Start from (already "Blank"), Players 2–4.
2. Typed `Twenty-One J6` into Name. Left Start from as "Blank" (already selected).
3. Players: typed 1 into the first box and 5 into the second (the dialog's "2 — 4" fields). Right turn: the brief needs 1–5.
4. Clicked "CREATE". Workshop opened on the "Game" section with Min players 1, Max players 5 already filled in.
5. Clicked the left-nav "Board & pieces" tab.
6. Clicked the "Deck" tile in "GAME THINGS". Dialog "Deck" opened: "How many decks" (1), "Give cards a number": None / Number cards count their number / My own…
7. Typed 2 in "How many decks". Right turn.
8. Clicked "Number cards count their number". The dialog expanded: "J Q K = 10", "A = 1 or 11", "Best total not over 21" (21). This matched the brief exactly, so no edits were needed.
9. Clicked "Add". Table showed "Draw pile (104)". The piece panel for "cards" opened on the right, and a toast read "Add Deck · Undo".

Steps on the right route: 9. Wrong turns: 0 in the app. (One first attempt to click the tab by role timed out. That was a script mistake, not counted.)

### Beat 2: Draw ("Hit") and "Stand", with no rules yet
10. Left-nav "Try it". Table showed "No moves yet" and "Draw pile (104)".
11. Clicked the draw pile on the table. Prompt "Let players draw from Draw pile?" appeared with Name, "then their turn: ends / goes on", Yes / No.
12. Typed `Hit` into Name.
13. Clicked "goes on" (the only one of the two that keeps the turn). A new row appeared: "…until they press [Done] finished for this round".
14. Typed `Stand` into that "Done" box (the placeholder said Done; I used Stand because the brief names it). Right turn, but the placeholder suggested "Done" and I was guessing.
15. Clicked "Yes". Toast: "Added Draw. Also: Hand · Only if Draw pile is not empty · Stand button (finished for this round) · Done value · When a player is done: leaves the turn order · Total of points (each player)." Table: "Hit · Stand" buttons, "Hand (1) 10♠", "Total of points: 10".
16. Clicked "Hit" once more. "Hand (2) 10♠ 2♦", "Total of points: 12", turn still "Your turn". Right turn: Hit does not end the turn.
17. Seat dropdown → "Player 2" (to check what the other seat sees). Player 1's hand showed as "Hand (2)" with face-down cards. Then Seat → "Player 1" again.

Steps on the right route: 7 (10–16). Wasted: 1 (the seat check, a verification step). Times I left the table: 0.

### Beat 3: Running total of points
- 0 steps. "Total of points" was added by the tool as part of the Hit step (step 15 above). Verified: "Total of points: 12" on Player 1 and "Total of points: 0" on Player 2.

### Beat 4: Hit only under 22; over 21 finished
18. Left-nav "Rules". Rules list showed "Hit — You draw 1 from Draw pile / Only if draw pile is not empty" and "Stand — You are done for this round".
19. Clicked the "Hit — You draw 1…" row to expand it. Showed "Name: Hit", "Draw" block (From Draw pile, Into Hand, Up to 1, When empty Pass, Ends turn), and a button "Add “only if”".
20. Clicked "Add “only if”". Menu "Only if": Draw pile ›, Hand ›, Total of points ›, Players ›, Any of a list…, Every one of a list…, None of a list….
21. Clicked "Total of points ›". Submenu: "Your total of points is at least…" / "Your total of points is under…".
22. Clicked "Your total of points is under…". The tool filled in "is less than" and 22, and "If not, say: You cannot do that now." I typed nothing. Right turn.
23. Clicked "+" next to "DURING THE GAME" (the first try). Menu "During the game" opened: Draw pile, Hand, Cards, Done, Total of points, Any move, Hit, Stand, Players, Game.
24. Clicked "Total of points ›", then "Total of points goes over 21". The tool built the rule: "When total of points goes over 21 — The player is done for this round", "If the new value is more than 21", "Do the player is done for this round". No edits needed. Right turn.

Steps on the right route: 7 (18–24, counting 23 once). Wasted: 0 here.

### Beat 5: Start: shuffle, deal two to everyone
25. Clicked "+" next to "GAME START" in the wrong place (the page had scrolled, so I hit "DURING THE GAME +"). Menu opened again. **Wrong turn.** Pressed Escape and scrolled the Rules list back to the top.
26. Clicked "+" next to "GAME START". Menu "Game start": "Draw pile · Shuffle", "Draw pile · Deal".
27. Clicked "Draw pile · Deal". Rule: "Deal 1 from Draw pile to each Hand", Do / Deal [1] from Draw pile to each player's Hand, face up.
28. Changed the count from 1 to 2. Typed into the "How many" box. Header still read "Deal 1…" until the rule was collapsed and reopened; then it read "Deal 2 from Draw pile to each Hand". Shuffle was already in GAME START (added by the tool earlier), so I did not add it.

Steps on the right route: 4 (26–28, counting 25 as wrong). Wrong turns: 1.

### Beat 6: Dealer that belongs to no player
29. Left-nav "Board & pieces". Clicked the "Hand" tile in "GAME THINGS". Dialog "Hand": Whose: Each player (default) / Nobody — one shared spot. Seen by: Everyone / Only them (default).
30. Clicked "Nobody — one shared spot". A "Name this spot" box appeared.
31. Clicked "Everyone" under Seen by (it was "Only them" by default).
32. Typed `Dealer` into "Name this spot". Clicked "Add". Toast: "Added Dealer. · Also: Total of points in Dealer". Piece panel "Dealer" opened (Whose: Shared; Dealer is seen by: Everyone; Who sees how many: All; Layout: Fan).
33. Clicked "AT START… +" on the Dealer panel. Menu: "Deal 1 face up from Draw pile", "Deal 1 face down from Draw pile", Shuffle, Deal, Lay out, Turn every card face up, Gather into, Move the top card to Draw pile.
34. Clicked "Deal 1 face down from Draw pile". Table: "Dealer (1)", Draw pile 99.
35. Clicked "AT START… +" again and chose "Deal 1 face up from Draw pile". Table: "Dealer (2)", "Total of points in Dealer: 10", Draw pile 98. Right turn.

Steps on the right route: 7 (29–35). Wasted: 0.

### Beat 7: Everyone finished → dealer turns cards up and draws to 17 (PARTLY DONE)
36. Left-nav "Rules". Clicked "+" next to "DURING THE GAME". Menu came up with the wrong trigger for this job.
37. Clicked "Done" in that menu. **Wrong turn:** the row that opened was the VALUES "Done — each player" definition editor, not a trigger.
38. Clicked "Done" again. **Wrong turn:** the Done submenu offered only "A player is done". I then clicked "Done ›" in the menu and landed on the value editor again.
39. Pressed Escape. Clicked the top bar status "Everyone is done · Nothing happens yet". A "RULES" popover listed the to-do with "Show" and "End the game".
40. Clicked "Show". The GAME END section was highlighted and showed "No end yet — +".
41. Clicked "+" next to GAME END. Menu "Game end": Draw pile runs out, Hand is empty, Dealer runs out, Total of points reaches 10, Game · Everyone is done, Game · After 20 turns.
42. Clicked "Game · Everyone is done". The tool made a GAME END rule "Everyone is done" with "Winner: pick who wins" and auto-filled "Everyone who beats Dealer's total". This rule has no Do steps. Dead end for dealer actions.
43. Clicked "+" next to DURING THE GAME → Game › → "It becomes true that" (the other choices, "Everyone is done — then the game ends" and "After 20 turns — then the game ends", end the game). The tool made "When it becomes true that — Does nothing yet", with If "No condition yet" + "Add condition", and Do "No steps" + "+ Step".
44. Clicked "Done" in the rule area. **Wrong turn:** the rule collapsed.
45. Clicked the top to-do link by mistake. Popover listed 4 problems; clicked "Show" on "When it becomes true that · Does nothing yet".
46. Clicked "+ Add condition". Menu: Draw pile, Hand, Dealer, Total of points, Total of points in Dealer, Players, Any of a list…, Every one of a list…, None of a list…. Under "Players ›" only "Any player has an empty Hand". **No "everyone is done" in conditions. Dead end 1.**
47. Clicked the "When" box ("It becomes true that ▾"). Its Players submenu had "A player's turn starts" and "Everyone is done". I chose "Everyone is done". The rule became "When a players turn starts…" with If "they ▾ are nothing" (auto-filled, wrong).
48. Clicked "+ Step" → "Places ›" → "Dealer ›" → "Turn every card face up". Do: "Turn every card in Dealer face up". Right turn.
49. Clicked "+ Step" again. The menu offered Here, Dealer, Draw pile, Hand, Done, Players, Game, Steps, If…, Roll. **No "Keep doing this until…" in this position. Dead end 2.** I stopped trying to build the draw-to-17 loop.

Steps on the right route: about 9 (41–43, 46–48 and the fix). Wasted: about 9 (36–40, 44–45 and the failed condition tries). Times I left the table: about 3 (Rules → Try it → Rules).

### Beat 8: Play one hand to the end
50. Left-nav "Try it". The tool replayed the hand: "The game changed, so the hand starts again. Replayed 1 of 2 moves; refused: Hit: It's not your turn.." It showed Player 2 (A♣ Q♥ = 21). The dealer showed Q♣.
51. Clicked "Stand" (Player 2). Result: "Game over. Draw". Log: "Player 1: Hit", "Everyone is done."
52. Seat → "Player 1" to read totals: Player 1 = 10♠ 2♦ K♥ = 22 (busted). Dealer total 10 (no draw happened).

Announcement and verdict: "Game over. Draw" — **wrong.** Player 2 (21) should win against a dealer at 10 (and the dealer should have drawn first). Steps on the right route: 3. Wrong turns: 0 in this beat.

## Words and ideas I had to work out

| On-screen word / idea | Where | What I guessed |
|---|---|---|
| "Start from: Blank" | New game dialog | A template to copy; I kept Blank. |
| "Players 2 — 4" | New game dialog | A min/max range. Good. |
| "Give cards a number" | Deck dialog | How cards get their value. "J Q K = 10", "A = 1 or 11", "Best total not over 21" appeared once I picked the middle option. |
| "Let players draw from Draw pile?" "then their turn: ends / goes on" | Try it prompt | Whether the draw ends my turn. "goes on" = Hit. |
| "…until they press [Done] finished for this round" | Try it prompt | What ends the repeat. I typed Stand. |
| "Seen by: Everyone / Only them" | Hand dialog | Who can see the spot's cards. Default was Only them, which hides the dealer. |
| "Whose: Each player / Nobody — one shared spot" | Hand dialog | Whether the spot belongs to a player. Nobody = dealer. |
| "Deal 1 face up / face down from Draw pile" | AT START menu | Dealer's face-down card. |
| "Done" (a value and a trigger) | Rules, VALUES and During the game | Two different things: a per-player value and "A player is done". Easy to confuse. |
| "Everyone is done" | Top status bar, GAME END, Players submenu | The game-end trigger, the to-do, and the When → Players trigger. Three places with the same words, different effects. |
| "Winner: pick who wins — Beats a total / Most / Fewest / Highest total / Whoever ends it / Nobody" | GAME END | Which winner rule to pick. The tool picked "Beats a total" for me. |

## Where I expected a different order

- **Deck first, then "Start from".** The dialog asked for a name and a template before the deck. Fine.
- **Dealer should come after the deal rule.** I expected the dealer to be a player seat; instead it is a separate "Hand" with "Nobody" selected, and its own AT START rules are added on the piece panel. They then also appear in the Rules list (GAME START) when I returned to Rules.
- **Dealer turn ("when everyone is done").** I expected a single rule under TURN or GAME END with the dealer's steps inside. Instead "Everyone is done" is a game-end trigger with no steps, and the "When" trigger "Everyone is done" exists only under the When menu of an "It becomes true that" rule. I could not find the "keep drawing" step under the usual path.
- **Hit condition.** The "Only if" check lives on the Hit move, not in a general rule. Fine once found.

## Things the tool did that I did not ask for

- Deck: "Draw pile (104)" appeared on the table and the piece panel opened.
- Draw prompt: "Added Draw. Also: Hand · Only if Draw pile is not empty · Stand button (finished for this round) · Done value · When a player is done: leaves the turn order · Total of points (each player)."
- Hit condition: "Only if draw pile is not empty, and 1 more"; the tool pre-filled "is less than 22" and "You cannot do that now."
- Goes over 21 rule: pre-filled "If the new value is more than 21" and "Do the player is done for this round".
- GAME START: "Shuffle Draw pile" was already there.
- Dealer hand: "Added Dealer. · Also: Total of points in Dealer".
- GAME END "Everyone is done": pre-filled "Winner: Beats a total" and the top bar "Everyone who beats Dealer's total".
- "It becomes true that" rule: pre-filled "Does nothing yet" and the to-do "Not written in a way the game understands, in the condition".
- The "When" → "Everyone is done" rule: pre-filled "If they are nothing" (a meaningless condition).
- Replay after rule changes: "The game changed, so the hand starts again. Replayed 1 of 2 moves; refused: Hit: It's not your turn.."
- Game end announcement: "Game over. Draw" with "Everyone is done." — not what the rules should say.

## Things I wanted that I could not find

1. A way to say "when everyone is done, the dealer plays" as one rule with steps. GAME END "Everyone is done" has no steps, and "It becomes true that" needs a condition I could not express.
2. "Everyone is done" as a **condition** (If). Only "Any player has an empty Hand" is offered under Players.
3. A loop "keep drawing until total is 17 or more" in the spot where I needed it. "Keep doing this until… · repeat, keep drawing" was in the step menu for an earlier "Do" but not after my dealer step.
4. Hidden cards in the Dealer total. The dealer's total showed 10 with a face-down card, so I could not tell whether the face-down card counted.
5. A "Hit" that does not refresh the deal header. The "Deal 1" header stayed stale until I collapsed the row.
6. Visibility for other seats: my drawn cards were face down to Player 2. The brief says face up and visible to everyone; nothing on screen let me choose "visible to everyone" for a player's hand.

## The 5 worst problems for building

1. **Winner logic is wrong with no dealer draw.** The game announced "Draw" for Player 2 with 21 against a dealer at 10. The tool created "Everyone who beats Dealer's total" without asking me, and the result text ("Draw") does not match the winner rule.
2. **Dealer turn cannot be built.** There is no place to say "when everyone is done, dealer turns up and draws while under 17". The "everyone is done" trigger and its condition are in three different menus, and only one has steps.
3. **Same words mean different things.** "Done" is a value, a trigger, and a stand button. "Everyone is done" is a to-do, a game-end trigger, and a When → Players trigger. Clicking one of these opened the wrong thing again and again (about 4 wrong turns).
4. **Auto-filled text that is wrong.** "If they are nothing", "Not written in a way the game understands", and "Deal 1" headers after I changed the number to 2. A first-time designer cannot tell which of these is my fault.
5. **Visibility is not what the brief expects.** Drawn cards show face down to other seats, and the Hand dialog's default "Seen by: Only them" hides the dealer. There is no clear "face up, visible to everyone" choice for a player's cards.

## Scripting mistakes (not app problems)

- Clicked by button role "Board & pieces", "Hit", "goes on", "SIGN IN" and "Stand" and got timeouts; those were not buttons. Retried with text match or by coordinates.
- `input[type=number]` did not match the deal count (it is a text input). Found it by value.
- A coordinate click on "+" after scrolling hit the wrong "+" (the DURING THE GAME one). Recorded above as a wrong turn in the app's layout, but the scroll was my doing.
- Text matches for "Done", "Hit" and "Everyone is done" sometimes hit chips or values instead of menu items. Several of the "wrong turns" in beat 7 come from this.
- Gravatar was blocked by the agent proxy during sign-in (not an app issue, only noted).
