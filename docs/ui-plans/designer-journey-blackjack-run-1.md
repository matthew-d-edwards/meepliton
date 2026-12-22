# Blackjack designer journey, run 1

- **Tester:** a first-time designer persona, driven through a headless browser (Haiku 5.5 subagent). No code or docs read.
- **Account:** matt@dev.local (Workshop, http://localhost:5173/designer)
- **Game:** "Twenty-One J", started from Blank. Game id `707691c9-3c02-43fb-b47b-ec7e9ea82e15`
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw18/keep/` (001–089, in order)
- **Driver scripts:** `/tmp/claude-0/s/893675177782/scratchpad/cw18/` (driver.mjs, cmd.sh, c*.js, log.md)

## Summary

**Beats done:** 1, 2 (with workaround), 3 (with workaround), 4, 7. **Partly done:** 5 (Hit no longer passes the turn; rename and Stand not possible), 8 (Dealer hand created, but it can't be dealt to), 12 (range set to 1–5; only 2 seats can be played). **Skipped:** 6 (bust), 9 (dealer plays), 10 (who wins), 11 (Ace 1 or 11). Beats 9 and 10 depend on Stand, which I could not create.

Designing felt natural for the things that are "a piece on the table": the deck (one click, 52 cards, Standard 52), the running total (the "Show a total of" dropdown on a hand gave a live "Total: 7" on the table and it summed correctly by eye: 7♠+2♠+10♣=19, 9♥+3♥=12), and the setup deal (Deal 2 each, Start over gives different cards). Drawn cards face up with Seen by = All was also easy once found.

Where I had to stop designing and operate the tool: finding where a card gets points (the card piece sheet is reached through the "52 cards" chip, then a Values dropdown, then a table column with its own menu); the turn model (every move ends the turn by default and there is no way to create a Stand); and any rule that compares a total (bust, Ace soft count). The "What can players do?" menu, the "When" menu and the "If" condition menu offer no total-over-21 or pass/stand choice.

## Beat by beat

### Beat 1: Deck
- **Did:** Board & pieces → clicked "Deck" in Game things (1 click).
- **Played and saw:** A "Draw pile (52)" tile with Standard 52 set. Toast "Add Deck  Undo". Looked right.
- **Went back and changed:** nothing.
- **Cost of round trip:** n/a (no problem).
- **Result:** done.

### Beat 2: Play with no rules, take a card, cards face up
- **Did:** Try it. Result: `▲ Cannot start. No moves yet` with a "See problems" link and `No table yet`. The problem list read: `Draw pile · Cards never leave Draw pile` (Show / Add a Hand), `Play · No moves yet` (Show / Add a move), `Game end · No way to win yet` (Show / Add an end rule), `Fix problems first`.
- **Tries to take a card (4 honest tries):**
  1. Try it: refused as above.
  2. "Add a move" in the problem list → menu "What can players do?": Find, Draw pile · Shuffle, Move (needs a track), Roll (needs a die), Draw or deal (needs a hand), Set or add (needs a value). "Draw or deal — needs a hand" looked greyed, but clicking it silently added a Hand (toast "Add a hand · Undo") and the menu changed to Draw, Draw from Draw pile, Draw pile · Shuffle.
  3. Clicked "Draw from Draw pile": no form. It added a Draw move at once (`Added Draw.`), with From Draw pile / Into Hand / Up to 1 / When empty Pass / Ends turn ticked.
  4. Try it → pressed Draw. It worked: `Player 1 draws a card.` The card went to a hidden hand: `Player 1 · Hand (1)` showing the number 1, not the card. Turn passed to Player 2 ("Pass the turn to the next player").
- **Played and saw:** a card I could not see. Hidden hand (Hand sheet: Seen by = Owner; Who sees how many = All).
- **Went back and changed:**
  1. Escape (did not close the problem panel).
  2. Board & pieces tab.
  3. Clicked the empty canvas (did not close the panel).
  4. Clicked "2 to fix" in the top bar (closed the panel).
  5. Clicked the "You" table part (selected the wrong thing; the "You" sheet is only frame/heading).
  6. Edit on "You" (frame options, no visibility setting).
  7. Done, then clicked the "Hand: empty" text inside the panel (opened the Hand sheet).
  8. Seen by → All.
  9. Try it (the earlier drawn card was gone: "The game changed, so the test started over"; table reset).
  10. Pressed Draw. Result: `Player 1 · Hand (1) · 7♠` face up (screenshot 022).
- **Cost of the round trip:** about 11 clicks, 4 screen changes (Try it → Board → Hand sheet → You edit → Try it), 3 wrong-target clicks.
- **Result:** done with workaround. Visibility is on the Hand piece, and I only found it by clicking the hand text.

### Beat 3: Card points (King, Jack, Queen 10; Ace 1)
- **Did:**
  1. Board & pieces, clicked the Draw pile (it opened the Pile sheet, not the card sheet). Then the "◆ 52 cards" chip at the bottom: this opened the card piece sheet.
  2. Scrolled to "VALUES → Add a value" and chose "A number with limits" (it created a value called "level", Smallest 0 / Largest 10).
  3. Renamed it "points".
  4. Table More menu → Add column: New column (a column named "column"), renamed it "points".
  5. Typed points into the column cells: 1 for A, 2–10 face value, 10 for J/Q/K.
  6. Save blocked: `cards · A column and a changeable value share a name`. The game switched to "Showing the last working version."
  7. Removed the value (Remove points), which cleared the error. The column stayed.
- **Played and saw:** Try it draws worked, but the 7♠ card shows no points (the "column" chip under Shows is off). Totals are only visible once beat 4 adds them.
- **Went back and changed:** see Did. The first bulk typing did nothing (focus was on the page); clicking the cell first fixed it.
- **Cost of the round trip:** about 25 clicks and typed entries, 4 screen changes (Board → Pile sheet → Card sheet → More menu) plus the error round trip (3 extra clicks to remove the value and wait for "Saved"). Names of cards also changed: `clubs A` became `clubs A 1` and `spades J` became `spades J 10` (the points were appended to the card's name).
- **Result:** done with workaround. The per-card points are a table column; the separate "points" value is not used.

### Beat 4: Running total next to the cards
- **Did:** Board → clicked the Hand text → Holds → "Show a total of" → points (created a Value "Total": A total of pieces in a place, Total of points, In Hand, Seen by All, Show ticked).
- **Played and saw:** Try it → pressed D (or the Draw button) five times. "Total: 7" beside 7♠; then P1 = 7♠ 2♠ 10♣ "Total: 19"; P2 = 9♥ 3♥ "Total: 12". Sums match by eye.
- **Went back and changed:** nothing.
- **Cost:** 4 clicks, 2 screen changes.
- **Result:** done.

### Beat 5: Name the draw "Hit", add "Stand", Hit must not pass the turn
- **Did, the Hit part:** Rules → Draw move → untick "Ends turn". Result: the top bar says `Play · Turn never passes` and the Draw sentence became `Draw — You draw 1 from Draw pile · Only if draw pile is not empty`. Try it: two D presses, both drawn by Player 1 (7♠, 9♥), still "Your turn" (screenshot 065). Hit passes no turn now.
- **Renaming to "Hit" (4 tries, not found):**
  1. Rules → pencil icon on the move row: nothing visible.
  2. Clicked the move name "Draw" in the open editor: not editable.
  3. Hand sheet → Players can → pencil: it jumped to the Rules page with the same move open.
  4. Actions table part (Edit / Delete only, layout options).
  The name "Draw" appears to be the move type, not a label. No rename control found.
- **Adding "Stand" (4 tries, not possible):**
  1. Rules → "+ Move" → "What can players do?" → Find (click did nothing; it is a search box).
  2. Searched "stand": `Nothing found`.
  3. Searched "pass": `Nothing found`.
  4. Rules → Add ▾ → Move: the same "What can players do?" menu opened.
  The menu has no end-turn or pass choice. The top bar offers "Pass after each move" (a global setting), which I did not try.
- **Result:** partly done. Hit no longer passes the turn; no rename; no Stand.

### Beat 6: Bust over 21 (4 tries, skipped)
- **Looked for:** a trigger or condition that compares a player's total to 21.
  1. Rules → Add ▾ → When… → Hand: "A player's Hand is empty — then they win", "A card is played onto Hand", "A card leaves Hand", "A player has no cards in Hand".
  2. When… → Players: only "A player's turn starts".
  3. When… → Game: "After 20 turns — then the game ends", "It becomes true that…".
  4. "It becomes true that…" → If… → Players: only "Any player has an empty Hand". Nothing for Total.
- **What I did to the game:** created a "When it becomes true that — Does nothing yet" rule (it shows `▲ 2`), then deleted it. Clean.
- **Result:** skipped. The condition editor has no total comparison in any menu I could reach.

### Beat 7: Shuffle, deal two each, play twice
- **Did:** GAME START → "+" → "Draw pile · Deal" (it defaults to Deal 5 from Draw pile to each Hand). Changed 5 to 2 (`Deal 2 from Draw pile to each Hand`). Try it → Start over, twice.
- **Played and saw:**
  - Deal 1: You `7♠ 9♥` (Total 16); Player 2 `2♠ 3♥` (Total 5).
  - Deal 2 (after Start over): You `9♥ 8♦` (Total 17); Player 2 `2♣ 3♦` (Total 5).
  - The cards differ, so the test passes. I noticed the same 9♥ and the same 2/3 ranks repeated across the two deals. Not investigated; could be chance or a seeded shuffle.
- **Cost:** 4 clicks, 1 field edit, 2 Start over.
- **Result:** done.

### Beat 8: Dealer spot (face down, face up) — partly done
- **Did:** Board → Hand palette → "Hand 2" (Whose: Each player, Seen by Owner). Set Whose: Shared. Seen by: Top only (mis-clicked into Layout: Pile; reverted to Fan). Renamed the label "Dealer". The piece sits at the bottom as "Dealer: empty".
- **Tried to deal to it (3 tries):** the Rules deal step's "to each" dropdown offers only `Hand`. The Dealer hand is not a target. Added a second deal (defaulted to 5), which I then removed.
- **Result:** partly done. The Dealer hand exists and displays, but it cannot be dealt to, and "face down / face up" is not verified. The Dealer hand is still on the board as an unused piece.

### Beat 9: Dealer plays after everyone stands — skipped
- Depends on Stand (beat 5). Not reachable.

### Beat 10: Who wins — skipped
- Depends on beats 6, 8 and 9.

### Beat 11: Ace 11 unless it busts — skipped
- **Tried:** Rules → Add ▾ → Calculation. This made a "helper" with one input x (anything) and "The result is — Gives back: yes or no". The result types are "a number, word, piece, place or player", "yes or no", "a list". I found no way to sum a hand or check rank A. Deleted the helper.
- **Result:** skipped.

### Beat 12: Players 1–5, 3 seats — partly done
- **Did:** Game tab → Min players 2 → 1, Max players 4 → 5 (saved).
- **Saw:** Try it → Seat dropdown offers only `Player 1`, `Player 2`. The problem panel now shows `Problem: 30 of 30 test games with 1 players got stuck — nobody could move.` and the same for 5 players.
- **Result:** partly done. Range set; 3-seat play not reached. The 1 and 5 player games get stuck (I did not have time to see why).

## The round trip

To go from "I saw the wrong thing in Try it" to "fixed and playing again":
1. Leave Try it (the top-bar Try it or the left nav) for Board or Rules.
2. Find the piece or rule. Often there is no direct route from the play screen: the problem panel stays open over the canvas, and Escape does not close it. The only close I found was toggling "2 to fix" in the top bar.
3. Select the right thing. Table parts select the frame, not the content. Players see a piece's settings only by clicking its text inside the table.
4. Change the setting, then return to Try it.
5. Try it **restarts**: the banner reads `The game changed, so the test started over.` Cards, turn and the game log are reset. You play again from the fresh deal, not from the same point.

Typical cost: 10–12 clicks and 3–4 screen changes for a visibility fix (beat 2); about 25 clicks for a points column (beat 3). Try it did not keep cards or moves after any change.

## Things I wanted that I could not find

- A way to rename a move (the Draw move stayed "Draw"; no "Hit" label).
- A Stand or pass-the-turn action (no such entry in any move, When or If menu; searches for "stand" and "pass" returned "Nothing found").
- A "total over 21" condition for bust (none in When → Hand, Players, Game, or If → Players).
- A way to deal to a single hand (the deal step's "to each" lists only Hand).
- Ace counted 11 or 1 (the Calculation builder only offers number/word/piece/yes-no/list results).
- A third seat in Try it (only Player 1 and Player 2 appear; the board has two seat panels).
- A visible points value on the card face (the column is off under Shows).
- A face-down card option for a shared hand (only Seen by All / Top only / None).

## The 5 worst problems

1. **No way to end a turn on purpose.** The only turn-ending is an "Ends turn" tick on a move. Once Hit stopped ending the turn, the top bar read `Play · Turn never passes` and nothing could end a turn. Stand cannot be created (searches "stand" and "pass" → "Nothing found").
2. **Try it restarts on every change** with the banner "The game changed, so the test started over." Drawn cards, turn and log are lost, so each fix means replaying from the start.
3. **Hidden by default, and clicks add things silently.** A drawn card goes to a hand seen by Owner only and shows as a bare number. The greyed "Draw or deal — needs a hand" added a Hand with no confirmation beyond a toast; "Draw from Draw pile" added a move with no form.
4. **A name clash blocks saving with a vague message.** A table column and a value both called "points" produced `cards · A column and a changeable value share a name`, the game fell back to "Showing the last working version.", and the fix was not obvious.
5. **Seats and bust cannot be tested.** Try it offers only two seats even with Max players 5. 1-player and 5-player test games are reported as `got stuck — nobody could move.`

## What felt natural

- The Deck palette item: one click, 52 cards, with Standard 52 / Numbers / Your own list.
- The "Show a total of → points" dropdown on a hand: creates a live "Total: n" that updated by eye as I drew.
- Deal step language: "Deal 2 from Draw pile to each Hand" reads like a rule. Changing the number was a single field.
- The Rules sentences update as you edit ("Only if draw pile is not empty").
- Seen by / Whose / Who sees how many: clear once you're in the Hand sheet.

## Scripting mistakes (not app problems)

- Stray click on the top bar (1361,22) opened the "More" menu; closed with Escape.
- Stray click (1000,36) reopened the problem panel; toggled closed.
- Clicked the Pile (Draw pile) when I meant the card piece; had to use the "52 cards" chip.
- Bulk key typing (50 entries) went to the page body and did nothing (no cell focused); clicked the cell first. The first typing test may have hit keyboard shortcuts; not checked.
- Clicked the Layout "Pile" button by mistake on the Dealer sheet (wrong coordinate after the layout shifted); reverted to Fan.
- Clicked (1192,23) for Try it after the top bar had moved; missed. Used the left nav instead.
- Locator timeout on "Add a move" (nth(1)); used coordinates instead.
- The wheel over the table scrolled the table, not the sheet; re-scrolled below the table.
- Did not use the 'Pass after each move' top-bar button (not tried; a possible turn fix I left unexplored).
