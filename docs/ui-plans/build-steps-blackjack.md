# Steps to build Blackjack in the Workshop (after the prompts-at-the-moment changes)

Built for real in the browser as bob@dev.local, from "Blank", game "Steps Twenty-One v2" (left in bob's account). The designer's order was: new game with players, deck, hand, try drawing, "only while under 22", over 21, deal, dealer, winner, play. Playing was not the aim: only the last step plays, and one hand ended "Game over. Winner: Player 2" (the dealer went over with 5♥ Q♣ Q♥ = 25). Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/sf21/keep/` (the clean run is `039` to `044`; the first pass with the same steps is `001` to `036`). Counts include every left-rail and header click, and exclude my own inspection clicks and the typing keystrokes of Tab or Ctrl+A (none were needed any more). A "select" counts as one click. `dotnet run --project tools/gamecheck -- steps21v2.json 200` was run once as a sanity check only: for 1 to 5 players, 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, games ended by rule 'stopsDrawing'.

## Before → after

| | Before (docs at `ebec563`) | After (this build) |
|---|---|---|
| Steps | 15 | 10 |
| Clicks | 55 | 43 (44 when both players must press Stand) |
| Typed fields | 13 | 8 (name, min, max, decks, Hit, Stand, deal count, Dealer) |
| Screen switches (left rail) | 5 (Board & pieces, Try it, Board & pieces, Game, Try it) | 4 (Board & pieces, Try it, Board & pieces, Try it) |
| Times leaving the Try it table to build | 2 (Dealer, player count) | 1 (Dealer) |
| Ideas the designer must know | about 29 | 25 (the rows below, without "Same cards again") |
| Ideas not explained when needed | 9 | 8 |

Not counted as a gain: the typed fields of the New game dialog (min, max) replace the Game screen visit, so they are moved, not removed. The 44th click is the second Stand: in this run the first player had already gone over 21 after the Hit made in step 4 was replayed, so only one Stand was needed.

## The steps

"Leaves the table" means the step is done on a screen other than Try it. Steps 1 to 3 happen before any table has been tried.

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | Leaves the table? | What the screen says afterwards | Screenshot |
|---|---|---|---|---|---|---|---|---|
| 1 | "A new game called Steps Twenty-One v2, one to five players" | Designer list, "New game" dialog | Click **NEW GAME** → type the name (the Name box is focused) → click **Fewest players**, type `1` → click **Most players**, type `5` → click **CREATE** | 4 | 3 | n/a | Game page, "✓ Saved", Min players 1, Max players 5 | 002-s01-newgame, 003-s01-created |
| 2 | "Two decks of cards that have points: J Q K are 10, Ace is 1 or 11, best total not over 21" | Board & pieces, GAME THINGS, **Deck** prompt | Click **Board & pieces** → click the **Deck** tile → the prompt opens with the decks box selected: type `2` → click **Number cards count their number** (J Q K = 10, A = 1 or 11, Best total not over 21 are already filled in) → click **Add** | 4 | 1 | Yes (before the table exists) | Draw pile (104), "points" column on the cards (A = 1, 11; J Q K = 10), toast "Added 2 decks of 52 cards." | 005-s02b-deck-prompt, 007-s02d-deck-prompt-filled, 008-s02e-deck-added |
| 3 | "Each player holds cards that everyone can see" | Board & pieces, **Hand** prompt | Click the **Hand** tile → click **Everyone** (Whose is already "Each player") → click **Add** | 3 | 0 | Yes | "Total of points: 0" under each player (added by itself, named in the toast: "Also: Total of points (each player)"), "Hand: empty" | 009-s03a-hand-prompt, 039-c3-hand |
| 4 | "Click the deck. Hit keeps my turn; Stand is when I am done" | Try it, first offer | Click **Try it** → click the Draw pile "104" → the offer opens: click **Name**, type `Hit` → click **goes on** → click the "until they press" box, type `Stand` → click **Yes** | 6 | 2 | Yes (this is the table) | One toast: "Added Draw. Also: Only if Draw pile is not empty · Stand button (finished for this round) · Done value · When a player is done: leaves the turn order". Buttons Hit and Stand on the table; Player 1 holds 10♠ and the table says "Now showing …" if the seat moves | 011-s04a-tryit, 012-s04b-offer, 013-s04c-offer-filled, 014-s04d-after-yes |
| 5 | "Hit only while my total is under 22" | Try it, **Edit** on, right panel "Action" | Click **Edit** → click the **Hit** button on the table → click **Add "only if"** → click **Total of points** → click **Your total of points is under…** | 5 | 0 | No | Panel "Only if Your Total of points is less than 22" (22 filled in) | 016-s05a-hit-panel, 017-s05b-onlyif-menu, 018-s05c-onlyif-set |
| 6 | "Over 21 means I am out" | Try it, Edit on, right panel "Value Total of points" | Click "Total of points: 10" on the table → click **WHEN… +** → click **Total of points goes over 21** (now the first row; "reaches 10, then they win" is last) | 3 | 0 | No | "When total of points goes over 21: The player is done for this round"; the toast adds nothing, because the Done value and rule were named in step 4 | 019-s06a-when-menu, 020-s06b-when-menu, 021-s06c-over21, 040-c6-over |
| 7 | "Shuffle, then deal two to each player" | Try it, Edit on, right panel "Pile Draw pile" | Click the Draw pile on the table → click **AT START… +** → click **Deal** (a "Shuffle Draw pile" line is already there; Deal now says "Deal 1", not 5) → click the number box (its content is selected): type `2` | 4 | 1 | No | "Deal 2 from Draw pile to each Hand"; the table keeps the earlier moves | 022-s07a-pile-panel, 023-s07b-deal, 025-s07d |
| 8 | "A dealer who belongs to nobody: one card down, one up; at the end turns up and draws to 17" | Board & pieces, **Hand** prompt, then the Dealer's panel | Click **Board & pieces** → click the **Hand** tile → click **Nobody — one shared spot** → the Name box appears focused: type `Dealer` → click **Add** → on the panel click **AT START… +**, **Deal 1 face down** → **AT START… +**, **Deal 1 face up** → **WHEN… +**, **Everyone is done: turn its cards face up, then keep drawing until its total is at least 17** | 10 | 1 | Yes | Toast "Added Dealer. · Also: Total of points in Dealer"; a "Total of points in Dealer" box on the table (the Dealer's total shows now); the rule reads "If they are nothing" (the grammar is fixed) | 027-s08a-dealer-prompt, 041-c8-dealer, 030-s08c-dealer-when, 031-s08d-dealer-rule |
| 9 | "Winners are everyone not over 21 who beats the dealer" | Header buttons | Click **End the game** → click **Everyone who beats Dealer's total** | 2 | 0 | No | Header shows only a ✓; the Rules page lists the winner | 032-s09a-endgame, 042-c9-winner |
| 10 | "Play one hand to the end and see who wins" | Try it | Click **Try it** (header) → click **Stand** (Player 2; Player 1 had gone over) | 2 | 0 | Yes (returns) | "Game over. Winner: Player 2"; "Dealer has finished drawing."; "Total of points in Dealer: 25" | 043-c10-tryit, 044-c10-over |
| | **Totals** | | | **43** | **8** | **1 leave of the Try it table, 4 left-rail switches** | | |

## Ideas the designer has to already know

| Idea | First appears | Explained or offered when needed? |
|---|---|---|
| Blank vs a ready-made game ("Start from") | New game dialog | Yes. "Blank" is the default. |
| How many players (min to max) | New game dialog | Yes. Two labelled boxes; the Game page still holds it for later. |
| The left-rail sections: Game, Board & pieces, Rules, Look, Try it, Share | Left rail | No. Nothing says which holds what. A deck is "Board & pieces", trying is "Try it". |
| "Table parts" vs "Game things" tiles | Board & pieces | No. Both are just tiles. |
| A deck makes a pile called "Draw pile" and pieces called "cards" | Deck prompt, then the right panel | Partly. The toast says "Added 2 decks of 52 cards." |
| How many decks, and that a card can have a number | Deck prompt | Yes. "Give cards a number: None / Number cards count their number / My own…". |
| J Q K = 10 and A = "1 or 11" | Deck prompt | Yes. Filled in; "1 or 11" is the form to type if they change it. |
| "Best total not over 21" is what makes the Ace 1 or 11 | Deck prompt, then the place panel | Yes. It sits beside the A box and next to "Show total of points" on each place. |
| A hand belongs to each player / to nobody, and who sees it | Hand prompt | Yes. "Whose" and "Seen by", with the answer already there. |
| A shared place (the Dealer) is "Nobody — one shared spot" | Hand prompt | Partly. The words say it, but the designer must know a dealer is "a hand that nobody owns". |
| Try it: click a thing on the table to try a move | Try it | Yes. "Let players draw from Draw pile?". |
| A move can keep the turn, and then something must end the go | The offer prompt | Yes. "then their turn [ends / goes on]", "until they press [ ]". |
| What the Workshop wrote on its own | Toast after each step | Yes. The toast names it ("Also: …") and it is on the Rules page to remove. |
| The Edit toggle | Try it toolbar | No. It is a button named "Edit". Steps 5 to 7 depend on it. |
| Click a thing on the table to open its panel (Players can… / When… / At start…) | After Edit | No. Three lists with a plus each, never explained. |
| "Add 'only if'" with conditions | Action panel | Offered as a button; the designer must know a condition belongs on the move. |
| A value that rules can listen to (WHEN…) | Right panel of "Total of points" | Yes. The menu starts with "goes over 21" because the total has a limit. |
| AT START lines (Shuffle, Deal) and their order | Pile panel | Partly. "Shuffle" is already there; Deal says 1 until a number is typed. |
| Face up / face down when dealing | AT START menu | Yes, by name in the menu. |
| "Everyone is done" as a moment the game can react to | The Dealer's WHEN menu | Yes, by name. |
| The Dealer's rule is on the Dealer's own WHEN, not on Rules | Dealer panel | No. |
| End rule versus winner | Header "End the game", then header winner | Yes. The header says "Game end · Nobody can win yet" and offers the winner. |
| The header chip ("○ 1 to do") | Header | Partly. It counts but does not say what. |
| Undo in the toast | Every change | Yes. |
| The seat follows the turn in Try it | Try it | Yes. "Now showing Player 2, whose turn it is. Stay on one seat". |
| "Same cards again / New shuffle / Step back" | Try it toolbar | Not needed for the build. |

Eight are still unexplained when needed. Five say "No" in the table: the left-rail sections, the two tile lists, the Edit toggle, the three lists on a thing's panel, and that the dealer's rule lives on the dealer. Three more are only offered, not explained: "Add only if", "a dealer is a hand nobody owns", and the header chip count. (Before: 9 of about 29.)

## Where the order is forced

- **A deck before any drawing.** Try it cannot offer a draw until the pile exists. Unchanged.
- **Card numbers when the deck is made, or "My own…".** Totals now come with the number, in every place the cards can reach, so no step for a total remains. A number added later by hand (More ▾, Add column, Fill) still adds the totals too, and says so.
- **A hand before drawing.** If there is none, the draw offer makes one ("Also: Hand") with the default "only they see it". Making the Hand first (step 3) is the order that avoids that.
- **Stand before "Hit keeps the turn".** Gone: Hit and its finish button are one prompt.
- **An end rule before a winner.** Unchanged: the winner pick appears only after "End the game".
- **The Dealer's rule needs the Dealer.** Unchanged. The Dealer is made in the Hand prompt, then its rule is made on its own panel.
- **Leaving the table to add things.** The player count left the list (it is asked in the New game dialog). The Dealer still needs Board & pieces.
- **The pile is dealt from later.** Unchanged: Deal is on the pile's AT START, not on the hand's.

## Where one intention takes several separate actions

- **"Hit keeps my turn, only while I'm under 22."** Two places now: the offer prompt (name, goes on, Stand button) and Edit, "Add only if" (5 clicks). Before: four places.
- **"Over 21 is out."** One WHEN pick. The Done value and the "When a player is done" rule are written in step 4 and named in that toast.
- **"Ace is 1 or 11."** One prompt: the A box and "Best total not over 21" are side by side.
- **"The dealer plays after everyone."** Still three places: the Dealer's WHEN rule, the end rule (header "End the game"), the winner (header).
- **"One card down, one card up."** Still two AT START lines, two plus-and-pick pairs.
- **"Everyone can see the cards."** One answer in the Hand prompt; "Who sees how many" is still a separate row on the panel.
- **"Two decks."** In the Deck prompt.
- **"Shuffle, then deal two."** Still two lines; the Deal number is typed once.

## Dead ends and traps met on the way

1. **Typing a number appended to the old one** (the deck box made 12 decks). Fixed: every Workshop number box, including the number slot of a sentence (the Deal count), selects its content when it gets focus. I met it again on the Deal slot (it made "Deal 12") before the slot was covered; after the fix `2` replaced `1`.
2. **The Hand tile committed as the wrong kind.** Fixed: the prompt asks "Whose" and "Seen by" first. The toast no longer says "Only its owner sees it" when the designer chose Everyone.
3. **The default Deal was 5, and a replay dropped a move without saying why.** Deal now starts at 1 (or the number last typed). The banner now reads "The game changed, so the hand starts again. Replayed 0 of 1 moves; refused: Hit: …".
4. **The WHEN menu's top item was a winning rule.** For a total with a limit "goes over 21" is first; "reaches 10, then they win" is last.
5. **"Show … total … in [Choose…]" never cleared, and the Dealer's total never showed.** Both rows are gone. Every place the pieces can reach shows its total, with one "Show total of points" switch on the place to hide it; a shared place gets its own box on the table.
6. **Seat jumping.** Still happens (it is how Try it follows the turn), but a line now says "Now showing Player 2, whose turn it is. Stay on one seat".
7. **"under" becomes "less than".** Unchanged.
8. **The header "Try it" button was missing on the Game screen.** It is now on every screen.
9. **"End the game" commits at once.** Unchanged.
10. **Found while building: dice were totalled.** A die's "sides" is a number column, and the first version of the automatic totals added "Total of sides" to the race game. Dice are now left out; a test covers it.
11. **Rules the Workshop writes were silent** ("Only if Draw pile is not empty", the Done value and its rule, totals). They are now named in the toast of the step that wrote them.
12. **"If they is nothing"** now reads "they are nothing".

## If I could change five things (what is left)

1. **Put "only while under N" into the offer prompt.** *Today:* step 5, 5 clicks through Edit. *Proposed:* when the turn "goes on" and a total exists, "…as long as [Total of points] is under [22]". *Other game:* Pig (Roll while under 100).
2. **Ask "starts with [2] cards" in the Hand prompt.** *Today:* step 7, 4 clicks on the pile's panel. *Proposed:* the Hand prompt for each player's hand asks how many each starts with and writes the Deal. *Other game:* Crazy Eights (7 cards each).
3. **Show the thing's panel without the Edit toggle.** *Today:* Edit is needed in steps 5 to 7. *Proposed:* a click on a piece or place opens its panel when it has no move to play. *Other game:* any game where a setting is changed from the table.
4. **One "dealer plays" place.** *Today:* the dealer's rule, the end rule and the winner are on three screens. *Proposed:* the Dealer's rule row offers "then the game ends, the player who beats the dealer wins". *Other game:* a bank in any dealing game.
5. **A face for the shared hand.** *Today:* the Hand prompt says "Nobody — one shared spot" for a dealer. *Proposed:* a second tile "Shared place" next to Hand with the same prompt. *Other game:* a market row in Coloretto.

(Estimates are from counting the steps above.)

## Steps for a race game

Built from Blank to check that the new prompts do not make a game that has no cards worse. Game "Steps Race v2" (left in bob's account; one scratch race and one scratch Blackjack, both renamed "Scratch … (delete me)", are also left, because deleting is not allowed to this run). A roll-and-move race: a track, a piece each, a die, "move by the roll", the first to the last space wins. Playing ended "Game over. Winner: Player 1" after 5 presses of "Move your piece forward by the roll along Track". Screenshots: `045-r1-track-piece` to `052-r8-over`.

| # | What the designer wants | Exactly what they do | Clicks | Typed |
|---|---|---|---|---|
| 1 | A new game | Click **NEW GAME**, type `Steps Race v2`, click **CREATE** (Players stays 2 to 4) | 2 | 1 |
| 2 | A track | Click **Board & pieces**, click the **Track** tile | 2 | 0 |
| 3 | A piece | Click the **Pieces** tile | 1 | 0 |
| 4 | One for each player, starting on the track | Click **Each player**, choose **Track, first space** in "in" | 2 | 0 |
| 5 | A die | Click the **Dice** tile | 1 | 0 |
| 6 | Roll and move | Click the "1 piece" chip, click **PLAYERS CAN… +**, click **Move your piece forward by the roll along Track** | 3 | 0 |
| 7 | First to the end wins | Click header **Add an end rule**, click **Track · A piece reaches the last space of Track** | 2 | 0 |
| 8 | Play it | Click **Try it**, press the move button until the game ends | 6 | 0 |
| | **Totals** | | **19** | **1** |

No prompt of the new kind fires in a race (none of its tiles is a Deck or a Hand, and the move comes from the piece's own list, not from the table), so the build is the same as before the change apart from the two Players boxes in the New game dialog, which are left alone here. I did not time the old build of the race, so "not worse" rests on the steps being the same, not on a measured before. One thing did go wrong on the way, and is fixed: the automatic totals first added "Total of sides" to a race with a die.
