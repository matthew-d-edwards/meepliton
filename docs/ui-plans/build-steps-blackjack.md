# Steps to build Blackjack in the Workshop (after "the end of a round is asked once")

Built for real in the browser as bob@dev.local, from "Blank", game "Steps Twenty-One v3" (left in bob's account; one scratch game, "Scratch todo (delete me)", is also left, because deleting is not allowed to this run). The designer's order was: new game with players, deck, try drawing (one prompt that also makes the hand), deal two, dealer, play. Playing was not the aim; the last step plays, and then more hands were played to see each result. Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/sf22/keep/` (build `003` to `026`; hands `030` to `032`; "who sees?" `033` to `036`; the to-do and "Keep drawing" checks in the scratch game `037` to `050`). Counts include every left-rail and header click, and exclude my own inspection clicks and typing keystrokes of Tab or Ctrl+A. A "select" counts as one click. `dotnet run --project tools/gamecheck -- steps21v3.json 200` was run once as a sanity check only: for 1 to 5 players, 200/200 finished each, 0 dead ends, 0 limit hits, 0 rule errors, games ended by rule 'stopsDrawing' x200 (draws: 139, 123, 106, 85, 80 of 200).

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough by someone who does not know the route has not been run on this change. Whether the newcomer's eight wrong turns in the dealer's turn are gone is therefore not shown here; the table below shows only that the route has fewer places to go wrong.

## What went wrong in run 6, and why (read from the stored game "Twenty-One J6")

- **"Game over. Draw" was the right answer for the game as written.** The game had one end rule, "Everyone is done" (`endGame([])`), and no winner at all, so it ended the moment the last player stood or bust, with nobody named. The header showed "Everyone who beats Dealer's total" as a one-click offer beside "Nobody can win yet"; it looked like a state of the game, it was a button nobody pressed, and nothing wrote a winner. The Workshop did not create the winner rule. It also never let the dealer play, because the end rule fired when the turn passed to nobody, which is before the dealer's rules.
- **Fixed at the cause:** no offer in the header writes a winner any more. "Choose who wins" opens the question, and nothing is written until a choice is made.

## Before → after → now

| | Before (docs at `ebec563`) | After (`sf21`, v2) | Now (this build, v3) |
|---|---|---|---|
| Steps | 15 | 10 | 6 |
| Clicks | 55 | 43 (44 when both players must press Stand) | 32 |
| Typed fields | 13 | 8 (name, min, max, decks, Hit, Stand, deal count, Dealer) | 8 (the same eight) |
| Screen switches (left rail) | 5 | 4 (Board & pieces, Try it, Board & pieces, Try it) | 4 (the same) |
| Times leaving the Try it table to build | 2 (Dealer, player count) | 1 (Dealer) | 1 (Dealer) |
| Ideas the designer must know | about 29 | 25 | 22 |
| Ideas not explained when needed | 9 | 8 | 7 |
| Places the same idea is shown under different words | not counted | "Done" 3 ways, "Everyone is done" 3 ways | 1 phrase: "finished for this round" |
| Winner or end rule written without a prompt that says so | not counted | 1 (header one-click winner; "End the game" fix) | 0 |

Not counted as a gain: the Hand step (3 clicks) went because the first-draw prompt makes the hand, but "Edit" is now clicked in the deal step (it used to be on from the "only if" step), so the deal step is 5, not 4. The dealer step now includes its two questions (does it play by itself, who wins), which were 2 and 2 clicks on three screens before.

## The steps

"Leaves the table" means the step is done on a screen other than Try it.

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | Leaves the table? | What the screen says afterwards | Screenshot |
|---|---|---|---|---|---|---|---|---|
| 1 | "A new game called Steps Twenty-One v3, one to five players" | Designer list, "New game" dialog | Click **NEW GAME** → type the name → click **Fewest players**, type `1` → click **Most players**, type `5` → click **CREATE** | 4 | 3 | n/a | Game page, "✓ Saved", Min 1, Max 5 | 003, 005 |
| 2 | "Two decks of cards that have points: J Q K are 10, Ace is 1 or 11, best total not over 21" | Board & pieces, **Deck** prompt | Click **Board & pieces** → click the **Deck** tile → type `2` → click **Number cards count their number** → click **Add** | 4 | 1 | Yes | Draw pile (104); toast "Added 2 decks of 52 cards." | 007, 008, 009 |
| 3 | "Click the deck. Hit keeps my turn and can be pressed until I go over 21; Stand is when I am done; everyone sees the cards" | Try it, first offer | Click **Try it** → click the Draw pile "104" → click **Name**, type `Hit` → click **goes on** → click the "until they press" box, type `Stand` → click **everyone** (the prompt's "Their hand is seen by", default "only them") → click **Add this move**. The "or their Total of points goes over 21" row is already ticked, with 21 in it | 7 | 2 | Yes (this is the table) | One toast: "Added Draw. Also: Hand seen by everyone · Only if Draw pile is not empty · Stand button (finished for this round) · When a player is finished for this round: leaves the turn order · Skips anyone finished for this round · When Total of points goes over 21: finished for this round." Buttons Hit and Stand | 010 to 013 |
| 4 | "Shuffle, then deal two to each player" | Try it, right panel "Pile Draw pile" | Click the Draw pile on the table → click **Draw pile: At start…** → click **AT START… +** → click **Deal** (a "Shuffle Draw pile" line is already there) → click the number box and type `2` | 5 | 1 | No | "Deal 2 from Draw pile to each Hand" | 014 to 018 |
| 5 | "A dealer who belongs to nobody: one card down, one up; after the players it turns up and draws to 17; then the player who beats it wins" | Board & pieces, **Hand** prompt, then the Dealer's panel | Click **Board & pieces** → click the **Hand** tile → click **Nobody — shared** → type `Dealer` → click **Add** → on the panel click **AT START… +**, **Deal 1 face down**. A question opens: "Does Dealer play by itself after the players are finished?" → click **Yes** (17 is in the box) → "When Dealer stops: who wins?" → click **Everyone who beats Dealer's total** (not over 21 is in the box). Then **AT START… +**, **Deal 1 face up** | 10 | 1 | Yes | Toast: "Added: Dealer turns its cards face up, then keeps drawing until its total is at least 17. Also: The game ends when Dealer stops · Winner: Everyone who beats Dealer's total." The Dealer's When list shows "Turn its cards up", "Keep drawing", "Stops drawing" | 019 to 026 |
| 6 | "Play one hand to the end and see who wins" | Try it | Click **Try it** (rail) → click **Stand** (Player 2; Player 1 had gone over) | 2 | 0 | Yes (returns) | "Game over. Winner: Player 2"; "Dealer has finished drawing."; Dealer 5♥ Q♣ Q♥ = 25 | 029, 030 |
| | **Totals** | | | **32** | **8** | **1 leave of the Try it table, 4 left-rail switches** | | |

Later change (market-row pass): step 4 no longer uses **Edit** (still 5 clicks). The Deck prompt now asks what the cards are first, with Standard 52 already chosen, so steps 2 are unchanged. The shared-place button reads **Nobody — shared**. Checked by clicking a draw pile with a draw move in a scratch game; Blackjack itself was not rebuilt.

## Hands played to see each result (v3, two players, each stands on their first two cards unless noted)

| Case | What was on the table | What the game said |
|---|---|---|
| One player over 21, the other stands on a higher total than the dealer shows | Player 1 hit to 10♠ 2♦ K♥ = 22 (over). Player 2 stood on A♣ Q♥ = 21. Dealer showed Q♣ and a face-down card | The dealer turned its card up and drew: 5♥ Q♣ Q♥ = 25 (this is also the dealer going over). "Game over. Winner: Player 2". This is the hand that said "Draw" in run 6 (screenshot 030) |
| Dealer reveals and draws | Dealer 10 showing (Q♣ + face-down 5♥) | Drew until its total was at least 17 in every one of 60+ hands played (17 to 26); never stopped on 16 or less |
| Dealer goes over 21 | Players 14 and 20, dealer 25 | "Game over. Winners: Player 1, Player 2" (everyone not over wins; screenshot 032) |
| Push (the same total as the dealer) | Player 1 19, dealer 19, Player 2 12 | "Game over. Draw" (screenshot 031). The word "Draw" is what the Workshop says when nobody beat the dealer; it is the one result left that may read oddly |
| A player beats the dealer | 18 against 17; 21 against 20 | "Game over. Winner: Player 2" / "Winner: Player 1" |

About 90 hands were played from the Try it table with "New shuffle"; every result agreed with the rule "not over 21, and either the dealer went over or the total is more than the dealer's".

## Ideas the designer has to already know

| Idea | First appears | Explained or offered when needed? |
|---|---|---|
| Blank vs a ready-made game ("Start from") | New game dialog | Yes. "Blank" is the default. |
| How many players (min to max) | New game dialog | Yes. Two labelled boxes. |
| The left-rail sections: Game, Board & pieces, Rules, Look, Try it, Share | Left rail | No. Nothing says which holds what. A deck is "Board & pieces", trying is "Try it". |
| "Table parts" vs "Game things" tiles | Board & pieces | No. Both are just tiles. Needed only for the Deck and the Dealer's Hand. |
| A deck makes a pile called "Draw pile" and pieces called "cards" | Deck prompt, then the right panel | Partly. The toast says "Added 2 decks of 52 cards." |
| How many decks, and that a card can have a number | Deck prompt | Yes. |
| J Q K = 10 and A = "1 or 11", best total not over 21 | Deck prompt | Yes. Filled in, side by side. |
| Click a thing on the table to try a move | Try it | Yes. "Let players draw from Draw pile?" |
| A move can keep the turn, and something must end the go (a button, or going over a total) | The offer prompt | Yes. "then their turn [ends / goes on]", "until they press [ ]", "or their Total goes over [21]". |
| A hand belongs to each player, and who sees it | The offer prompt (or the Hand tile) | Yes. "Their hand is seen by [everyone / only them]" is asked the moment the hand is made. |
| A shared place (the Dealer) is "Nobody — one shared spot" | Hand prompt | Partly. The words say it, but the designer must know a dealer is "a hand that nobody owns". |
| The dealer plays by itself after everyone | The Dealer's first deal | Yes. Asked right there, with the number. |
| Who wins when the dealer stops | The same question | Yes. The choices are named, with "not over 21" filled in. |
| What the Workshop wrote on its own | Toast after each step | Yes. The toast names it ("Also: …"). |
| The Edit toggle | Try it toolbar | No. It is a button named "Edit". Step 4 depends on it. |
| Click a thing on the table to open its panel (Players can… / When… / At start…) | After Edit | No. Three lists with a plus each, never explained. |
| AT START lines (Shuffle, Deal) and their order | Pile panel | Partly. "Shuffle" is already there; Deal says 1 until a number is typed. |
| Face up / face down when dealing | AT START menu | Yes, by name in the menu. |
| "Finished for this round" | Offer prompt, toast, Rules, menus | Yes. One phrase everywhere; the value is not in the Values list. |
| The header chip ("○ 1 to do") and its line | Header | Yes. It says what ("Everyone is finished for this round · Nothing happens yet") and has a button that asks. |
| Undo in the toast | Every change | Yes. |
| The seat follows the turn in Try it | Try it | Yes. "Now showing Player 2, whose turn it is. Stay on one seat". |

Seven of 22 are still unexplained when needed: four say "No" in the table (the left-rail sections, the two tile lists, the Edit toggle, the three lists on a thing's panel) and three more are only partly explained (the cards and the pile, a dealer is a hand nobody owns, AT START). Before: 8 of 25.

## Where the order is forced

- **A deck before any drawing.** Try it cannot offer a draw until the pile exists. Unchanged.
- **Card numbers when the deck is made, or "My own…".** Unchanged. A best total other than 21 typed in the Deck prompt is dropped if no hand exists yet (see traps).
- **A hand before drawing.** Gone: the first-draw prompt makes the hand and asks who sees it.
- **The dealer's cards before the dealer's question.** The question comes when the Dealer first gets cards, so the Dealer comes before the end and the winner. Before it was the other way round and the "everyone is done" to-do came first.
- **An end rule before a winner.** Gone: one question writes the end and the winner, or the end alone ("Decide later").
- **The Dealer needs Board & pieces.** Unchanged. The Dealer is made in the Hand prompt, its cards on its own panel.
- **The pile is dealt from later.** Unchanged: Deal is on the pile's AT START.

## Where one intention takes several separate actions

- **"Hit keeps my turn, only while I'm under 22, over 21 is out."** One prompt (name, goes on, Stand, "or their Total goes over 21", who sees the hand). Before: four places.
- **"The dealer plays after everyone, then the game ends, and who wins."** One question, asked at the Dealer's first deal. The same question opens from the to-do and from "Who wins?". Before: three screens (the Dealer's When, the end rule, the winner).
- **"One card down, one card up."** Still two AT START lines, two plus-and-pick pairs.
- **"Shuffle, then deal two."** Still two lines; the Deal number is typed once.
- **"Everyone can see the cards."** Asked in the offer and in the Hand prompt; "Who sees how many" is still a row on the panel.
- **"Two decks."** In the Deck prompt.

## Dead ends and traps met on the way

1. **A header button that looks like a state.** The one-click winner ("Everyone who beats Dealer's total") sat next to "Nobody can win yet" and was read as a choice already made. Gone: the button is now "Choose who wins" and opens the question.
2. **Three places for "everyone is done".** The to-do, the game-end entry and the When entry were three things with the same words. Now: one phrase ("Everyone is finished for this round"), the to-do and the game-end entry open the same question (when a place can play by itself), and the When entry under Players is the same event the rule reads back. They are still three entries; they no longer differ in wording or in effect.
3. **"Done" as a value, a trigger and a button.** The value is no longer listed under the During-the-game objects or under Values; the trigger and the button read "finished for this round".
4. **"If they are nothing", "Not written in a way the game understands".** The first came from the turn event being shown twice, as the When box and again as an If row. The rule now reads as one event with no If row of its own. The second was an empty condition (an "It becomes true that" rule the Workshop writes before the designer fills it in): it says "Nothing written yet" now. Not re-checked in the browser for the "It becomes true that" rule.
5. **"Keep doing this until…" was folded away.** After a step that names the dealer, the step picker shows it under Here ("Keep drawing into Bank until its total is…"), on top. Checked in the scratch game (screenshot `049`).
6. **Cards of another seat face down.** The prompt asks who sees the hand when it makes it. With Edit off, another seat's face-down count shows "who sees?" in Try it only (never in a real game); it opens the same control as the panel (screenshots `035`, `036`).
7. **A deck's own best total (not 21) is lost** when the deck is made before any hand exists: the total is made later with 21. The first-draw prompt shows the number, and typing another number there sets it, so the row of the prompt is the way round it. Not fixed.
8. **A transient "The check found that this game can get stuck" toast** appeared twice while the dealer was being added (before its end existed); it cleared itself after a few seconds, and the list then read "Not stuck (30 games, 1 and 5 players)". Not fixed.
9. **The message "Game over. Draw" is also what a push is called.** Unchanged.
10. **Typing a number appended to the old one**; **the default Deal was 5**; **seat jumping**; **"under" becomes "less than"**: unchanged from the last round, none met this time.

## If I could change five things (what is left)

1. **Ask "starts with [2] cards" in the Hand prompt.** *Today:* step 4, 5 clicks through Edit. *Proposed:* the Hand prompt for each player's hand asks how many each starts with and writes the Deal. *Other game:* Crazy Eights (7 cards each).
2. **Show the thing's panel without the Edit toggle.** *Today:* Edit is needed in step 4. *Proposed:* a click on a piece or place opens its panel when it has no move to play. *Other game:* any game where a setting is changed from the table.
3. **A face for the shared hand.** *Today:* the Hand prompt says "Nobody — one shared spot" for a dealer. *Proposed:* a second tile "Shared place" next to Hand with the same prompt. *Other game:* a market row in Coloretto.
4. **The dealer's two start cards in the question.** *Today:* two AT START lines (face down, face up). *Proposed:* the same question asks "starts with [1] face down, [1] face up". *Other game:* a Coloretto market row, a bank in any dealing game.
5. **Keep the deck's best total in the deck.** *Today:* it is lost when no hand exists yet. *Proposed:* store it on the cards' number column. *Other game:* any "not over 31" total.

(Estimates are from counting the steps above.)

## Steps for a race game

Built from Blank to check that the new prompts do not make a game that has no cards worse. Game "Steps Race v2" (left in bob's account; one scratch race and one scratch Blackjack, both renamed "Scratch … (delete me)", are also left, because deleting is not allowed to this run). A roll-and-move race: a track, a piece each, a die, "move by the roll", the first to the last space wins. Playing ended "Game over. Winner: Player 1" after 5 presses of "Move your piece forward by the roll along Track". Screenshots: `045-r1-track-piece` to `052-r8-over`.

| # | What the designer wants | Exactly what they do | Clicks | Typed |
|---|---|---|---|---|
| 1 | A new game | Click **NEW GAME**, type `Steps Race v2`, click **CREATE** (Players stays 2 to 4) | 2 | 1 |
| 2 | A track | Click **Board & pieces**, click the **Track** tile | 2 | 0 |
| 3 | A piece | Click the **Pieces** tile, **Add** | 2 | 0 |
| 4 | One for each player, starting on the track | In the same prompt, before **Add**, choose **on Track, first space** in "Start" (Each player is filled in) | 1 | 0 |
| 5 | A die | Click the **Dice** tile, **Add** | 2 | 0 |
| 6 | Roll and move | Click the "1 piece" chip, click **PLAYERS CAN… +**, click **Move your piece forward by the roll along Track** | 3 | 0 |
| 7 | First to the end wins | Click header **Add an end rule**, click **Track · A piece reaches the last space of Track** | 2 | 0 |
| 8 | Play it | Click **Try it**, press the move button until the game ends | 6 | 0 |
| | **Totals** | | **20** | **1** |

Steps 3 to 5 were recounted for the Pieces and Dice prompts, not rebuilt. No Deck or Hand prompt fires in a race (none of its tiles is a Deck or a Hand, and the move comes from the piece's own list, not from the table), so the build is the same as before the change apart from the two Players boxes in the New game dialog, which are left alone here. I did not time the old build of the race, so "not worse" rests on the steps being the same, not on a measured before. One thing did go wrong on the way, and is fixed: the automatic totals first added "Total of sides" to a race with a die.

## Two doors

Built from Blank in the browser as bob@dev.local, twice, after "the same question from every door". Door A starts by clicking the deck in Try it; door B starts on the thing in Board & pieces and does not open Try it until the game is built. Counting is as above: a click on each field typed into counts, typing is counted as fields. Games left in bob's account: "Steps Twenty-One v4 (try it)", "Steps Twenty-One v4 (thing)", and "Scratch doors (delete me)". The driver was a script that knows the route, so this is not a cold walkthrough.

| # | Step | Door A (Try it) | Clicks | Typed | Door B (the thing) | Clicks | Typed |
|---|---|---|---|---|---|---|---|
| 1 | New game, 1 to 5 players | NEW GAME, name, 1, 5, CREATE | 4 | 3 | the same | 4 | 3 |
| 2 | Two decks, numbered | Board & pieces, Deck, 2, numbers, Add | 4 | 1 | the same | 4 | 1 |
| 3 | Hit and Stand | Try it, click the deck, Name, goes on, Stand box, everyone, Yes | 7 | 2 | the card panel opened by step 2: Players can… +, Draw from Draw pile, Name, goes on, Stand box, everyone, Yes | 7 | 2 |
| 4 | Deal two | Edit, the pile, At start… +, Deal, number box | 5 | 1 | Edit (the pile's toolbar), At start… +, Deal, number box | 4 | 1 |
| 5 | The dealer and who wins | Board & pieces, Hand, Nobody, Add, +, face down, Yes, winner, +, face up | 10 | 1 | Hand, Nobody, Add, +, face down, Yes, winner, +, face up | 9 | 1 |
| 6 | Play a hand | Try it, Stand | 2 | 0 | Try it, Stand (Hit was pressed to go over) | 2 | 0 |
| | **Totals** | | **32** | **8** | | **30** | **8** |

In both games Player 1 hit to 22 and lost the turn (no more Hit), Player 2 stood, the dealer turned its card up and drew to 25, and the screen said "Game over. Winner: Player 2". The question lists every addition as a ticked line before Yes.

`dotnet run --project tools/gamecheck -- thing.json 200` (door B's definition):

```
1 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 1.4 actions on average, wins by seat [61], 139 draws
2 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 2.6 actions on average, wins by seat [58, 53], 123 draws
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 4.0 actions on average, wins by seat [57, 53, 56], 106 draws
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 5.3 actions on average, wins by seat [71, 59, 56, 60], 85 draws
5 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 6.8 actions on average, wins by seat [56, 59, 57, 65, 58], 80 draws
  games ended by: rule 'stopsDrawing' x200 (each player count)
```

Why the "Twenty-One M7" game let 22 keep its turn: its Hit came from "Players can…", which wrote a draw with "Ends turn" on and asked nothing; unticking "Ends turn" added only the "pile is not empty" test. The `only` test (total under 22) and the rule "over 21, finished for this round" were written only by the Try it prompt. Now both come from one function, and a move that goes on without them shows the same question on its panel and as a to-do.
