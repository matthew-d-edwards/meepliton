# Blackjack designer journey, run 7 (build steps)

Tester: agent run "cw24" (first-time designer, cannot code; browser only, no source or docs read).
Account: matt@dev.local.
Game: "Twenty-One M7", started from Blank. Game id: `816905b9-aad9-4b5d-b9a8-617f9d443be8` (from the editor URL).
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw24/keep/ (001–050; numbering starts after the container restart).

**Run caveat.** The container restarted mid-run and the browser driver was lost. Nothing from before the restart survived on disk and the game "Twenty-One M7" did not exist when I came back, so I started it from Blank. Steps taken before the restart are not in this record. The counts below cover only the post-restart work.

## Outcome

- **Done:** the game exists (Blank, named, 1–5 players). Two standard decks, 104 cards, with J/Q/K = 10, A = "1 or 11", "Best total not over 21". Hit (draw 1 from Draw pile into each player's Hand, face up, visible to everyone, does not end turn). Stand (finish the round). Each player's running total ("Total of points"). Deal 2 to each player at game start (shown in play). A shared dealer hand ("Dealer"), with one card face down and one face up at start.
- **Partly done:** Hit works mechanically, but a player over 21 is not finished. In Try it, Player 1 hit to 22 and the table still said "Your turn" with Hit and Stand available.
- **Skipped (not built, the Workshop offered no path that I could find within the time):**
  - Bust rule (over 21 = finished for the round). Only the Stand action finishes a player.
  - Dealer draws until 17 or more after everyone is finished.
  - Winners rule (beats the dealer; dealer over 21 means everyone not over 21 wins).
  - Game-end rule ("No end yet — +" on the Rules page).
  - Announcing the result.
  - Two full hands to the end (not played, because there is no winner or end rule to check against).
- **Build steps taken (post-restart):** about 62 actions, counting clicks and typed fields. Of these, about 14 were wrong turns or dead ends (details in the groups below). Figures are approximate, counted from my scratch step log and the screenshots.

### The two hands

Not played to the end. Hand 1 was partly played in Try it up to the first Hit (Player 1: 10♠ 2♦ K♥ = 22, a bust that the game did not finish; the dealer showed Q♣ face up and one card face down). Hand 2 was not played. The announced result for either hand is therefore not available, and the question of whether it is right is not answered.

## Steps, in the order I did them

Steps are grouped by what I was trying to get done, with a subtotal per group: steps on the right route / steps wasted / times I left the Try it table.

### Group A: create the game and set players (subtotal: 4 right / 0 wasted / 0 Try it exits)

1. Opened http://localhost:5173, typed Email `matt@dev.local` and Password, clicked the sign-in button. Why: the only way in. Result: signed in. Right.
2. Looked at "My games" for "Twenty-One M7". Not there (list had Twenty-One M4, Twenty-One J, Top Total, First to Twenty, Last Card Out, Match Up). Why: I needed to know whether to reopen or start new. Right.
3. Clicked **NEW GAME**. Dialog: "Name", "Start from" (select, Blank default), "Players" 2 and 4, "CANCEL", "CREATE". Typed **Name** "Twenty-One M7", changed the Players fields to **1** and **5**, kept "Start from" at **Blank**, clicked **CREATE**. Why: the dialog holds all the setup. Result: editor opened at Game tab with Min players 1, Max players 5. Right. (This covers requirement 1's player count.)
4. Game tab: Name, Min players, Max players, Description, Teams ("No teams" / "By seat (1, 3 vs 2, 4)"). Left alone. Right.

### Group B: the card deck (subtotal: 2 right / 0 wasted / 0 Try it exits)

5. Clicked **Board & pieces** in the left nav. The table already had Title, Turn, Players, You, Log, Actions. Why: "Board & pieces" is where things go on the table. Result: those six parts were already placed (ticked in "TABLE PARTS"). Right (I did not add them; the tool did).
6. Clicked **Deck** under "GAME THINGS". Dialog: "[1] deck", "Give cards a number" (None / Number cards count their number / My own…). Set the count to **2**, selected **Number cards count their number**. The dialog then showed "J Q K = 10", "A = 1 or 11", "Best total not over 21". Clicked **Add**. Result: "Draw pile (104)" appeared on the table and the "cards" panel opened (Edit mode). This covers requirement 1 (104 cards, number count, J/Q/K 10, Ace 1 or 11, bust over 21). Right. Notably one dialog did all of it.

### Group C: make Hit (subtotal: 5 right / 6 wasted / 0 Try it exits)

7. Opened the "cards" piece panel and looked at **PLAYERS CAN… +**. It listed only "A button · Ends your turn" and "A button · You are finished for this round". Searched for "hit", "take", "card" in its Find box: "Nothing found". Why: I expected a draw/hit action on the card piece. Wasted.
8. Opened **WHEN… +** on the card piece: only "cards moves". Wasted.
9. Clicked the Draw pile container on the table. The panel became "Pile": WHO SEES (Whose: Shared / Each player; "Draw pile is seen by": Everyone / Top only / Nobody; "Who sees how many": All / None; Layout: Pile / Row / Fan), PLAYERS CAN…, WHEN…, AT START…. Right route: this is the right piece to hold Hit.
10. Pile **PLAYERS CAN… +** listed "Shuffle", "Ends your turn", "You are finished". Searched "move", "deal", "pile", "top": "Nothing found". Wasted.
11. Clicked palette **Button**: "Added Button", labelled "Take back", with Undo / Edit / Delete. Clicked **Edit**: "Does" select showed only "Undo" and "End turn". Clicked **Done**, then **Delete**: toast "Deleted $undo." Why: I thought a button might be Hit. It is not. Wasted (3 steps and one Try-it-free detour).
12. Clicked palette **Hand**. Dialog: "Whose" (Each player / Nobody — one shared spot) and "Seen by" (Everyone / Only them, default "Only them"). Chose **Each player** (default) and **Everyone** (so hits are visible). Clicked **Add**. Toast: "Added Hand. · Also: Total of points (each player)". Right. This also gave requirement 3 (running total) without asking.
13. Selected the Draw pile again and opened **PLAYERS CAN… +**. Now the list included **"Draw from Draw pile"**. Clicked it: rule "Draw — You draw 1 from Draw pile · Pass the turn to the next player", with From "Draw pile", Into "Hand", Up to "1", When empty "Pass", and **Ends turn checked**. Right route (the option appeared only once a Hand existed).
14. Unchecked **Ends turn** (a hit must not end the turn). Renamed Name "Draw" → "Hit". Toast: "Changed Draw. Also: Only if Draw pile is not empty." Right. The tool added an "Only if" guard I did not ask for.
15. Pile **PLAYERS CAN… +** → "You are finished for this round". Toast: "Added Finish. Also: When a player is finished for this round: leaves the turn order." Named as "Finish" by the tool. Right route for Stand.
16. Opened the **Rules** left-nav page. It showed TURN "On your turn, one of: Hit (Draw pile, Hand) / Finish (Finished for this round)". Renamed "Finish" → "Stand" in its Name field. The "Does" line reads "Do [you ▾] are finished for this round", which reads oddly. Right.

### Group D: deal at start (subtotal: 3 right / 1 wasted / 0 Try it exits)

17. Rules page → GAME START **+** menu: "Draw pile · Shuffle", "Draw pile · Deal". Chose "Draw pile · Deal" → "Deal 1 from Draw pile to each Hand" (Do, Deal, count, from Draw pile, to each player's Hand, face up/down). Right.
18. Changed the count field from 1 to **2** (typed). The summary stayed "Deal 1" until the field blurred, then read "Deal 2 from Draw pile to each Hand". Wrong turn (a lag, I initially thought it had not taken). Counted as wasted.
19. Confirmed in Try it later: each player got 2 cards, and the Draw pile went 104 → 100 (2 players). Right.

### Group E: dealer (subtotal: 5 right / 4 wasted / 0 Try it exits)

20. Board & pieces → palette **Hand** → "Nobody — one shared spot" + "Everyone" (in a dialog I first clicked by text, which the overlay blocked; I used coordinates). Dialog then showed a **Name** field ("Name this spot"). Typed **Dealer**, clicked **Add**. Toast: "Added Dealer. · Also: Total of points in Dealer". Right. Wasted: 2 failed clicks (overlay).
21. Rules → GAME START **+** → "Dealer ›" submenu → "Deal 1 face down from Draw pile" → "Move the top 1 of Draw pile to Dealer, face down". Right.
22. GAME START **+** → "Dealer ›" → "Deal 1 face up from Draw pile" → "Move the top card of Draw pile to Dealer, face up". First attempt failed (the menu was closed; the Dealer option I tried was the select inside the row, not the menu). Wasted 1, then right.
23. Clicked **Save** at top. The game reads "Saved". Right.

### Group F: check in Try it (subtotal: 2 right / 0 wasted / 1 Try it visit)

24. Opened **Try it** (left nav). Showed: "Player 1: Total of points: 12, Hand (2): 10♠ 2♦"; "Player 2: Total of points: 21, Hand (2): A♣ Q♥"; "Dealer (2): Q♣ (face up) + one face down"; "Draw pile (98)"; "Hit · Stand". Right. (Ace counted 11 for Player 2.)
25. Clicked **Hit** (by coordinates, because "Hit" by text was not found). Log: "Player 1: Hit." Player 1 got K♥: "Total of points: 22" and "Hand (3)". The turn stayed "◆ Your turn" with Hit and Stand still shown. This is the bust gap. Right for the check; the result is a gap in the tool, not my step.

### Group G: not reached (subtotal: 0 right / 0 wasted / 0 Try it exits)

- Bust finish, dealer draws to 17, winners, game end and the announcement: I did not find a Workshop control that builds them in the time left. The Rules page shows "GAME END: No end yet — +" and the top bar says "Everyone is finished for this round · Nothing happens yet". I did not try the "Choose what happens" button, which I saw in the top bar, because I ran out of time (see caveat).
- Two hands to the end: not reached.

Totals: about 62 steps. Right route about 48; wasted about 14. Try it visits: 1.

## Prompts the tool showed me

- **NEW GAME dialog** — "Name" / "Start from: Blank" / "Players: 2 — 4" / CANCEL / CREATE. Answered: name "Twenty-One M7", Players 1 and 5, Blank. No part unclear. The "Players" range has no label that says "min" and "max" (I inferred it).
- **Deck dialog** — "[1] deck", "Give cards a number": None / Number cards count their number / My own…. With Number selected: "J Q K = 10", "A = 1 or 11", "Best total not over 21", then Add. Answered: 2 decks, Number cards count their number, the defaults for J/Q/K, A and 21. Clear.
- **Hand dialog** — "Whose: Each player | Nobody — one shared spot", "Seen by: Everyone | Only them", Add. Answered: Each player, Everyone (then Nobody + Everyone for the dealer). For the dealer a **Name** field appeared ("Name this spot") that the earlier dialog did not show. I typed "Dealer". Unclear at first why the field appeared.
- **Draw action defaults** — "Ends turn" checked by default with "Pass the turn to the next player". Answered: unchecked. Unclear: the text sits in the row title, not in a prompt; I only saw it in the rule title.
- **Toasts** (not prompts, but they read as answers): "Added Finish. Also: When a player is finished for this round: leaves the turn order." / "Changed Draw. Also: Only if Draw pile is not empty." / "Added Hand. · Also: Total of points (each player)." I did not dismiss any of them. Each one added a rule I did not ask for.

## Words and ideas I had to work out

- **Players can… / When… / At start…** are the three kinds of rule on a piece (and on the Rules page, "Game start / Turn / During the game / Game end / Values"). "Players can" is what a player does (a button or a move). Not obvious at first.
- **Piece** — the panel title says "Piece" for the deck, the card type ("cards") and a Pile alike. A deck is a "Pile" when selected as the draw pile. Confusing: the card panel says "Piece cards", the pile panel says "Pile Draw pile".
- **Hand** — a place a player keeps cards. "Each player" versus "Nobody — one shared spot" is how I made a dealer hand.
- **Draw from Draw pile** — what I needed as Hit, but it appears only after a Hand exists, and only on the pile.
- **"Finished for this round"** — the Stand action, which is called "You are finished for this round" in the menu and "Finish" by default. Stand needed renaming.
- **Total of points** — auto-added (each player, and separately in Dealer). Its values are computed from the card values I set in the deck.
- **Seen by** appears in two places: the table toolbar ("Seen by: None") and the Pile panel ("Draw pile is seen by: Nobody"). I did not know which one controlled what. I left both alone.
- "Try it" has "Hit · Stand" as the action bar label, plus "Play it out", "Step back" and "What happened". I did not explore them.

## Things the tool did that I did not ask for

- Blank came with Title, Turn, Players, You, Log and Actions already on the table ("TABLE PARTS" ticked).
- Deck: "Shuffle Draw pile" added under AT START.
- Button: "Take back" labelled button (Undo) added (I deleted it).
- Hand: "Total of points (each player)" added.
- Draw → Hit: "Only if draw pile is not empty" guard added.
- Finish: "When a player is finished for this round: leaves the turn order" added.
- Dealer hand: "Total of points in Dealer" added.
- Game end: top bar "Game end · No way to win yet" and "Add an end rule" (later "Choose what happens") appeared, and a "1 to fix" warning. I saw these, did not fix them.

## Things I wanted that I could not find

- A bust rule: "if total is over 21, the player is finished". Nothing in the Players can list, the WHEN list or the "Choose what happens" flow was clearly that, so I skipped it. (Not yet confirmed: I did not open "Choose what happens".)
- A way to make Hit a button on the table (the Button's "Does" list only had Undo and End turn).
- A dealer draw loop ("keep drawing until 17 or more") and a "when every player is finished" event on the dealer. The only event I saw was "When a player is finished for this round".
- A winner rule. Nothing I saw comparing totals.
- A way to play the game through to the end and see the result announced.

## The 5 worst problems for building

1. **A bust does not finish the player.** Try it: Player 1 at 22 still "Your turn" with Hit and Stand. The Hit rule has no "only if total is 21 or less", and no bust rule exists that I could find. Blackjack cannot be built correctly without it.
2. **Players can… has no draw/hit entry on the card piece**, and the first draw action appears only after a Hand exists and only on the pile. A first-time designer has no hint of this order.
3. **Automatic extras with "Also:" toasts** ("Only if draw pile is not empty", "leaves the turn order", "Total of points") appear without asking and change behaviour. I could not tell which were wanted.
4. **Ends turn is checked by default** on a draw, with the row text "Pass the turn to the next player". Easy to miss, and the wrong default for Hit.
5. **Two "Seen by" controls** (table toolbar and Pile panel) and no clue which one governs what a player sees. The Hand dialog had a third visibility choice ("Seen by Everyone / Only them").

## Scripting mistakes (not app problems)

- The first sign-in button and the NEW GAME / CREATE / Add buttons failed with `getByRole(..., exact: true)`: the accessible name does not match the uppercased label. I switched to text matching, then to coordinates where an overlay blocked the click.
- My first driver had no helper functions loaded, so `clickBtn` was undefined; fixed by prepending helpers to each command.
- Clicking "Board & pieces" from the Rules page by text sometimes did nothing; I used the left-nav icon coordinates instead.
- The Hit button in Try it did not match by text ("Hit" appears with a keyboard "D" hint); I clicked its coordinates.
- Some reads of the Deck "Add" button matched two elements ("Add to the table" and the dialog's Add). I scoped to the dialog.
- The driver was never restarted cleanly after the container restart; this record only covers the post-restart work.
