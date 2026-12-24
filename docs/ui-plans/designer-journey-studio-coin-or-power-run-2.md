# Coin-or-Power in Studio, first-time designer (run 2)

- Tester: first-time designer agent (cannot code), Studio only. Scripted with Playwright, headless Chromium, 1400x900.
- Account: matt@dev.local
- Game: "Coin or Power M", id 98766ded-f22a-478d-bd79-adb8bb595e69, opened at /designer/98766ded-f22a-478d-bd79-adb8bb595e69/studio
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw44/keep/ (01 to 105, in order)
- Step log (raw): /tmp/claude-0/s/893675177782/scratchpad/cw44/steps.txt

## Outcome

**Finished with a winner.** Game 2 (Player 2 reached 4 Points at its own End turn: "Game over. Winner: Player 2") and game 3 (same result, Draw a card played) both ended correctly. Game 1 ended by empty draw pile in a 2-2 tie and showed "Game over. Winners: Player 1, Player 2".

Per item:
1. Item cards (12 rows, Name / Cost / Coins / Power list of 3): **built**.
2. Shared draw pile (shuffled at Game starts), per-player hand (only its player sees it), Points and "Coins this turn" on the table, shared discard: **built**.
3. Turn moves Spend and Play (refusal with reason; Gain 2 points / Draw a card / None as branches): **built**. Refusal shows as a disabled button label, not as a message after pressing.
4. End turn (coins to 0, draw 1, 4-point check, empty-pile check, otherwise end turn): **built**. The winner choice inside the per-player loop ("me") is ambiguous; not verified for a Player 1 win.
5. Try it to Game over with 2 players: **done**, three games. Details under "What Try it showed".

Totals: about 120 Studio actions in the first build (estimate from the step log, excluding failed script attempts). Wrong turns in the app: 2 (Create opened the other editor; a Hand visibility option appeared only after I chose "one for each player"). Full count in the step log.

## Steps, in the order I did them

1. Opened /designer; sign-in page. Typed Email matt@dev.local, Password MattPass1; clicked "SIGN IN".
2. On the designer list, clicked "NEW GAME". Dialog: Name, "Start from" (first option "Blank"), "Fewest players" (2), "Most players" (4), "Cancel", "Create".
3. Typed Name "Coin or Power M", Start from "Blank", set "Most players" to 2, clicked "Create".
4. **Wrong turn:** Create opened the other editor (Play now / Try it / Share / Board & pieces). Did not use it. Went back to /designer.
5. Clicked "OPEN IN STUDIO" on the new game's card.
6. Studio left list: "PIECES" with a "+" (aria "Add a kind of piece"). Clicked it; typed Name "Item", clicked "ADD". Item showed "Starts in: choose a place" and the error "Item has no starting place".
7. Item "New property" + "Type" (number / text / yes/no / list) + "ADD": added Name (text), Cost (number), Coins (number).
8. Power: Type "list" showed a textarea "Values, one per line"; typed Gain 2 points / Draw a card / None; "ADD". Column "Power" with "list (3)".
9. Item shows a row table: "+ Row", "Paste rows", "0 pieces". Clicked "+ Row" 12 times, filled Name, Cost, Coins, and Power for each card:
   Crown 2/1 Gain 2 points; Medal 1/1 Gain 2 points; Trophy 2/2 Gain 2 points; Banner 1/2 Gain 2 points; Scout 0/1 Draw a card; Map 1/2 Draw a card; Lantern 0/2 Draw a card; Rope 2/3 Draw a card; Copper Coin 0/1 None; Silver Coin 0/2 None; Gold Coin 0/3 None; Gem 1/3 None.
10. Clicked "SAVE" (status "Saved").
11. "PLACES" "+" (aria "Add a place") form: Name; "How many" ("one, shared" / "one for each player"); "Who sees the pieces" ("everyone" / "nobody"); "Starts with" ("nothing" / "Item"); "ADD".
12. Created "Draw pile": one shared, nobody, starts with Item. Card shows "Starts with: Item (0)", "Built in: count, top piece".
13. Created "Discard pile": one shared, everyone, nothing.
14. Created "Hand": "one for each player". "Who sees the pieces" then showed "everyone / only its player / nobody". I first picked "nobody" (script slip), then changed it to "only its player".
15. Item page: "Starts in" set to "Draw pile".
16. "Player" in the left list: "New property" + "Starts at" + "ADD": added Points (number, 0) and "Coins this turn" (number, 0). Both show "On the table" checked.
17. Game page: "Game starts" (▸) expanded. "+ line" menu: If… / Set / Add / Subtract / Move / Shuffle / Run / End the turn / End the game / For each.
18. Shuffle line: target "Draw pile".
19. For each line: loop over "player". Inner "+ line" → Move: what "the top of Draw pile", "× 1" changed to 3, to "their Hand". Try it: Draw pile 12, each hand 3.
20. Item: "Methods Players can" → "New method" "Spend", from "Hand". Expanded: "+ line" → Add: "How it changes" Add; "What changes" → "my Coins this turn"; "Value" appeared only after "What changes": picked "this Item's Coins".
21. Spend line 2: Move: "What moves" "this Item", "Where it goes" "Discard pile".
22. Item methods: "New method" "Play", from "Hand". Expanded: "+ line" → If…: "What is tested" = "my Coins this turn"; "Compare" "<"; "Value" "this Item's Cost"; "do…" → Refuse; "Reason the player sees" = "Needs more coins".
23. Line 2: Subtract, "What changes" "my Coins this turn", Value "this Item's Cost". Line 3: Move "this Item" to "Discard pile".
24. Line 4: If "this Item's Power" "is" "Gain 2 points" → do Add: "What changes" "my Points", Value "a number…" → typed 2.
25. Line 5: If "this Item's Power" "is" "Draw a card" → do Move: "the top of Draw pile" to "my Hand".
26. SAVE.
27. Game methods: "New method" "End turn" (no "from" for game-level). Lines: (1) Set "my Coins this turn" to a number 0; (2) Move "the top of Draw pile" × 1 to "my Hand"; (3) For each "player": If "their Points" "≥" 4 → do "End the game", Winner "me"; (4) If "Draw pile's count" "=" 0 → "End the game", Winner "the player with the most Points"; (5) "End the turn".
28. SAVE. Try it, Player 1 seat:
    - Clicked Copper Coin → SPEND / PLAY / CANCEL. SPEND → Coins this turn 1, Discard 1, Hand 2. PASS.
    - Clicked Crown → "PLAY — NEEDS MORE COINS" (disabled). CANCEL. PASS (refusal).
    - Spent Map → Coins this turn 3, Discard 2. PASS.
    - Played Crown → Points 2, Coins this turn 1, Discard 3. PASS (Gain 2 points).
    - END TURN → Player 2's turn, coins 0, draw pile 5 (Player 1 drew 1). PASS.
    - Player 2 spent Gold Coin (3), played Trophy (Points 2, coins 1), spent Medal (coins 2), END TURN → Player 1's turn. PASS.
    - Player 1 spent Banner, END TURN; Player 2 spent Gem, END TURN; Player 1 spent Silver Coin, END TURN; Player 2 spent Rope, END TURN with the draw pile at 0 → "Game over. Winners: Player 1, Player 2" (2–2). PASS (empty-pile ending, tie).
29. Restart (fresh shuffle, same opening deal). Scripted play: Spend Copper (+1), PLAY Map (Draw a card; pile 6 → 5; then Banner came into hand), Spend Banner (+2), PLAY Crown (Gain 2; Points 2). END TURN. Player 2: Spend Gold (+3), PLAY Trophy (Points 2), PLAY Medal (Points 4). END TURN → "Game over. Winner: Player 2". PASS (4-point win, Draw a card played).

## Where I got stuck or guessed

- **Create opened the other editor.** I expected Create to stay in Studio. Went back to the list and used "OPEN IN STUDIO".
- **"+" next to PIECES and PLACES** are unlabelled icons. I expected a labelled "Add a kind of piece" button. (Found them by their hover/aria text only.)
- **Item "Starts in"** shows "choose a place" and the error "Item has no starting place" right after the first kind is created. I expected a hint to create a place first.
- **Hand visibility:** "Who sees the pieces" had only "everyone" and "nobody" until I picked "one for each player", then "only its player" appeared. I expected to see "only its player" when I first opened the form.
- **Add / Set / Subtract "Value":** the Value select only appears after "What changes" is set. I expected the whole line to be visible at once.
- **If line: "What is tested" changed Compare and Value.** In the loop, changing "What is tested" from "my Points" to "their Points" silently reset Compare (to "=") and Value (to choose…), and my "≥ 4" was lost. I expected the operator and value to stay.
- **"+ also" vs "+ line":** I could not tell what the difference was. I used "+ line" for new numbered lines and never used "+ also" except once inside Add.
- **Stop after** checkbox: I could not tell what it does. I left it unchecked.
- **Winner "me" inside For each:** the options had no "that player". I chose "me" as the best guess. It gave the right answer when the loop player was also the current player (Player 2's own turn). I did not check a Player 1 win on Player 2's end turn, so I cannot say whether "me" means the looped player or the one ending the turn.
- **Try it, last card:** when only one card was left in hand it was already selected; clicking it deselected it. I expected a click to select.

## Dropdowns: what was offered vs what I needed

- "+ line" (Game starts / End turn): If…, Set, Add, Subtract, Move, Shuffle, Run, End the turn, End the game, For each. Needed for the loop and the win checks; all there, but nothing says what "Run" means.
- For each "choose…": player, Item in the current player's Hand, Item in Draw pile, Item in Discard pile, New place…. Took "player".
- Move "What moves": choose…, this Item, the top of my Hand, the top of Draw pile, the top of Discard pile, everything in my Hand, everything in Draw pile, everything in Discard pile, New place…. Long but usable.
- "What is tested" (inside Play): this Item's Name, Cost, Coins, Power, owner, my Points, my Coins this turn, the game's current player, my Hand's count, Draw pile's count, Discard pile's count, any Item in my Hand…, no Item in my Hand…, how many Item in my Hand…. Too long; no "this Item's Power is" grouping.
- Inside For each: "What is tested" offered both "their Points" and "my Points", plus "their Coins this turn" and "my Coins this turn". I had to guess which applied in the loop.
- Winner: choose…, me, each player in turn, the player with the most Points, the player with the fewest Points, the player with the most Coins this turn, the player with the fewest Coins this turn, nobody, New player property…. No "that player" in a loop.
- Hand "Who sees the pieces": everyone, only its player, nobody (the third appears only for "one for each player").

## What Try it showed

- Hands hidden for the inactive player ("Hand (2)" for the other seat); the active player's hand face-up. No seat change needed.
- Refusal: PLAY disabled with the label "PLAY — NEEDS MORE COINS". The Refuse "Reason the player sees" text ("Needs more coins") is shown on the card, uppercase. Not a message after a press.
- Spend: "Coins this turn" went up by the card's Coins. Card to Discard.
- Play Gain 2 points: Points +2, Coins down by Cost, card to Discard. PASS.
- Play Draw a card: pile 6 → 5, the card came into hand (Banner). PASS.
- Play None: Copper Coin, Coins 0 → 0, card to Discard. PASS.
- END TURN: Coins this turn → 0, draws 1 card, turn passes. PASS.
- Ending: empty pile → "Game over. Winners: Player 1, Player 2" on a 2–2 tie. 4 Points at own End turn → "Game over. Winner: Player 2". PASS.
- Small text problems: "Spend or Play: choose a crown" (article "a" before Crown); "Spend or Play: choose a card" appears even with one card; the bottom of the panel says "What these do" with nothing under it.

## Words I had to work out

- "Starts in" / "Starts with" / "Built in: count, top piece" (places)
- "How many: one, shared / one for each player"
- "Who sees the pieces: only its player"
- "Methods Players can" (player actions) vs "Events When" (automatic)
- "For each" and what "player" means inside it
- "+ also" vs "+ line"
- "Stop after"
- "Refuse" and "Reason the player sees"
- "Winner: me"
- "Compare" (=, ≠, <, ≤, >, ≥) vs "is / is not / is one of" for lists
- "Value: a number…"
- "Paste rows" and "Built in" (not used)
- "RULESETS" (not used)

## The 5 things that would have helped most

1. **Show every option the first time.** Hand visibility should list "only its player" when the place is created, not only after picking "one for each player".
2. **Keep a line's other fields when one changes.** Changing "What is tested" in a loop wiped Compare and Value without warning.
3. **A "that player" word inside For each.** Let winner and points refer to the looped player, so "their Points" and "the winner is that player" are unambiguous. Replace or explain "me".
4. **Say what a refusal looks like.** The refusal reason should appear as a message when PLAY is pressed or as a line in the panel, and the label should not be all capitals.
5. **Plain-English summary of each method.** Show each method as one sentence ("Play: if my coins < this Item's Cost, refuse 'Needs more coins'; otherwise …") so the designer can check the logic without reading every dropdown.

## Scripting mistakes (not app problems)

- The "+" buttons have aria labels ("Add a kind of piece", "Add a place"), so my role-name lookup for "+" timed out once.
- Hand set to "nobody" by my script before I looked at the list; corrected to "only its player".
- Changing "What is tested" wiped my "≥ 4" value; my script did not re-check it. Fixed by re-setting.
- My hasText "END TURN" matched the editor's "End turn" method header (case-insensitive) and collapsed it (UI only). Re-clicked the Try it button.
- Getting the SPEND/PLAY buttons by role name timed out; matched by DOM text / aria label instead.
- Hand card aria labels are "Name, Hand — Spend" (with suffix), so my first scripted player saw no hand and ended every turn at 0 Points. Restarted and fixed the selector.
- Clicking the only remaining card deselected it; my script then clicked it again.
- Lines printed for the Try it panel include the "i" tooltip text, which I parsed for Cost / Coins / Power.
