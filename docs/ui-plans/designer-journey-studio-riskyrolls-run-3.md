# Walkthrough: "Risky Rolls 3" from Blank

- Tester: Claude Haiku 5.5 (subagent cw101), acting as a first-time designer who cannot code.
- Account: matt@dev.local (Studio at http://localhost:5173).
- Game id: 66fa13ff-5261-4a72-b512-829f8f5c8bcf (name "Risky Rolls 3").
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw101/ (scripts, all screenshots, playtest log in cw101/play/log.txt). Kept screenshots, numbered in order: /tmp/claude-0/s/893675177782/scratchpad/cw101/keep/

## Outcome

Finished with a winner

Caveats (rules bent or left out):
- The Try it state is lost when the page reloads (checked: after one Roll die click and a reload, the turn total went back to 0). So the 2-player playtest ran in one scripted browser session, not click by click. A screenshot was taken after every playtest action (cw101/play/), but I looked only at the first few and the final one. The script chose Roll die, or Bank once the turn total reached 12, reading the scores and turn totals from the page text.
- My playtest script did not stop at "Game over". After the win it kept clicking Roll die on the finished board (steps 54 to 160, no effect). Its label mapping for seat 1 ("You") was also wrong after I switched seats, so the turn totals for Player 2 in cw101/play/log.txt are unreliable. The game-over screen (keep/21) is the authority: "Game over. Winner: Player 1", Player 1 Score 38, Player 2 Score 0.
- Native dropdown choices: a headless screenshot cannot show an open native select, so I read the option labels from the page to know what to choose (as I would by opening the dropdown). I did not open any JSON view, typed formula, source file or doc.
- Unlabelled number boxes: I could not find them by label, so I focused them with the keyboard after choosing "typed number" and typed the value.
- Players set to 2 only in the Try it panel for the playtest. The game itself keeps the 2 to 4 range from the New game dialog.
- No design rule was dropped. The win check sits only in Bank, because a roll of 1 cannot raise the score. The turn total resets on Bank and on a roll of 1, so no turn-start reset was needed.
- Not used: Stage changes (the one stage "Play" stays), Chosen before play, pieces, places, look and pictures (kept at defaults).

What I built (the game as delivered):
- Player properties: Score (number, starts at 0), Turn total (number, starts at 0), Last roll (number, starts at 0).
- Method "Roll die": Set my Last roll to a random number from 1 to 6. If my Last roll is 1: Set my Turn total to 0, then End the turn (next: the next player). Otherwise: Add my Last roll to my Turn total; Turn stays.
- Method "Bank": Add my Turn total to my Score. Set my Turn total to 0. If my Score ≥ 30: End the game, the current player wins. End the turn (next: the next player).

## Effort

- Clicks: about 40 meaningful UI actions for the design (login to game over), plus the playtest. About 12 of the script runs were scripting mistakes (listed below).
- Minutes: about 17, from the first screenshot (22:04) to the final playtest screenshot (22:21).

## Stumbles, in order

1. Lobby, "DESIGN A GAME" -> opens the Game designer list with a "NEW GAME" button. Expected: fine. Tries: 1 (my first selector treated it as a button; scripting mistake).
2. New game dialog: "Name", "Players 2 — 4", "CREATE". Typed "Risky Rolls 3" -> studio opens with header "Risky Rolls 3  Saved". Easy.
3. Studio left nav: "Game" and "Player". On the Player tab I saw "Methods Players can" with a "–" and no add box. Expected: add a method on Player. Tries: 2 (I found "New method on Game" only on the Game tab, scrolled to the bottom under Look and Pictures). So where methods go is not clear.
4. Player tab, "New property of Player" (Name, Type "number", Value "set by rules", Starts at 0, ADD). "Score" then shows as "Score: 0" on every seat in Try it. Easy and clear.
5. Method "Roll die" typed in "New method on Game" with "a button players can press". The card shows "Does nothing yet Turn stays" and Try it shows the warning "Roll die does nothing yet". Clear.
6. "+ line in Roll die" dropdown: If…, Refuse when…, Set, Add, Subtract, Move, Remove, Turn face up or down, Shuffle, Run, Raise, End the turn, A player loses, End the game, For each. Expected: a "Roll a die" step. There is none. Found the random step only inside the Set value menu: "a random number from … to …". Tries: 3.
7. Set line: "Set [what to change…] to …". After "my Turn total", the "to" control reads "a value…" with options "typed number", "a random number from … to …", "my Score", "my Turn total", "my Last roll" and more. After "typed number" a box appears with no label. Tries: 2 for the random line.
8. "a random number from … to …" then shows "typed number 1 to typed number 6" and the sentence "Set my Last roll to a random number from 1 to 6". Good.
9. If line: "If [what to test…] [is ▾] [compared with…] + and + or → [then…] then stop / + otherwise / + otherwise if / Needs what to test". Expected: "is" would mean "equal to". The "is" menu holds is, is not, <, ≤, >, ≥; the value menu is "compared with…", with options "typed number", "my Score", "my Turn total" and so on. I guessed "a number" in that menu, which does not exist (scripting mistake). Tries: 4 to fill the 1 (the box for the typed value had no label).
10. After "typed number" in the If, the "then…" dropdown lists If…, Set, Add, Subtract, Move, Remove, Turn face up or down, Shuffle, Run, Raise, End the turn, A player loses, End the game, For each. Picking "Set" nests it under the If with its own "what to change…" and "to …". Preview updates: "If my Last roll is 1 → Set my Turn total to 0". Clear.
11. "then also… → End the turn, next: who is next…" -> "the next player". Preview: "If my Last roll is 1 → Set my Turn total to 0. End the turn, next: the next player". Clear.
12. "+ otherwise" -> a new numbered "3 Otherwise →" with "then…" and "Turn stays", "+ End the turn", "Needs what happens". Expected: one click to add the else. It takes a second dropdown ("then…" -> Add) before the Add line appears. Tries: 2. The meaning of "then stop" is not explained.
13. Otherwise Add: "Add [a value…] to [what to change…]" -> "my Last roll" to "my Turn total" -> "Otherwise → Add my Last roll to my Turn total". Clear once set.
14. Bank: method added the same way. Header "Bank Does nothing yet Turn stays" and Try it now shows "Roll die" and "Bank" buttons. Clear.
15. Bank lines: Add my Turn total to my Score; Set my Turn total to typed number 0 (sentence "Set my Turn total to 0"); If my Score ≥ typed number 30 -> End the game, "who wins…" -> "the current player" -> sentence "If my Score ≥ 30 → End the game, the current player wins". Clear.
16. Bank needed an End the turn. The "+ End the turn" button in the method header appended "End the turn, next: who is next…" with "the next player" to choose. Clear.
17. Playtest in Try it: "Player 1's turn" with Roll die and Bank buttons; the seat cards show "Score" and "Turn total"; the "Game log" reads "Player 1: Roll die". Roll 1 ended the turn and passed to "Player 2's turn". Bank with 12 took score 26 to 38 and Try it showed "Game over. Winner: Player 1" with the score lines. Win works.
18. The Try it state is gone after a page reload (Turn total back to 0). A designer who reloads loses their test run. (Caveat: maybe intended.)

## The 5 worst problems

1. The typed value boxes ("typed number") have no label: after choosing "typed number" a bare box appears, and in the compared-with slot it shows only a cut-off "comp". A newcomer cannot tell what to type there.
2. Option wording changes for the same idea: "a value…", "what to change…", "what to test…", "compared with…", "typed number", "then…", "then also…", "who wins…", "a player's Score…". "a number" does not exist, and there is no "roll a die"; the random step is hidden in the Set value menu as "a random number from … to …".
3. Methods are added on the Game tab, but the Player tab shows "Methods Players can –" with nothing to add, and the Player tab is where properties are added. A newcomer looking at Player finds no way to add a method.
4. The Try it state is lost on a page reload, so a designer cannot keep a test game across a reload or re-check a fix without starting again.
5. "+ otherwise" needs a second dropdown ("then…" -> Add) before the else branch has content, and the "then stop" checkbox is not explained anywhere on screen.

## What was easy

- New game dialog with the 2 to 4 default.
- Adding a property: "Score: 0" appears on each seat at once.
- Sentence previews under each line ("If my Last roll is 1 → Set my Turn total to 0", "If my Score ≥ 30 → End the game, the current player wins"). This made the rules checkable without reading code.
- Warnings in the header and on the method ("Roll die, line 2: needs compared with", "Warning Roll die does nothing yet"); each header link jumps to the unfinished line.
- The "Saved" indicator after each change.
- Try it: live seat cards, a Game log ("Player 1: Roll die"), and a clear "Game over. Winner: Player 1" banner.

## Scripting mistakes (not app problems)

1. "DESIGN A GAME" is a link, not a button; my first click timed out.
2. A locator filled "Turn total" into the existing "Score" name field; I renamed it back to "Score".
3. An ADD button was clicked while still disabled (the script had not filled the field first).
4. A text-based scroll picked the "Roll die" button in the Try it panel, not the method line.
5. The "what to change…" selector broke after its placeholder changed to "my Turn total".
6. I guessed the option label "a number"; it is not in that list.
7. Three tries to reach the unlabelled number box with label and sibling lookups before I used the keyboard focus route.
8. The playtest loop did not stop on "Game over" and mislabelled seat 1 after I switched seats (see Caveats). The log's Player 2 totals are unreliable.
