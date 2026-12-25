Finished with a winner

# Designer journey: "Garden" (run 1), first-time user, browser only

Method: Playwright scripts (headless, 1400x900) in /tmp/claude-0/s/893675177782/scratchpad/cw60/, logged in as jan@dev.local. I did not read source or docs. Every browser was closed. I reloaded the page between steps, which is how I found the "Not saved" problem below. Result: "Garden 1", 2 players, built and played to Game over twice (Target 3: Player 2 won 3-1; Target 2: Player 2 won 2-1).

## Steps taken

1. Sign-in page, then lobby. Clicked "DESIGN A GAME" (top bar link) to reach the designer.
2. Designer list ("Game designer", "My games"). Clicked "NEW GAME".
3. Dialog "New game": Name box, Players "2 — 4", "CANCEL" / "CREATE". No blank or template choice. Typed "Garden 1", set players 2 and 2, "CREATE".
4. Editor opened. Left column: Game, Player, STAGES ("+ Stage", "Play"), PIECES ("+ Piece kind"), PLACES ("+ Place"). Right: "Try it".
5. "+ Piece kind" showed an unlabelled box with "ADD". Typed "Seed", Enter. Error appeared: "Seed has no starting place — choose one under Seed".
6. Under Seed: "Starts in" select, chose "New place…". Form: "New place" name box, "Laid out" radios, "How many", "Who sees the pieces", "Add". Named it "Bag", "nobody", Add. "Starts in" then showed "Bag".
7. Seed card: ticked "Starts face down".
8. Seed card: "New property" name "Colour", Type "text", "Filled in: typed for each piece", ADD. It appeared as a column in a "#" table.
9. "Paste rows" → "Cells from a spreadsheet: Colour" with "ADD ROWS". Pasted 9 lines "Red" then 9 lines "Blue". Count showed "18 pieces". I checked the input values: 9 Red, 9 Blue.
10. SAVE (top bar then said "Saved").
11. "+ Place": name "Bed", "square grid", "one for each player", "everyone". Rows and Columns defaulted to 5 and 5. Set 3 and 3. Add.
12. Player tab: "New property" "Score", number, "Starts at" 0. Try it then showed "Score: 0" for each player.
13. Game tab, "CHOSEN BEFORE PLAY": "New setting" "Target", type "number", ADD. Fields "from" 1, "to" 10, "usually" 1. Changed to 2, 5, 3. Try it then showed "Target (2–5)".
14. Methods: "New method" "Plant" (dropdown "a button players can press"). Expanded it. "choose" → "a space on my Bed"; "+ test" → "A space where there is no Seed on the chosen space".
15. Attempt A (kept as a failure): "choose a Seed from Bag" with "Seed from Bag, on this button". Pressing PLANT then a cell opened "choose a Seed" listing 18 buttons, all "A HIDDEN PIECE IN BAG", plus CANCEL. A player could pick any hidden Seed. The spec says the top Seed.
16. Attempt B (used): line 1 Move source "the top of Bag" to "the chosen space" (a "× number… 1" amount appeared by itself). Line 2 test changed to "Seeds on the chosen space", "+ where" → "its Colour" "is" "text…" "Red". Removed the Seed-choice row. Attempts A and B are the two I actually ran; I did not separately try "a Seed from Bag" or "Seed from Bed".
17. Before SAVE, I read the Move and Red lines back as text to confirm them. Then I saved.
18. Line 2 result: "If there is a Seed on the chosen space where Colour is “Red” → Add 1 to my Score".
19. Line 3: "If my Score ≥ Target → End the game, the player who did this wins".
20. Line 4: "If the number of Seeds in Bag = 0 or the number of Seeds on my Bed = 9 → End the game, whoever has the most Score (ties share) wins".
21. Line 5: "+ line" → "End the turn".
22. Events, "▸ Game starts": "+ line" → "Shuffle", Bag. Sentence "Shuffle Bag".
23. Try it, Players 2, Seat Player 1. PLANT, then a highlighted empty Bed cell. Each move dropped the Bag count by one.
24. Game 1 (Target 3): 8 plants. Final panel: "Game over. Winner: Player 2 / Player 1 — Score 1 / Player 2 — Score 3".
25. Game 2 (Target 2): fresh load, set Target to 2 in Try it. 6 plants. Final: "Game over. Winner: Player 2 / Player 1 — Score 1 / Player 2 — Score 2".

## Unsure what a control meant, or where options came from

- "+ Piece kind" name box and the new-setting "from / to / usually" number boxes had no accessible names. I found them by position, and a position-based pick once went to the wrong box.
- The "New place" radios and the "Laid out" options are stacked in a narrow left column and are hard to read.
- "Starts face down" appears only once the piece has a "Starts in" place.
- Colour property: it appeared as a column header with its own "text" dropdown, while the "New property" box below stayed. It was not clear which one sets the type.
- "usually 1" was unclear. I took it to mean the default value shown in Try it.
- "+ line" (bottom of Plant) and "do…" (inside an If) list the same actions: Set, Add, Move, End the game. I chose "Add" in the wrong one and got a stray Add line.
- "…" in "Add … to choose…" stayed until I picked "number…" from the amount list and typed 1. The label "number…" stays on after typing.
- Test wording changes by place: "its Colour" (inside a "where"), "the chosen Seed's Colour" (first attempt), "a Seed's Colour" (in other lists). Same thing, three names.
- "the number of" vs "there is a" vs "there is no": to test Bag = 0, I had to set the subject first, then switch to "the number of". The option only exists after the subject is chosen.
- "Still used by: Plant [OK]" banner when removing the Seed-choice row. It did not say which line used it. I also clicked a × that raised the same banner and could not tell which item it belonged to.
- Header messages: "Plant, line 2: needs what to test", "needs a value", "needs what happens", "needs what to change", "needs who wins". Helpful, but terse. One text dump after a save showed "Needs where it goes" when that line was complete. The screenshot did not show it, so this is unconfirmed.
- Try it: the "Seat" dropdown is the only way to act as the other player. The banner "Player 1's turn" and the block "You (Player 2)" are the only hints.

## What looked wrong or ugly

- "Not saved" lost work. Edits are kept only in the page until SAVE. A reload dropped the Seed face-down tick, the Colour property, the Target setting, and a Plant line. Each time the page was reloaded I had to redo the change. Nothing warned me before the reload.
- Methods collapse to "▸ Plant" after every save or reload, so each edit needs a re-expand.
- In Try it, the PLANT button sits at the very bottom edge (about y 892 of 900). It would be off-screen on a smaller window.
- Board cells in Try it are not buttons and have no names. Empty spaces show dashed circles.
- Try it shows two stacked boards under one "Bed" label. Ownership is only clear from the "You (Player N)" block below.
- "Bed" and "Bag" appear in the PLACES list and in the Try it text ("Bed", "End of Bed"), with duplication.
- Typing "Red" into a "text…" value box: the box sits just above "New ruleset". My first try went into "New ruleset" and created a ruleset called "Red". That was my mis-click, but the two boxes look alike.
- Opening Plant's "+ test" and its nested lines produce long wrapped rows. The line sentences are readable once complete.

## What I could not do, and what I tried

- Top-of-Bag: I ran two approaches. (A) "Seed from Bag, on this button" let the player pick from 18 hidden pieces. (B) Move source "the top of Bag" works, and the Red test uses the Seeds on the chosen space. I did not separately try "a Seed from Bag" or "Seed from Bed". The ask list has no "top card" entry.
- Colour check on the moved Seed: after moving the top of Bag, "the chosen Seed" no longer exists. I used "Seeds on the chosen space" with "where its Colour is Red" instead. It works, but it is a different construction from the one the spec described.
- Bag empty and Bed full branches: built (line 4), never fired, since both games ended on the score first.
- Tie-sharing: not reached.

## What I did NOT check

- The Bag-empty ending, the Bed-full ending, and ties (see above).
- Whether the shuffle changes the order between games. I only saw that the "Shuffle Bag" line saved.
- Colour counts during play. I checked 9 Red and 9 Blue only in the editor's input values. In play they show as hidden until game over.
- Undo, Redo, Step back, New shuffle, Restart, "ask to confirm", "then stop", "+ otherwise" and "+ otherwise if" branches, the Play stage (left at default), "Players can take back their move", teams.
- Narrow widths, keyboard-only use, screen readers.
- Playing the saved game from the lobby (only Try it in the designer was used).

## Three worst confusions

1. "choose a Seed from Bag" (ask list) shows 18 face-down pieces. Nothing in the ask list says "top card", so the natural way to write "the top Seed moves" is a trap. The fix was in a different dropdown (Move source "the top of Bag").
2. "Not saved" with no autosave and no warning on reload. Several edits disappeared without a message.
3. Action dropdowns with the same list in different places ("+ line" and "do…"), plus three names for the same Colour ("its Colour", "the chosen Seed's Colour", "a Seed's Colour") and unlabelled number and text boxes.
