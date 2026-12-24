# Designer journey run 1: building "Lead J" in Studio

- Tester: first-time designer, no coding, Studio UI only (automated browser driver, headless Chromium, 1400x900)
- Account: jan@dev.local
- Game: "Lead J" (Blank start), game id `6292575a-ee8e-4592-94f1-544d29a10798`
- Studio: http://localhost:5173/designer/6292575a-ee8e-4592-94f1-544d29a10798/studio
- Screenshots: `/tmp/claude-0/s/893675177782/scratchpad/cw55/keep/` (110 numbered files)
- Step log: `/tmp/claude-0/s/893675177782/scratchpad/cw55/notes.md` (S1–S29)

## Outcome

Finished with a winner: the game was played in Try it with 3 players to "Game over" (game 2, after the end rule was fixed). Game 1 ended early (after 14 cards) because the end rule fired when one player ran out of cards, not when the round ended; this was fixed in line 8. The end screen shows "Tie: Player 1 and Player 3" (scores 6 / 3 / 6), which is a legal tie.

Per item:
1. Pieces, places, players dealt: built; built wrong at first (Hand made "a pile" showed only the top card), fixed by "a fan".
2. Score (count of Cards in Won): built, works.
3. Round memory on the table (Led colour, Best card, Best player, Played): built, works.
4. Play with follow-the-colour refusal: built, works (refusal toast "Play: Follow the colour" seen).
5. Higher-card takeover: built, works (Green 5 over Green 4; Blue 5 over Blue 4).
6. Round sweep to Best player's Won, Played reset to 0: built, works (Won (3) after each round).
7. Turn passes to Best player after the sweep: built, works (lead moved to the Best player each round). Needed reordering (turn-passing line moved above the sweep line).
8. Game end and winner: built wrong at first (ended early), fixed with "and the game's Played = 0"; then correct (game ended on the 15th card).

Not buildable: none. Total logged steps: 29 (S1–S29), about 110 screenshots. Wrong turns: 3 (Hand as a pile, round-end rule ran per player, turn-passing line ordered after the sweep).

## Steps, in the order I did them

1. Opened /designer; sign-in page; signed in as jan@dev.local.
2. "New game": name "Lead J", Start from "Blank", Players 2–4 (left as is), CREATE. Landed in Studio.
3. PIECES "+ Piece kind": named "Card", ADD. Error banner: "Card has no starting place".
4. Card page: property "Name" (text).
5. Property "Colour" (list): typed Red, Blue, Green in "Values, one per line".
6. Property "Rank" (number): after ADD, "from" and "to" boxes appeared; set 1 and 5.
7. PLACES "+ Place": Deck (pile, one shared, nobody, starts with Card), Hand (pile, one for each player, only its player, nothing), Won (pile, one for each player, everyone, nothing), Middle (pile, one shared, everyone, nothing).
8. Card "Starts in": Deck.
9. Added 15 cards with "Paste rows" (tab-separated). A blank row 1 was left behind; deleted it with its "Delete row 1" button. Shows 15 pieces. SAVE.
10. Player tab: property "Score" (number, worked out): "the number of Cards in this player's Won". SAVE.
11. Game tab: properties Led colour (list Red/Blue/Green, starts Red), Best card (a Card, starts nothing), Best player (a player, starts nobody), Played (number, starts 0). All "changes in play" and "On the table".
12. Card method "Play": choose a Card from Hand; then built lines with "+ line" (see the Play section).
13. Game tab, event "Game starts": Shuffle Deck; For each player: Move the top 5 of Deck to each player's Hand. SAVE.
14. Try it, Players 3: Deal worked (Deck empty, Hand (5) each). Green 4 by Player 1 worked.
15. Try it: Player 2's hand showed only one card (Hand was a pile). Changed Hand to "a fan" and SAVE: all 5 cards visible; unplayable cards dashed.
16. Round 1 and 2 played in Try it (Green 4/5/1; Blue 4/5/1): takeover, sweep, lead passing all correct. Refusal toast seen for a Red card while holding Blue.
17. Rounds 3–5 played with a loop that picks the first playable card. Game 1 ended early, after 14 cards, while two players still held cards (see Where I got stuck).
18. Line 8 fixed: added "and the game's Played = 0" (number 0). SAVE. Restart Try it.
19. Replayed the full game (15 plays): Game over after the last card. "Tie: Player 1 and Player 3" (6 / 3 / 6).

## Where I got stuck or guessed

- Hand layout: I chose "a pile" for Hand (the usual card-game default). The Try it table then showed only the top card with a count badge, and the rest of the hand was not reachable. I guessed that a fan would show every card. It did.
- End rule: "If there is no Card in my Hand → end the game" runs per player. In game 1 it fired when the round leader ran out, with 2 cards still in other hands. I had not considered that a player can empty their hand before the round ends. Fixed with "and the game's Played = 0".
- Turn passing: there is no "otherwise" branch, so the "turn goes to next player" line had to come before the round-sweep line; I moved it with the ↑ button.
- "+ where" button and error banners ("Needs which pieces", "Needs what to test", "Needs a value") were not obvious. The "+ where" button was found only by its text.
- Try it showed "This game looks stuck: nobody can move." before the deal was set up.

## The Play rules: what I wrote, line by line, and what I tried before it worked

Method "Play" (players do this with a Card from Hand):

1. Refuse "Follow the colour" if: this Card's Colour is not the game's Led colour AND the game's Played ≠ 0 AND there is a Card in my Hand where Colour is the game's Led colour.
2. If the game's Played = 0 → Set the game's Led colour to this Card's Colour; also Set the game's Best card to this Card; also Set the game's Best player to the current player.
3. If this Card's Colour is the game's Led colour AND this Card's Rank > the game's Best card's Rank → Set the game's Best card to this Card; also Set the game's Best player to the current player.
4. Move this Card to Middle.
5. Add 1 to the game's Played.
6. If the game's Played ≠ the number of players → The turn goes to the next player after the current player. (Moved above line 7 so the lead is not passed to the wrong player.)
7. If the game's Played = the number of players → Move everything in Middle to the game's Best player's Won; also Set the game's Played to 0; also The turn goes to the game's Best player.
8. If there is no Card in my Hand and the game's Played = 0 → End the game, who wins: the player with the most Score.

What I tried first: line 1 built with "is not" for the colour test (the "≠" option does not exist for piece tests, only is / is not / is one of). Line 8 first had no Played test; it was added after the game ended early.

## Dropdowns: what was offered vs what I needed

- Start from: 21 templates (Blank, Hedgerows, … Checkers). I needed Blank; it is the default.
- Starts in (Card): Deck, Hand, Won, Middle. Fine.
- Starts at (Led colour list): only Red/Blue/Green, no empty choice. I needed "no colour yet" at the start; I had to accept Red.
- Starts at for Best card and Best player: no start field, "nothing" / "nobody" by default. Fine.
- Made of: a pile / a row / a fan / a board of squares. The pile choice hid the hand. A fan was needed; the default should show all cards.
- Compare (piece test): is / is not / is one of. Numbers have =, ≠, >, etc. I needed ≠ for a piece test and used "is not".
- Which (the number of): players, Card in this player's Hand, Card in this player's Won, Card in Deck, Card in Middle, Card anywhere. The Score formula needed "Card in this player's Won"; fine.
- Who wins: "the player with the most Score" (no alternatives shown). Fine.
- Shuffle: available under "Game starts" → "Shuffle" → place. Not on the place form.

## What Try it showed

- Deal: Deck empty after the deal, Hand (5) each player.
- Round memory on the table (Led colour, Best card, Best player, Played) updated correctly after each play.
- Refusal: "Play: Follow the colour" toast with an OK button.
- Hand: fan layout shows all cards; unplayable cards are dashed with "cannot be played now" in the label.
- Sweep: Middle emptied, the Best player's Won grew, Played reset to 0, lead passed to Best player.
- End: "Game over. Tie: Player 1 and Player 3" with scores (6 / 3 / 6). Game 1 ended early (14 cards) before line 8 was fixed.
- Step back was disabled after the first play.

## Words I had to work out

- "Made of" (pile / row / fan): how the pieces are laid out, not how the place is used.
- "How many" (one, shared / one for each player): whether each player gets their own place.
- "Who sees the pieces" (everyone / only its player / nobody).
- "Starts with" and "Starts at": the opening contents and the opening value.
- "Filled in" (changes in play / worked out / typed for each piece): how a property gets its value.
- "On the table": shows the value on the table screen.
- "+ and" / "+ or" / "+ also" / "then stop": test joins and action joins.
- "Refuse ... (checked first)": a line that stops the move before anything else.
- "Move everything in Middle": moves all the pieces in that place.
- "Led colour", "Best card", "Best player": my own names; the editor did not suggest them.

## The 5 things that would have helped most

1. Show every card in a hand by default (or warn when a Hand is a pile).
2. A way to say "when the round ends" (end-of-round check) instead of a per-player "no cards in hand".
3. An "otherwise" or "else" option on lines, so turn passing does not need reordering.
4. An empty choice in Starts at / Starts in dropdowns (e.g. "no colour yet").
5. "≠" for piece tests, and a clear "+ where" button (it was found only by text).

## Scripting mistakes (not app problems)

- Some clicks and fills hit wrapper elements; used form[aria-label=...] inputs instead.
- getByLabel strict-mode collisions ("New property" matched the form and textbox); used getByRole with a name.
- The read-back selector for the Starts-in dropdown timed out after the change had saved.
- The Paste rows left a blank row 1; deleted it with its "Delete row 1" button.
- My auto-loop's game-over check matched the word "wins" in rule text; limited it to the Try it turn panel.
- The loop chose the first playable card, so round results were not designed choices; only rounds 1–2 were played by hand.
