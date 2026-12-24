# Harvest in Studio, first-time designer (run 1)

- **Tester:** cw51 (subagent playing a first-time, non-coder designer)
- **Account:** dev account "rick" (rick@dev.local)
- **Game id:** 5a910cd4-ce08-4e24-b32a-42ac9fbfa74b (game name "Harvest R")
- **Screenshots:** /tmp/claude-0/s/893675177782/scratchpad/cw51/keep/ (001–113)
- **Step log:** /tmp/claude-0/s/893675177782/scratchpad/cw51/steps.md (79 numbered steps)

## Outcome

Could not finish: the game cannot reach "Game over". Try it reports "This game looks stuck: nobody can move." after the Sack is empty while two Crops are left on the Garden. The end rule needs the Sack empty AND the Garden empty, but Pick is refused below Growing 3, so the Garden can never drop below 2 once play starts.

Per item (the nine parts of the Harvest brief, numbered as I read them):

1. **Garden 4×4 with 3 Rich squares:** built. Rich squares painted at row 1 col 2, row 2 col 4, row 4 col 1.
2. **Crop kind, 10 pieces, Name + Worth, all start in Sack, shuffled:** built. Ten rows entered; "Shuffle Sack" on Game starts. **Built wrong for the 1–4 limit:** Worth accepts 5 with no message (see the U2 tries below).
3. **Two players, each with Basket, Score, Bonus:** built. Basket is a per-player place, Score is worked out from Basket Worth, Bonus is a number that changes in play.
4. **Growing on the table (Crops on Garden):** built. Values checked in Try it: 0, 1, 2, 3, then 2 after a pick.
5. **Plant (take top Crop of Sack, choose empty square, refuse "Sack is empty", end turn):** built with a workaround, and built wrong on "top". Refuse and End the turn work. The square is chosen first, then the player picks any of the hidden pieces; "top of Sack" is not what the picker uses (see U1).
6. **Pick (click a Garden Crop to Basket, refuse "Let it grow" below 3, end turn):** built and works. Refusal toast "Pick: Let it grow" confirmed at Growing 1, 2.
7. **Rich leave gives the current player +2 Bonus:** built and verified. Player 2 Bonus went 0 → 2 after picking from a Rich square, and 2 → 4 after a second Rich pick.
8. **Turn start: if Sack empty and no Crops on Garden, end game, most Score wins:** built, but it can never fire in this game (see the stuck note).
9. **Play in Try it to "Game over":** not done. Stopped at Sack 0, Growing 2, two Crops on Garden, stuck.

Totals: 79 numbered steps in the log (including scripting retries). Wrong turns I took (mine, not the app's): listed under "Scripting mistakes" below.

## Steps, in the order I did them

1. Signed in at /sign-in with email and password.
2. /designer list → NEW GAME.
3. New game dialog: Name, "Start from" (Blank), Players from/to, CANCEL / CREATE.
4. Typed "Harvest R". Pressed Enter in the second Players box → the dialog submitted and created the game (I had not clicked CREATE). Opened straight into Studio.
5. + Place → Garden, "a board of squares", 4 rows × 4 columns, Add.
6. Garden view: Properties, "New property" (Type, Filled in), "Starts at".
7. New property "Rich", Type yes/no, Filled in "painted on squares". A "Paint [Rich]" control appeared above the grid.
8. Painted 3 squares Rich by clicking them.
9. Save (the button reads "Save").
10. + Piece kind → "Crop". Red error in Try it: "Crop has no starting place — choose one under Crop".
11. + Place → Sack: one shared, nobody sees.
12. + Place → Basket: one for each player, everyone sees.
13. Crop → Starts in Sack. Try it shows "Sack (1)".
14. Crop New property: Name (text). Then Worth (number), added after a wrong-box mistake of mine.
15. + Row ×10: Wheat 1, Barley 2, Corn 3, Bean 4, Squash 1, Pea 2, Oat 3, Rye 4, Leek 1, Carrot 2. "10 pieces".
16. Save. Player tab → Bonus (number, changes in play, starts 0, on table).
17. Player tab → Score (number, worked out): "the total of Worth of Crop in this player's Basket" (built through a chain of dropdowns: "number…" → "the total of" → "Worth" → "Crop in this player's Basket").
18. Game tab → Growing (number, worked out) = "the number of Crops on Garden".
19. Game starts → + line → Shuffle → Sack.
20. Game-level method "Plant" (New method, then + line → Refuse; condition "Crops in Sack", "no", reason "Sack is empty"; + line → Move: source "the top of Sack", destination list had no Garden square).
21. "New place…" opened an inline form under the Move destination; cancelled with ×.
22. Deleted the Game-level Plant's Move line (first × finders failed; fixed by a second try).
23. Crop → New method "Plant" from Sack to "a space on Garden"; space test "no Crops on the chosen space"; line Refuse ("Crops in Sack" = "no", reason "Sack is empty"); line Move "this Crop" to "the chosen space"; line End the turn.
24. Deleted the Game-level Plant so there is one Plant button. Try it: "The game changed; replayed 0 of 1 moves."
25. Crop → New method "Pick" from Garden to "— nothing more": Refuse ("the game's Growing" < 3, reason "Let it grow"); Move "this Crop" to "my Basket"; End the turn.
26. Garden → + a piece leaves a space: If "this space's Rich" is "yes" → Add 2 to "the current player's Bonus".
27. a turn starts → If no Crops in Sack and no Crops on Garden → End the game, winner "the player with the most Score". (A stray second line was created by my click; fixed.)
28. Save. Try it: Players 2. Plant Player 1 at row 1 col 1 (Sack 9, Growing 1). Pick refused for Player 2 at Growing 1: "Pick: Let it grow".
29. Player 2 Plant at row 1 col 2 (Rich) → Sack 8, Growing 2. Player 1 Plant at row 2 col 1 → Sack 7, Growing 3.
30. Player 2 Pick of the Rich crop → Player 2 Bonus 2, Score 3, Basket: Corn Worth 3, Growing 2.
31. Alternating Plant/Pick batch A1–A7: Sack 3, Growing 3, Player 2 Bonus 4, Score 6, Basket 3.
32. Batch A8–A13: Sack 0 ("Sack: empty"), Growing 3, Garden Oat / Rye / Pea. Player 2 Score 13, Bonus 4.
33. Player 2 Pick Oat → Growing 2, Garden Rye + Pea, Sack empty. Player 1 Pick Rye → refused "Pick: Let it grow".
34. Try it: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it." Game over not reached.
35. Unbuilt-part tries (U1, U2, U3 below). Test edits reverted (Wheat Worth back to 1; Plant Move source back to "this Crop").

## Where I got stuck or guessed

- **New game dialog:** Enter in a number box submits the dialog and creates the game. I expected to need CREATE.
- **Places:** "Made of" was on the place form but the Sack view had no way to see it; it silently became a pile.
- **Game-level Plant could not put a Crop on a Garden square.** The Move destination list had only my Basket, Sack, bottoms, and "New place…". I had to rebuild Plant on the Crop.
- **Score formula:** the first dropdown is "number…" and the operators sit in one long list. I guessed "the total of" and then had to find "Worth" and the Basket option one step at a time.
- **Growing:** "the number of Crops on Garden" was in the same list, between "Crops in Sack" and "how many". I did not know whether "how many" was a different thing.
- **Refuse "checked first":** I only realised it was the way to make a refusal once I opened the "+ line" dropdown.
- **Space test:** the space picker has no "is empty" word; I had to write "no Crops on the chosen space".
- **Move source "the top of Sack":** I expected the picker in Try it to give only the top card. It does not (U1).
- **Worth range:** no way to say "1 to 4" on a number column; I did not find a range option anywhere (U2).
- **End-of-game rule:** I expected the rule to fire when the Sack empties. It needs the Garden empty too, which the Pick rule (Growing ≥ 3) makes impossible.
- **Editing during play:** after an edit, Try it says "The game changed; replayed N of M moves." I did not know whether my turn was lost.

## Dropdowns: what was offered vs what I needed

- **Plant (Game-level) Move destination:** offered my Basket / Sack / bottoms / New place…. Needed: a Garden square. Not offered.
- **Crop Move destination:** offered "the chosen space" in addition. Needed: exactly this, and it was the one I used.
- **Score "+" chain:** "number…" → "the total of" → "Worth" → "Crop in this player's Basket". Needed: a shorter path. "the number of Crops in this player's Basket" was a shortcut I only found later.
- **Space test left side:** "Crops on the chosen space" with no "empty" option. Needed: "is empty".
- **Refuse left side:** "Crops in Sack" / "the game's Growing" etc. Found; the middle operator is a second dropdown "any / no / how many" that I did not expect.
- **Worth type:** number / text / yes/no / list. No range. "list" is a fixed set of typed values, not a range.
- **End the game winner:** "the player with the most Score" was in the list. Found after one wrong click.
- **Move source:** "the top of Sack" was in the list, but it did not drive Try it's picker (U1).

## What Try it showed

- Seat dropdown changes to the next player after each turn.
- Plant: click a Garden square first → "Plant: row N, column M" with ten "A HIDDEN PIECE IN SACK" buttons + CANCEL. Any hidden piece can be picked, not the top one.
- Pick refused: toast "Pick: Let it grow" with an OK button at the bottom.
- Rich leave: Bonus +2 confirmed twice (Player 2 Bonus 2, then 4).
- Growing: follows the Garden count (0, 1, 2, 3, 2).
- Stuck: "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it."
- Sack empty: "Sack: empty" shows on the pile.
- After edits mid-play: "The game changed; replayed N of M moves."
- Accidental: an early click on the Try it PLANT button started a Plant (no move).

## Words I had to work out

- **Growing / Bonus / Score:** properties; "on the table" means visible to all.
- **worked out** (Filled in): a formula, recomputed; **changes in play**: set by rules.
- **Refuse (checked first):** a line that stops the action with a message.
- **Crops on the chosen space / chosen space:** the square the player clicked.
- **the top of Sack / this Crop / my Basket:** move sources and destinations.
- **Starts in / Made of / How many / Who sees:** place options.
- **stop** checkbox and **+ also**: more on an event line.
- **"— nothing more":** the Pick's "to" with no Move at the method level.

## U1, U2, U3: tries on the unbuilt or unclear parts

**U1, Plant takes the top Crop of Sack:**
1. Game-level Move: destinations had no Garden square.
2. "New place…" in that Move: an inline form; cancelled, nothing created.
3. Crop-level Plant from Sack to "a space on Garden" with Move "this Crop" → works, but the player picks any hidden piece.
4. Crop-level Plant with Move source "the top of Sack" → Try it still shows the ten hidden-piece picker. Not fixed.
Result: **built wrong**. Plant places any chosen hidden Crop, not the top one.

**U2, Worth is a number 1 to 4:**
1. Typed 5 into Wheat's Worth → accepted, no message.
2. Worth type dropdown → number / text / yes/no / list, no range.
3. Worth column header → plain text box; no range link for Crop properties.
4. Changed the Worth type to list (I hit the wrong select, the New property type, so it was a draft) → a "Values, one per line" box; no range.
Result: **not buildable as a range**; the 1–4 rule is not enforced. Reverted Wheat to 1.

**U3, game over reachable:**
1. Played alternating Plant/Pick until the Sack was empty → Growing 3, then 2 after a pick.
2. Player 1 Pick refused at Growing 2 → "Pick: Let it grow", turn stays.
3. Try it reports "stuck". No move available.
Result: **not reachable** under the rules as written. The Garden cannot empty.

## The 5 things that would have helped most

1. Let a Move destination be a Garden square (or "a space on Garden") at the game level, so Plant can be written once at the right level.
2. Make the "top of Sack" source actually take the top card in Try it, or show a "Plant: take the top card" button instead of the hidden-piece picker.
3. A range on number columns (for example 1 to 4) with a message when out of range.
4. A check before saving that warns when the end rule can never fire (or that Try it's stuck state is reachable), instead of finding it during play.
5. Named tests in the space picker ("is empty") and a shorter path to common formulas (the Score and Growing chains).

## Scripting mistakes (not app problems)

- Selectors: SAVE vs Save; "Add" vs "ADD"; the New method box vs New property box; the Worth select index (I changed the New property type by mistake).
- My "End the game" click created a stray second line in the turn-start event; fixed by deleting it.
- Clicking "Plant" text hit the Try it PLANT button and started a Plant.
- The batch's last Plant click timed out (only one hidden card was left and the picker did not show); the state was checked in screenshot 101.
- Enter in the New game Players box created the game.
