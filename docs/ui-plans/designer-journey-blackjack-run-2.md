# Blackjack designer journey, run 2

- **Tester:** an agent playing a first-time designer who cannot code. No source, docs or specs were read.
- **Account:** rick@dev.local (Meepliton, local dev stack at http://localhost:5173/designer)
- **Game:** "Twenty-One R", started from Blank. Game id `c297efbe-49c2-418d-934f-1c508905f5a4`
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw19/keep/` (numbered 001 to 082 in order)
- **Driver and scripts:** `/tmp/claude-0/s/893675177782/scratchpad/cw19/` (`driver.mjs`, `run.sh`)

## Summary

Beats done: **1, 2, 3, 5, 7, 8** (beat 2 and beat 8 with workarounds). Partly done: **12** (player count 1 to 5 and a 3-seat game work; the "bust player is skipped" part can't be tested without a bust). Skipped: **4, 6, 9, 10, 11**, all because the game has no running total of points. The Values element is an empty box with no list of values, and the "Only if" condition list has no total or points entry (searching "total" and "points" both return "Nothing found"). Rules has nothing for a total either.

Designing felt natural when the tool stayed on the table. The most useful thing was that clicking a piece in Try it opens its settings on the same screen (Edit toggle, then click the piece). Drawing, card points, renaming Draw to Hit, unticking "Ends turn", adding "Stand" through the header's "Add an End turn button", and the Start-over replay all worked without leaving Try it. Each of those was a few clicks. Designing stopped and operating the tool started at three points: (a) totals, which blocked the whole scoring half of blackjack; (b) per-piece visibility, which applies to every player's hand at once, so "drawn card visible to me" also made everyone's cards visible to everyone; and (c) the dealer, where setting a hand to "Shared" silently turned it into a Pile, and the Deal step can't target it, so I had to use two "Move the top card of Draw pile to Dealer" steps.

## Beat by beat

### Beat 1: Deck
- **Did:** Board & pieces, clicked "Deck" in Game things (one click).
- **Saw:** a "Draw pile (52)" with preset "Standard 52" and an automatic "Shuffle Draw pile" at start. Try it showed "Draw pile (52)". Screenshots 007, 008, 009.
- **Went back and changed:** nothing.
- **Result: done.**

### Beat 2: Play with no rules, then face up
- **Did:** Try it, clicked the draw pile. The app asked "Let players draw from Draw pile?" with Yes and No. Yes added a move named "Draw" (keyboard D). Player 1 drew a card and the seat switched to Player 2. The card sat in Player 1's hand as a face-down "1" with "Hand (1)" and no face. Screenshots 010, 011.
- **Saw:** a face-down card that only Player 1 could see. Turn passed automatically because the Draw action has "Ends turn" ticked.
- **Went back and changed (all on Try it):**
  1. Clicked the hand card: got a new question "Let players play a card from Hand? Yes/No", not a settings panel. (1 click)
  2. Right-clicked the card: nothing. (2)
  3. Clicked the gear: play settings only ("Ask me before every move", "Keyboard shortcuts"). Closed it. (3, 4)
  4. Clicked header "Edit" (Edit mode on; pieces now show dashed outlines). (5)
  5. Clicked the Hand: its settings panel opened on the right, in place. "Who sees" showed Seen by "Owner" selected. (6)
  6. Clicked Seen by "All". The card turned face up (7♠). (7) Screenshot 017.
  7. Closed the panel (8), turned Edit off (9), Start over (10), pressed Draw: Player 1 drew 9♥, face up to everyone. (11) Screenshots 018 to 020.
- **Cost of the round trip:** 11 clicks from the wrong thing to playing again, of which 7 were to the fix itself. **Screen changes: 0.** Cards kept: yes. The card drawn earlier (7♠) stayed the same card; it was only turned face up. The later Start over naturally deals new cards.
- **Side effect:** "Seen by: All" applies to every player's hand, so Player 2's hand was also visible to Player 1 from then on. There is no "this hand face up to everyone, that one hidden" option at the Hand level, and this later broke the dealer's hidden card (see beat 8).
- **Result: done with workaround** (the fix is on the Hand, found by clicking Edit and then the Hand; the first four clicks on the card itself led nowhere).

### Beat 3: Points on cards
- **Did:** Try it, clicked Edit, clicked a card in Player 1's hand. The "cards" piece panel opened on Try it, with a table of name / suit / rank. Clicked "More ▾", then "Add column: New column". Renamed the column "points" by typing, then typed 52 values (A=1, 2 to 10 face value, J/Q/K=10) with Enter after each to move down. Screenshots 021 to 027.
- **Saw:** the "points" column appeared, but every card's name changed from "clubs A" to "clubs A 1", "spades K 10", and so on. The "Shows" chips at the top didn't show points as highlighted. Suit and rank stayed the same.
- **Cost:** 5 clicks or keys (Edit, card, More, Add column, rename), then 49 keyed cells. **Screen changes: 0.** Cards kept: suit and rank yes; the display name changed.
- **Result: done.** The name-with-points side effect needs an answer.

### Beat 4: Running total next to each player's cards
- **Wanted:** a running total of points next to each player's cards.
- **Tried, 4 honest tries on the table plus 2 in the app:**
  1. Clicked the Player 1 hand in Edit mode: the Hand panel (Details: label, starts, who sees, holds). No total.
  2. Its "Look" tab: only "Mat" and "Used in (1)". No total. (2 clicks, screenshots 030 to 032)
  3. Clicked the Player 1 area label: the Hand panel stayed open. No total.
  4. Board & pieces: added a "Values" element from Table parts. Its Edit panel offers only Heading, Frame (Panel/Plain), Content (Fit/Scroll) and Layer. There is no list of values to show, so nothing to choose as a total. (Screenshots 035 to 037)
  5. Rules screen: nothing for a total. "+" on Game start, "During the game" and "Game end" offer shuffle and deal, and "No end yet". Screenshots 058, 059.
- **Result: skipped.** There is no way to show a running total of the points.

### Beat 5: Hit and Stand
- **Did:** Edit on, clicked the "Draw" action (panel opened in place: Name "Draw", From Draw pile, Into Hand, Up to 1, When empty: Pass, Ends turn ticked). Renamed it to "Hit" (typing), unticked "Ends turn". Header then showed "Play · Turn never passes" and a button "Add an End turn button". Clicked it: "Added End turn." Set Seat to Player 1, renamed "End turn" to "Stand" (its panel says "Does: Pass the turn to the next player"). Edit off. Screenshots 043 to 047.
- **Play:** Hit (hand 9♥, 8♦, still Player 1's turn), Hit (9♥, 8♦, 2♣, still Player 1), Stand: the turn moved to Player 2, and the seat dropdown switched to Player 2 by itself. Screenshots 050 to 052.
- **Saw:** the Game log lists "Player 1 draws a card." three times. Stand does not appear in the log. Also the Rules screen added "Only if draw pile is not empty" to Hit without my asking.
- **Cost:** 1 click + 1 rename + 1 untick for Hit; 1 header click + Seat change + 1 click + 1 rename for Stand. **Screen changes: 0.**
- **Result: done.**

### Beat 6: Bust over 21
- **Wanted:** a bust that ends the turn and skips the player when total is over 21.
- **Tried:** Stand's "Add 'only if'" list (Draw pile empty, Hand empty, "The number of cards in your hand is at least…", "Any of a list…", etc.). Searched "total": "Nothing found". Searched "points": "Nothing found". (Screenshots 055 to 057)
- **Result: skipped.** Needs the running total from beat 4.

### Beat 7: Shuffle, then two cards each
- **Did:** Rules screen, "+" under GAME START, chose "Draw pile · Deal". The step came in as "Deal 5 from Draw pile to each Hand" with a count field. Changed 5 to 2 (triple-click, type). Rules now reads: Shuffle Draw pile, then Deal 2 from Draw pile to each Hand. Then Try it, Start over twice. Screenshots 059 to 064.
- **Play:** Start 1: Player 1 had 10♣ J♥, Player 2 had 4♥ 2♦. Start 2: Player 1 had 8♠ 3♥, Player 2 had 9♠ 5♠. Different.
- **Went back and changed:** when the deal count changed, the game replayed from the start with a new shuffle. Of the cards I was holding (9♥, 8♦, 2♣), 9♥ and 8♦ stayed and 2♣ was replaced by K♦, 8♠ and K♠. So the cards I was looking at changed. Screenshot 062 vs 061.
- **Cost:** 2 screen changes (Try it → Rules → Try it), 6 clicks or keys, and one replay that changed cards. Cards kept: not after a rule edit.
- **Result: done.**

### Beat 8: Dealer spot
- **Did:**
  1. Board & pieces: "Hand" in Game things. It landed inside the "You (Player 1)" box as "Hand 2: empty", not in its own place. (1 click)
  2. Its Details tab (2). Label "Dealer" (3). Whose: "Shared" (4). The header changed to "Pile" and a toast said "Dealer is shared again". The box moved to the lower right. The Seen by options changed to All / Top only / None.
  3. Seen by: "Top only" (5). The Layout switched to Pile by itself.
  4. Rules: "+" under Game start, then "Draw pile · Deal", count 2. The "to each" dropdown offered only "Hand", so the Dealer was not a target. I deleted that step and added "Draw pile · Move the top card to Dealer" twice. (about 10 clicks)
  5. Try it, Start over: the Dealer showed K♥ face up. The second card showed only as a small count badge ("2") far to the right of the pile. Screenshots 065 to 075.
- **Cost:** about 15 clicks or keys across 3 screen changes (Try it → Board & pieces → Rules → Try it). Cards: the Dealer's cards are new each Start over, so nothing to keep.
- **Result: done with workaround.** The face-down card is represented by a count, not a card back.

### Beat 9: Dealer plays by itself
- **Wanted:** after all players stand or bust, reveal the hidden card and draw to 17.
- **Result: skipped.** Needs a running total and the bust state.

### Beat 10: Who wins
- **Result: skipped.** Needs totals and bust state.

### Beat 11: Ace as 11 or 1
- **Result: skipped.** Needs totals. The Ace is 1 in the points column (beat 3).

### Beat 12: 1 to 5 players, 3 seats
- **Did:** Game tab: Min players 2 → 1, Max players 4 → 5 (triple-click, type, Tab). Then sidebar "Try it" (the header's Try it button was not where I expected once the header got longer, see below). Players dropdown → 3, Start over. Three seats appeared: You (Player 1), Player 2 and Player 3. Screenshots 076 to 081.
- **Play:** Stand as Player 1: the turn moved to Player 2 with the seat dropdown switching automatically. Screenshot 082.
- **Not tested:** the bust skip (no bust, see beat 6).
- **Cost:** 3 screen changes (Try it → Game → Try it), about 6 clicks or keys.
- **Result: partly done.**

## The round trip

What it takes to go from "I saw the wrong thing in Try it" to "fixed and playing again":

- **When the thing is on the table** (beats 2, 3, 5): Edit on (header), click the piece, change it in the side panel, close it, Edit off, then play. That is about 5 to 11 clicks and 0 screen changes. The cards stayed the same. It works, but it is easy to miss: Edit is a toggle that stays on, and while it is on a click on a card or button opens a panel instead of playing. Several of my clicks landed on the wrong thing because of this, and once the layout had shifted after a click, so my coordinates were stale.
- **When the thing is in a rule** (beats 7 and 8): Try it → Rules or Board & pieces → change → Try it → Start over. That is 2 or 3 screen changes and about 6 to 15 clicks. Cards changed on each change of a rule, because the game replays from the start with a new shuffle.
- **Where a wrong thing has no place to change** (beat 4): no round trip at all; I could not find the thing to change.

## Things I wanted that I could not find

- A running total of the points in a hand, shown next to the cards (beat 4).
- A condition in "Only if" about a total or points (beat 6).
- A way to show "Hand" cards to the owner only, but one of them face up, per hand, without changing the other hands (beat 2).
- A card back for a face-down card (beat 8). "Top only" shows a count badge instead.
- Dealing "to each" a shared Dealer (beat 8). Only per-player hands are offered.
- Keeping a Hand as a Hand when it is shared. It becomes a Pile (beat 8).
- A Game log line for Stand or "passes the turn" (beat 5).
- Any explanation of the "2 to fix" / "3 to fix" warning in the header. I did not open it.
- A reason when the Hand auto-placed inside the "You" box (beat 8).

## The 5 worst problems

1. **No running total.** Points can be entered per card, but nothing can add them up or test them. This blocks beats 4, 6, 9, 10 and 11, which is most of blackjack. The "Values" element is an empty box with no value list.
2. **Visibility is per piece, not per owner.** "Seen by: All" to make my drawn card visible turned every player's hand visible to everyone. There is no way to make one hand public and another hidden except through "Top only", which is a count for the rest.
3. **Rule edits replay the game with a new shuffle.** Changing a deal count changed cards I was already holding (2♣ became K♦, 8♠, K♠). Start over is needed to see a clean game, and cards change each time.
4. **Shared hands silently change type.** Setting a hand to "Shared" turned it into a Pile with the header "Pile" and a toast "Dealer is shared again", and the Deal step then cannot target it.
5. **Edit mode and moving layouts make fixes slow.** The Edit toggle stays on, clicks on the table then open panels instead of playing, the header's Try it button disappears when the header gets long (beat 12), and the layout moves after most actions, so a click that worked one step ago can hit the wrong piece. Adding a points column also renames each card ("clubs A" → "clubs A 1").

## What felt natural

- Clicking the Deck once gave a standard 52-card draw pile.
- In Try it, clicking a piece in Edit mode opens its settings in place, with the choices shown in words ("Seen by: All / Owner / Top only / None").
- The "Add column: New column" route for points, and typing values down the column with Enter.
- Renaming an action ("Draw" → "Hit") and unticking "Ends turn" in the action's own panel.
- The header's "Add an End turn button", which added a working turn-ending action at once.
- Start over gave a fresh deal for checking that cards differ.
- The seat dropdown follows the player whose turn it is.

## Scripting mistakes (not app problems)

- The first Board & pieces click used a locator that didn't navigate; I used coordinates after that. No screenshot 005.
- A Look-tab click (screenshot 030) didn't register; I retried with a locator (032).
- In beat 8, I clicked the Values element's Delete on the wrong element after a layout shift and selected the "You (Player 1)" zone by mistake. Nothing was deleted there; I then found and deleted the empty Values element (040, 041).
- The header's Try it button sat somewhere else in one state, so my first click for beat 12 hit an empty spot; I then used the sidebar (080).
- The Players dropdown lookup failed once because I was still on the Game screen (no select on that page); it worked on Try it.
- Some of my "Edit off" clicks hit the wrong button because I used positions from a previous layout (Edit was still on in 048).
