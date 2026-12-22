# Trick-taking designer journey, run 1 (build steps)

- Tester: Claude subagent (cw26), playing a first-time designer who cannot code. Not a human tester.
- Account: jan@dev.local
- Game: "Simple Tricks J", started from Blank, 3–4 players. Game id 6c6b1e39-94b4-4c82-8e22-89109d24f002
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw26/keep/ (001–049)
- Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw26/steps.log

## Outcome

Items done / partly / skipped:

| Item | Status |
|---|---|
| 1. 3–4 players, 52 cards, rank 2 low to Ace high | Partly. 3–4 players set and a 52-card deck added. Ace-high ranking not found (see below). |
| 2. Deal 5 each, each player sees only their own hand | Done. "Deal 5 from Draw pile to each Hand, face down"; hands are private by default. |
| 3. Play one card face up to a shared trick | Partly. "Play" move, Onto "Trick". Face-up not checked. |
| 4. Must follow suit | Partly (nearest). "Only if Card has the same suit as the top card of Trick, or Trick is empty". Not the real rule (see below). |
| 5. Winner of trick takes 1 point, clears trick, winner leads | Not done. Started a "When a card is played onto Trick" rule with a count check only. |
| 6. Scores shown | Not done. |
| 7. Game ends when hands empty, most points wins | Not done. Game end still shows "No way to win yet". |
| 8. Play one whole 3-player game in Try it and check the result | Skipped. Ran out of time before the rules were complete. |

Total build steps (clicks + typed fields): about 60, of which about 12 were wrong turns or detours. Some of the wrong turns were my own scripting mistakes (listed separately below).

Each item's subtotals are in the Steps section.

What the played game announced at the end: not reached (item 8 skipped).

## Steps, in the order I did them

Format: number, what I clicked/typed (label quoted), why, what happened, right / wrong.

### Setup
1. Typed the email and password into the sign-in form, pressed Enter. Right (the sign-in button had no matching role name).
2. On the Workshop home, clicked "New game". Right. Actual button text is "New game", uppercased by CSS.
3. Name box: typed "Simple Tricks J". Start from: left as "Blank". Players: set 3 and 4. Right.
4. Clicked "Create". Right. Opened the Game tab: Name "Simple Tricks J", Min players 3, Max players 4. Right.
5. Header showed "○ 2 to do": opened it. Popup "RULES" listed "Play · No moves yet" (Show, Add a move) and "Game end · No way to win yet" (Show, Add an end rule). "Fix problems first". Right.

### Item 1 (players and deck) — subtotal: 4 right, 2 wasted
6. Board & pieces tab, clicked "Deck" in GAME THINGS. Right.
7. Deck popup: count "1" deck; "Give cards a number": None / "Number cards count their number" / "My own…"; "☑ Shuffled at the start"; "Add". Selected "My own…" (no extra fields shown). Wrong: see 8.
8. Tried "Number cards count their number": shows "J Q K = [10]", "A = [1 or 11]", "Best total not over [21]". This is blackjack scoring, the wrong model for tricks. WRONG TURN. Switched back to "My own…".
9. Clicked the dialog's "Add" with a script that matched the page's header "Add" first. Scripting mistake. Clicked the dialog Add by coordinates. Result: "Draw pile (52)" added, toast "Added a deck of 52 cards. · Also: Shuffled at the start". Right.
10. Piece panel "cards": tabs "Standard 52 | Numbers | Your own list". "Standard 52" lists A, 2…K for each suit. Opened "Your own list": only "a, b, c", "1 of each", "Type a list". Not a rank order. Wrong turn (wasted).
11. Clicked "Standard 52" again to go back. My script's click did not switch the tab (scripting, not app).

### Item 2 (deal) — subtotal: 6 right, 2 wasted
12. "+" beside "AT START…" in the piece panel: menu "At start…" with Find: "Add a deck", "Add a pile", "Add a hand". Typed "deal" in Find: "Nothing found". Wasted.
13. Chose "Add a hand": toast "Add a hand · Undo"; table shows "You (Player 1) / Hand: empty" and "Player 2 / Hand: empty". Hand is seat-based. Detour, right direction.
14. Clicked the You hand: toolbar "You | Edit | Delete"; toast "Added hand. Only its owner sees it." Edit showed layout only (Heading, Frame, Content, Layer). Not dealing. Wasted.
15. Clicked "Rules" in the left bar. Right. Rules page: GAME START (▸ Shuffle Draw pile, +), TURN ("+ Move"), DURING THE GAME (+), GAME END ("No end yet — +"), and a top-right "Add ▾".
16. GAME START "+": menu "Game start" with Find: "Draw pile · Shuffle", "Draw pile · Deal". Chose "Draw pile · Deal". Right.
17. Deal row: "Deal 1 from Draw pile to each Hand", count "1" (− + ▾), "from [Draw pile]", "to [each player's Hand]", "face [up]". Right.
18. Set count to 5 (typed) and face to "down" (selected). Result: "Deal 5 from Draw pile to each Hand, face down". Right. Table then showed "You (Player 1) Hand (5)" and "Player 2 Hand (5)" and "Draw pile (37)".

### Item 3 (play a card) — subtotal: 6 right, 1 wasted
19. TURN "+ Move": menu "What can players do?" with Find: "Draw from Draw pile", "Move a card from Draw pile to…", "Play a card from Hand", "Draw pile ›", "Hand ›", "A button ›", "Roll — needs a die", "Set or add — needs a value". Chose "Play a card from Hand". Right.
20. Result: "Play — Move Card to Draw pile · Pass the turn to the next player", condition "Only if Card has the same suit or rank as the top card of Draw pile, or Draw pile is empty", chips "Draw pile | Hand". Wrong defaults: the target is Draw pile, and the condition is suit OR rank.
21. Expanded the move (pencil). Editor: Name "Play"; Piece [cards]; From [Hand]; Onto [Draw pile]; "Must match top card" ☑suit ☑rank; Match [Any one] (only with several checks); Always allowed [No wild card]; ☑Ends turn; "Add “only if”". Right route.
22. Unticked "rank" (rank is not part of follow-suit). Right.
23. Needed a trick spot, so added a pile: clicked "Board & pieces" in the left bar (right), then the "Button" tile by accident (wrong, see 24).
24. Clicked the "Button" tile by mistake (scripting, wrong coordinates). Menu "What does the button do?" (Ends your turn / You are finished for this round / Take back / Play). Escaped; no button added. Wasted.
25. Clicked "Pile" in GAME THINGS. Added at once, no dialog. Toast "Add Pile · Undo". Right. Pile panel: WHO SEES (Whose: Shared | Each player; Pile is seen by: Everyone | Top only | Nobody; Who sees how many: All | None; Layout: Pile | Row | Fan); PLAYERS CAN…, WHEN…, AT START…; Details | Look; Label; HOLDS (Limit, Shuffle at start).
26. Renamed Label "Pile" to "Trick". Right. Table shows "Trick: empty".
27. Rules tab. Onto dropdown now: "Draw pile / Trick". Selected "Trick". Right. Row: "Play — Move Card to Trick · Pass the turn to the next player / Only if Card has the same suit as the top card of Trick, or Trick is empty".

### Item 4 (follow suit) — subtotal: 0 right, 6 wasted (exploration; no exact route)
28. Opened "Add “only if”": menu "Only if": This move ›, Draw pile ›, Hand ›, Trick ›, Players ›, Any of a list…, Every one of a list…, None of a list….
29. "Hand ›": "Your hand is empty", "Your hand is not empty", "The number of cards in your hand is at least…", "Card has the same rank / suit / suit or rank as the top card of your hand". None refer to the led suit or to "I have no card of the led suit".
30. "Trick ›": "Trick is empty", "Trick is not empty", "The number of cards in Trick is at least…", "Card has the same rank / suit / suit or rank as the top card of Trick". None refer to the led card. Escape did not close the menu; clicking empty space did. Nothing added.
- Result: follow-suit is NOT expressed. The nearest version compares to the last card played (top of Trick), not the led card, and blocks off-suit play even when a player has no card of the led suit. Cannot be built with the menus offered.

### Item 5 (trick resolution) — subtotal: 3 right, 1 wasted, not finished
31. Rules > DURING THE GAME "+": menu "During the game": Draw pile ›, Hand ›, Trick ›, Cards ›, Any move ›, Play ›, Players ›, Game ›.
32. "Trick ›": "Trick runs out — then the game ends", "A card is played onto Trick", "A card leaves Trick", "Keep drawing from Draw pile to Trick until its total is 17 or more", "Trick becomes empty". No "all players have played" or "highest card wins" trigger. Chose "A card is played onto Trick". The editor created a rule: "When a card is played onto Trick" with When / If / Do.
33. Do "Add a step" menu: This event ›, Trick ›, Keep drawing…, Places 2 ›, Built in 2 ›, Repeat for each…, Remember…, If… ›, Roll, Set or add. Chose "If…".
34. "If…" menu: This event ›, Draw pile ›, Hand ›, Trick ›, Players ›, lists. "Trick ›" → "Trick is empty", "Trick is not empty", "The number of cards in Trick is at least…", "The card has the same rank / suit / suit or rank as the top card of Trick". Chose "The number of cards in Trick is at least…". The editor moved it INTO Do as "Only if … is at least 2 … then: No steps." (WRONG PLACEMENT; the If slot still says "No condition: always"). Changed 2 to 3. Header now reads "When a card is played onto Trick — If Trick has at least 3 cards".
35. "+ Step" under "then:": menu offers This event ›, Keep drawing…, Places 2 ›, Built in ›, Repeat for each…, Remember…, If… ›, Roll, Set or add — needs a value, Add “otherwise”. No "score" or "winner" item seen. Stopped here (time).

### Item 6–8 — not done
36. Not started: scoring display, game end, Try it playthrough.

Right-route steps: about 27. Wasted (wrong turns and detours): about 12, of which about 6 are app problems and about 6 are my scripting mistakes (list below).

## Prompts the tool showed me

- "New game" dialog: Name; "Start from" (Blank); "Players" 2 – 4; CANCEL / CREATE. Answered: "Simple Tricks J", Blank, 3 – 4. Not asked: whether the 52-card deck is standard.
- Deck dialog: count "1 deck"; "Give cards a number" None / Number cards count their number / My own…; "☑ Shuffled at the start"; Add. Answered: 1 deck, My own…, shuffled. Unclear: what "My own…" does (no fields appeared). Not asked: how to order ranks (Ace high).
- "Number cards count their number" sub-fields: "J Q K = [10]", "A = [1 or 11]", "Best total not over [21]". Blackjack-style. I did not answer these as I rejected the option.
- Toast after Add: "Added a deck of 52 cards. · Also: Shuffled at the start" with Undo.
- "Add a hand" toast: "Add a hand · Undo". Hand toolbar: "Added hand. Only its owner sees it."
- Deal row: "Deal 1 from Draw pile to each Hand" with count, from, to, face (up/down).
- Only-if menu: "Only if" with "This move ›", "Draw pile ›", "Hand ›", "Trick ›", "Players ›", list options.
- "Game end · No way to win yet" / "Fix problems first" to-do popup.
- Expected but not asked: a question about how players take turns (who leads the next trick), how the trick winner is decided, and whether the discard pile is separate. None were asked.

## Where I had to write a rule myself

- Follow-suit. I tried "Must match top card" (suit only), then "Only if" with Hand/Trick submenus. Nothing refers to the led suit or "no card of that suit in hand". Stuck. Nearest: match the top card of Trick.
- Trick resolution. Wanted: when every player has played, the highest card of the led suit wins, scores 1, moves trick cards to a discard, and the winner leads. I could find a "card is played onto Trick" trigger and a "number of cards in Trick is at least" check. I could not find a way to compare ranks across cards, to name the winner, or to move cards to a discard.
- Scoring. Not reached.

## Words and ideas I had to work out

- "Pile" vs "Deck" vs "Hand" vs "Trick": I had to guess that a Pile named "Trick" is the trick spot; the Onto list only showed piles.
- "Must match top card" and "Match: Any one / All": unclear what it means for a trick game.
- "Only if" vs "Always allowed" vs "Ends turn".
- "Standard 52" vs "Numbers" vs "Your own list" (card sets).
- "Give cards a number" (rank values) vs the card list in the piece panel.
- "Shuffled at the start" vs "Shuffle Draw pile" rule. Both exist; I did not check for duplicates.
- "Deal" lives under GAME START ("Draw pile · Deal"), not under TURN.

## Things the tool did that I did not ask for

- Added "Title, Turn, Players, You, Log, Actions" table parts already ticked on the board.
- Added "Shuffle Draw pile" to GAME START by default.
- Added a default "Play — Move Card to Draw pile" move with suit-or-rank condition when I chose "Play a card from Hand".
- Changed the rule title from "Move Card to Draw pile" to "Move Card to Trick" by itself after I changed Onto (correct).
- Moved my "The number of cards in Trick is at least" check into the Do section ("Only if … then:") instead of the If slot.
- Added a "When a card is played onto Trick" rule automatically when I chose the trigger.
- The Board tab's "Draw pile" and "Trick" tiles were placed automatically on the table.

## Things I wanted that I could not find

- A rank order (Ace high) for the 52 cards, without blackjack values.
- Follow-suit ("must play the led suit if you can").
- "All players have played" / trick complete trigger.
- Compare card ranks against the led card (highest of the led suit wins).
- Move trick cards to a discard pile (a Pile with "cards leave" logic).
- A "winner of the trick" name or "last player who played" value.
- Score per player with "+1" to a winner; a visible score line.
- Reference to the hand size being 0 for game end.

## The 5 worst problems for building

1. Blackjack numbering is the only way to give cards values in the Deck dialog ("Number cards count their number" gives J Q K = 10, A = 1 or 11). No rank order for a trick game.
2. Follow-suit cannot be written. "Only if" compares to the top card of a pile, which is the last card played, and offers no "no card of led suit in hand" option.
3. No trick-complete trigger and no winner logic: cannot make "highest card of the led suit wins".
4. The Play move's default condition (suit OR rank, Onto Draw pile) must be changed by hand, and it is easy to miss what it says.
5. Adding a condition for a count ("number of cards in Trick is at least") puts it inside Do as "Only if … then:", not in If. Easy to misread; the header text is the only clue.

## Scripting mistakes (not app problems)

- Sign-in: role-based button query for "SIGN IN" failed; used the email/password fields and Enter.
- "NEW GAME": role query failed because CSS uppercases the label; matched "New game" case-insensitively.
- Dialog "Add" click hit the page's header "Add" button (wrong element) once.
- Click at (43,160) and (152,538) landed on the wrong sidebar item and on the "Button" tile once; cancelled with Escape, nothing added.
- Rules sidebar role query failed once; used coordinates.
- Standard 52 tab click did not switch; left the card set as default.
- Escape did not close the "Only if" menu; clicking empty space did.
