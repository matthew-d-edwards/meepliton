# Walkthrough: "Gem Rows 4" from Blank

Tester: an automated first-time-designer walkthrough (Claude Haiku 5.5 subagent, no code or docs read, browser only via Playwright at 1400x900).
Account: jan@dev.local
Game id: af716803-adb5-4f85-80c7-acdf1fe77a10 (editor at /designer/af716803-adb5-4f85-80c7-acdf1fe77a10)
Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw107/ (numbered set in .../cw107/keep/, 01 to 29)

## Outcome

Finished with a winner (tie). The game ran to the end in "Try it": the banner read "Game over. Tie: Player 1 and Player 2 — Score 22" with "Player 3 — Score 16".

Caveats (rules bent or left out):
- The game is played with 3 players only in "Try it". I did not test 2 players.
- Refill: after a Take, the deck's top card goes into the space the taken card left ("this space"). Nothing asks the player where it goes. I first tried a player-chosen space and removed it (see stumble 6).
- Opening deal: the stage-start event does "Shuffle Deck", then "For each space on Row → Move the top Gem of Deck to it". That is 4 cards on the Row. It is one event, not a rule the designer would name in plain words.
- Gem Colour is a word list (red, blue, green, gold); Number 1 to 5 is a range; 20 pieces were created as every colour x every number, using "Fill in 20 pieces" after I set "1 of every" with both boxes ticked.
- Score is a worked-out player property: the total of Number over Gems in this player's Stash. I checked all three final Scores by adding the card numbers in each Stash (Player 1: 22; Player 2: 22; Player 3: 16). They match.
- Game end: a "this Gem leaves Row" event with "If there is no Gem on Row → End the game, whoever has the most Score (ties share) wins". The game ended on the last take, with the taken card's number counted in the final Score.
- Undo, Redo, Step back and "New shuffle" were not used. Deck is only shuffled at the stage start.
- Account had 4 existing games; no "too many games" message appeared. No game was deleted.

## Effort

- Clicks and keystrokes: about 75 app actions in total (about 45 to design, 22 to play to the tie, the rest checks). Of these about 12 were scripting mistakes (see the last section).
- Minutes: about 16 (05:03 to 05:19 by screenshot times).

## Stumbles, in order

1. Doing: opened the new game; typed the name and players. Saw: "Players: from 2 to 3" and a Gem "Starts in … choose a place". Expected: a clear "Starts in" hint on the first piece kind. Tries: 1 (chose Deck once a place existed).
2. Doing: added a place "Row" and set it to a row. Saw: "Error: Gem has no starting place — choose one under Gem" and "Warning" text in red. Expected: the error to point me at the piece kind, which it did. Tries: 1.
3. Doing: added piece property "Colour", type "a word from a list". Saw: "Values, one per line" box appears and the "New property" box moves down. Expected: the box I just typed into keeps its place. My first try landed "Colour" in the method box. Tries: 2 (scripting, but the layout jump is real for a person too).
4. Doing: set "20" pieces, "Colour" values and pressed the ADD box. Saw: "20 Gems have no Colour — [5] of every Colour — + 20 pieces". Expected: "20 cards" in one step. Tries: 2. "5 of every" is not explained; I left it at 5, then clicked "+ 20 pieces", and got 5 of each colour.
5. Doing: added "Number" (number, typed per piece). Saw: "20 Gems have no Number — [5] of every Colour — Fill in 20 pieces" with "Number 1–5" as a checkbox. Expected: a plain "give each card a number 1 to 5". Tries: 3 (set from/to 1 and 5, changed "of every" to 1, ticked both boxes, then "Fill in 20 pieces"). Result correct: 20 cards, 4 colours x 1 to 5.
6. Doing: set "Take" from Row, then the refill. Saw: after adding a Move line with "a space on Row (asks the player)", the Take method itself began asking "choose a space on Row" (a second choose line appeared). Expected: refill without a choice. Tries: 3. Fix found by trying the Gem's events: "+ this Gem leaves… → Row", then "Move the top Gem of Deck → this space".
7. Doing: added a stage-start deal. Saw: "For each → each space on Row", then "Move … to it". "it" is unexplained jargon. The Try it panel said "Nobody can move, and no rule says what then — Game › nobody can do anything" until the deal existed. Tries: 2.
8. Doing: added "Shuffle". Saw: "Shuffle [a place…]" with "Needs a place". Expected: Shuffle to default to the only deck. Also new lines are added at the bottom, so I had to use an up arrow to put Shuffle above the deal. Tries: 2. Without the shuffle the 4 cards dealt in deck order (gold 5, 4, 3, 2).
9. Doing: wrote the score. Saw: "worked out from…" then "the total of" then "a property…" then "Number", then "which ones…" then "Gem in this player's Stash", and the sentence "the total Number of Gems in this player's Stash". Expected: exactly this. Tries: 1 (each dropdown made sense in turn). The warning "Player · Score, line 1: needs a property" pointed at the right place.
10. Doing: set the end of game. Saw: "What is tested" with "There is, or the number of" then "Gems on Row" then "is"/"is not"-style words "there is no". Then "then…" changed to "Who wins" with "whoever has the most Score (ties share)". Expected: "End the game" to be a visible choice. Tries: 2 (first attempt used the wrong label).
11. Doing: played in Try it. Saw: "Take: choose a piece or space" with a "Choose" ring. The first click on a card above the ring missed twice. Expected: the whole card to be clickable with no layout jump. Tries: 2 misses, then clicks on the card's lower edge worked.
12. Doing: played 20 takes. Saw: each take updated Stash, Score, Row and Deck counts correctly. At the end "Game over." and "Tie: Player 1 and Player 2 — Score 22". Expected: the tie to show. Tries: 1.

## The 5 worst problems

1. Refill has no plain-words home: a Move on Take to "a space on Row (asks the player)" silently adds a "choose a space on Row" step to every take. The working version (a "this Gem leaves Row" event moving the top Deck card to "this space") is only found by trying the Gem's events.
2. Opening the Row takes a "For each → each space on Row → Move … to it" with "it" unexplained; nothing says the Row starts empty.
3. Piece counts: "5 of every Colour", "Number 1–5", "Fill in 20 pieces" and "+ 20 pieces" each change the count in a different way, and "20 Gems have no Number" does not say what will happen.
4. The property form reflows when a type is picked (the "Values, one per line" box appears), so typed text can land in the wrong box without any warning.
5. Shuffle and other new event lines are added at the bottom, with a "Needs a place" note but no way to say "put this first"; you need the small up arrow, which is easy to miss.

## What was easy

- Creating the game and opening the editor; the header showed "Saved" throughout.
- Places: "Deck", "Stash" (each player has their own), "Row" (a row of squares) were a few clicks each, and the Try it board showed each place as I made it.
- Score: the worked-out sentence "the total Number of Gems in this player's Stash" read back in plain words and was right.
- Warnings were specific, e.g. "Gem has no starting place — choose one under Gem" and "Player · Score, line 1: needs a property", and linked to the spot to fix.
- Try it: taking a card moved it to the Stash, refilled the Row, and updated every Score correctly across all 20 takes.

## Scripting mistakes (not app problems)

- My first driver call posted a snippet to a port (9333) that another process already held. I did not start that process. The reply was empty. I restarted my own driver on port 9447 and used only that after that.
- Picked a radio input with a generic input selector (fill failed); picked the wrong text box after a layout change (text went into the method box, then I cleared it).
- Clicked "ADD" by role name; it is not a button role, so I used the coordinates of the box I could see.
- Index-based dropdown selection shifted after layout changes; one selection changed the Take method's first line from "this Gem" to "the top Gem of Deck". I found it on the next screenshot and set it back to "this Gem".
- Used the label "this Gem's space" for the leave-event destination; the option is "this space". Used a quoted label for "there is no" the first time (retry).
- Two Try it clicks at the card's upper edge missed (no state change; state re-checked before retry).
- A JS regex error in one helper (retry with a plain selector).
