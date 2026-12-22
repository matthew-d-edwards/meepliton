# Rules UI walkthrough 4: "Race to Ten B" from Blank (first-time designer)

Tester: a first-time game designer with no coding background, driving the app in a headless browser at http://localhost:5173 as rick@dev.local. No source code or docs were read.

Screenshots: /tmp/claude-0/s/893675177782/scratchpad/cw4/keep/ (numbered 01 to 39; the numbers are in the order of the steps below).

## Outcome

**Not finished. I got stuck before a playable game.**

- Created "Race to Ten B" from Blank, min 2 / max 4 players. Done.
- Board: added a Row (renamed "Track"), limit set to fit 10, and a Pieces item set to "Per player". Done, with some side effects (see stumbles).
- Turn rule: added a move named "Roll and move". Its "Does" list is empty ("No steps. + Add step").
- Stuck at: "Add step" for moving a piece. Searching the step menu's Find box for "move" returned **"Nothing found"**. I never found a step that moves a piece, and I never got a die into the rules.
- Never reached "Try it" or "Play now" (the game card shows "✖ Errors" and Play is disabled), so I did not test alone and did not reach a winner.
- Time: about 60 minutes of effort, including about 30 minutes of my own mis-aimed clicks and typing (noted below).

Approximate click count: about 100 clicks and keystrokes in total, roughly 30 of them wasted on my own mis-targeted actions.

## Ordered stumbles

Each entry: what I was trying to do / what I saw (quoted) / what I expected / tries.

1. **Starting a new game.** Trying to create the game. Saw "DESIGN A GAME" then "NEW GAME". The New game dialog lists "Blank" first, selected, then about 25 "(copy)" templates. The **Name** box and **CREATE** button are below the list and not visible until you scroll inside the dialog. Expected: name field near the top. Tries: 2.
2. **Finding the Name box.** Saw the dialog cut off at the top edge. Needed a scroll to find "Name". Tries: 2.
3. **Game card after creation.** Saw "✖ Errors" on the new card, "PLAY" greyed out. Nothing on the card says what is wrong. Expected: a short reason. Tries: 1 (I went into the editor to look).
4. **Editor banner.** Saw "▲ Not playable yet. See problems" and the top bar counter "▲ 1". I did not open "See problems"; I kept building. Expected: the banner to show the top problem. Tries: 1.
5. **Track.** Trying to make a 10-space track. The Board & pieces palette has Board, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value. No "track" or "space". I picked **Row**. Tries: 1.
6. **Row name mismatch.** Saw the side panel header "Place" with lowercase "row", and a separate "Label" field saying "Row". Renaming the label to "Track" did not change the header. Expected: one name. Tries: 2.
7. **Limit and Fits.** Turned on "Limit" and saw the toast "Limit how many fit". The stepper "Fits − [value] +" showed only **"1"** while the saved value was **10**; the box is too narrow and clips it. I could not tell the number was 10 until I reopened the editor. Tries: 4 (including reopening).
8. **Limit side effect.** The Limit section also gives "Row limit — Does nothing yet." on the Rules tab, with a "Supply" chip. I did not ask for a rule; the app made one. Expected: nothing added, or a note that it does nothing. Tries: 1.
9. **Shuffle at start, by accident.** My click aimed at a control landed on "Shuffle at start", which turned On. It silently added "AT START… ▸ Shuffle Track" with a "Do Shuffle [Track ▾]" row. I did not notice until a later screenshot. I removed it with the × button. Tries: 3.
10. **Side panel moves.** The right-hand panel scrolls, and the controls I had located moved, so later clicks landed on other controls ("Whose" changed to "Each player" in one run; the Track then disappeared from the canvas). Expected: panel position stays put. Tries: about 6 (mostly mine, but the panel behaviour is why).
11. **Unsaved changes lost silently.** Several changes showed "● Unsaved" and the Save / Save and play buttons. When I reopened the editor, the unsaved changes were gone with no prompt. Saved changes stayed. Expected: a warning, or autosave. Tries: 2.
12. **Pieces sit in a tray, not on the track.** I added Pieces. Saw "BOX ◆ piece" at the bottom, and the Track on the canvas stayed empty. The piece sheet says **"Starts in: Track"**. Expected: the piece appears on the track. Tries: 2.
13. **Per player checkbox.** Ticking **"Per player"** changed "Starts in" from **Track** to **Supply**, added a **"Shows: rule ×"** chip, and showed "1 each" next to the presets. I did not expect a start location or a "rule" to change. The top bar then showed "▲ 2". Tries: 2.
14. **Powers.** The piece sheet has **"Powers ?"** with "Add a power" set to "Costs 1 less". No plain-language reason to use it for a race piece. Tries: 1 (I did not add one).
15. **Turn with nothing in it.** Opened the Rules tab and saw "GAME START / TURN / DURING THE GAME / GAME END" headings, which is easy to follow. Under "1. Play": **"✖ Has no moves and nowhere to go next"**. Tries: 1.
16. **Who and Clock.** "Who: One at a time / Everyone, any order / Everyone secretly" and "Clock: Off / 15 s / 30 s / 1 min / 2 min". Understandable. I chose "One at a time" and "Off". Tries: 1. (Easy.)
17. **Ready-made parts (dead end).** Clicked "Ready-made" under the turn. The dialog "Ready-made parts" offers Turns, Cards, Score, Draw up to, Tricks, Secret pick, Take turns, Points per piece, Bid. Each card-based one says **"Needs a hand and a pile. Add both"**. Nothing for moving a piece. Expected: a "move a piece" option. Tries: 2. I closed it.
18. **Add move.** Clicked "Add move". Saw "New action — Does nothing yet." with fields **"Button text"**, **"Picks: None: just a button" + "Add a pick"**, **"Add “allowed if”"**, **"Does: No steps. + Add step"**, and **"Confirm and keys"**. Words "Picks", "allowed if", "Confirm and keys" and "Does" were unclear to me. Tries: 1.
19. **Duplicate moves.** Repeated runs left extra "New action" moves on the Rules tab. My own doing, but the app does not make it easy to tell a stray move from a real one. Tries: 1 to delete (not done; left in the unsaved draft).
20. **Add step search: the wall.** Clicked "+ Add step". Saw the menu "Add a step" with a **Find** box and entries: Players ›, Game ›, Make a pile…, Make a board…, Make a value…, If… ›, Repeat for each… ›, Remember…. Typed **"move"** into Find: **"Nothing found"**. Expected: a move-a-piece step, or a dice step. I did not find one. Tries: 4. **This is where I was stuck.** (My later searches for "piece", "roll" and "die" went to the wrong box because of my scripting, so they do not count.)
21. **Stray value.** My mis-aimed typing created a **"VALUES: p — each player"** rule in the unsaved draft. Not a fair app stumble; I did not save it.

## The 5 worst problems

1. **No plain way to say "move my piece by the die".** The Add step menu has no move step and "move" returns "Nothing found". The ready-made parts are card-based. A first-time designer with a dice-and-track game is stuck here with no hint.
2. **Problems are shown as red counts, with no help.** "▲ 1", "▲ 2", "▲ 4", "✖ Errors", "Not playable yet. See problems", "Does nothing yet" on every rule. The count rises as you work, and nothing says what to do next.
3. **Clicks change other settings silently.** Per player changed "Starts in" from Track to Supply. Shuffle at start added a rule. Limit added "Row limit — Does nothing yet." Changes appear somewhere else without a word.
4. **The track is not visible as spaces.** The Row is a box with a Fits count that the box clips ("1" for 10). The board never shows 10 numbered spaces, so it is hard to trust the track is 10 long.
5. **Jargon in the main labels.** "Place", "Row" vs "Label", "Starts in", "Supply", "Picks", "allowed if", "Confirm and keys", "Powers: Costs 1 less", "Does nothing yet". I could not guess what most of these do.

Also: unsaved edits vanish on reopen with no warning (stumble 11), and the side panel moves so that clicks land on the wrong control (stumble 10).

## What was easy

- Logging in and finding "DESIGN A GAME" and "NEW GAME".
- Blank is pre-selected; the Game tab pre-fills Min players 2 and Max players 4 (matches the task).
- The Board & pieces palette has labelled tiles, and Row and Pieces appear on the canvas when clicked.
- The Limit toggle switches on and off, and the toast explains what it did.
- The Rules tab's section headings (GAME START / TURN / DURING THE GAME / GAME END) gave a clear outline.
- Who (One at a time / Everyone, any order / Everyone secretly) and Clock options were plain.
- Adding a move opens a clear form with "Button text" where you name it.
- The Game tab's Name / Description / Teams fields are simple.

## Notes on what is left

- The draft "Race to Ten B" in the app contains my unsaved mess (a "p — each player" value, extra "New action" moves). Its last saved state has the Track (limit 10) and the Pieces item, plus a "Roll and move" move with no steps. I did not delete or change anything else.
- Nothing was committed. No repo files other than this findings doc were edited.
