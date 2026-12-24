# Market in Studio, first-time designer (run 1)

- Tester: a first-time designer who cannot code, working only in Studio (the no-code builder). Did not read code or docs.
- Account: matt@dev.local
- Game: "Market M", id `0ed231ec-8258-449a-8ec8-ed2ed37a6022`, Studio URL `/designer/0ed231ec-8258-449a-8ec8-ed2ed37a6022/studio`
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw53/keep/` (001 to 077, in order)
- Step log (raw): `/tmp/claude-0/s/893675177782/scratchpad/cw53/steps.txt`

## Outcome

Finished with a winner. Played to "Game over" in Try it with 2 players: "Game over. Winner: Player 2", with Player 2 at Foods 2, Tools 2, which is the correct winner under rule 6.

Per item:
1. Built. Good, 12 pieces (pasted), Name (text), Price (number, from 1 to 3), Kind (list: Food, Tool).
2. Built, but Stall was built wrong first. Stall was created as "a pile", so only the top card could be clicked. Fixed to "a row" late (see wrong turn W1). Cart: built as "one for each player", seen by everyone.
3. Built. Coins starts at 6 and shows on the table. Foods and Tools are "worked out" and show on the table, and they follow the Cart.
4. Built. Buy: refuse when this Good's Price > my Coins with reason "Too dear", subtract the Price from my Coins, move this Good to my Cart, end the turn.
5. Built. Pass: "End the turn".
6. Built and verified. Arrives at Cart: if the current player's Foods ≥ 2 and Tools ≥ 2, end the game, winner = the current player. Verified: Player 2's Milk made Foods 2, Tools 2, and the game ended with Player 2 winning.
7. Built, NOT exercised. Turn start: if no Goods in Stall, end the game, winner = the player with the most Coins. I did not empty the Stall, so this is unverified.
8. Played to Game over. Yes.

Total: about 120 UI actions (clicks, typing, dropdown picks), not counting scripting retries. Wrong turns: 1 real designer wrong turn (W1, Stall as pile). Others were in my tooling (see the last section).

## Steps, in the order I did them

1. Signed in at `/sign-in`: fields "Email", "Password", button "SIGN IN". Landed on `/designer`.
2. Clicked "NEW GAME". Dialog "New game": "Name", "Start from" (first option "Blank"), "Players" with "Fewest players" (default 2) and "Most players" (default 4), buttons "CANCEL" and "CREATE". I set both to 2 because the brief says 2 players.
3. Typed "Market M", Start from = Blank, both player counts 2. Clicked "CREATE".
4. Opened in Studio directly at `/designer/0ed231ec-.../studio`.
5. Studio layout: left column has "Game" and "Player" tabs, "PIECES" with "+ Piece kind", "PLACES" with "+ Place". Middle: "Properties" (Players from/to), "Methods Players can", "Events When", "RULESETS". Right: "Try it" with Players, Seat, Restart, New shuffle, Step back.
6. Clicked "+ Piece kind". Typed "Good", clicked ADD. The app said: "Good has no starting place — choose one under Good".
7. Under Good, "Starts in" dropdown: "choose a place" / "New place…". Chose "New place…". An inline row appeared: name box, a select "shared"/"one each player", "Add", "×". Typed "Stall", kept "shared", clicked Add. The error cleared ("No problems") and Stall appeared under PLACES.
8. Good: New property "Name", Type "text", Filled in "typed for each piece", ADD. A "Name" column appeared in the piece table.
9. New property "Price" (Type stayed "number"), ADD. Set the Price column's range boxes "from" 1, "to" 3.
10. New property "Kind", Type "list". A "Values, one per line" box appeared. Typed "Food" and "Tool" on two lines, ADD. Column "Kind" shows "list (2)".
11. Clicked "Paste rows". Hint: "Cells from a spreadsheet: Name, Price, Kind", button "ADD ROWS". Pasted 12 tab-separated rows (Apple, Bread, Cheese, Milk, Fish, Pie, Hammer, Saw, Rope, Spade, Nail, Axe with prices and Food/Tool). Result: "12 pieces".
12. Clicked SAVE. "Saved".
13. Left column "+ Place". Form: "Name", "Made of" (a pile / a row / a fan / a board of squares), "How many" (one, shared / one for each player), "Who sees the pieces" (everyone / only its player / nobody), "Starts with" (nothing / Good), ADD. Created "Cart" with "one for each player".
14. Left column "Player" tab. New property "Coins": Type number, "Starts at" 6, ADD. Row shows "On the table" (ticked) and "Who sees it: everyone".
15. New property "Foods": Filled in "worked out", ADD. After ADD the row shows "▾ worked out" with a formula line: a select (default "number…"), a number box, and "+ If".
16. Formula select: chose "the number of". A second select "choose…" appeared, with "Not finished" and the header "Unfinished line: Player · Foods". Chose "Good in this player's Cart". A "+ where" button appeared.
17. "+ where": selects "choose…" (its Name / its Price / its Kind / New player property… / New game property…), then operator "is", then value "choose…" / "Food" / "Tool". Chose "its Kind", kept "is", chose "Food". "Not finished" went away.
18. Tools: New property "Tools", worked out, ADD. Same formula, with "Tool".
19. Save.
20. Game tab. "New method" form: text box, "a button players can press", ADD. Typed "Pass", ADD. Row "▾ Pass choose [— nothing] [Pass] × + line".
21. Pass: "+ line" → "End the turn".
22. Opened the Good piece. "New method" form with "players do this with a Good from" [choose a place]. Typed "Buy", From = Stall, ADD.
23. Buy: "+ line" → "Refuse… (checked first)". Row "1 If [choose…] [=] → Refuse [reason]". Left: "this Good's Price". Operator: ">". Right: "my Coins". Reason: "Too dear". Buttons appeared: "+ and", "+ or".
24. Buy: "+ line" → "Subtract". Row "2 [Set/Add/Subtract] … from [choose…]". Set What changes = "my Coins". A "Value" select appeared (empty until chosen). Set Value = "this Good's Price". Row reads "Subtract this Good's Price from my Coins".
25. Buy: "+ line" → "Move". Row "3 Move [choose…] to [choose…]". What moves = "this Good", Where it goes = "my Cart".
26. Buy: "+ line" → "End the turn". Saved. The method collapses to a numbered sentence list.
27. Events on Good: "+ this Good arrives at…" → "Cart". Event "▾ this Good arrives at Cart" with its own "+ line".
28. "+ line" → "If…". Left: "the current player's Foods". Compare "≥". Compared with "number…", typed value 2. Action: "End the game". Winner: "the current player".
29. "+ and": new condition row. Left "the current player's Tools", "≥", "number…", value 2. (Wrapped onto a second line.)
30. Save.
31. Game tab: "+ a turn starts" → "+ line" → "If…". Set "Any, no or how many" = "no", "What is tested" = "Goods in Stall". Action "End the game", winner "the player with the most Coins". Save.
32. Try it, Players 2, Seat "Player 1". Clicked the top Stall piece (Axe, Price 3). Result: Player 1 Coins 6 → 3, Tools 0 → 1, Cart (1) Axe, Stall 12 → 11, turn passed, Seat dropdown auto-switched to Player 2.
33. Player 2 clicked Nail (Price 1): Coins 6 → 5, Tools 1. Turn back to Player 1.
34. Player 1 clicked Spade (Price 2): Coins 3 → 1, Tools 2, Cart Axe + Spade.
35. Player 2 pressed the Try-it "PASS" button. Turn passed to Player 1.
36. Player 1 (1 Coin): the Try-it panel listed "BREAD — Too dear", "CHEESE — Too dear", "FISH", "PIE", "HAMMER", "SAW", each greyed and disabled. Forced click changed nothing (Coins still 1).
37. Player 1 passed. Player 2 clicked Rope: Coins 5 → 4, Tools 2.
38. Stall problem noticed: "Stall (8)" showed only one card, the top (Saw). Other Goods could not be reached. Root cause: Stall was created in step 7 with "Made of" = pile by default, and I never changed it (W1).
39. Opened Stall (left column). Clicked "a row" under "Made of". SAVE. Stall now shows all 8 cards.
40. Player 2 clicked Apple (Price 1, Food): Coins 4 → 3, Foods 1. Player 1 passed.
41. Player 2 clicked Milk (Price 1, Food): Coins 3 → 2, Foods 2, Tools 2. The Cart arrival rule fired: "Game over. Winner: Player 2". Summary: "Player 1 — Coins 1, Foods 0, Tools 2" / "Player 2 — Coins 2, Foods 2, Tools 2".

## Where I got stuck or guessed

- **Good had no starting place (step 6-7).** I expected to add a place somewhere on the Good. The fix was in "Starts in", where "New place…" opens an inline mini-form that asks only for name and "shared" / "one each player". It does not ask "Made of" (pile / row). I expected the same options as "+ Place". Result: Stall became a pile (W1).
- **Stall pile (W1, step 38).** Expected: a row everyone can see. Got: "Stall (8)" with one card and a count. Try it's text says nothing about the hidden cards. Only the top card is clickable.
- **"Filled in: worked out" (step 15).** Expected a way to write the formula. Got a formula line that begins with a select "number…". I did not know whether "worked out" needs a formula or whether the default is one. It is a formula; I had to find it by selecting things.
- **"Not finished" / "Unfinished line" (steps 16, 25, 27).** Expected a clear message of what is missing. Got "Not finished" under the line and a header "Unfinished line: Player · Foods". It did not say what was missing (for example "needs a value"). Line 25 "Subtract" needed a Value that did not show until I found it.
- **Subtract row (step 24).** The row shows "…" in the middle with an empty select. I did not know the Value select existed until I read the page's selects. (It is labelled "Value".)
- **Winner choice (step 28).** Expected a field after "End the game". Got "End the game, winner [choose…]". I did not know what "winner" meant until the list appeared.
- **Win on Foods/Tools (step 29).** "+ and" added a second condition in a row that wraps to a second line. Hard to read as one rule.
- **Pass (step 35).** The Try-it button "PASS" and the editor's "▾ Pass" method row use the same word. The editor's row is a toggle that expands the method, so my first click on it did nothing useful (scripting mistake, see the last section).
- **Buy in Try it (step 32).** Expected a "Buy" button. Got the Stall piece marked "Choose" and the text "Buy: choose a card". I clicked the piece.
- **Too dear (step 36).** Expected a message. Got each unaffordable card greyed out with "Too dear" under its name. No pop-up or line of text.

## Dropdowns: what was offered vs what I needed

- **Starts in** (Good): "choose a place" / "New place…". Right choice needed "Stall", but "New place…" gives only name + shared/one each player. Missing "Made of".
- **Made of** (place, via "+ Place"): "a pile / a row / a fan / a board of squares". I needed "a row" for Stall and did not see it until W1.
- **Formula first select** (Foods): "number… | this player's Coins | the number of | the total of | the highest | the lowest | + | − | ×". Needed "the number of".
- **Formula second select** (Foods): "choose… | player | Good in this player's Cart | Good in Stall | Good anywhere". Needed "Good in this player's Cart".
- **Where** (Foods): "choose… | its Name | its Price | its Kind | New player property… | New game property…". Needed "its Kind". Operator list "is | is not | is one of". Value list "choose… | Food | Tool".
- **Refuse left** (Buy): 14 options, "this Good's Price" needed, operator "= ≠ < ≤ > ≥", right "number… | my Coins | my Foods | my Tools | the number of | …". Long.
- **Subtract, What changes**: "my Coins | New player property… | New game property…".
- **Subtract, Value**: "choose… | number… | a random number… | my Foods | my Tools | this Good's Price | the number of | … | + − ×". Long; needed "this Good's Price".
- **Move, What moves**: "choose… | this Good | the top of my Cart | the top of Stall | everything in my Cart | everything in Stall | New place…". Needed "this Good".
- **Move, Where it goes**: "choose… | my Cart | Stall | the bottom of my Cart | the bottom of Stall | New place…". Needed "my Cart".
- **Winner**: "choose… | the current player | the player with the most Coins | the player with the fewest Coins | most Foods | fewest Foods | most Tools | fewest Tools | nobody | New player property…". Needed "the current player" (arrival) and "the player with the most Coins" (turn start).
- **Arrival If, left**: "the arrived piece's Name / Price / Kind | where it came from | this place's owner | the current player | the current player's Coins / Foods / Tools | players | Goods in … | New player property… | New game property…". Long but needed one choice.
- **Turn-start If, first select**: "Any, no or how many" → "no" (did not know what "Any" meant until I read the options).

## What Try it showed

- Players "2", Seat "Player 1" / "Player 2". Seat switches to the next player after each turn (automatic).
- Each player's card: "Coins: 6", "Foods: 0", "Tools: 0", "Cart: empty" (correct at start, updated on each buy: Coins 6→3→..., Tools 0→1→2, Foods 0→1→2).
- Stall (as a pile): "Stall (12)" with one card. As a row: all cards, with "Price N" and "Food"/"Tool" on each.
- Buy: clicking an affordable Stall card moved it to the Cart and ended the turn. Coins went down by its Price.
- "Too dear": unaffordable Stall cards greyed with "Too dear" under the name. Clicking did nothing (checked by forced click).
- Pass: button "PASS" in the action area ended the turn.
- Turn passing: correct, Seat auto-switched.
- Ending: "Game over. Winner: Player 2" banner, summary per player, Stall still shown. Winner correct.
- Not checked: the turn-start rule (empty Stall).
- Text in Try it: "Choose" badge on the Stall, "Buy: choose a card", "Tap or focus a piece marked i for details", "What these do". The "i" marks on each card.

## Words I had to work out

- "Starts in" (a piece's place), "Made of" (pile / row / fan), "How many" (one, shared / one for each player), "Who sees the pieces", "Starts with" (Stall: "12 Good").
- "Filled in": "typed for each piece" / "changes in play" / "worked out" (worked out = calculated by a formula, I had to find the formula line).
- "On the table", "Who sees it", "when it changes".
- "Values, one per line" (list type).
- "+ where", "+ and", "+ or", "→ then", "do…", "End the game, winner", "Refuse… (checked first)", "Subtract … from …", "What moves / Where it goes".
- "Any, no or how many", "the arrived piece's …", "Compared with", "Typed value".
- Markers: "Not finished", "Unfinished line: …", "No problems", "1 problem: …".
- "+ line" (adds an action to a method or event).
- "Refuse" vs "If": Refuse blocks the move with a reason.

## The 5 things that would have helped most

1. In "Starts in" → "New place…", also ask "Made of" (pile / row / fan) and default a shared place to "a row" (or say in Try it that a pile hides the rest). This cost me the Stall.
2. Say what is missing on an unfinished line, not just "Not finished" (e.g. "needs a Value", "needs a winner"). Show the Value select on the Subtract line by default.
3. Show a one-line plain sentence of each formula and each rule as you build it, always visible (not only after you leave the line).
4. Use the same words in the Try-it panel as in the editor: "PASS" and "▾ Pass" were both there; "Choose"/"Buy: choose a card" does not say what to do. Put the refusal reason on the card, not only "Too dear" as a sub-label.
5. Label the formula parts in plain words: "winner" and "Any, no or how many" are not clear. A "worked out" property should say it is calculated from the table, and show the formula box at once.

## Scripting mistakes (not app problems)

- Selector `nth(0)` / `input[aria-label="Name"]` matched the piece-kind title box, not the place name box. Renamed the piece "Good" to "Stall" (step 12) and to "Cart" (step 13), then restored it to "Good" each time.
- `getByRole('button', {name: /^add$/i})` picked a disabled ADD (the place Name was empty) and timed out, twice.
- `button /^pass$/` matched the editor's "▾ Pass" method toggle, not the Try-it PASS button (step 37). Used a class-based locator instead.
- `text=BREAD` / `text=Rope` matched non-clickable text (a glossary entry), so the first clicks did nothing. The clickable piece was a `button[class*="_selectable"]`.
- `innerText` does not show input values, so the Good table looked empty after Paste rows (it was filled).
- Some screenshots were named in a way that did not match the step I expected, so I read the wrong file once.
