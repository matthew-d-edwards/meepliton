# Walkthrough: "Twin Cards" from empty

- Tester: cw74 (first-time designer, cannot code; browser only, Playwright headless chromium, 1400x900)
- Account: jan@dev.local
- Game id: 9bf2eab6-0795-4230-a0b2-568b88405873 (name "Twin Cards 2", players 2–3)
- Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw74/keep/ (numbered; the last one is 156-place-open5.png)
- Scripts: /tmp/claude-0/s/893675177782/scratchpad/cw74/ (runner.js, send.sh, login.js)

## Outcome

Not finished: stuck at shuffling the 12 cards at the start of the game (the Shuffle line's place picker is empty, 4 tries).

Caveats:
- Nothing has been dropped or changed in the rules yet. The game is only partly built.
- The cards are NOT shuffled. They were placed one per space by hand, in a fixed order, so the layout is always the same. This breaks the "shuffled" rule. I stopped here rather than change it.
- "Starts face down" is still unchecked, so in Try it every card shows its symbol.
- Not built: flip, the match check, taking cards, passing the turn on a mismatch, the end of the game, and the winner.
- The game as it stands in the Studio has one incomplete line: "Shuffle — Needs a place" under "this stage starts".

## Effort

- Actions: about 125 real clicks, keys and fills, plus about 30 scripting mistakes (listed below).
- Time: about 12 minutes of wall clock, from the first screenshot (17:41) to the stuck point (17:53).
- Built so far: game created (players 2–3), place "Grid" (square grid, 3 rows × 4 columns), piece kind "Card" with 12 pieces made from the kind list Star, Moon, Sun, Leaf, Fish, Bolt (2 each), each piece placed on a space by hand, stage "Play" with one "this stage starts" event.

## Stumbles, in order

1. Game designer list → NEW GAME. Saw the New game dialog with Players "2 — 4". Expected 2–3, so I typed 3 in the second field. Worked.
2. Piece kind form. The "Starts in" field offers "Grid" and "New place…". I first tried "+ New place" inside the piece form. Saw a full place form with layouts. Expected it to be the same form as "+ Place". I made Grid first with "+ Place" instead. Worked, but the inline route is a second way to do the same thing.
3. Creating the Grid place. Saw the layout list (stacked, side by side, … square grid of spaces, …), then Rows 5 and Columns 5 after scrolling the left panel. Set 3 and 4 and clicked ADD. Worked after two tries (see Scripting mistakes).
4. Piece kind "Star", How many 2. Saw "Place Star 1 on a space" with both pieces stacked on space 1, not spread out. Expected a random start or a Shuffle. There is no random placement. Tries: 1.
5. Piece kind "Card", How many 12, then "or comes in kinds: apple, bread, …" × 1 each → "Make pieces". Saw a list "Piece 1 … 12" with a "Kind" property ("a word from a list", list (6)) and the values Star, Star, Moon, Moon, Sun, Sun, Leaf, Leaf, Fish, Fish, Bolt, Bolt. This worked well: 12 pieces, two of each symbol.
6. Placing the 12 cards. The "Place" dropdown lists Card 1 … Card 12. Saw that after a click on a space, the dropdown moves on to the next card, and the click had moved the card that was selected before. Expected: select a card, then click its space. Once understood, I placed Card 1..11 on spaces 2–12 in order; Card 12 stayed on space 1. Result: one card per space, but in a fixed order.
7. "New shuffle" in Try it. Saw the button highlight yellow and nothing else change. Expected a re-deal of the layout. Tries: 2 (before and after the placement).
8. "Filled in" list for a piece property: "typed for each piece", "changes in play", "worked out". No "shuffled" option. Tries: 1.
9. Stage "Play" → "+ this stage starts" → "+ line in this stage starts" list. Saw "Check: If…; Change: Set, Add, Subtract; Move: Move, Turn face up or down, Shuffle; Flow: Run, Raise, End the turn, End the game …". Found "Shuffle". Clicking the option with the mouse did not select it. Arrow keys plus Enter did. Tries: 2.
10. Shuffle line: "Shuffle [Place ▾] — Needs a place". I opened the Place dropdown. Saw a single blank row. Expected "Grid". Clicking the blank row, Arrow+Enter, a page reload, and deleting and re-adding the line all left it at "Place" with the same empty list. Tries: 4. Stuck.

## The 5 worst problems

1. **Shuffle has no place to choose.** The Shuffle line in "this stage starts" says "Needs a place", and its Place dropdown is empty even though the Grid place exists. This blocks the shuffle rule. (Stumble 10)
2. **No random layout.** Pieces start in a fixed spot. You cannot say "random space" for pieces, the "New shuffle" button changes nothing, and no property can be "shuffled". Every card needs a hand placement. (Stumbles 4, 7, 8)
3. **Placement works by surprise.** The Place dropdown moves to the next card after each click, and the click moves the previous card. Nothing on screen says this. (Stumble 6)
4. **Option lists ignore mouse clicks.** In the stage line list and the Place list, clicking an option did nothing; the keyboard worked. A non-coder would likely click and think the app is broken. (Stumbles 9, 10)
5. **Half-made forms vanish with "Saved" showing.** The header says "Saved" while a place or piece form is half filled. Reloading the page drops that draft silently. Also, a draft "Star" piece kind was lost this way. (Stumbles 2–3)

## What was easy

- Creating a game and naming it; the players "from / to" fields.
- The layout picker for a place: the live grid preview shows the rows and columns at once.
- The Kind list from "Make pieces": one list of names gave 12 pieces with the right symbols, and they appear in Try it straight away.
- Try it updates on every change, so a card placed on a space shows up at once.
- Piece face shows "Kind as words in the middle" with one line of text.

## Scripting mistakes (not app problems)

- First attempts: wrong text match for "Design a game"; a click run before logging in; a dialog fill before the dialog was open (about 4 calls).
- Two copies of my helper browser ran at once for a while, which made commands fail or time out (about 4 calls).
- Selectors I used did not exist in this Playwright build (about 2 calls); value-based fills did nothing (about 2 calls).
- A label-based fill typed "3" and "4" into the Players "from / to" fields, so the game briefly read Players 4–4. I set it back to 2–3 by clicking, and checked it in a screenshot. (about 4 calls)
- My Place form was lost three times because I reloaded the page to restart the helper. (3 calls)
- A "fill the last input" step typed text into the "New method" field; I cleared it. (3 calls)
- Some clicks on the native-looking lists missed because the list had already closed. (about 4 calls)
- A malformed command killed the helper once (typo in my own send script).
- Helper process: I started a headless browser driver, "runner.js", for the session. It is not an app server. I stopped it and removed its leftover browser processes when I finished. The Vite app and the API were not started or stopped.
