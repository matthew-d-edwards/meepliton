# Rules UI walkthrough 11: "Empty Handed" built from Blank

Walkthrough by a first-time designer who has never seen the app, cannot code, and did not read the repo's code or docs. Built through the browser only. Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw11/keep/` (numbered in order).

## Outcome

**Finished with a winner.** The game was played alone in Try it (Seat switch, one manual play, then "Play it out") until "Game over. Winner: Player 1".

Caveats:
- The game was built with some duplicate pieces from my own test scripts. I removed them by hand (see Scripting mistakes). The table I finished with is one Draw pile, one Discard pile, and one hand per player.
- I added a "reshuffle the discard into the draw pile when the draw pile runs out" rule. The spec did not ask for it. I added it because the top bar showed it as a to-do ("Reshuffle Discard pile into Draw pile") once a game-end rule existed.
- I could not delete my test game "Empty Handed". An automated permission check blocked the delete, so a leftover game with that name is still in the Game designer list.
- Only one move was played by hand. The rest was played by "Play it out".

## Effort

- About 35 to 40 minutes of effort, under the 75-minute limit.
- Roughly 55 clicks in the real build and test (excluding my script re-runs and the cleanup of my own duplicates, which added about 10 more).
- Stuck on one step: no. Every step had an answer on screen, though several took a second look.

## Stumbles, in order

1. **Board & pieces, first look.** Doing: looking for where to add a deck. Saw: "TABLE PARTS" (Title, Turn, Players, You, Log, Actions, each with a check) and "GAME THINGS" (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value). Expected: a list of things to add. Tries: 1. Difficulty was "which of these is the deck?"; "Deck" matched the name.
2. **Clicking Deck.** Doing: adding the 52 cards. Saw: a "Draw pile (52)" appeared on the table with "AT START…: Shuffle Draw pile" already set. There is a "Presets ▾" control. Expected: a question about which cards. Tries: 1. Felt like magic; I was not sure it was a standard 52-card deck until I opened the list ("clubs A", "clubs 2", ...). Easy in the end.
3. **Pile: label and start.** Doing: naming the discard. Saw: a new piece labelled "Pile" with "Start with: Nothing / all cards / top card of Draw pile". Expected: a place to name it. Tries: 1. The "Label" field and the "Start with" dropdown were findable. The label stays "Pile" until changed.
4. **Hand: "Whose / Seen by / Counts seen by / Layout".** Doing: reading the Hand settings. Saw: "Whose: Shared | Each player", "Seen by: All | Owner | Top only | None", "Counts seen by: All | Owner | None", "Layout: Pile | Row | Fan". Expected: plain choices like "each player's own hand". Tries: 1. "Counts seen by" made no sense to me; I left it on the default.
5. **Removing a duplicate piece.** Doing: removing a second deck I had created by accident. Saw: an off-table chip "NOT ON THE TABLE  ◆ cards   ◆ cards2" with no explanation. Expected: an obvious way to see or remove it. Tries: 3. Clicking the chip selected the piece. Its delete was an unlabelled trash icon in a toolbar. Once I found it, removing it worked.
6. **Removing an extra empty Pile on the table.** Doing: selecting the empty "Pile: empty" box. Saw: the floating toolbar only after a selection; the label was not clickable directly in my first try. Expected: click the box, see its "Delete". Tries: 2. Then the toolbar's "Delete" worked.
7. **Draw pile "AT START…" menu.** Doing: adding a deal. Saw: a menu headed "At start…" with "Find", "Shuffle", "Deal", "Lay out", "Gather into", "Move the top card to Discard pile". Expected: "Deal" to ask for a count. Tries: 1. Picking "Deal" added "Deal 5 from Draw pile to each Hand" right away, with a number box that defaults to 5. Easy. But the row reads "Do | Deal − + ▾ from Draw pile ▾ to each Hand", which is awkward.
8. **Two "add a move" buttons.** Doing: opening the move picker under Turn. Saw: a top-bar button "Add a move" and, under TURN, "+ Move". My first click hit the top-bar one. It opened a panel titled "RULES" with "Play · No moves yet", "Game end · No way to win yet" and "Fix problems first". Expected: the move picker. Tries: 2. The second click on "+ Move" opened "What can players do?".
9. **"What can players do?" list.** Doing: choosing a move. Saw: "Draw pile ›", "Discard pile ›", "Hand ›", "Cards ›", "Roll — needs a die" and "Set or add — needs a value" (the last two greyed in italics). Expected: an obvious "play a card" and "draw a card". Tries: 1 for the category; the greyed lines were not clear that they were just unavailable here.
10. **"Draw" appears in two places.** Doing: making the draw move. Saw: under "Draw pile ›": "Play", "Draw", "Shuffle", "Move the top card to…". Under "Hand ›": "Play", "Draw". Expected: one "draw a card" choice. Tries: 2 (I picked Draw pile › Draw, then went to Hand › Play for the card play). Having "Play" under Draw pile too made me pause: does "Play" under Draw pile mean the draw pile is played?
11. **Draw row created.** Doing: confirming the draw. Saw: "Draw — You draw 1 from Draw pile · Pass the turn to the next player", with chips "Draw pile" and "Hand". Expected: exactly that. Tries: 1. Easy and clear.
12. **Play row, truncated condition.** Doing: reading the play move. Saw: "Play — Move Card to Discard pile · Pass the turn to the next player · Only if Card has the same rank or suit as the top card of Discard pile, or…" (cut off at "or…"). Expected: the whole rule visible. Tries: 2. I had to click the row to see the form: "Must match top card: rank ✓ suit ✓", "Match: Any one", "Always allowed: No wild card", "Ends turn ✓". Only then was I sure it was "same suit OR same number".
13. **"Edit as rules" button.** Doing: looking at the Play form. Saw: a button "Edit as rules" under the form. Expected: nothing; I did not click it, since it sounds like typed rule code and I was told not to use that. Tries: 0. I noticed it and avoided it, but a non-coder could read it as a required step.
14. **Game-end "No end yet — +".** Doing: adding the win condition. Saw: "No end yet — +" with a line "Game end · No way to win yet" above in the top bar. Expected: a clear "How does the game end?" Tries: 1 (click the line). The menu then had "Draw pile · Draw pile runs out", "Discard pile · Discard pile runs out", "Hand · A player's Hand is empty", "Game · After 20 turns". Easy. After choosing "Hand is empty", the row showed "Place: Hand" and the summary "Winner: the player whose Hand is empty". Clear once I got there.
15. **Top-bar to-do changes and truncates.** Doing: watching the top bar after each step. Saw, in order: "Play · No moves yet", "Game end · No way to win yet", "Draw · Draw pile can…" (cut off), then "Reshuffle Discard pile into Draw pile". Expected: one clear list of what is missing. Tries: 1 to act on it. Clicking the button added a sentence to the Draw move ("Sometimes move every card from Discard pile…") and a "Discard pile" chip to that row. I did not ask for that change, and the row text is now cut off.
16. **"Undo and confirm".** Doing: scanning the Rules list. Saw: "▸ Undo and confirm" at the bottom of Rules (also at Game end). Expected: a label that says what it does. Tries: 0. I did not understand it and did not click it.
17. **Try it: finding the seat switch.** Doing: testing the game alone. Saw: "Seat [Player 1 ▾]", "Start over", "Step back", "Play it out", "What happened 0", "More tools". Expected: a clear way to play both seats. Tries: 1. The seat switch was easy to find. After my first play, Seat changed by itself to "Player 2" with no explanation. Helpful, but not obvious why.
18. **Try it: playable cards.** Doing: picking a card. Saw: the playable card (3♦) is drawn solid red; the rest are dashed outlines; "Play: choose a card" and a "Draw" button with a "D" key label. Expected: the same. Tries: 1. Easy.
19. **Play it out.** Doing: getting to the end. Saw: a "Play it out" button. Expected: it plays the rest. Tries: 1. It did, in about 4 seconds, and showed "Game over. Winner: Player 1" with "Start over" and "Step back". Easy.

## The 5 worst problems

1. **Two "Draw" and two "Play" choices with different meanings.** The move picker lists "Play" and "Draw" under both "Draw pile ›" and "Hand ›". A newcomer cannot tell which "Draw" means "take one card from the deck".
2. **Rule summaries are cut off.** The Play row ends in "or…" and the Draw-to-Draw-pile row is cut mid-sentence after the reshuffle was added. The only way to read the real condition ("Match: Any one") is to expand the row.
3. **Pieces appear and duplicate without a clear picture of what is on the table.** Off-table pieces show as bare chips ("cards", "cards2") and removing one needs an unlabelled trash icon. Two copies of a Deck and an extra Pile were easy to create without noticing (see Scripting mistakes, but the chip shelf is hard to read even when you are careful).
4. **The top bar's to-do text is the only guide, and it changes and truncates.** It moves between "Play · No moves yet", "Game end · No way to win yet" and "Draw · Draw pile can…". The "Reshuffle…" fix silently edited the Draw move and was not in the spec.
5. **Two "add a move" entry points and labels that don't explain themselves.** The top-bar "Add a move" and the "+ Move" under TURN do different things. "Undo and confirm", "Edit as rules" and "Counts seen by" have no visible explanation.

## What was easy

- Creating a game from Blank, with the 2–4 player range already filled in.
- Deck: a full 52-card deck appears with a shuffle already set.
- Hand: "Each player" with the owner-only view worked on the first try, and the table showed 5 hidden cards for the other player.
- The deal: "Deal" from the At start menu defaulted to 5 cards to each Hand.
- The Draw move's summary read clearly once added: "You draw 1 from Draw pile · Pass the turn to the next player".
- The game-end menu: "Hand · A player's Hand is empty" matched the win rule exactly.
- Try it: a seat switch, highlighted playable cards, and a "Play it out" button that finished the game.

## Scripting mistakes

- **Login:** my first script selected the fields by placeholder text; the form uses labels. Fixed by selecting the inputs directly.
- **Duplicate pieces:** my build script was re-run several times, and each run clicked "Deck" and "Pile" again. That created a second 52-card deck ("cards2"), an extra empty Pile, and a Draw pile of 103. I removed the extras by hand. A human would not normally do this.
- **Wrong "Move" button:** my selector for "+ Move" matched the top-bar "Add a move" first. Fixed by matching the button inside the TURN section.
- **Overlay interception:** clicking the empty Pile box was blocked by the board's drop-zone overlay. I used the piece's id instead.
- **Blocked delete:** I tried to delete the whole test game from the designer list. An automated permission check denied it, and I did not try another route. The game "Empty Handed" is still in the list.
