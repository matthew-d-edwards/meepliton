# Market-row designer journey, run 1 (build steps)

Tester: AI agent acting as a first-time designer who cannot code (Haiku 5.5 subagent, cw32).
Account: jan@dev.local (password supplied in the task, not recorded here).
Game: "Market Row J", id d98cd9f3-3f37-4f38-9a52-f01a89fd7e36, started from "Blank", 2–4 players. Not opened or copied any other game.
Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw32/keep/ (053 numbered shots, in order).
Raw step log: /tmp/claude-0/s/893675177782/scratchpad/cw32/steps.log

## Outcome

| Item | Result |
|---|---|
| 1. 30 number cards (1–10, three each), shuffled | Done, with a wrong turn. Final: "Draw pile (30)", values 1–10 × 3 via the "Numbers …" preset. Cards have a value only, no suits. |
| 2. 4 face-up cards in a shared market at start | Done. "Market (4)" dealt at start (2, 8, 8, 7 in one run). |
| 3. Each player's collection, face up, everyone sees | Done. Two "Each player" rows named "Collection", visible to everyone. |
| 4. Take one card from market into own collection, turn passes | Partly. The move "Take a card" is built, but the table never offers it. Stuck. |
| 5. Refill the empty market spot from the deck | Done in the rules ("When a card leaves Market — Move the top card of Draw pile to Market"). Not testable because no move is possible. |
| 6. Each player's score = sum of collection values, shown on table | Partly. "Total of value: 0" per player appears on the table automatically. Sum is not tested. |
| 7. Game ends when market empty; highest score wins | Rules done ("Pile empty · Place: Market", "Winner: Highest total"). Not playable. |
| Play one whole game in Try it to "Game over" (4 turns, final scores, announcement) | NOT DONE. No turn could be taken, so no turn records, no final scores, no "Game over". |

Build steps (clicks + typed fields, estimated from steps.log): about 52 in total. Wrong turns: about 7 (deck made as a 52-card suit deck then replaced; a mis-click on "WHEN…" instead of "PLAYERS CAN…" with an Escape; two experimental test moves added and removed while diagnosing the stuck game; the failed "Show one"/"Play" probes do not count as build).
By item: item 1: 8 steps, 2 wrong. Item 2: 9 steps, 0 wrong. Item 3: 4 steps, 0 wrong. Item 4: 8 steps, 2 wrong (mis-click + Escape). Item 5: 4 steps, 0 wrong. Item 6: 3 steps, 0 wrong. Diagnosis of the stuck game (not an item): about 14 steps, 3 wrong (test move added, then deleted from two places).

What the played game announced: no game was played. The table did announce, for the Try it state before any move: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." The check reported "✖ Problem: 30 of 30 test games with 2 players got stuck — nobody could move." and the same for 4 players. From my side this is correct: in Try it I could not make any move. I could not find why.

## Steps, in the order I did them

Account and new game
1. Login page: typed Email "jan@dev.local" and Password; clicked "SIGN IN". First try failed on exact-case label (script issue); retry worked. Right route.
2. Workshop list: read it, did not open any game. Clicked "NEW GAME". Right route.
3. "New game" dialog: typed Name "Market Row J"; left "Start from" = Blank; left Players "2 — 4" (already right); clicked "CREATE". Right route. Header then showed "○ 2 to do".
4. Clicked the header "○ 2 to do": shows "Play · No moves yet" and "Game end · No way to win yet". Kept for later. Also "1 problem found".
5. Left nav "Board & pieces". Sees a pre-made table (Title, Turn, Players, You, Log, Actions checked) and a palette "GAME THINGS": Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value.

Item 1: 30 numbered cards (subtotal: 8 steps, 2 wrong)
6. Palette "Deck" (1). Right.
7. Deck dialog: "1" deck; "Give cards a number" radio "Number cards count their number" (wrong: this gives a standard 52-card suit deck, "Draw pile (52)", A♣ … K♦); "Shuffled at the start" left on; clicked "Add" (wrong turn, toast "Added a deck of 52 cards. · Also: Shuffled at the start"). 
8. Right panel for "cards" opened: "Shows suit / rank / points". Clicked "Presets ▾" (menu: Standard 52-card deck / 24-card deck (9 to A) / Dominoes, double six / Dice … / Tokens … / Numbers … / Your own list …). Right route: "Numbers …".
9. Numbers popover: "1" to "10", "of each" "1", button "Make 10 cards". Set "of each" to 3 by clicking the box and typing (1 field). Button became "Make 30 cards". Clicked it. Result: list replaced (not added): "Draw pile (30)", "30 cards", "Shows: value", rows 1 to 10 with a "Count 3 of each" control. Right route.
   (Scripting mistake on the way: I first typed 3 into the deck count "× deck", giving 156 cards; undone by the replace above.)

Item 2: 4 face-up market (subtotal: 9 steps, 0 wrong)
10. Palette "Row" (1). Added at once with no dialog ("Row: empty", toast "Add Row · Undo"). Right panel: Whose [Shared | Each player] (Shared), Row is seen by [Everyone | Top only | Nobody], Who sees how many [Everyone | Nobody], Layout [Pile | Row | Fan] (Row). Right.
11. Scrolled the panel: HOLDS "Limit" Off. Clicked the Limit toggle (1) → On, field "Fits − 5 +".
12. Clicked "−" once → "Fits 4". Right.
13. Label field: clicked, typed "Market" (1 field). Title became "Market: empty". Right.
14. AT START… "+" → menu: "Deal 1 face up from Draw pile" / "Deal 1 face down from Draw pile" / "Shuffle" / "Lay out" / "Turn every card face up" / "Gather into" / "Move the top card to Draw pile". Chose "Deal 1 face up from Draw pile". Right.
15. Prompt (see Prompts): "You added something that puts cards into Market — When everyone is finished for this round / Does Market play by itself after the players are finished?" Answered "No". Right.
16. Deal count field (the "1" in "Deal 1 from Draw pile to Market") — clicked, typed "4". Result "Market (4)": 2, 8, 8, 7; "Draw pile (26)". Right (one field instead of 4 clicks).

Item 3: per-player collection (subtotal: 4 steps, 0 wrong)
17. Palette "Row" (1). Second Row added. Clicked "Each player" under Whose (1). Toast "Row now belongs to each player". It appears in "You (Player 1)" and "Player 2" as "Row: empty". Right.
18. Label field: typed "Collection" (1 field). Title now "Collection: empty". Right.

Item 4: take a card (subtotal: 8 steps, 2 wrong)
19. Selected the Market row by clicking its empty area (1).
20. Wrong turn: I clicked the "+" beside "WHEN…" instead of "PLAYERS CAN…" (layout had shifted up). Opened the WHEN menu (items: "Keep drawing from Draw pile to Market until its total is 17 or more", "Market runs out — then the game ends", "A card is played onto Market", "A card leaves Market", "Every player has put one card in Market…", "Market becomes empty"). Escape closed it.
21. Clicked "+" beside "PLAYERS CAN…" (1). Menu: "Draw from Market (draw, hit, take, deal, top, move)" / "Play a card onto Market" / "Shuffle" / "Move a card from Market to…" / "A button · Ends your turn" / "A button · You are finished for this round". Chose "Move a card from Market to…". Right.
22. Dialog "Add a move": Move a card from [Market] to [their Collection]; Name; "then their turn [ends] [goes on]"; Yes/No. Typed Name "Take a card" (1 field), kept "ends", clicked "Yes" (1). Result "Take a card — You draw 1 from Market · Pass the turn to the next player" (Draw From Market, Into Collection, Up to 1, When empty Pass, Ends turn ✓). Right.
23. Collapsed the item (1 click).

Item 5: refill (subtotal: 4 steps, 0 wrong)
24. WHEN… "+" (1) → "A card leaves Market". Rule card: "When a card leaves Market — Does nothing yet." Right.
25. Scrolled the panel; "If: No condition: always. + Add condition"; "Do: No steps. + Step".
26. Clicked "+ Step" (1; first locator failed on the same button, script issue). Menu "Add a step" with Find, groups Here / Market / Places / Built in / Repeat for each… / Remember… / If… / Roll / Set or add.
27. Typed "deal" in Find (1 field). Options: "Draw pile · Deal", "Market · Deal 1 face up from Draw pile", "Market · Deal 1 face down from Draw pile". Chose "Market · Deal 1 face up from Draw pile" (1). Result: "When a card leaves Market — Move the top card of Draw pile to Market"; Do: "Move the top [1] card of [Draw pile] to [Market] face [up]". Right. (The tool silently renames "Deal" to "Move the top card".)

Item 6: game end and winner (subtotal: 3 steps, 0 wrong)
28. Header "Add an end rule" (1). The menu "Game end": "Draw pile · Draw pile runs out" / "Market · Market runs out" / "Collection · A player's Collection is empty" / "Collection · Every Collection is empty" / "Game · Nobody can do anything" / "Game · After 20 turns". Toast "Added When a card leaves market. Choose what happens." (unclear what that means; I did not add any such rule myself).
29. Chose "Market · Market runs out" (1). Right. App switched to the Rules page: GAME END "Pile empty · Place [Market]". Header "Choose who wins".
30. "Winner: pick who wins": Most / Fewest / Highest total / Beats a total / Whoever ends it / No winner. Clicked "Highest total" (1). Block: "Total of [value] · In [Collection] · If tied [Share the win]". Right.

Game check and try (diagnosis, not counted as item build)
31. Header counter "▲ 2 to fix" (clicked the bar counter, not the button by name). Problems: "30 of 30 test games with 2 players got stuck — nobody could move." and "… with 4 players …". Each "Show one stuck game".
32. Clicked "Show one" (2-player): opened Try it on the stuck state: "◆ Your turn", "Total of value: 0" each, "Collection: empty", market 2, 8, 8, 7, "This game looks stuck: nobody can move."
33. Clicked market card "2" in the table: nothing. Clicked "New shuffle": still stuck (market 4, 9, 3, 2). Clicked the "Play" tag in the turn box: nothing. Clicked "Play it out": nothing.
34. Wrong turn (experiment): Board & pieces, selected Market row, PLAYERS CAN "+" → "Draw from Market". Dialog "Let players draw from Market?" Name "Draw from market (test)", ends, Yes. Header: "Two moves share a key". Try it still stuck.
35. Removed my test move: first by the trash on the Board panel (did not take), then on the Rules page (trash on that item). Toast "Deleted Draw from market (test). Undo". Header now "Something it made is gone · rebuild · Draw" with a "Rebuild" button, and "△ 1 to fix" then "▲ 3 to fix". I did not press "Rebuild".
36. Stopped. The table is still stuck. Left the game as it is (no other changes).

Auto-added or changed by the tool (not asked): "Shuffle Draw pile" at start; "Row limit — Says no: Row is full." on Market (during game); "Total of value — each player" (VALUES); "Game winners…" and "Player score…" (CALCULATIONS); "Share the win" for ties; page changed to Rules after "Add an end rule".

## Prompts the tool showed me

P0. "New game" dialog: Name; "Start from" [Blank ▾ …21 options]; "Players" 2 — 4; CANCEL / CREATE. Answered Blank, 2–4, name. Clear.
P1. Deck dialog: "1 deck"; "Give cards a number": None / Number cards count their number / High card: 2 low … Ace high; "✓ Shuffled at the start"; Cancel / Add. Unclear what "Number cards count their number" means for a 1–10 deck: it gave a 52-card suit deck. Should have offered "Use these numbers 1–10". I picked the closest.
P2. Numbers popover: "1" to "10"; "1 of each"; "Make 10 cards". Clear once found; the button label changes with the count.
P3. "You added something that puts cards into Market — When everyone is finished for this round. Does Market play by itself after the players are finished? If yes: turn its cards face up, then keep drawing until its total is at least 17. Cancel / Yes / No." Answered No (Market should not auto-play). Unclear: why the 17 default appears, and whether "No" is safe.
P4. "Add a move — Let players move a card? Move a card from [Market] to [their Collection]; Name; then their turn [ends] [goes on]; Yes / No." Answered Take a card, ends, Yes.
P5. "Add a move — Let players draw from Market? Name; then their turn [ends] [goes on]; Yes / No." Used only in my experiment.
P6. Game end menu list (see steps 28). Unclear: toast "Added When a card leaves market. Choose what happens." appeared with no visible change.
P7. Winner menu, then "Share the win" default for ties; I did not get asked about ties.
Questions I expected and was not asked: whether the Market should refill when it still has cards; whether a card choice (which market card) is a click, a pick or a button; whether the deck should be "Draw pile" or "Deck"; what "Value" means (a number per card vs a total).

## The played game
No game was played. No turn was taken. The stuck check and the Try it table both said nobody can move. There are no turn records, no final scores and no "Game over". The game-end announcement could not be tested.

## Where I had to write a rule myself
- Market refill: I chose "When a card leaves Market" + "Move the top card of Draw pile to Market" (from "Deal" options). I had to work out that this is the refill.
- Take a card: "Move a card from Market to their Collection" (the Add-a-move dialog), named "Take a card", turn ends.
- Game end: "Market · Market runs out", which the tool shows as "Pile empty · Place: Market".
- Winner: "Highest total" (of value, in Collection, ties share the win).
- Deal count: I typed 4 into the Deal field instead of making four deal steps.
- Name for each move (my own choice).

## Words and ideas I had to work out
- "Row" vs "Pile" vs "Fan" for layout; "Shared" vs "Each player" (whose); "Fits" (the Limit).
- "Draw pile" (the deck) and "Deck" the palette item (both appear).
- "Shows: suit / rank / points / value" and "Count 3 of each" (copies per value).
- "Presets ▾" (Numbers, 52 cards, etc.).
- "Pass", "They can no longer draw", "Shuffle Draw pile back in" (when empty), "Ends turn".
- "Total of value", "Player score", "Highest total", "Share the win".
- "Pile empty" meaning "the market is empty" (I expected a rule called Market empty).
- "Test table" / "Try it" / "Show one stuck game" / "What happened".
- "△/▲ N to fix" vs "○ N to do" (two different counters).

## Things the tool did that I did not ask for
- Added "Shuffle Draw pile" at start, "Total of value — each player", "Game winners…", "Player score…".
- Added "Row limit — Says no: Row is full." under DURING THE GAME (Market).
- Changed the page to Rules after "Add an end rule".
- Toast "Added When a card leaves market. Choose what happens." after "Add an end rule", with no visible result.
- Renamed my "Deal 1 face up" step to "Move the top card of Draw pile to Market".
- Removing my test move left a "Something it made is gone · rebuild · Draw" line with a "Rebuild" button and a fix count, which I did not resolve.

## Things I wanted that I could not find
- A reason why a move is not offered in Try it ("nobody can move" gives no cause).
- A simple way to say "deal 4 face up" as one step, or "market holds 4, refill from deck".
- A standard "numbers 1 to 10, 3 each" deck from the Deck dialog (I needed the Presets menu).
- A clear "end when market is empty" name ("Pile empty").
- A way to see which move is blocked and why.
- A way to see score totals in Try it before a turn (they showed "Total of value: 0" which was fine).

## The 5 worst problems for building
1. The game is stuck: the take-a-card move is never offered in Try it, the check says 30 of 30 test games got stuck (2 and 4 players), and no cause is given. Clicking the market card does nothing. Nothing I tried (New shuffle, Play it out, a second draw move) changed this.
2. The Deck dialog's "Number cards count their number" makes a 52-card suit deck, not 1–10. The right option is only in the Presets menu, after the wrong deck is already made.
3. Deleting a move leaves "Something it made is gone · rebuild · Draw" with a Rebuild button; a deleted move can still appear as a warning ("Two moves share a key") in the header.
4. Panels shift when items open or close, so clicks land on the wrong "+" (I opened WHEN instead of PLAYERS CAN). The tool auto-adds rules I did not ask for (Row limit, Shuffle, calculations).
5. Names are inconsistent: "Deal" becomes "Move the top card", "Pile empty" means market empty, "Draw pile"/"Deck"/"Collection"/"their Collection" are used interchangeably, and the to-do and fix counters (○, △, ▲) differ.

## Scripting mistakes (not app problems)
- Login button used exact-case "SIGN IN"; retry with a case-insensitive match worked.
- The "Numbers" popover: I first typed 3 into the deck count ("× deck") instead of "of each" → 156 cards; fixed (the preset replaced the list).
- "Add an end rule" and "+ Step" and "2 to fix" buttons did not match my locator; used a position click.
- A coordinate click on the panel's "+" hit WHEN instead of PLAYERS CAN (counted as a wrong turn above).
- Clicking the test move's trash in the Board panel did not delete it; deleted on the Rules page.
