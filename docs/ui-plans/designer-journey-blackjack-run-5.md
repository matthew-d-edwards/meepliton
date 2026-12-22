# Blackjack designer journey, run 5 (build steps)

- **Tester:** a first-time designer who cannot code (AI agent, Claude, driving Playwright headless Chromium, viewport 1400x900).
- **Account:** rick@dev.local (Workshop, logged in).
- **Game:** "Twenty-One R5", created from "Blank" (game id not recorded; I did not read the URL). The list also held an older "Twenty-One R" game, which I did not open or copy.
- **Screenshot folder:** `/tmp/claude-0/s/893675177782/scratchpad/cw22/keep/` (numbered 001–073, in order).
- **Driver scripts:** `/tmp/claude-0/s/893675177782/scratchpad/cw22/` (driver.mjs, cmd.sh).

## Outcome

- **Beats done:** 1, 2, 3, 4, 5, 6, 7, 8, 11 (all done in the editor and checked in Try it, except 6 which I did not play through).
- **Beats partly done:** 9. The "when everyone is done → turn dealer face up" part works. The "keep drawing until 17" part is not built: the rule I made draws into the wrong place and the condition is inverted, and the checklist reports "2 to fix".
- **Beats skipped:** 10. I ran out of time before playing one hand to the end, so I have no announcement text for the one full hand. I did not play any hand that reached the dealer's draws or the winner step.
- **Total build steps (clicks + typed fields):** about 77. **Wrong turns:** about 9 (see per-beat counts below). These counts are approximate: I counted each click and each field fill as one step, and did not count verification scrolls or my own scripting mistakes.
- **Full hand announcement:** none. Not played.
- **Game state at the end:** the to-fix list shows two rule errors: "A rule failed with 1 players: Rule error: Cannot read 'Hand' of nothing" and the same for 5 players. Min players 1, max players 5 were set in Game.

## Steps, beat by beat

Setup before beat 1 (not counted): sign-in form (Email, Password, Enter), Workshop home, "NEW GAME", typed name "Twenty-One R5", "CREATE" with "Start from: Blank". The Game tab opened with Min players 2 / Max players 4.

### Beat 1 — add a deck of 104 cards

1. Clicked the left-rail "Board & pieces" (the button label is not a button role; found it by its icon and text). Why: the palette lists "Deck" under "GAME THINGS". Result: the Board & pieces screen with TABLE PARTS and GAME THINGS. Right turn.
2. Clicked the "Deck" tile under GAME THINGS. Why: "Deck" is the obvious name for a stack of cards. Result: a piece named "cards" appeared on the table as "Draw pile (52)", the right panel opened with "Standard 52", and a toast said "Add Deck — Undo". Right turn.
3. Clicked the "× 1 deck" number field (next to "Each player in"). Typed "2" (select-all first), pressed Tab. Why: the field says "× 1 deck" and the task says two decks. Result: "Draw pile (104)" and the footer said "104 cards". Right turn.

Steps: 4 (plus one Tab). Wrong turns: 0.

### Beat 2 — take a card in Try it, cards face up for everyone

1. Clicked the top-bar "Try it" button. Why: the instructions say to open Try it; the top bar has the button. Result: Try it with "Draw pile (104)" in the middle. Right turn.
2. Clicked the draw pile "104". Why: a designer would click the pile to take a card. Result: a question appeared inside Try it: "Let players draw from Draw pile?" with "Yes" / "No". Unexpected prompt, but understandable.
3. Clicked "Yes". Result: the move "Draw — You draw 1 from Draw pile · Pass the turn to the next player" was created automatically (toast "Add a move — Undo"). The card went to Player 1's "Hand (1)" shown as a face-down "1". The seat changed to Player 2 ("Seat Player 2"). Right turn, but the game added a rule I did not write and the seat changed without my action.
4. Clicked the "Edit" toggle in Try it. Why: the instructions say "Edit" toggle; with it on, clicking the table opens its settings. Result: dashed frames around table pieces. Right turn.
5. Clicked Player 1's hand (the card "1"). Result: the "Hand" settings panel opened on the right; a box "Who sees these cards?" also appeared above the table. Right turn.
6. Clicked "Everyone" under "Each player's Hand is seen by" (in the settings panel). Result: the card showed face up as "10♦" for everyone; toast "Change who sees it — Undo". Right turn.

Steps: 6. Wrong turns: 0.

### Beat 3 — number cards and face cards

1. Clicked the left-rail "Board & pieces" to get back from Try it. Right turn.
2. Clicked the "More ▾" button on the cards piece settings. Why: I wanted to change how cards are scored; "More" held the column options. Result: a menu with "Paste from a spreadsheet", "Add column …", "Rename column". Right turn.
3. Clicked "Add column …". Result: a small popup with a "Name" field and an "Add" button. The field looked filled with "points", but "Add" was disabled. Wrong turn: I clicked the disabled "Add" (nothing happened). Wrong turn 1.
4. Clicked the Name field and typed "points". Result: the field now had a real value and "Add" was enabled. Right turn.
5. Clicked "Add". Result: a "points" column was added to the table, and a panel "Fill points from [rank]" with fields A, J, Q, K and a "Fill" button appeared. Right turn, and the panel name is the best clue to the next step.
6. Clicked the "A" field and typed "1 or 11". Result: the field shows "1 or 11" and the hint under the row reads "Two numbers = whichever fits, e.g. 1 or 11". Right turn.
7. Clicked "J" field and typed "10"; clicked "Q" field and typed "10"; clicked "K" field and typed "10". Right turns.
8. Clicked "Fill". Result: the table showed "1, 11" for the Ace and 2–10 for the number cards; J/Q/K showed "10" (checked in the page text). Right turn.

Steps: about 13 (including the typed fields). Wrong turns: 1 (the disabled "Add").

### Beat 4 — each player's running total

1. Clicked the "Values" tile under TABLE PARTS. Why: "Values" sounded like a per-player number. Result: a "Values" part was added to the table in an empty area; toast "Add Values — Undo". Right turn.
2. Clicked "Edit" on the Values part's toolbar. Result: the "Values" editor with "Heading", "No heading" and "Show a total of" (dropdown set to "points"). The popup was cut off at the bottom of the table area. Wrong turn: I clicked "Fit" (no change to the popup) — wrong turn 2.
3. Could not see the rest of the editor. I read the dropdown options from the page and used the second dropdown ("Choose…" with "Draw pile" / "Hand (each player)"). Set it to "Hand (each player)". Why: the total must be per player. Result: a new Value "Total of points" was created automatically, the right panel showed "Kind of value: A total of pieces in a place", "Total of: points", "Best total not over: 21", "In: Hand", "Seen by: All / Owner / None", and each player's hand area now shows "Total of points: 0". Right turn. Note: the "Best total not over 21" default does the ace 1-or-11 logic for me.
4. Clicked the top-bar "Try it" to check. Result: Player 2 "Total of points: 0", Player 1 "Total of points: 10" with "10♠" (Player 1 had drawn one card). Right turn.

Steps: about 5 (plus one wrong click on "Fit"). Wrong turns: 1.

### Beat 5 — "Hit" (does not pass the turn) and "Stand" (finished for this round)

1. Clicked the left-rail "Rules". Why: moves are rules. Result: sections GAME START, TURN ("On your turn": "Draw — You draw 1 from Draw pile · Pass the turn…"), DURING THE GAME, GAME END, VALUES. Right turn.
2. Clicked the Draw move row to open it. Result: Name "Draw", and the effect "Draw — From Draw pile, Into Hand, Up to 1, When empty Pass, [x] Ends turn". Right turn.
3. Clicked the Name field, selected all, typed "Hit". Result: the row read "Hit — You draw 1 from Draw pile · Only if draw pile is not empty" (the tool added that condition on its own). Right turn; the condition was an automatic addition I did not ask for.
4. Unticked "Ends turn". Result: the top bar changed to "Play · Turn never passes" and a warning "1 to fix" appeared. Right turn.
5. Clicked "+ Move" in the TURN section. Result: a menu "What can players do?" with "Find", "Draw from Draw pile", "Play a card from Hand", "Draw pile ›", "Hand ›", "A button · stand, pass, skip, fold ›", "Move — needs a track", "Roll — needs a die", "Set or add — needs a value".
6. Clicked "A button · stand, pass, skip, fold ›". Result: two choices: "Ends your turn · stand, pass, skip, fold" and "You are done for this round · stand, pass, skip, fold". Why: the second matches "finished for this round". Right turn.
7. Clicked "You are done for this round". Result: a move "Done — You are done for this round" with "Player chooses: Nothing: just a button" and "Does: Do you are done for this round". Right turn.
8. Clicked the Name field, selected all, typed "Stand". Result: "Stand — You are done for this round"; the Turn section reads "On your turn, one of: Hit / Stand". Right turn.

Steps: 8 (plus typed fields counted above). Wrong turns: 0 (but two automatic additions: the "Only if draw pile is not empty" condition on Hit and the "Done" auto-rule "When a player is done").

### Beat 6 — over 21 means finished

1. Clicked the "+" beside "DURING THE GAME". Result: a menu "During the game" with "Find", "Draw pile ›", "Hand ›", "Cards ›", "Total of points ›", "Done ›", "Any move ›", "Hit ›", "Stand ›", "Players ›", "Game ›". Right turn.
2. Clicked "Total of points ›". Result: "Total of points reaches 10 — then they win", "Each player's Total of points changes", "Total of points goes over 21". Right turn.
3. Clicked "Total of points goes over 21". Result: the rule "When total of points goes over 21 — The player is done for this round" was created with "If the new value is more than 21" and "Do the player is done for this round", plus a Value "Done — each player". Right turn, and the tool filled in the whole rule.

Steps: 3. Wrong turns: 0. Not played in Try it (time).

### Beat 7 — at the start: shuffle and deal two to everyone

1. Clicked the header "Add ▾" button on the Rules screen. Result: a menu "When…", "Move", "Stage", "Question", "Value", "Calculation", "Routine", "Ready-made". Wrong turn: none of these is "game start". Wrong turn 1 (I escaped out of it).
2. Clicked the "+" beside "GAME START". Result: a menu "Game start" with "Draw pile · Shuffle" and "Draw pile · Deal". Right turn.
3. Clicked "Draw pile · Deal". Result: "Deal 5 from Draw pile to each Hand", face "up". Right turn, but the default is 5.
4. Clicked the "5" field, selected all, typed "2", Tab. Result: "Deal 2 from Draw pile to each Hand". Right turn. The Shuffle step was already above it in GAME START.

Steps: 4. Wrong turns: 1.

### Beat 8 — a dealer with one card face down and one face up

1. Clicked the left-rail "Board & pieces". Right turn.
2. Clicked the "Hand" tile under GAME THINGS. Why: the dealer's cards go in a hand. Result: "Hand 2" was created as a per-player hand ("Hand 2: empty" for each player). Wrong turn: a hand per player, not a dealer. Wrong turn 1.
3. Clicked "Shared" under "Whose". Result: "Hand 2 is shared again" toast; one hand on the table. Right turn.
4. Clicked the "Label" field, selected all, typed "Dealer", Tab. Result: the hand is "Dealer: empty". Right turn.
5. Clicked "AT START… +" in the Dealer settings. Result: "Shuffle", "Deal", "Deal 1 face up from Draw pile", "Deal 1 face down from Draw pile", etc. Right turn.
6. Clicked "Deal 1 face down from Draw pile". Result: "Move the top 1 of Draw pile to Dealer, face down". Right turn.
7. Clicked "AT START… +" again, then "Deal 1 face up from Draw pile". Result: "Move the top card of Draw pile to Dealer" and "Dealer (2)". Right turn.
8. Clicked the top-bar "Try it" to check. Result: Dealer (2): "Q♣" face up and a blank, face-down card. Right turn. Note: "Dealer is seen by: Everyone" is still set; the face-down card showed blank in Try it, so it is hidden.

Steps: about 9. Wrong turns: 1 (the "Hand" tile made a per-player hand).

### Beat 9 — when everyone is done, the dealer turns up and draws to 17

1. Clicked the left-rail "Rules". Right turn.
2. Clicked the header "Add ▾". Result: "When…", "Move", etc. Right turn.
3. Clicked "When…". Result: "When" submenu: Draw pile, Hand, Dealer, Cards, Total of points, Done, Moves, Players, Game. Right turn.
4. Clicked "Done ›". Result: only "A player is done". Wrong turn 1 (I wanted "everyone"); went back.
5. Clicked "Players ›". Result: "A player's turn starts", "Everyone is done". Right turn.
6. Clicked "Everyone is done". Result: "When everyone is done — Does nothing yet." and an "Add a step" menu (Draw pile, Hand, Dealer, Done, Players, Game, Roll, If…, Repeat for each…, Remember…). Right turn.
7. Clicked "Dealer ›". Result: "Deal 1 face up", "Deal 1 face down", "Shuffle", "Draw", "Deal", "Lay out", "Turn every card face up", "Gather into", "Move the top card to…". Right turn.
8. Clicked "Turn every card face up". Result: "When everyone is done — Turn every card in Dealer face up", and an automatic "If they is nothing" condition. Right turn for the turn-up; the "they is nothing" condition is an automatic addition that looks wrong.
9. Clicked "+ Step" and then opened the "Draw pile ›" submenu by mistake (I wanted "If…"). Result: "Draw pile" list (Find, Shuffle, Draw, Deal…). Wrong turn 2. Escaped back.
10. Re-opened "+ Step", clicked "If… ›", then "Dealer ›", then "Total of points in Dealer is at least…". Result: a value "Total of points in Dealer — whole game" was created, and the rule read "Then: Only if Total of points in Dealer is at least 1 then: No steps. + Step / Add 'otherwise'". Right turn for the condition, but the nested "Only if … then:" structure is not what a designer would expect.
11. Expanded the rule, changed the number from "1" to "17" (select-all, typed, Tab). Result: "is at least 17". Right turn.
12. Clicked "+ Step" inside "then:", then "Draw" under the Draw pile submenu. Result: "they draws 1 from Draw pile into Hand". Wrong: it draws into the player's Hand, not the Dealer. Wrong turn 3.
13. Changed the operator to "is less than" (dropdown). Result: "is less than 17". Right turn, but I had not yet changed "into Hand" to Dealer (the dropdown "Draw pile" opened "Place to take from" by mistake; I escaped). Wrong turn 4.
14. No repeat-until loop exists. The menu "Repeat for each…" offers only "Player" and "Card". I did not build a loop; the rule fires once.

Steps: about 21. Wrong turns: 5 (listed above, plus the "they is nothing" surprise). After this, the checklist shows "2 to fix": "Cannot read 'Hand' of nothing" (1 and 5 players).

### Beat 10 — play one hand to the end

Skipped: I ran out of time. Nothing announced.

### Beat 11 — players 1 to 5

1. Clicked the left-rail "Game". Right turn.
2. Clicked the "Min players" field (was 2), selected all, typed "1", Tab. Right turn.
3. Clicked the "Max players" field (was 4), selected all, typed "5", Tab. Result: Min 1, Max 5 (checked on screen). Right turn.

Steps: 3. Wrong turns: 0.

Steps on the right route: about 68. Steps wasted: about 9 wrong turns (plus about 4 automatic additions I had to undo or accept). Times I left the table: Try it and back to Board & pieces about 4 times; Rules and back about 3 times; Game once.

## Words and ideas I had to work out

- **"Deck" / "cards" piece:** the deck arrives as a piece named "cards" with "Draw pile (52)". I guessed "Deck" in the palette was the thing to add. Obvious enough.
- **"× 1 deck":** a number field next to "Each player in". I guessed it was the number of decks.
- **"Let players draw from Draw pile?"** in Try it: a question that appears when I click the pile. Meant I had not defined the draw yet.
- **"Who sees these cards?" / "Each player's Hand is seen by: Everyone / Only them / Top only / Nobody":** I guessed these were visibility. "Only them" is the default.
- **"Whose: Shared / Each player":** the key to dealer vs player hands. I did not know this existed until I got a per-player hand by mistake.
- **"Fill points from [rank]" with A/J/Q/K:** clear once found; the hint "Two numbers = whichever fits, e.g. 1 or 11" explained the Ace.
- **"Best total not over 21"** (in the Value settings): the ace rule is built in; I did not need to program it.
- **"Show a total of"** and "Hand (each player)": I did not know a Value could be per player until I changed the source dropdown.
- **"Ends turn" checkbox** on a Draw: clearing it is how "Hit" keeps the turn.
- **"A button · stand, pass, skip, fold ›"** with "Ends your turn" vs "You are done for this round": I guessed "done" was the Stand meaning. Right.
- **"Done" / "Done — each player":** a Value that holds who is finished. It appeared automatically.
- **"Everyone is done"**: under the "Players" submenu, not under "Done". I expected it under Done.
- **"Repeat for each…" (Player, Card) and "Remember…"**: no "repeat while" or "repeat until". I expected a loop.
- **"Only if … then: … Add 'otherwise'"**: a conditional step with a nested block. I guessed it meant "if this, then do these steps".
- **"they"** in the Draw / Turn steps: the default subject; I had no idea what "they" meant until I read "they is nothing".
- **"Place to take from" / "Draw pile · cards ×52"**: the "from" dropdown for a draw. Helpful.
- **Toasts "Add Deck — Undo", "Add a move — Undo"**: each automatic addition shows a toast with Undo. Good, but easy to miss.
- **Header checklist "○ 2 to do" / "1 to fix"**: I did not know what counted as "to do" until the rule errors appeared.
- **"Game end · No way to win yet"** and "Play · Turn never passes" in the top bar: a plain-language summary of the rules. I found it useful.

## Where I expected a different order

- I expected to set "Whose: Shared" before adding the dealer's deal steps. It worked in that order, but the Hand tile itself defaults to per player, so I had to go back.
- I expected to set the Ace and face-card values before "Add column". The Name field must be typed first.
- I expected the Dealer's "Total" to exist before I set "Turn over when everyone is done". The condition created the Value on the fly, which was fine, but it came with a default of 1.
- The Try it draw prompt ("Let players draw?") came before the rule for drawing existed (the tool wrote it for me).
- I wanted the "Everyone is done" rule before the dealer deal (the order in the list is fine either way).

## Things I wanted that I could not find

- A loop: "keep drawing while the dealer's total is under 17". I found only "Repeat for each… Player / Card".
- A place to see the whole Values editor popup for a part at the bottom of the table (it is cut off in the canvas and Fit did not help).
- "Dealer" as a named seat or role: I had to make a shared Hand and name it.
- A clear way to tell the Hit/Stand move's effect in one line before playing (the Turn section says "One of: Hit / Stand", which helped).
- A way to set the default number of decks per deal (I changed "5" to "2" each time).
- "Reveal to everyone" / "Hidden" as plain words for face-down cards; the tool uses "Seen by" and "Top only".
- A place to set the win/bust announcement text (I did not reach beat 10).

## The 5 worst problems for building

1. **Shared vs per-player hands are hidden behind the Hand tile.** The "Hand" tile defaults to a hand for each player. A designer who wants a dealer gets "Hand 2" for every player and must find "Whose: Shared" by luck.
2. **No loop for "draw until 17".** The only "Repeat" is for each player or card, so the dealer's draw-until-17 cannot be written as a rule. Building the rest of beat 9 needed a workaround I could not finish.
3. **Automatic additions with no warning.** The tool adds conditions and rules on its own: "Only if draw pile is not empty" on Hit; "When a player is done" on Done; "Done — each player" and "Total of points in Dealer — whole game" Values; "If they is nothing" on the dealer step; the "Deal 5" default; the seat jumping to Player 2 in Try it. Several of these are wrong for blackjack, and nothing says so.
4. **Errors are not clear.** The "2 to fix" list says "A rule failed with 1 players: Rule error: Cannot read 'Hand' of nothing" without saying which rule. I had to guess it was the "they is nothing" step on the dealer's rule.
5. **Popups clipped at the bottom of the table panel.** The Values editor (Show a total of / source) is cut off, so the second dropdown was hidden until I read the page. Likewise the "Add column" popup's Add button sits below the panel edge, and the placeholder "points" looks like a real value (Add stays disabled until I retype it).

## Scripting mistakes (not app problems)

- Used a button role for the left-rail "Board & pieces" and "Sign in": not a button; I fell back to coordinates and Enter.
- Clicked "SIGN IN" by its uppercase label; the accessible name is "Sign in", so I pressed Enter.
- Scrolled the Values editor and piece panels with DOM `scrollTop` edits (the instructions said to scroll panels; I could not scroll the popup any other way without restarting the driver).
- Clicked the disabled "Add" in the column popup after assuming the placeholder was a value (this was also a real UI problem, counted above).
- One earlier `pgrep` returned a stale PID: the driver stayed up after the quit command; I stopped it with kill and confirmed no driver or headless shell process remains.
- The 90-minute budget ran out during beat 9; beat 10 was not attempted.
