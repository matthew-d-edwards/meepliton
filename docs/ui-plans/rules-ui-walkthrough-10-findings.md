# Rules UI walkthrough 10: "Last Card Out" built from Blank

Walkthrough by a first-time designer who has not read the code or docs. Browser only, driven from Playwright, with a screenshot checked after each step. Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw10/keep/ (numbered 01 to 28a, then d01 to d22, plus t01 to t03 for scripting checks). Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw10/.

## Outcome

Not finished: stopped at the 75-minute limit, not stuck. The game is still running at turn 22: Player 2 has to draw, the draw pile has 30 cards, and the discard top is 6♦. No step was stuck for 4 tries.

Caveats:
- The game "Last Card Out" was created and saved to the account matt@dev.local. It is a new game; no existing game was opened or copied. The existing "Match Up" game appeared on the designer list and was not touched.
- I added a "Reshuffle Pile into it" rule because the app offered it to fix a warning. I did not choose its wording. I did not use JSON, rule text or typed rule code, and did not click "Edit as rules".
- The Try it game was tested by one person switching Seat as the turn passed. Nothing was tested with real other players.

## Effort

- About 75 minutes of effort.
- Roughly 95 clicks in the app. Clicks were spread across: login (2), create game (3), Board & pieces (3 pieces, plus the name field), Rules (about 25 across deal, flip, play, draw, end, and the reshuffle fix), Try it (about 35 card clicks and draws).
- Setup of the game, before testing: about 35 clicks and 6 screens where I had to scroll or reopen a menu.

## Stumbles (in order)

1. **Designer list.** Doing: finding where to start a game. Saw: "DESIGN A GAME", then a page with "NEW GAME" and a list of existing games (Match Up, Hedgerows, ...). Expected: a clear "create" entry. Tries: 1. The "NEW GAME" button was easy once found.

2. **New game dialog.** Doing: naming the game. Saw: a heading "New game" and a list titled "Start from" with "Blank" selected and about 25 "(copy)" options. The Name field and the CREATE button were below the bottom of the screen and only appeared after scrolling inside the dialog. Expected: the name and create controls near the top, visible without scrolling. Tries: 2.

3. **Board & pieces: where is the deck?** Doing: adding 52 cards. Saw: "Table parts" (Title, Turn, Players, You, Log, Actions, ...) with check marks, and "Game things" (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value). Expected: a way to build the 52 cards. Saw after clicking "Deck": a "Draw pile (52)" already holding a full deck (clubs A, clubs 2, ...). Tries: 1. Good surprise, but I had to guess that the deck comes pre-filled.

4. **Deck panel on the right.** Doing: checking the deck. Saw: a panel with "PLAYERS CAN... +", "WHEN... +", "AT START... +", "▸ Shuffle Draw pile", and "Seen by: None" in a toolbar. Expected: plain words for what the deck does. Tries: 2 (I had to work out which "+" to use). The section names "PLAYERS CAN..." and "WHEN..." are cut off.

5. **Pile starts empty.** Doing: setting up the discard pile. Saw: "Pile: empty" and a "Start with: Nothing" dropdown. Expected: some way to say "turn one card face up". I did not set this. The flip was added in Rules instead, with "Move the top card of Draw pile to Pile". Tries: 2 (I had to find that the flip is a rule, not a piece setting).

6. **Rules screen headings.** Doing: adding the deal. Saw: GAME START, TURN, DURING THE GAME, GAME END, each with a "+" at the right, plus "+ Move" under TURN and "No end yet — +" under GAME END. Expected: one way to add. Saw two kinds of "+" (header and inline text), with different meanings. Tries: 2.

7. **Deal rule.** Doing: dealing 5 cards each. Saw in the "+" menu: "Draw pile · Deal", then a sentence "Deal 5 from Draw pile to each Hand" with a number box already set to 5 and a "to each" dropdown set to Hand. Expected: I had to choose the number, which was already filled. Tries: 1. Easy.

8. **Turn moves menu.** Doing: adding the play move. Saw: "What can players do?" with Find, Draw pile, Pile, Hand, Cards, "Roll — needs a die" and "Set or add — needs a value" (the last two in italics and unrelated to cards). Expected: "play a card" and "draw a card" right away. Tries: 2 (Hand, then Play or Draw inside it).

9. **Play move filled itself in.** Doing: picking Hand → Play. Saw: "Play — Move Card to Pile, and 2 more steps · Only if Card has the same rank or suit as the top card of Pile, or…", with Pile and Hand tags. Expected: a play move that I would set up myself. The app filled in the rank and suit rule with checkboxes "rank" and "suit" both ticked, "Match: Any one", "Always allowed: No wild card", "Ends turn" ticked. Tries: 2 to check it was right. The rule meets the spec, but I had to expand the row to be sure. The "2 more steps" are not named in the summary.

10. **Draw move.** Doing: adding the draw option. Saw: "Draw — You draw 1 from Draw pile, and 2 more steps", and a heading "On your turn, one of:". Expected: a short summary. Tries: 1. Fine, though the "more steps" are again hidden.

11. **Game end menu.** Doing: setting the win. Saw: "Draw pile · Draw pile runs out", "Pile · Pile runs out", "Hand · A player's Hand is empty", "Game · After 20 turns". Picked "Hand is empty". Then saw "Hand empty", "Place: Hand", and at the bottom "Winner — whoever ends it". Expected: "the first player with no cards wins". "Whoever ends it" is ambiguous. Tries: 2 (my first click missed because of the apostrophe; see Scripting mistakes).

12. **Top bar status changed without explanation.** Doing: watching the top bar after each edit. Saw: "Play · No moves yet", then "Game end · No way to win yet", then "Draw · Draw pile can run out" with a small badge "○ 1" that later became "▲ 2" and then "○ 2", "○ 3". Expected: a clear list of what is still missing. Tries: 1.

13. **Warning popup.** Doing: clicking "Draw · Draw pile can run out". Saw: a popup "RULES", "○ Draw · Draw pile can run out", buttons "Show" and "Reshuffle Pile into it", and "Checking…". Expected: an explanation of why this matters. I took the suggested "Reshuffle Pile into it" fix without knowing its exact rule. Afterwards the Draw line read "You draw 1 from Draw pile, and 3 more steps", the "Pile is shuffled back in when it runs out" message appeared, and the badge cleared. Tries: 1.

14. **Try it: first look.** Doing: opening Try it. Saw: a "Seat" dropdown (Player 1), buttons "Start over", "Step back", "Fit", "+", "What happened 0", "More tools", a player's hand with cards, and a "Draw" button with a "D" badge. Expected: a way to play as a 2-player table. Tries: 1. Easy to start. Seat switching happened by itself when the turn passed.

15. **Try it: playable cards look different by colour.** Doing: finding which card I could play. Saw: on black cards, playable ones had a bright blue outline and unplayable ones a dark fill with dashed edges. On red cards, playable ones were filled pink and unplayable ones were plain red. No legend. Expected: one clear style. Tries: 2 (I first thought the dashed cards were selected). Clicking an unplayable card, J♣, did nothing and showed no message.

16. **Try it: an unexplained number badge.** Doing: reading the table. Saw: a small grey badge (2, 3, 4, ... 11) next to the discard pile that changes every turn. Expected: a label. Tries: 1 (I could not tell what it counts; probably the pile count or a log count).

17. **Try it: progress lost on reload.** Doing: reopening the Try it page after a script reload. Saw: the game restarted from the deal (draw pile 41, a new hand, Player 1 to play). Expected: the test to carry on, or a clear note that reload resets it. Tries: 1. This cost me one test game at the start.

18. **Draw button wording.** Doing: drawing for a turn. Saw: "Play: choose a card" above a single "Draw" button, even when I had no playable card. Expected: wording that matches a "must draw" turn. Tries: 1 (I drew once when stuck with no playable card, so the button was the only choice).

## The 5 worst problems

1. **Test play is lost on reload, and nothing says so.** The "Saved" label at the top refers to the design, not to a Try it session. Reloading the page starts a new deal with no warning.
2. **Playable cards are shown in two visual styles, with no legend.** Black cards get a bright outline, red cards get a pink fill, unplayable cards are dark and dashed or plain red. Clicking an unplayable card gives no feedback at all.
3. **Rule summaries hide what they do.** "Move Card to Pile, and 2 more steps", "Draw… and 2 more steps" and "Winner — whoever ends it" do not say what the steps or the winner are. A designer must expand each row to check it, and the win rule's wording is unclear.
4. **Warnings and counters have no explanation.** The badges "○ 1", "▲ 2", "○ 3", the "Checking…" text and the top-bar line that changes with each edit all need guessing. The "Reshuffle Pile into it" fix added a rule I did not choose, and I accepted it because I could not tell what it would do.
5. **Setup dialogs and menus are long, and the same symbol means different things.** The new-game list shows about 25 "(copy)" options above a name box that needs scrolling to reach. On Rules, "+" in a section header and "+" inline in "No end yet — +" do different jobs. The turn menu also offers "Roll — needs a die" and "Set or add — needs a value", which have nothing to do with this game.

## What was easy

- Creating the game from Blank: "NEW GAME", then the pre-selected Blank, then CREATE.
- The deck arrives pre-filled with 52 cards; "Draw pile (52)" was obvious once the deck was added.
- Hand, Pile and Deck can each be added from "Game things" with one click, and the Hand is shown as "Each player" by default.
- The deal, the flip and the play and draw moves were each a few clicks through readable menus. The Play move's rank-or-suit rule was already correct.
- In Try it, the active seat moved to the next player by itself, the "Play: choose a card" line appeared on each turn, and the game log in the corner recorded every move in plain words ("Player 2 plays 7 spades.").
- Drawing from the draw pile updated the counts on screen straight away (Draw pile 41 → 40 → 39, Hand 5 → 6 → 7).

## Scripting mistakes

- First "Design a game" click timed out because the page had not finished loading; fixed by waiting for the element to be visible.
- "GAME START" and "Draw" did not match: the headings are stored in lower case and the Draw button carries a "D" badge. Fixed by case-insensitive and prefix matching.
- Clicks inside the rule menu hit a "Hand" chip in the rule row behind it, because a scrim covered the page. Fixed by scoping clicks to the open picker.
- "A player's Hand is empty" did not match because the app uses a curly apostrophe. Fixed by matching on part of the text.
- "2♠" was not found after a reload because the page had reset to Player 1; this was a real app behaviour (see problem 1), not a selector error.
- Port 8765 was already in use on this machine, so the driver used another port. No other process was stopped.
- Network noise: the agent proxy refused some www.gravatar.com requests. These were not needed and did not affect the app.
